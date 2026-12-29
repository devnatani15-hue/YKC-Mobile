import { useCallback, useEffect, useRef, useState } from 'react';
import type { LinkPreview } from '@/features/feed/domain/activity-feed';
import { unfurlLink } from '../data/composer-repository';
import { isVideoHost } from '../domain/composer';

/**
 * Port of the web's components/feed/useLinkPreview.ts:
 * - previews the first link in the text, debounced, ignoring stale responses;
 * - closing (X) sticks until the same link is typed or pasted again;
 * - removing the link clears the preview, changing it swaps the preview;
 * - settleLinkPreview() lets Post wait (at most 6 s) for a preview still loading.
 */
const URL_REGEX = /(https?:\/\/[^\s]+)/;
const UNFURL_DEBOUNCE_MS = 700;
const SETTLE_TIMEOUT_MS = 6000;
const SLOW_UNFURL_MS = 5500;
const UNFURL_TIMEOUT_MS = 10_000;

type LinkError = { url: string; message: string };

function trimUrl(url: string): string {
  let trimmed = url.replace(/[.,;:!?]+$/, '');
  while (trimmed.endsWith(')') && trimmed.split(')').length > trimmed.split('(').length) {
    trimmed = trimmed.slice(0, -1).replace(/[.,;:!?]+$/, '');
  }
  return trimmed;
}

function firstUrlIn(text: string): string | null {
  const match = text.match(URL_REGEX)?.[0];
  return match ? trimUrl(match) : null;
}

function looksComplete(url: string): boolean {
  try {
    const host = new URL(url).hostname;
    return host === 'localhost' || /\.[a-z]{2,}$/i.test(host);
  } catch {
    return false;
  }
}

function basicLinkPreview(url: string): LinkPreview | null {
  if (isVideoHost(url)) return null;
  return { url, title: new URL(url).hostname, description: '', image: '', site_name: '', type: 'website' };
}

/** When editing, pass the saved preview and text: an untouched link keeps its preview (or stays without one). */
export function useLinkPreview(initialPreview: LinkPreview | null = null, initialContent = '') {
  const [initialUrl] = useState(() => firstUrlIn(initialContent));
  const [linkPreview, setLinkPreview] = useState<LinkPreview | null>(initialPreview);
  const [contentLinkError, setContentLinkError] = useState<LinkError | null>(null);
  const latestRef = useRef<{ preview: LinkPreview | null; error: LinkError | null }>({ preview: initialPreview, error: null });
  const contentUrlRef = useRef<string | null>(initialUrl);
  // '' = a preview that did not come from the text (an attached video link): never swapped by typing.
  const previewUrlRef = useRef<string | null>(initialPreview ? initialUrl ?? '' : null);
  const dismissedUrlRef = useRef<string | null>(initialPreview ? null : initialUrl);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const loadRef = useRef<(() => Promise<void>) | null>(null);
  const loadingRef = useRef<Promise<void> | null>(null);

  const updatePreview = (preview: LinkPreview | null) => { latestRef.current.preview = preview; setLinkPreview(preview); };
  const updateError = (error: LinkError | null) => { latestRef.current.error = error; setContentLinkError(error); };

  const cancelPending = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    requestIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
  };

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    requestIdRef.current += 1;
    abortRef.current?.abort();
  }, []);

  const handleContentForPreview = useCallback((newContent: string, prevContent: string) => {
    const firstUrl = firstUrlIn(newContent);
    contentUrlRef.current = firstUrl;

    if (!firstUrl) {
      cancelPending();
      dismissedUrlRef.current = null;
      updateError(null);
      if (previewUrlRef.current === '') return;
      if (previewUrlRef.current !== null) updatePreview(null);
      previewUrlRef.current = null;
      return;
    }

    const linkError = latestRef.current.error;
    if (linkError && !newContent.includes(linkError.url)) updateError(null);

    if (firstUrl === dismissedUrlRef.current) {
      const countOf = (text: string) => text.split(firstUrl).length - 1;
      if (countOf(newContent) <= countOf(prevContent)) return;
      dismissedUrlRef.current = null;
    }

    if (previewUrlRef.current === '') return;
    if (previewUrlRef.current === firstUrl) return;

    cancelPending();
    if (previewUrlRef.current !== null) updatePreview(null);
    previewUrlRef.current = firstUrl;
    if (!looksComplete(firstUrl)) return;

    const requestId = requestIdRef.current;
    const load = async () => {
      const fallback = basicLinkPreview(firstUrl);
      const controller = new AbortController();
      abortRef.current = controller;
      const isCurrent = () => requestId === requestIdRef.current;
      const slow = fallback ? setTimeout(() => { if (isCurrent()) updatePreview(fallback); }, SLOW_UNFURL_MS) : undefined;
      const limit = fallback ? setTimeout(() => controller.abort(), UNFURL_TIMEOUT_MS) : undefined;
      try {
        const res = await unfurlLink(firstUrl, controller.signal);
        if (!isCurrent()) return;
        if (res.ok) {
          updateError(null);
          updatePreview(res.data ?? fallback);
        } else if (res.data?.code === 'invalid_video') {
          updateError({ url: firstUrl, message: res.data.error || 'This video could not be previewed.' });
        } else if (res.status >= 500) {
          updatePreview(fallback);
        } else {
          updatePreview(null);
        }
      } catch {
        if (!isCurrent()) return;
        updatePreview(fallback);
      } finally {
        clearTimeout(slow);
        clearTimeout(limit);
      }
    };
    loadRef.current = load;
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      loadingRef.current = load();
    }, UNFURL_DEBOUNCE_MS);
  }, []);

  const settleLinkPreview = useCallback(async () => {
    if (timerRef.current && loadRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
      loadingRef.current = loadRef.current();
    }
    if (loadingRef.current) {
      await Promise.race([loadingRef.current, new Promise(resolve => setTimeout(resolve, SETTLE_TIMEOUT_MS))]);
    }
    return { ...latestRef.current };
  }, []);

  const dismissLinkPreview = useCallback(() => {
    cancelPending();
    dismissedUrlRef.current = previewUrlRef.current || contentUrlRef.current;
    previewUrlRef.current = null;
    updatePreview(null);
    updateError(null);
  }, []);

  const resetLinkPreview = useCallback(() => {
    cancelPending();
    previewUrlRef.current = null;
    dismissedUrlRef.current = null;
    contentUrlRef.current = null;
    updatePreview(null);
    updateError(null);
  }, []);

  return { linkPreview, contentLinkError, handleContentForPreview, dismissLinkPreview, resetLinkPreview, settleLinkPreview };
}

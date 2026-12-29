import { Platform } from 'react-native';
import { getSupabaseClient } from '@/infrastructure/auth/supabase-client';

/**
 * Calls the web app's API routes as the signed-in member, with the Supabase access token
 * as `Authorization: Bearer`. The web server (lib/supabase/server.ts) accepts the token on
 * the Activity Feed routes, so mobile runs the same server logic as the website: kindness
 * points, page points, mentions, notifications and moderation.
 */
export class WebApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function webApiBaseUrl(): string | null {
  const raw = process.env.EXPO_PUBLIC_API_BASE_URL?.trim().replace(/\/$/, '');
  if (!raw) return null;
  // The Android emulator reaches the host computer at 10.0.2.2, not localhost.
  if (Platform.OS === 'android') return raw.replace(/\/\/(localhost|127\.0\.0\.1)(?=[:/]|$)/, '//10.0.2.2');
  return raw;
}

export async function webApi<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const base = webApiBaseUrl();
  if (!base) {
    throw new WebApiError(0, 'This action needs the YKC server. Set EXPO_PUBLIC_API_BASE_URL in apps/mobile/.env.');
  }
  const { data } = await getSupabaseClient().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new WebApiError(401, 'Please sign in again.');
  const response = await fetch(`${base}${path}`, {
    method: init.method ?? 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const payload = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) {
    const fallback = response.status === 401 ? 'Please sign in again.' : response.status === 429 ? 'You’re doing that too often. Please wait a moment.' : 'Something went wrong. Please try again.';
    throw new WebApiError(response.status, payload.error || fallback);
  }
  return payload as T;
}

/**
 * Same as webApi, but hands back the raw status and JSON (also for errors) and can be
 * cancelled: for callers that branch on the status, such as link previews.
 */
export async function webApiResponse<T = Record<string, unknown>>(
  path: string,
  init: { method?: string; body?: unknown; signal?: AbortSignal; auth?: boolean } = {},
): Promise<{ ok: boolean; status: number; data: T | null }> {
  const base = webApiBaseUrl();
  if (!base) {
    throw new WebApiError(0, 'This action needs the YKC server. Set EXPO_PUBLIC_API_BASE_URL in apps/mobile/.env.');
  }
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (init.auth !== false) {
    const { data } = await getSupabaseClient().auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new WebApiError(401, 'Please sign in again.');
    headers.Authorization = `Bearer ${token}`;
  }
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${base}${path}`, {
    method: init.method ?? 'GET',
    headers,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    signal: init.signal,
  });
  const data = (await response.json().catch(() => null)) as T | null;
  return { ok: response.ok, status: response.status, data };
}

/** Public website link (shared outside the app), never the local API host. */
export const siteUrl = (path: string) => {
  const base = process.env.EXPO_PUBLIC_SITE_URL?.trim().replace(/\/$/, '') || 'https://your-kindness-corner-git-development-your-kindness-corner.vercel.app';
  return `${base}${path}`;
};

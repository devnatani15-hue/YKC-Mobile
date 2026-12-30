import { getSupabaseClient } from '@/infrastructure/auth/supabase-client';
import { webApi, webApiResponse, WebApiError } from '@/features/feed/data/web-api';
import type { LinkPreview } from '@/features/feed/domain/activity-feed';
import { reelPaths } from '../domain/reel';
import { disguisedMediaError, type CheckInPlace, type CityChoice, type ComposerTopic, type PickedMedia } from '../domain/composer';

/**
 * Post composer data, mirroring the web composer: topics, link previews and the post itself
 * go through the website's API routes (bearer token), so points, mentions, notifications and
 * moderation run exactly as on the web; media goes straight to the same storage bucket.
 */
const supabase = () => getSupabaseClient();

export interface ComposerProfile { id: string; fullName: string | null; nickname: string | null; avatarUrl: string | null }

export async function fetchComposerProfile(): Promise<ComposerProfile> {
  const { data: session } = await supabase().auth.getSession();
  const id = session.session?.user.id;
  if (!id) throw new Error('Please sign in again.');
  const { data } = await supabase().from('profiles').select('full_name, nickname, avatar_url').eq('id', id).single();
  return { id, fullName: data?.full_name ?? null, nickname: data?.nickname ?? null, avatarUrl: data?.avatar_url ?? null };
}

/** web: fetch('/api/topics?surface=activity') — includes requires_location and descriptions. */
export async function fetchComposerTopics(): Promise<ComposerTopic[]> {
  const data = await webApi<{ topics?: ComposerTopic[] }>('/api/topics?surface=activity');
  return data.topics ?? [];
}

/** POST /api/unfurl: the same preview the web composer gets. */
export function unfurlLink(url: string, signal?: AbortSignal) {
  return webApiResponse<LinkPreview & { error?: string; code?: string }>('/api/unfurl', { method: 'POST', body: { url }, signal });
}

/** Post photos and videos live at posts/<userId>/…, like the web. */
export const uploadPostMedia = (userId: string, media: PickedMedia[], onProgress?: (done: number) => void) =>
  uploadMedia(`posts/${userId}`, media, onProgress);

/**
 * Uploads to the `ykc-media` bucket at <folder>/<time>-<random>.<ext>, like the web.
 * Throws a message naming the file that failed.
 */
export async function uploadMedia(folder: string, media: PickedMedia[], onProgress?: (done: number) => void): Promise<string[]> {
  const urls: string[] = [];
  for (let i = 0; i < media.length; i++) {
    const file = media[i];
    const body = await (await fetch(file.uri)).arrayBuffer();
    const disguised = disguisedMediaError(file.name, file.mimeType, new Uint8Array(body, 0, Math.min(32, body.byteLength)));
    if (disguised) throw new Error(disguised);
    const ext = file.name.includes('.') ? file.name.split('.').pop() : file.kind === 'video' ? 'mp4' : 'jpg';
    const base = `${folder}/${Date.now()}-${Math.random().toString(36).slice(7)}`;
    const path = file.reel && await uploadCover(base, file.reel.cover) ? reelPaths(base).video : `${base}.${ext}`;
    const { error } = await supabase().storage.from('ykc-media').upload(path, body, { contentType: file.mimeType });
    if (error) {
      const sizeMb = ((file.size ?? body.byteLength) / (1024 * 1024)).toFixed(1);
      throw new Error(`Could not upload “${file.name}” (${sizeMb} MB). ${error.message || 'Check the file and try again.'}`);
    }
    urls.push(supabase().storage.from('ykc-media').getPublicUrl(path).data.publicUrl);
    onProgress?.(i + 1);
  }
  return urls;
}

/** The reel's cover goes first; without it the video is still posted, under an ordinary name (web: uploadPostMedia). */
async function uploadCover(base: string, uri: string): Promise<boolean> {
  try {
    const body = await (await fetch(uri)).arrayBuffer();
    const { error } = await supabase().storage.from('ykc-media').upload(reelPaths(base).cover, body, { contentType: 'image/jpeg' });
    return !error;
  } catch {
    return false;
  }
}

export interface CreatePostBody {
  content: string;
  type: 'regular' | 'quote' | 'check_in';
  visibility: string;
  media_urls: string[];
  poll: Record<string, unknown> | null;
  link_preview: LinkPreview | null;
  topic_id: string | null;
  feed_place_id: string | null;
  target_user_id: null;
  social_platforms: string[];
  quote_text?: string;
  quote_author?: string | null;
  quote_source?: string | null;
  check_in_location?: string;
  check_in_coordinates?: { lat: number; lng: number } | null;
  check_in_place_id?: string;
}

/** POST /api/posts — the same route and body as the web Activity Feed composer. */
export const createPost = (body: CreatePostBody) => webApi('/api/posts', { method: 'POST', body });

/** Google city suggestions for the City field (web asks Google from the browser). */
export async function searchCities(query: string): Promise<CityChoice[]> {
  const data = await webApi<{ cities?: CityChoice[] }>(`/api/feed/city-suggestions?q=${encodeURIComponent(query)}`);
  return data.cities ?? [];
}

/** Check-in place search: web components/feed/PlaceSearchInput.tsx → /api/place-search. */
export async function searchPlaces(text: string): Promise<(CheckInPlace & { name: string })[]> {
  const res = await webApiResponse<{ places?: { place_id: string; name: string; formatted: string; coordinates: { lat: number; lng: number } }[]; error?: string }>(
    `/api/place-search?text=${encodeURIComponent(text)}`, { auth: false });
  if (!res.ok) throw new WebApiError(res.status, res.data?.error || 'Failed to search places');
  return (res.data?.places ?? []).map(p => ({ name: p.name, location: p.formatted, coordinates: p.coordinates ?? null, placeId: p.place_id }));
}

export interface MentionItem {
  id: string;
  type: 'user' | 'page' | 'group';
  name: string;
  /** What goes after @: nickname for members, slug for pages and groups. */
  token: string | null;
  subtitle: string | null;
  avatarUrl: string | null;
}

const escapeForILike = (s: string) => s.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');

/** Same lookups as the web MentionTextarea: members, active pages, and groups you belong to. */
export async function searchMentions(query: string, currentUserId: string | null): Promise<MentionItem[]> {
  const db = supabase();
  const initial = query.length === 0;
  const results: MentionItem[] = [];

  const users = initial
    ? await db.from('public_profiles').select('id, nickname, full_name, avatar_url').order('full_name', { nullsFirst: false }).limit(5)
    : await db.from('public_profiles').select('id, nickname, full_name, avatar_url').or(`nickname.ilike.%${query}%,full_name.ilike.%${query}%`).limit(5);
  for (const u of users.data ?? []) {
    results.push({ id: u.id, type: 'user', name: u.full_name || u.nickname || 'Member', token: u.nickname, subtitle: u.nickname ? `@${u.nickname}` : null, avatarUrl: u.avatar_url });
  }
  if (!currentUserId) return results;

  const escaped = escapeForILike(query.trim());
  const pages = initial
    ? await db.from('pages').select('id, name, slug, logo_url, page_type').eq('is_active', true).order('name', { nullsFirst: false }).limit(8)
    : await db.from('pages').select('id, name, slug, logo_url, page_type').eq('is_active', true).or(`name.ilike.%${escaped}%,slug.ilike.%${escaped}%`).limit(8);
  for (const p of pages.data ?? []) {
    results.push({ id: p.id, type: 'page', name: p.name, token: p.slug || p.name, subtitle: p.page_type === 'non_profit' ? 'Non-profit page' : 'Business page', avatarUrl: p.logo_url });
  }

  const { data: memberships } = await db.from('group_members').select('group_id').eq('user_id', currentUserId).limit(initial ? 20 : 50);
  const groupIds = (memberships ?? []).map(m => m.group_id).filter(Boolean);
  if (groupIds.length) {
    let groups = db.from('groups').select('id, name, slug, icon_url').in('id', groupIds);
    groups = initial ? groups.order('name', { nullsFirst: false }) : groups.ilike('name', `%${query}%`);
    const { data } = await groups.limit(5);
    for (const g of data ?? []) {
      results.push({ id: g.id, type: 'group', name: g.name, token: g.slug || g.name, subtitle: 'Group', avatarUrl: g.icon_url });
    }
  }
  return results;
}

import { getSupabaseClient } from '@/infrastructure/auth/supabase-client';
import { webApi, webApiResponse } from '@/features/feed/data/web-api';
import type { ConnectionRequest, DirectoryMember, DirectoryQuery, PresenceStatus } from '../domain/members';

/**
 * Members and Connections data, the same sources as the web pages:
 * - other members come from GET /api/members/directory (profiles RLS hides other rows;
 *   coordinates never leave the server), called with the bearer token;
 * - connect / cancel / accept / decline go through POST /api/connections/request and
 *   follow / unfollow through POST /api/connections/follow, so points and notifications match;
 * - pending and sent requests, presence and conversations are read the way the web
 *   client reads them, under the member's own RLS.
 */
const supabase = () => getSupabaseClient();

export async function fetchDirectory(query: DirectoryQuery): Promise<DirectoryMember[]> {
  const qp = new URLSearchParams({ view: query.view, role: query.role, sort: query.sort, limit: String(query.limit) });
  if (query.search?.trim()) qp.set('search', query.search.trim());
  if (query.near) {
    qp.set('lat', String(query.near.lat));
    qp.set('lng', String(query.near.lng));
    qp.set('radius', String(query.near.radiusKm));
  }
  const data = await webApi<{ members?: DirectoryMember[] }>(`/api/members/directory?${qp.toString()}`);
  return data.members ?? [];
}

export type RequestAction = 'send' | 'cancel' | 'accept' | 'decline';
export const connectionRequest = (profileId: string, action: RequestAction) =>
  webApi<{ success?: boolean; status?: string; message?: string }>('/api/connections/request', { method: 'POST', body: { profileId, action } });

export const followMember = (profileId: string, follow: boolean) =>
  webApi<{ pointsAwarded?: boolean }>('/api/connections/follow', { method: 'POST', body: { profileId, action: follow ? 'follow' : 'unfollow' } });

export interface MyNetworkProfile { id: string; isAdmin: boolean; location: { lat: number; lng: number } | null }

export async function fetchMyNetworkProfile(): Promise<MyNetworkProfile> {
  const { data: session } = await supabase().auth.getSession();
  const id = session.session?.user.id;
  if (!id) throw new Error('Please sign in again.');
  const { data } = await supabase().from('profiles').select('is_admin, latitude, longitude').eq('id', id).single();
  return {
    id,
    isAdmin: data?.is_admin === true,
    location: data?.latitude != null && data?.longitude != null ? { lat: Number(data.latitude), lng: Number(data.longitude) } : null,
  };
}

/** Received (`direction: 'received'`) or sent pending requests, newest first, with the other member attached. */
export async function fetchPendingRequests(userId: string, direction: 'received' | 'sent'): Promise<ConnectionRequest[]> {
  const mine = direction === 'received' ? 'recipient_id' : 'requester_id';
  const other = direction === 'received' ? 'requester_id' : 'recipient_id';
  const { data: rows, error } = await supabase().from('connections').select('*').eq(mine, userId).eq('status', 'pending').order('created_at', { ascending: false });
  if (error) throw error;
  const ids = [...new Set((rows ?? []).map(r => r[other] as string))];
  const { data: people } = ids.length
    ? await supabase().from('public_profiles').select('id, full_name, nickname, avatar_url, bio').in('id', ids)
    : { data: [] as NonNullable<ConnectionRequest['person']>[] };
  const byId = new Map((people ?? []).map(p => [p.id, p]));
  return (rows ?? []).map(r => ({ id: r.id, created_at: r.created_at, person: byId.get(r[other]) ?? null }));
}

/** Live Online / Idle / Offline for accepted connections (web: get_connection_presence_statuses, 500 ids per call). */
export async function fetchConnectionPresence(memberIds: string[]): Promise<Record<string, PresenceStatus>> {
  const ids = [...new Set(memberIds)];
  const statuses: Record<string, PresenceStatus> = {};
  for (let start = 0; start < ids.length; start += 500) {
    const { data, error } = await supabase().rpc('get_connection_presence_statuses', { p_member_ids: ids.slice(start, start + 500) });
    if (error) throw error;
    for (const [id, status] of Object.entries((data ?? {}) as Record<string, unknown>)) {
      if (status === 'online' || status === 'idle' || status === 'offline') statuses[id] = status;
    }
  }
  return statuses;
}

/** Finds the one-to-one conversation with a member, or creates it (web MemberCard handleMessage). */
export async function openConversation(currentUserId: string, memberId: string): Promise<string> {
  const db = supabase();
  const { data: mine } = await db.from('conversation_participants').select('conversation_id, conversations!inner(id, is_group)').eq('user_id', currentUserId);
  for (const row of (mine ?? []) as unknown as { conversation_id: string; conversations: { is_group: boolean } | { is_group: boolean }[] }[]) {
    const conversation = Array.isArray(row.conversations) ? row.conversations[0] : row.conversations;
    if (conversation?.is_group) continue;
    const { data: other } = await db.from('conversation_participants').select('user_id').eq('conversation_id', row.conversation_id).eq('user_id', memberId).maybeSingle();
    if (other) return row.conversation_id;
  }
  const { data: created, error } = await db.from('conversations').insert({ is_group: false, created_by: currentUserId }).select().single();
  if (error) throw error;
  const { error: partError } = await db.from('conversation_participants').insert([
    { conversation_id: created.id, user_id: currentUserId },
    { conversation_id: created.id, user_id: memberId },
  ]);
  if (partError) throw partError;
  return created.id as string;
}

export interface AddressSuggestion { placeId: string; formatted: string; city: string | null; lat: number; lng: number }

/** "Near By Me" location search (web AddressAutocomplete allowCities → /api/geo/auto-complete?mode=any). */
export async function searchAddresses(text: string): Promise<AddressSuggestion[]> {
  const res = await webApiResponse<{ places?: { place_id: string; formatted: string; city?: string; coordinates: { lat: number; lng: number } }[] }>(
    `/api/geo/auto-complete?text=${encodeURIComponent(text)}&mode=any`, { auth: false });
  if (!res.ok) return [];
  return (res.data?.places ?? []).map(p => ({ placeId: p.place_id, formatted: p.formatted, city: p.city ?? null, lat: p.coordinates.lat, lng: p.coordinates.lng }));
}

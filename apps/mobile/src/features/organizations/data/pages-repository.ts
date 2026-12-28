import { getSupabaseClient } from '@/infrastructure/auth/supabase-client';
import { WebApiError, webApi, webApiResponse } from '@/features/feed/data/web-api';
import { disguisedMediaError } from '@/features/create/domain/composer';
import type { CategoryOption, CreatePageForm, OrgPage, PageType } from '../domain/pages';

/**
 * Pages (web: app/dashboard/pages, app/pages/create, app/dashboard/directory/*,
 * app/dashboard/pages/invites). Reads go straight to Supabase like the web pages do;
 * creating a page and answering invites go through the web API so the server keeps its
 * checks (permissions, duplicate name + city, slug, page points, SMS).
 */
const db = () => getSupabaseClient();

async function userId() {
  const { data } = await db().auth.getUser();
  if (!data.user) throw new WebApiError(401, 'Please sign in again.');
  return data.user.id;
}

export interface PageAccess {
  userId: string;
  isAdmin: boolean;
  canCreateBusiness: boolean;
  canCreateNonProfit: boolean;
  isTeamMember: boolean;
  role: string | null;
}

/** Role permissions from role_permissions, as the web's hasFeaturePermission / useRole read them. */
export async function fetchPageAccess(): Promise<PageAccess> {
  const me = await userId();
  const [{ data: profile, error }, team] = await Promise.all([
    db().from('profiles').select('role, is_admin').eq('id', me).single(),
    db().from('page_team_members').select('page_id').eq('user_id', me).eq('status', 'active').limit(1),
  ]);
  if (error) throw error;
  let permissions: Record<string, unknown> = {};
  if (profile?.role) {
    const { data } = await db().from('role_permissions').select('permissions').eq('role_type', 'user').eq('role_name', profile.role).maybeSingle();
    permissions = (data?.permissions as Record<string, unknown>) ?? {};
  }
  return {
    userId: me,
    isAdmin: !!profile?.is_admin,
    canCreateBusiness: permissions.canCreateBusinessPage === true,
    canCreateNonProfit: permissions.canCreateNonProfitPage === true,
    isTeamMember: (team.data ?? []).length > 0,
    role: profile?.role ?? null,
  };
}

/** Pages you own or are an active team member of, newest first. */
export async function fetchMyPages(): Promise<OrgPage[]> {
  const me = await userId();
  const { data: teamRows } = await db().from('page_team_members').select('page_id').eq('user_id', me).eq('status', 'active');
  const teamPageIds = Array.from(new Set((teamRows ?? []).map(r => r.page_id as string).filter(Boolean)));
  let query = db().from('pages').select('*').order('created_at', { ascending: false });
  query = teamPageIds.length > 0 ? query.or(`owner_id.eq.${me},id.in.(${teamPageIds.join(',')})`) : query.eq('owner_id', me);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as OrgPage[];
}

export async function fetchCategories(): Promise<{ page: CategoryOption[]; business: CategoryOption[] }> {
  const [page, business] = await Promise.all([
    db().from('platform_settings').select('setting_value').eq('setting_key', 'page_categories').maybeSingle(),
    db().from('platform_settings').select('setting_value').eq('setting_key', 'business_categories').maybeSingle(),
  ]);
  const list = (value: unknown) => (Array.isArray(value) ? (value as CategoryOption[]) : []);
  return { page: list(page.data?.setting_value), business: list(business.data?.setting_value) };
}

// ---- Directory ----
export async function fetchDirectoryPages(type: PageType): Promise<OrgPage[]> {
  const { data, error } = await db().from('pages').select('*').eq('is_active', true).eq('page_type', type).order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as OrgPage[];
}

/** Perks Pass providers (web: active rows in affiliates). */
export async function fetchAffiliatePageIds(): Promise<string[]> {
  const { data } = await db().from('affiliates').select('page_id').eq('status', 'active');
  return (data ?? []).map(r => r.page_id as string).filter(Boolean);
}

export async function fetchFollowedPageIds(): Promise<string[]> {
  const { data, error } = await db().from('page_followers').select('page_id').eq('user_id', await userId());
  if (error) throw error;
  return (data ?? []).map(r => r.page_id as string);
}

/** Follow / unfollow a page, the same table writes as the web directory card. */
export async function setPageFollow(pageId: string, follow: boolean) {
  const me = await userId();
  const { error } = follow
    ? await db().from('page_followers').insert({ page_id: pageId, user_id: me })
    : await db().from('page_followers').delete().eq('page_id', pageId).eq('user_id', me);
  if (error) throw error;
}

// ---- Create Page ----
export type SlugStatus = 'available' | 'taken' | 'error';
export async function checkSlug(slug: string): Promise<SlugStatus> {
  const res = await webApiResponse<{ available?: boolean }>(`/api/pages/check-slug?slug=${encodeURIComponent(slug)}`);
  if (!res.ok) return 'error';
  return res.data?.available ? 'available' : 'taken';
}

export interface PickedImage { uri: string; name: string; mimeType: string; size: number | null }

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];

/** web: lib/storage/upload validateImageFile. */
export function imageFileError(image: PickedImage): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(image.mimeType)) return 'Please upload a valid image file (JPEG, PNG, GIF, or WebP)';
  if (image.size !== null && image.size > 5 * 1024 * 1024) return 'Image must be less than 5MB';
  return null;
}

/** Upload to ykc-media at logos/… or covers/…, like the web's uploadImage. */
export async function uploadPageImage(image: PickedImage, folder: 'logos' | 'covers'): Promise<string> {
  const body = await (await fetch(image.uri)).arrayBuffer();
  if (body.byteLength > 5 * 1024 * 1024) throw new Error('Image must be less than 5MB');
  const disguised = disguisedMediaError(image.name, image.mimeType, new Uint8Array(body, 0, Math.min(32, body.byteLength)));
  if (disguised) throw new Error(disguised);
  const ext = image.mimeType === 'image/png' ? 'png' : image.mimeType === 'image/webp' ? 'webp' : image.mimeType === 'image/gif' ? 'gif' : 'jpg';
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).substring(7)}.${ext}`;
  const bucket = db().storage.from('ykc-media');
  const { error } = await bucket.upload(path, body, { cacheControl: '3600', upsert: false, contentType: image.mimeType });
  if (error) throw new Error(error.message);
  return bucket.getPublicUrl(path).data.publicUrl;
}

export const createPage = (body: CreatePageForm & { logo_url: string; cover_image_url: string }) =>
  webApi<{ page: OrgPage }>('/api/pages', { method: 'POST', body });

// ---- Page invitations ----
export interface PageInvite {
  id: string;
  message: string | null;
  page: { id: string; name: string; slug: string; logo_url: string | null } | null;
  inviter: { id: string; full_name: string | null; nickname: string | null; avatar_url: string | null } | null;
}

export async function fetchPageInvites(): Promise<PageInvite[]> {
  const { data, error } = await db().from('page_follow_invites')
    .select('*, page:pages!page_follow_invites_page_id_fkey ( id, name, slug, logo_url ), inviter:profiles!page_follow_invites_inviter_id_fkey ( id, full_name, nickname, avatar_url )')
    .eq('invitee_id', await userId()).eq('status', 'pending').order('created_at', { ascending: false });
  if (error) return [];
  return (data ?? []) as unknown as PageInvite[];
}

export const respondToPageInvite = (inviteId: string, action: 'accept' | 'decline') =>
  webApi<{ success: boolean }>('/api/pages/follow-invites/respond', { method: 'POST', body: { inviteId, action } });

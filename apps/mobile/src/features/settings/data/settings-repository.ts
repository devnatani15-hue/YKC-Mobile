import { getSupabaseClient } from '@/infrastructure/auth/supabase-client';
import { WebApiError, webApi, webApiResponse } from '@/features/feed/data/web-api';
import type { NotificationPrefs, ProfileVisibility, VisibilitySettings } from '../domain/settings';

/**
 * Settings (web: app/dashboard/settings + components/settings/*). Everything goes through the
 * same web API routes as the website, with the signed-in member's bearer token.
 */
const db = () => getSupabaseClient();

async function currentUser() {
  const { data } = await db().auth.getUser();
  if (!data.user) throw new WebApiError(401, 'Please sign in again.');
  return data.user;
}

export type SettingsProfile = Record<string, unknown> & { id: string };

export interface SettingsData {
  email: string;
  profile: SettingsProfile;
  /** Owns a business or non-profit page: shows Payouts (web: hasPayoutsSection). */
  hasPayouts: boolean;
}

export async function fetchSettings(): Promise<SettingsData> {
  const user = await currentUser();
  const [profile, pages] = await Promise.all([
    db().from('profiles').select('*').eq('id', user.id).single(),
    db().from('pages').select('id').eq('owner_id', user.id).in('page_type', ['business', 'non_profit']),
  ]);
  if (profile.error) throw profile.error;
  return { email: user.email ?? '', profile: profile.data as SettingsProfile, hasPayouts: (pages.data ?? []).length > 0 };
}

// ---- Login information ----
/** Same as the web route: Supabase sends a confirmation link to the new address. */
export async function updateEmail(email: string) {
  const { error } = await db().auth.updateUser({ email });
  if (error) throw error;
}

export const updatePassword = (currentPassword: string, newPassword: string) =>
  webApi('/api/settings/update-password', { method: 'POST', body: { currentPassword, newPassword } });

// ---- Personal information ----
export interface PersonalInfo {
  full_name: string; mobile: string; age_range: string; address: string; location: string; city: string;
  country: string; state: string; postal_code: string; latitude: number | null; longitude: number | null;
}
export const updatePersonalInfo = (updateData: PersonalInfo) =>
  webApi('/api/profile/update', { method: 'POST', body: { updateType: 'profile_info', updateData } });

export interface FullAddress {
  placeId: string; formatted: string; addressLine1: string | null; city: string | null; state: string | null; stateCode: string | null;
  postcode: string | null; country: string | null; lat: number; lng: number;
}
/** Street-address search (web AddressAutocomplete without allowCities). */
export async function searchFullAddresses(text: string): Promise<FullAddress[]> {
  const res = await webApiResponse<{ places?: { place_id: string; formatted: string; address_line1?: string; city?: string; state?: string; state_code?: string; postcode?: string; country?: string; coordinates: { lat: number; lng: number } }[] }>(
    `/api/geo/auto-complete?text=${encodeURIComponent(text)}`, { auth: false });
  if (!res.ok) return [];
  return (res.data?.places ?? []).map(p => ({
    placeId: p.place_id, formatted: p.formatted, addressLine1: p.address_line1 ?? null, city: p.city ?? null, state: p.state ?? null, stateCode: p.state_code ?? null,
    postcode: p.postcode ?? null, country: p.country ?? null, lat: p.coordinates.lat, lng: p.coordinates.lng,
  }));
}

// ---- Notifications, SMS, privacy ----
export const updateNotificationPrefs = (prefs: NotificationPrefs) =>
  webApi('/api/settings/update-granular-notifications', { method: 'POST', body: prefs });

export const updateSmsPreferences = (body: { sms_consent: boolean; sms_onboarding_consent: boolean; sms_reengagement_consent: boolean; mobile: string }) =>
  webApi('/api/settings/update-sms-preferences', { method: 'POST', body });

export const updatePrivacy = (body: { profile_visibility: ProfileVisibility; allow_messages: boolean; show_activity: boolean }) =>
  webApi('/api/settings/update-privacy', { method: 'POST', body });

export const updateVisibility = (settings: VisibilitySettings) =>
  webApi('/api/settings/update-visibility', { method: 'POST', body: settings });

export const updateGroupInvites = (restrict: boolean) =>
  webApi('/api/settings/group-invites', { method: 'POST', body: { restrict_group_invites_to_connections: restrict } });

// ---- Blocked members ----
export interface BlockedMember { id: string; blocked_user: { id: string; full_name: string | null; nickname: string | null; avatar_url: string | null } | null }
export const fetchBlockedMembers = () => webApi<BlockedMember[]>('/api/connections?status=blocked');
export const unblockMember = (connectionId: string) => webApi(`/api/connections/${encodeURIComponent(connectionId)}`, { method: 'DELETE' });

// ---- Export data ----
export interface ExportRequest { id: string; status: string; file_url: string | null; requested_at: string; processed_at: string | null }
export const fetchExportRequests = () => webApi<ExportRequest[]>('/api/settings/export-data');
export const requestExport = () => webApi('/api/settings/export-data', { method: 'POST' });

// ---- Hashtags ----
export interface Hashtag { id: string; name: string; post_count: number; is_following: boolean }
export const fetchFollowedHashtags = () => webApi<Hashtag[]>('/api/hashtags/following');
export const searchHashtags = (q: string) => webApi<Hashtag[]>(`/api/hashtags/search?q=${encodeURIComponent(q)}`);
export const followHashtag = (id: string, follow: boolean) =>
  webApi(`/api/hashtags/${follow ? 'follow' : 'unfollow'}`, { method: 'POST', body: { hashtag_id: id } });

// ---- Professional & Education ----
export interface Education {
  id: string; institute: string; school_type: string | null; place: string | null; city: string | null;
  province_state: string | null; country: string | null; field_of_study: string | null; degree_program: string | null;
  from_year: number; to_year: number | null; currently_attending: boolean;
}
export interface EducationInput {
  institute: string; school_type: string; city: string; province_state: string; country: string;
  field_of_study: string | null; degree_program: string | null; from_year: number; to_year: number; currently_attending: boolean;
}
export async function fetchEducation(): Promise<Education[]> {
  const user = await currentUser();
  return (await webApi<{ education: Education[] }>(`/api/profile/education?profileId=${user.id}`)).education ?? [];
}
export const saveEducation = (input: EducationInput, id?: string) =>
  webApi('/api/profile/education', { method: id ? 'PUT' : 'POST', body: id ? { id, ...input } : input });
export const deleteEducation = (id: string) => webApi(`/api/profile/education?id=${encodeURIComponent(id)}`, { method: 'DELETE' });

export interface School { name: string; city: string | null; province: string | null; label: string }
export async function searchSchools(type: string, q: string): Promise<School[]> {
  const params = new URLSearchParams({ type, limit: '50' });
  if (q.trim()) params.set('q', q.trim());
  const res = await webApiResponse<{ schools?: School[]; error?: string }>(`/api/schools?${params}`, { auth: false });
  if (!res.ok) throw new Error(res.data?.error || 'Could not load schools. Please try again.');
  return res.data?.schools ?? [];
}

export interface Experience {
  id: string; employer: string; place: string | null; position: string | null; work_description: string | null;
  from_year: number; to_year: number | null; currently_working: boolean;
}
export type ExperienceInput = Omit<Experience, 'id' | 'to_year'> & { to_year: number };
export async function fetchExperience(): Promise<Experience[]> {
  const user = await currentUser();
  return (await webApi<{ experience: Experience[] }>(`/api/profile/experience?profileId=${user.id}`)).experience ?? [];
}
export const saveExperience = (input: ExperienceInput, id?: string) =>
  webApi('/api/profile/experience', { method: id ? 'PUT' : 'POST', body: id ? { id, ...input } : input });
export const deleteExperience = (id: string) => webApi(`/api/profile/experience?id=${encodeURIComponent(id)}`, { method: 'DELETE' });

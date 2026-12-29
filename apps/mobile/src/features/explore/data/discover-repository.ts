import { getSupabaseClient } from '@/infrastructure/auth/supabase-client';
import { WebApiError, webApi } from '@/features/feed/data/web-api';
import type { OrgPage } from '@/features/organizations/domain/pages';
import type { DiscoverEvent, Group, Membership, NamedOption, Opportunity, RsvpStatus, Story } from '../domain/discover';

/**
 * Discover data. Lists are read under the member's own RLS like the web pages; anything
 * that writes (RSVP, save, apply, join) goes through the web API so points, capacity
 * checks and notifications match the website.
 */
const db = () => getSupabaseClient();

async function userId() {
  const { data } = await db().auth.getSession();
  if (!data.session) throw new WebApiError(401, 'Please sign in again.');
  return data.session.user.id;
}
const one = <T,>(value: T | T[] | null | undefined): T | null => (Array.isArray(value) ? value[0] ?? null : value ?? null);

// ---- Events ----
const EVENT_FIELDS = `id, title, slug, description, featured_image_url, location, location_type, virtual_link, start_date, end_date,
  event_type, attendee_count, max_attendees, venue_name, venue_city, has_volunteer_opportunity, organizer_id,
  business_event_category, business_rsvp_type, external_registration_url,
  page:pages!events_page_id_fkey(id, name, page_type, slug)`;
const toEvent = (row: unknown) => {
  const event = row as DiscoverEvent & { page: DiscoverEvent['page'] | DiscoverEvent['page'][] };
  return { ...event, page: one(event.page) } as DiscoverEvent;
};

/** Upcoming includes everything from the start of today, so events under way still show. */
export async function fetchEvents(when: 'upcoming' | 'previous', limit = 60): Promise<DiscoverEvent[]> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const base = db().from('events').select(EVENT_FIELDS).eq('status', 'published');
  const query = when === 'upcoming'
    ? base.gte('start_date', today.toISOString()).order('start_date', { ascending: true })
    : base.lt('start_date', today.toISOString()).order('start_date', { ascending: false });
  const { data, error } = await query.limit(limit);
  if (error) throw error;
  return (data ?? []).map(toEvent);
}

/** Most recently added events that haven't passed (web: Member Home, Latest Events). */
export async function fetchNewestEvents(limit: number): Promise<DiscoverEvent[]> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const { data, error } = await db().from('events').select(EVENT_FIELDS).eq('status', 'published')
    .gte('start_date', today.toISOString()).order('created_at', { ascending: false }).limit(limit);
  if (error) throw error;
  return (data ?? []).map(toEvent);
}

export async function fetchEvent(id: string): Promise<DiscoverEvent | null> {
  const { data, error } = await db().from('events').select(EVENT_FIELDS).eq('id', id).maybeSingle();
  if (error) throw error;
  return data ? toEvent(data) : null;
}

export async function fetchMyRsvps(): Promise<Record<string, RsvpStatus>> {
  const { data, error } = await db().from('event_attendees').select('event_id, status').eq('user_id', await userId());
  if (error) throw error;
  return Object.fromEntries((data ?? []).map(row => [row.event_id, row.status as RsvpStatus]));
}

export const setRsvp = (eventId: string, status: RsvpStatus | 'leave') =>
  webApi('/api/events/attend', { method: 'POST', body: { eventId, status } });

export interface VolunteerRole { id: string; role_name: string; role_description: string | null; volunteers_needed: number | null }
export async function fetchEventRoles(eventId: string): Promise<VolunteerRole[]> {
  const { data, error } = await db().from('event_volunteer_roles').select('id, role_name, role_description, volunteers_needed').eq('event_id', eventId);
  if (error) throw error;
  return (data ?? []) as VolunteerRole[];
}

// ---- Volunteer opportunities ----
export interface OpportunityFilters { type: string; commitment: string; locationType: string; cause: string; city: string; sort: string }
export async function fetchOpportunities(filters: Partial<OpportunityFilters> = {}) {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value) as [string, string][]);
  const data = await webApi<{ opportunities?: Opportunity[]; filters?: { causes?: string[]; cities?: string[] } }>(`/api/volunteer-opportunities?${query}`);
  return {
    opportunities: (data.opportunities ?? []).map(o => ({ ...o, page: one(o.page) })),
    causes: data.filters?.causes ?? [],
    cities: data.filters?.cities ?? [],
  };
}

const ACTIVE = ['pending', 'accepted', 'approved', 'waitlisted'];
/** Ids (event ones as `event-<id>`) the member has saved or has a live application for. */
export async function fetchMyVolunteerMarks(): Promise<{ saved: string[]; applied: string[] }> {
  const [saved, applications, events] = await Promise.all([
    webApi<{ saved?: { kind: string; event_id?: string; opportunity_id?: string }[] }>('/api/volunteer-opportunities/saved'),
    webApi<{ applications?: { status: string; opportunity_id: string }[] }>('/api/volunteer-opportunities/me/applications'),
    webApi<{ applications?: { status: string; event: { id: string } | null }[] }>('/api/events/applications/me'),
  ]);
  return {
    saved: (saved.saved ?? []).map(r => (r.kind === 'event_volunteer' ? `event-${r.event_id}` : r.opportunity_id ?? '')),
    applied: [
      ...(applications.applications ?? []).filter(a => ACTIVE.includes(a.status)).map(a => a.opportunity_id),
      ...(events.applications ?? []).filter(a => ACTIVE.includes(a.status) && a.event).map(a => `event-${a.event!.id}`),
    ],
  };
}

export const setOpportunitySaved = (id: string, eventId: string | null, saved: boolean) =>
  webApi(eventId ? `/api/events/${eventId}/save-volunteer-bookmark` : `/api/volunteer-opportunities/${id}/save`, { method: saved ? 'POST' : 'DELETE' });

export interface ApplicationForm { why: string; experience: string; notes: string; skills: string[]; phone: string; roleId: string | null; availability: string }
export const applyToOpportunity = (id: string, form: ApplicationForm) =>
  webApi(`/api/volunteer-opportunities/${id}/applications`, { method: 'POST', body: { why: form.why, experience: form.experience, notes: form.notes, confirmed_skills: form.skills } });
export const applyToEvent = (eventId: string, form: ApplicationForm) =>
  webApi(`/api/events/${eventId}/applications`, {
    method: 'POST',
    body: {
      phone: form.phone, selected_role_id: form.roleId, why_volunteer: form.why, relevant_experience: form.experience,
      availability_preferred_shift: form.availability, questions_comments: form.notes, volunteer_agreement_accepted: true, confirmed_skills: form.skills,
    },
  });

// ---- Community shops ----
/** Active pages with at least one enabled product, newest first. */
export async function fetchShops(): Promise<OrgPage[]> {
  const { data: products, error } = await db().from('printful_products').select('page_id').eq('is_enabled', true);
  if (error) throw error;
  const ids = [...new Set((products ?? []).map(p => p.page_id as string).filter(Boolean))];
  if (!ids.length) return [];
  const { data, error: pagesError } = await db().from('pages').select('*').in('id', ids).eq('is_active', true).order('created_at', { ascending: false });
  if (pagesError) throw pagesError;
  return (data ?? []) as OrgPage[];
}

// ---- Groups and forums ----
type GroupRow = Omit<Group, 'members' | 'category'> & { group_members: { count: number }[]; group_category: { name: string } | { name: string }[] | null };
const GROUP_FIELDS = 'id, name, description, icon_url, cover_image_url, privacy, location_address, group_members(count), group_category:group_categories(id, name, slug)';

/** `forumsOnly` keeps groups that have a discussion forum (web: Forums). */
export async function fetchGroups(forumsOnly = false, limit = 200): Promise<Group[]> {
  let query = db().from('groups').select(GROUP_FIELDS).order('updated_at', { ascending: false }).limit(limit);
  if (forumsOnly) {
    const { data: forums, error } = await db().from('forums').select('group_id');
    if (error) throw error;
    const ids = [...new Set((forums ?? []).map(f => f.group_id as string).filter(Boolean))];
    if (!ids.length) return [];
    query = query.in('id', ids).eq('has_forum', true);
  }
  const { data, error } = await query;
  if (error) throw error;
  return ((data ?? []) as unknown as GroupRow[]).map(({ group_members, group_category, ...group }) => ({
    ...group, members: group_members?.[0]?.count ?? 0, category: one(group_category)?.name ?? null,
  }));
}

export async function fetchMyMemberships(): Promise<Record<string, Membership>> {
  const me = await userId();
  const [members, requests] = await Promise.all([
    db().from('group_members').select('group_id').eq('user_id', me).eq('status', 'member'),
    db().from('group_join_requests').select('group_id').eq('user_id', me).eq('status', 'pending'),
  ]);
  if (members.error) throw members.error;
  return Object.fromEntries([
    ...(requests.data ?? []).map(r => [r.group_id, 'requested'] as const),
    ...(members.data ?? []).map(r => [r.group_id, 'member'] as const),
  ]);
}

export async function joinGroup(groupId: string): Promise<Membership> {
  const data = await webApi<{ joined?: boolean; requested?: boolean }>('/api/groups/join', { method: 'POST', body: { groupId } });
  return data.requested ? 'requested' : 'member';
}
export const leaveGroup = (groupId: string) => webApi(`/api/groups/join?groupId=${groupId}`, { method: 'DELETE' });

// ---- Stories ----
export async function fetchStories(limit = 100): Promise<Story[]> {
  const { data, error } = await db().from('stories')
    .select('id, title, slug, excerpt, content, featured_image_url, category_id, story_category, author_id, published_at, views_count')
    .eq('status', 'published').eq('is_hidden_from_directories', false)
    .order('published_at', { ascending: false }).limit(limit);
  if (error) throw error;
  const ids = [...new Set((data ?? []).map(s => s.author_id as string).filter(Boolean))];
  // profiles RLS hides other members' rows; public_profiles has the public name and photo.
  const { data: people } = ids.length ? await db().from('public_profiles').select('id, full_name, nickname, avatar_url').in('id', ids) : { data: [] };
  const byId = new Map((people ?? []).map(p => [p.id as string, p]));
  return (data ?? []).map(({ author_id, ...story }) => {
    const author = byId.get(author_id);
    return { ...story, author: author ? { name: author.full_name || author.nickname || 'Member', avatar_url: author.avatar_url } : null } as Story;
  });
}

export async function fetchStoryOptions(): Promise<{ topics: NamedOption[]; types: NamedOption[] }> {
  const { data, error } = await db().from('platform_settings').select('setting_key, setting_value').in('setting_key', ['story_categories', 'story_category_types']);
  if (error) throw error;
  const list = (key: string): NamedOption[] => {
    const value = data?.find(row => row.setting_key === key)?.setting_value;
    return Array.isArray(value) ? value.map(v => (typeof v === 'string' ? { id: v, name: v } : { id: String(v.value ?? v.id ?? v.name), name: String(v.name ?? v.label ?? v.id) })) : [];
  };
  return { topics: list('story_categories'), types: list('story_category_types') };
}

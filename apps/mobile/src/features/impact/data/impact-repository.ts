import { getSupabaseClient } from '@/infrastructure/auth/supabase-client';
import { WebApiError, webApi, webApiResponse } from '@/features/feed/data/web-api';

/**
 * My Impact, the same data as the web's Volunteer Hub, Verified Impact Passport,
 * Community Impact (leaderboard) and Monthly Impact. Points and KCI are read from the
 * member's own rows; everything else comes from the web API.
 */
const db = () => getSupabaseClient();

// ---- Summary ----
export interface ImpactScores { points: number; kci: { total_score: number; rank: string | null; kindness_impact: number; community_builder: number; inspirational_leadership: number } | null }
export async function fetchScores(): Promise<ImpactScores> {
  const { data: auth } = await db().auth.getSession();
  const me = auth.session?.user.id;
  if (!me) throw new WebApiError(401, 'Please sign in again.');
  const [profile, kci] = await Promise.all([
    db().from('profiles').select('total_kindness_points').eq('id', me).single(),
    db().from('kci_scores').select('total_score, rank, kindness_impact, community_builder, inspirational_leadership').eq('user_id', me).maybeSingle(),
  ]);
  if (profile.error) throw profile.error;
  return { points: Number(profile.data.total_kindness_points ?? 0), kci: (kci.data as ImpactScores['kci']) ?? null };
}

// ---- Passport ----
interface LineItem {
  id: string;
  page: { id: string; name: string; slug: string; logo_url: string | null; page_category: string | null };
  role: string | null; totalVerifiedHours: number; firstVerifiedAt: string | null; lastVerifiedAt: string | null; verifiedByNonProfit: boolean;
}
interface ManualOrg { organizationName: string; pageCategory: string | null; totalHours: number; roles: { displayRole?: string; hours?: number | null }[]; locationLabel: string | null }
interface CareContribution { id: string; post_title: string; approved_hours: number; approved_at: string | null }
export interface Passport {
  verified: LineItem[]; manual: ManualOrg[]; care: CareContribution[];
  verifiedHours: number; manualHours: number; careHours: number; causes: string[];
}
export async function fetchPassport(): Promise<Passport> {
  const [lines, manual, care] = await Promise.all([
    webApi<{ lineItems?: LineItem[] }>('/api/profile/volunteer-experience-line-items'),
    webApi<{ organizations?: ManualOrg[] }>('/api/profile/manual-volunteer-orgs'),
    webApi<{ contributions?: CareContribution[]; totalApprovedHours?: number }>('/api/profile/community-care-contributions'),
  ]);
  const verified = (lines.lineItems ?? []).filter(item => item.verifiedByNonProfit);
  const organizations = manual.organizations ?? [];
  return {
    verified, manual: organizations, care: care.contributions ?? [],
    verifiedHours: verified.reduce((sum, item) => sum + (item.totalVerifiedHours || 0), 0),
    manualHours: organizations.reduce((sum, org) => sum + (org.totalHours || 0), 0),
    careHours: Number(care.totalApprovedHours ?? 0),
    causes: [...new Set([...verified.map(item => item.page.page_category), ...organizations.map(org => org.pageCategory)].filter(Boolean) as string[])],
  };
}

// ---- Volunteer Hub ----
export interface HourEntry {
  id: string; entry_date: string; hours: number | null; start_time: string | null; end_time: string | null;
  activity_role: string | null; description: string; program_event_tag: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'needs_changes' | string; reviewer_note: string | null;
}
export interface HourGroup { pageId: string; pageName: string; pageSlug: string; engagementId: string; entries: HourEntry[] }
export const fetchHourGroups = async () => (await webApi<{ groups?: HourGroup[] }>('/api/profile/volunteer-hours/entries')).groups ?? [];

export interface HoursToReview { id: string; entryDate: string; hours: number; description: string | null; programEventTag: string | null; org: { id: string; name: string; slug: string; logoUrl: string | null } | null }
export const fetchHoursToReview = async () => (await webApi<{ entries?: HoursToReview[] }>('/api/volunteer-hours/historical/pending')).entries ?? [];
export const reviewHours = (id: string, action: 'accept' | 'reject') =>
  webApi(`/api/volunteer-hours/entries/${id}/member-review`, { method: 'POST', body: { action } });

export interface MyApplication { key: string; id: string; kind: 'opportunity' | 'event'; targetId: string; title: string; org: string | null; date: string | null; status: string; archived: boolean }
export async function fetchMyApplications(): Promise<MyApplication[]> {
  type Page = { name: string } | null;
  const [listings, events] = await Promise.all([
    webApi<{ applications?: { id: string; opportunity_id: string; status: string; created_at?: string; member_archived_at: string | null; opportunity: { title: string; page: Page } | null }[] }>('/api/volunteer-opportunities/me/applications'),
    webApi<{ applications?: { id: string; status: string; created_at?: string; member_archived_at: string | null; event: { id: string; title: string; start_date: string | null; page: Page } | null }[] }>('/api/events/applications/me'),
  ]);
  return [
    ...(listings.applications ?? []).map(a => ({
      key: `o-${a.id}`, id: a.id, kind: 'opportunity' as const, targetId: a.opportunity_id, title: a.opportunity?.title ?? 'Volunteer opportunity', org: a.opportunity?.page?.name ?? null,
      date: null, status: a.status, archived: !!a.member_archived_at, created: a.created_at ?? '',
    })),
    ...(events.applications ?? []).map(a => ({
      key: `e-${a.id}`, id: a.id, kind: 'event' as const, targetId: a.event?.id ?? '', title: a.event?.title ?? 'Event', org: a.event?.page?.name ?? null,
      date: a.event?.start_date ?? null, status: a.status, archived: !!a.member_archived_at, created: a.created_at ?? '',
    })),
  ].sort((a, b) => b.created.localeCompare(a.created));
}
export const canWithdraw = (a: MyApplication) => (a.kind === 'event' ? ['pending', 'approved', 'waitlisted'] : ['pending', 'accepted']).includes(a.status);

export function changeApplication(a: MyApplication, action: 'withdraw' | 'archive' | 'unarchive') {
  if (a.kind === 'opportunity') return webApi(`/api/volunteer-opportunities/${a.targetId}/applications/${a.id}`, { method: 'PATCH', body: { action } });
  return webApi(`/api/events/applications/${a.id}`, action === 'withdraw' ? { method: 'DELETE' } : { method: 'PATCH', body: { action } });
}

export interface SavedItem { id: string; targetId: string; eventId: string | null; title: string; org: string | null; date: string | null; applied: boolean }
export async function fetchSaved(): Promise<SavedItem[]> {
  type Target = { title: string; start_date?: string | null; page: { name: string } | null } | null;
  const { saved = [] } = await webApi<{ saved?: { kind: string; id: string; opportunity_id?: string; event_id?: string; opportunity?: Target; event?: Target; has_applied: boolean }[] }>('/api/volunteer-opportunities/saved');
  return saved.flatMap(row => {
    const target = row.kind === 'event_volunteer' ? row.event : row.opportunity;
    if (!target) return [];
    const eventId = row.kind === 'event_volunteer' ? row.event_id ?? null : null;
    return [{ id: row.id, targetId: eventId ?? row.opportunity_id ?? '', eventId, title: target.title, org: target.page?.name ?? null, date: target.start_date ?? null, applied: row.has_applied }];
  });
}

// ---- Log hours ----
export const ACTIVITY_ROLES = [
  'Event Support', 'Event Setup / Cleanup', 'Fundraising Assistance', 'Community Outreach', 'Administrative Support', 'Mentoring / Tutoring',
  'Food Preparation / Distribution', 'Delivery / Transportation', 'Marketing / Social Media', 'Photography / Media', 'Writing / Content',
  'Technical / IT Support', 'Research', 'General Volunteer Support', 'Other',
];

/** The member's engagement with an organization, started (and the page followed) the first time. */
export async function ensureEngagement(page: { id: string; slug: string }): Promise<string> {
  const existing = await webApi<{ engagement: { id: string } | null }>(`/api/volunteer-hours/engagements?pageId=${page.id}`);
  if (existing.engagement) return existing.engagement.id;
  const res = await webApiResponse<{ engagement?: { id: string }; error?: string }>('/api/volunteer-hours/engagements', { method: 'POST', body: { page_id: page.id } });
  const id = res.data?.engagement?.id;
  if (!id) throw new WebApiError(res.status, res.data?.error || 'Could not start logging hours with this organization.');
  // Following is a courtesy the website also does; logging hours works without it.
  if (res.ok) await webApiResponse(`/api/pages/${page.slug}/follow`, { method: 'POST' }).catch(() => null);
  return id;
}

export const fetchPageEvents = async (slug: string) =>
  (await webApi<{ events?: { id: string; title: string; start_date: string | null }[] }>(`/api/pages/${encodeURIComponent(slug)}/events/options`)).events ?? [];

export interface HoursPayload { entry_date: string; activity_role?: string; description: string; hours?: number; start_time?: string; end_time?: string; program_event_tag?: string; link_url?: string }
export const submitHours = (engagementId: string, body: HoursPayload) =>
  webApi('/api/volunteer-hours/entries', { method: 'POST', body: { engagement_id: engagementId, ...body } });
export const resubmitHours = (entryId: string, body: HoursPayload) =>
  webApi(`/api/volunteer-hours/entries/${entryId}`, { method: 'PATCH', body });

// ---- Community Impact and Monthly Impact ----
export type Period = 'overall' | 'month' | 'week';
export type LeaderCategory = 'kindness_impact' | 'community_builder' | 'inspiration';
export interface Leader { id: string; name: string; nickname: string; avatar_url: string | null; points: number }
interface RawLeader { id?: string; user_id?: string; full_name: string; nickname: string; avatar_url: string | null; total_kindness_points?: number; total_points?: number; monthly_points?: number }
const toLeader = (r: RawLeader): Leader => ({
  id: r.id ?? r.user_id ?? '', name: r.full_name || r.nickname || 'Member', nickname: r.nickname, avatar_url: r.avatar_url,
  points: Number(r.total_kindness_points ?? r.total_points ?? r.monthly_points ?? 0),
});

export async function fetchLeaderboard(period: Period) {
  const data = await webApi<{ top: RawLeader[]; categories: Record<LeaderCategory, RawLeader[]> }>(`/api/leaderboard?period=${period}`);
  return {
    top: data.top.map(toLeader),
    categories: Object.fromEntries(Object.entries(data.categories).map(([key, list]) => [key, list.map(toLeader)])) as Record<LeaderCategory, Leader[]>,
  };
}

export interface RecognitionMonth { monthKey: string; label: string }
export async function fetchMonthlyImpact(month: string | null) {
  const data = await webApi<{ months: RecognitionMonth[]; month: (RecognitionMonth & { monthName: string; daysRemaining: number }) | null; leaders: RawLeader[] }>(`/api/monthly-impact${month ? `?month=${month}` : ''}`);
  return { ...data, leaders: data.leaders.map(toLeader) };
}

export type SponsorPackage = 'gold' | 'silver' | 'bronze';
export type Sponsors = Partial<Record<SponsorPackage, { name: string; slug: string; logo_url: string | null }>>;
/** The business sponsoring each prize that month; the first one found holds the slot. */
export async function fetchSponsors(monthKey: string): Promise<Sponsors> {
  const { data, error } = await db().from('pages').select('name, slug, logo_url, sponsorships').eq('page_type', 'business').eq('is_active', true).not('sponsorships', 'is', null);
  if (error) throw error;
  const result: Sponsors = {};
  for (const page of data ?? []) {
    const entry = (Array.isArray(page.sponsorships) ? page.sponsorships as { sponsorship_month: string; sponsorship_package: SponsorPackage }[] : []).find(x => x.sponsorship_month === monthKey);
    if (entry && !result[entry.sponsorship_package]) result[entry.sponsorship_package] = { name: page.name, slug: page.slug, logo_url: page.logo_url };
  }
  return result;
}

/**
 * Discover, mirroring the web's Events, Volunteer Opportunities, Community Shops,
 * Groups, Forums and Stories listings.
 */
import type { Ionicons } from '@expo/vector-icons';
import { stripHtml } from '@/features/network/domain/members';

type Icon = keyof typeof Ionicons.glyphMap;

export const BROWSE_KINDS = ['events', 'volunteer', 'shops', 'groups', 'forums', 'stories'] as const;
export type BrowseKind = (typeof BROWSE_KINDS)[number];
export const isBrowseKind = (value: unknown): value is BrowseKind => BROWSE_KINDS.includes(value as BrowseKind);

export interface PageRef { id: string; name: string; slug: string; page_type?: string | null; city?: string | null; owner_id?: string | null }

export interface DiscoverEvent {
  id: string;
  title: string;
  slug: string | null;
  description: string | null;
  featured_image_url: string | null;
  location: string | null;
  location_type: string | null;
  virtual_link: string | null;
  start_date: string;
  end_date: string | null;
  event_type: string | null;
  attendee_count: number | null;
  max_attendees: number | null;
  venue_name: string | null;
  venue_city: string | null;
  has_volunteer_opportunity: boolean | null;
  organizer_id: string | null;
  business_event_category: string | null;
  business_rsvp_type: string | null;
  external_registration_url: string | null;
  page: PageRef | null;
}

export type RsvpStatus = 'going' | 'interested';

export interface Opportunity {
  id: string;
  source?: 'event' | string;
  event_id?: string | null;
  event_organizer_id?: string | null;
  title: string;
  description: string | null;
  opportunity_type: string | null;
  activities: string[] | null;
  other_activity: string | null;
  commitment: string | null;
  location_type: string | null;
  address: string | null;
  min_age: number | null;
  additional_info: string | null;
  helpful_skills: string[] | null;
  opportunity_date: string | null;
  page: PageRef | null;
}

export interface Group {
  id: string;
  name: string;
  description: string | null;
  icon_url: string | null;
  cover_image_url: string | null;
  privacy: string | null;
  location_address: string | null;
  members: number;
  category: string | null;
}

export type Membership = 'member' | 'requested' | 'none';

export interface Story {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string | null;
  featured_image_url: string | null;
  category_id: string | null;
  story_category: string | null;
  published_at: string | null;
  views_count: number | null;
  author: { name: string; avatar_url: string | null } | null;
}

export interface NamedOption { id: string; name: string }

/** web: lib/events/eventTypeLabels.ts */
export const EVENT_TYPE_LABELS: Record<string, string> = {
  community_service: 'Community Event', fundraiser: 'Fundraiser Event', workshop: 'Workshop / Training',
  meeting: 'Meeting / Information Session', social: 'Social Gathering', awareness: 'Awareness / Campaign Event',
  volunteer: 'Volunteer Event', other: 'Other',
};
export const titleCase = (value: string) => value.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
export const eventTypeLabel = (type: string | null) => EVENT_TYPE_LABELS[type ?? 'other'] ?? titleCase(type ?? 'other');

export const formatLabel = (type: string | null) =>
  type === 'virtual' ? 'Virtual' : type === 'hybrid' ? 'Hybrid' : 'In person';
export const formatIcon = (type: string | null): Icon => (type === 'virtual' ? 'videocam-outline' : 'location-outline');

export const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
export const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
/** A plain YYYY-MM-DD stays on that day in every time zone. */
export const dayLabel = (day: string) =>
  new Date(`${day.slice(0, 10)}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export function eventWhen(event: Pick<DiscoverEvent, 'start_date' | 'end_date'>): string {
  const start = `${shortDate(event.start_date)}, ${timeOf(event.start_date)}`;
  if (!event.end_date) return start;
  const sameDay = new Date(event.start_date).toDateString() === new Date(event.end_date).toDateString();
  return `${start} – ${sameDay ? timeOf(event.end_date) : `${shortDate(event.end_date)}, ${timeOf(event.end_date)}`}`;
}

export const eventEnded = (event: Pick<DiscoverEvent, 'start_date' | 'end_date'>, now: number) => Date.parse(event.end_date ?? event.start_date) < now;

export type DatePreset = '' | 'today' | 'week' | 'month';
export function inDatePreset(iso: string, preset: DatePreset, now = new Date()): boolean {
  if (!preset) return true;
  const date = new Date(iso);
  if (preset === 'month') return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
  if (preset === 'today') return date.toDateString() === now.toDateString();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7);
  return date >= start && date < end;
}

/** How an event takes sign-ups (web: EventDetailClient). An external type without a link falls back to RSVP. */
export function rsvpMode(event: DiscoverEvent): 'rsvp' | 'external' | 'none' {
  const business = event.page?.page_type === 'business' || !!event.business_event_category;
  const type = (event.business_rsvp_type ?? '').trim().toLowerCase();
  if (!business) return 'rsvp';
  if (type === 'none') return 'none';
  return type === 'external' && /^https?:\/\//i.test(event.external_registration_url ?? '') ? 'external' : 'rsvp';
}

export const COMMITMENTS: { value: string; label: string }[] = [
  { value: '', label: 'Any commitment' }, { value: 'one_time', label: 'One-Time' }, { value: 'flexible', label: 'Flexible / As Needed' },
  { value: 'as_needed', label: 'As Needed' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' },
  { value: 'seasonal', label: 'Seasonal' }, { value: 'project_based', label: 'Project-Based' },
];
export const OPPORTUNITY_TYPES: { value: string; label: string }[] = [
  { value: 'all', label: 'All' }, { value: 'general', label: 'General' }, { value: 'specific', label: 'Specific' }, { value: 'student', label: 'Student' },
];
export const OPPORTUNITY_SORTS: { value: string; label: string }[] = [
  { value: 'newest', label: 'Newest' }, { value: 'closingSoon', label: 'Closing soon' }, { value: 'mostApplications', label: 'Most applications' },
];

export const eventIdOf = (opportunity: Opportunity) =>
  opportunity.source === 'event' || opportunity.id.startsWith('event-') ? opportunity.event_id || opportunity.id.replace(/^event-/, '') : null;

/** Plain words only, for list search. */
export const matches = (query: string, ...fields: (string | null | undefined)[]) => {
  const q = query.trim().toLowerCase();
  return !q || fields.some(field => field && stripHtml(field).toLowerCase().includes(q));
};

/**
 * Member directory and connections, mirroring the web's /dashboard/members,
 * /dashboard/connections, components/members/MemberCard.tsx and /api/members/directory.
 */
import type { Ionicons } from '@expo/vector-icons';

export type ConnectionStatus = 'none' | 'pending_sent' | 'pending_response' | 'connected';
export type PresenceStatus = 'online' | 'idle' | 'offline';

/** One row from GET /api/members/directory. */
export interface DirectoryMember {
  id: string;
  full_name: string | null;
  nickname: string | null;
  avatar_url: string | null;
  cover_image_url: string | null;
  bio: string | null;
  role: string | null;
  location: string | null;
  visibility_settings?: { basic_info?: { city?: string } } | null;
  created_at: string | null;
  updated_at: string | null;
  kci_scores: { total_score: number; rank: string }[];
  connection_count: number;
  follower_count: number;
  isFollowedByCurrentUser: boolean;
  connectionStatus: ConnectionStatus;
  connectionStatusWithCurrentUser: ConnectionStatus;
  distance?: number | null;
}

export type DirectoryView = 'all' | 'connections' | 'following' | 'nearby';
export type DirectorySort = 'recent' | 'newest' | 'oldest' | 'alphabetical';

export interface DirectoryQuery {
  view: DirectoryView;
  role: string;
  sort: DirectorySort;
  limit: number;
  search?: string;
  near?: { lat: number; lng: number; radiusKm: number } | null;
}

type Icon = keyof typeof Ionicons.glyphMap;

/** web: /dashboard/members roleFilters. */
export const MEMBER_ROLE_FILTERS: { value: string; label: string; icon: Icon }[] = [
  { value: 'all', label: 'All Roles', icon: 'people-outline' },
  { value: 'volunteer', label: 'Volunteers', icon: 'heart-outline' },
  { value: 'student', label: 'Students', icon: 'person-outline' },
  { value: 'community_enthusiast', label: 'Enthusiasts', icon: 'people-outline' },
  { value: 'non_profit', label: 'Non-Profits', icon: 'heart-outline' },
  { value: 'business_member', label: 'Businesses', icon: 'people-outline' },
];

/** web: /dashboard/connections roleFilters. */
export const CONNECTION_ROLE_FILTERS: { value: string; label: string; icon: Icon }[] = [
  { value: 'all', label: 'All Types', icon: 'people-outline' },
  { value: 'volunteer', label: 'Volunteers', icon: 'heart-outline' },
  { value: 'student', label: 'Students', icon: 'person-outline' },
  { value: 'community_enthusiast', label: 'Community Enthusiasts', icon: 'people-outline' },
  { value: 'non_profit', label: 'Non-Profits', icon: 'heart-outline' },
  { value: 'business_member', label: 'Businesses', icon: 'people-outline' },
];

export const MEMBER_SORT_OPTIONS: { value: DirectorySort; label: string }[] = [
  { value: 'recent', label: 'Recently Active' },
  { value: 'newest', label: 'Newest Members' },
  { value: 'alphabetical', label: 'Alphabetical' },
];

/** Connections page: "name" is sent to the API as "alphabetical". */
export type ConnectionSort = 'newest' | 'oldest' | 'name';
export const CONNECTION_SORT_OPTIONS: { value: ConnectionSort; label: string }[] = [
  { value: 'newest', label: 'Newest First' },
  { value: 'oldest', label: 'Oldest First' },
  { value: 'name', label: 'Name (A-Z)' },
];
export const connectionSortToApi = (sort: ConnectionSort): DirectorySort => (sort === 'name' ? 'alphabetical' : sort);

/** Members page "Near By Me" radius (km). */
export const MEMBER_RADIUS_OPTIONS: { value: number; label: string }[] = [
  { value: 25, label: '25 km' }, { value: 50, label: '50 km' }, { value: 100, label: '100 km' },
  { value: 200, label: '200 km' }, { value: 500, label: '500 km' }, { value: 1000, label: '1000 km' },
  { value: 5000, label: 'Anywhere (5000+ km)' },
];

/** Connections page proximity distances (km); '' = all distances. */
export const CONNECTION_DISTANCE_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'All distances' }, { value: '10', label: 'Within 10 km' }, { value: '25', label: 'Within 25 km' },
  { value: '50', label: 'Within 50 km' }, { value: '100', label: 'Within 100 km' }, { value: '250', label: 'Within 250 km' },
];

export const CONNECTION_TABS = ['all-members', 'connections', 'requests', 'sent'] as const;
export type ConnectionTab = (typeof CONNECTION_TABS)[number];
export const CONNECTION_TAB_LABELS: Record<ConnectionTab, { label: string; icon: Icon }> = {
  'all-members': { label: 'All Members', icon: 'people-outline' },
  connections: { label: 'My Connections', icon: 'checkmark-circle-outline' },
  requests: { label: 'Requests', icon: 'time-outline' },
  sent: { label: 'Sent', icon: 'person-add-outline' },
};

/** A pending request with the other member's public profile attached. */
export interface ConnectionRequest {
  id: string;
  created_at: string;
  person: { id: string; full_name: string | null; nickname: string | null; avatar_url: string | null; bio: string | null } | null;
}

export const memberName = (m: { full_name?: string | null; nickname?: string | null } | null | undefined) =>
  m?.full_name || m?.nickname || 'Member';

/** "community_enthusiast" → "Community Enthusiast" (web MemberCard). */
export const roleLabel = (role: string) => role.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());

/** web: lib/utils/richText stripHtmlToPlainText. */
export function stripHtml(html: string | null | undefined): string {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h[1-6])>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n').trim();
}

/** Respects the member's City visibility (web MemberCard canSeeLocation). */
export function canSeeLocation(member: DirectoryMember, currentUserId: string, status: ConnectionStatus): boolean {
  if (member.id === currentUserId) return true;
  const visibility = member.visibility_settings?.basic_info?.city ?? 'public';
  if (visibility === 'only_me') return false;
  if (visibility === 'connections') return status === 'connected';
  return true;
}

/** "Online now" for the legacy indicator: profile updated in the last 5 minutes. */
export const isRecentlyOnline = (updatedAt: string | null, now = Date.now()) =>
  !!updatedAt && (now - Date.parse(updatedAt)) / 60000 < 5;

/** Relative time like the web's dt.relative: "3 minutes ago", "2 months ago". */
export function relativeTime(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return '';
  const seconds = Math.round((now - Date.parse(iso)) / 1000);
  const units: [Intl.RelativeTimeFormatUnit, number][] = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) {
      const value = Math.round(seconds / size);
      return `${value} ${unit}${Math.abs(value) === 1 ? '' : 's'} ago`;
    }
  }
  return 'just now';
}

/**
 * Activity Feed domain, ported from the web app (your-kindness-corner):
 * lib/feed/activity-feed-tabs.ts, components/feed/types.ts, lib/feed/dedupe-story-posts.ts,
 * lib/feed/video-links.ts (postHasVideoContent) and components/feed/cards/reactions.ts.
 * Keep keys, labels and rules in step with the web so both apps behave the same.
 */

import type { FeaturedFields } from './featured';

export const ACTIVITY_FEED_TABS = ['community', 'following', 'all'] as const;
export type ActivityFeedTab = (typeof ACTIVITY_FEED_TABS)[number];
export const DEFAULT_ACTIVITY_FEED_TAB: ActivityFeedTab = 'community';
export const ACTIVITY_FEED_PAGE_SIZE = 20;
export const SNOOZE_DAYS = 30;

export const ACTIVITY_FEED_TAB_LABELS: Record<ActivityFeedTab, { label: string; description: string }> = {
  community: {
    label: 'Community',
    description:
      'Posts from across YKC. YKC moderates this feed. Your audience setting controls who can see your post, even if it isn’t featured here.',
  },
  following: {
    label: 'My Network',
    description:
      'Your posts, plus posts from members and Pages you follow and groups you have joined. Unfollow removes them from this tab without ending a connection.',
  },
  all: {
    label: 'All Posts',
    description:
      'Posts shared publicly, with all members, or with you as a connection, including posts left out of Community. Each member’s audience setting still applies: Only Me posts never appear here.',
  },
};

export type ActivityFeedSort = 'new' | 'recent_activity';
export const SORT_OPTIONS: { value: ActivityFeedSort; label: string; description: string }[] = [
  { value: 'new', label: 'New posts', description: 'Most recent posts first' },
  { value: 'recent_activity', label: 'Recent activity', description: 'Posts with recent comments or reactions' },
];

/** One-tap topics above the feed (web: FeedFilters discovery row). */
export const QUICK_TOPICS = [
  { slug: 'community-news', label: 'What’s Happening' },
  { slug: 'things-to-see-and-do', label: 'Things to Do' },
  { slug: 'local-finds', label: 'Local Finds' },
] as const;

export type FeedMediaView = 'feed' | 'videos';
export type ActivityFeedCursor = { rank: number; sort_at: string; id: string };

export interface ActivityFeedQuery {
  tab: ActivityFeedTab;
  topicId: string | null;
  sort: ActivityFeedSort;
  city: string;
}

export interface ActivityFeedBatch {
  items: FeedItem[];
  nextCursor: ActivityFeedCursor | null;
  hasMore: boolean;
}

export interface FeedTopic {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  color: string | null;
}

export interface FeedPerson {
  id: string;
  full_name: string | null;
  nickname: string | null;
  avatar_url: string | null;
}

export interface FeedStoryRef {
  id: string;
  title: string | null;
  slug: string | null;
  excerpt: string | null;
  featured_image_url: string | null;
}

export interface FeedEventRef {
  id: string;
  title: string | null;
  slug: string | null;
  start_date: string | null;
  end_date: string | null;
  location: string | null;
  attendee_count: number | null;
  featured_image_url: string | null;
}

export interface LinkPreview {
  url?: string;
  title?: string;
  description?: string;
  image?: string;
  icon?: string;
  site_name?: string;
  embed_url?: string;
  embed_error?: string;
  provider?: string;
  [key: string]: unknown;
}

export interface PollOption { id: string; text: string; votes: string[] }
export interface PollData {
  question?: string;
  options: PollOption[];
  multiple_choice?: boolean;
  closing_date?: string | null;
  hide_results_until_vote?: boolean;
  follow_up_message?: string | null;
}

export interface FeedSharedPost {
  id: string;
  content: string | null;
  created_at: string | null;
  media_urls: string[] | null;
  quote_text?: string | null;
  quote_author?: string | null;
  quote_source?: string | null;
  check_in_location?: string | null;
  link_preview?: LinkPreview | null;
  poll_data?: PollData | null;
  post_type?: string | null;
  author: FeedPerson;
  story?: FeedStoryRef | null;
  event?: FeedEventRef | null;
}

/** One row of public.get_activity_feed_tab(), same shape as the web FeedItem. */
export interface FeedItem extends FeaturedFields {
  id: string;
  content: string | null;
  visibility: string | null;
  created_at: string;
  media_urls: string[] | null;
  poll_data: PollData | null;
  link_preview: LinkPreview | null;
  post_type: string | null;
  feeling?: string | null;
  is_auto_generated: boolean | null;
  shared_story_id: string | null;
  shared_event_id: string | null;
  shared_post_id: string | null;
  group_id: string | null;
  page_id: string | null;
  target_user_id?: string | null;
  target_approval_status?: 'pending' | 'approved' | 'rejected' | null;
  quote_text: string | null;
  quote_author: string | null;
  quote_source: string | null;
  check_in_location: string | null;
  is_pinned?: boolean | null;
  comments_enabled?: boolean | null;
  author: FeedPerson;
  target_user?: FeedPerson | null;
  story: FeedStoryRef | null;
  event: FeedEventRef | null;
  shared_post: FeedSharedPost | null;
  group: { id: string; name: string | null; slug: string | null } | null;
  page: { id: string; name: string | null; slug: string | null; logo_url: string | null } | null;
  reaction_summary: Record<string, number> | null;
  user_reaction: string | null;
  comment_count: number;
  listing_surface?: string | null;
  help_title?: string | null;
  help_description?: string | null;
  help_category?: string | null;
  help_location?: string | null;
  help_urgency?: string | null;
  help_expires_at?: string | null;
  help_listing_status?: 'active' | 'completed' | null;
  feed_city?: { city: string; region?: string | null; country?: string; placeId?: string; [key: string]: unknown } | null;
  feed_topic_id?: string;
  community_featured?: boolean | null;
  feed_cursor?: ActivityFeedCursor | null;
}

export interface FeedComment {
  id: string;
  post_id: string;
  author_id: string;
  content: string;
  created_at: string;
  parent_comment_id: string | null;
  media_url?: string | null;
  author: FeedPerson | null;
  reactions?: { id: string; user_id: string; reaction_type: string }[];
}

export interface FeedStats {
  kciScore: { total_score: number; rank: string; kindness_impact: number; community_builder: number; inspirational_leadership: number } | null;
  connections: number;
  stories: number;
  events: number;
  isAdmin: boolean;
  fullName: string | null;
  avatarUrl: string | null;
}

export interface PostViewerState { saved: boolean; followsAuthor: boolean; followsPage: boolean }

/** Same order, labels and colours as the web REACTIONS list. */
export const REACTIONS = [
  { type: 'like', emoji: '👍', label: 'Like', color: '#3B82F6' },
  { type: 'love', emoji: '❤️', label: 'Love', color: '#EF4444' },
  { type: 'celebrate', emoji: '🏆', label: 'Celebrate', color: '#F97316' },
  { type: 'support', emoji: '🙌', label: 'Support', color: '#087877' },
  { type: 'inspiring', emoji: '✨', label: 'Inspiring', color: '#F59E0B' },
  { type: 'funny', emoji: '😄', label: 'Funny', color: '#22C55E' },
  { type: 'sad', emoji: '😢', label: 'Sad', color: '#64748B' },
] as const;
export type ReactionType = (typeof REACTIONS)[number]['type'];
export const reactionFor = (type: string | null | undefined) => REACTIONS.find(r => r.type === type);
export const MAX_COMMENT_DEPTH = 5;

export const REPORT_REASONS = [
  { value: 'spam', label: 'Spam or misleading' },
  { value: 'harassment', label: 'Harassment or bullying' },
  { value: 'hate_speech', label: 'Hate speech or symbols' },
  { value: 'misinformation', label: 'False or suspicious information' },
  { value: 'violence', label: 'Violence or threats' },
  { value: 'nsfw', label: 'Inappropriate content' },
  { value: 'other', label: 'Something else' },
] as const;

/** Whether an edited post still belongs under the active topic and city filters (web: onPostEdited). */
export function matchesFilters(item: FeedItem, query: Pick<ActivityFeedQuery, 'topicId' | 'city'>): boolean {
  if (query.topicId && item.feed_topic_id !== query.topicId) return false;
  const prefix = query.city.trim().toLowerCase();
  return !prefix || !!item.feed_city?.city.toLowerCase().startsWith(prefix);
}

export function appendUnique(existing: FeedItem[], incoming: FeedItem[]): FeedItem[] {
  const seen = new Set(existing.map(item => item.id));
  return [...existing, ...incoming.filter(item => !seen.has(item.id))];
}

/** Collapse the global + per-group copies of an auto-generated story post (keeps the global copy). */
export function dedupeStoryFeedItems(items: FeedItem[]): FeedItem[] {
  if (items.length < 2) return items;
  const copies = new Map<string, FeedItem[]>();
  for (const item of items) {
    if (item.is_auto_generated === true && item.shared_story_id) {
      copies.set(item.shared_story_id, [...(copies.get(item.shared_story_id) ?? []), item]);
    }
  }
  const winners = new Map<string, string>();
  for (const [storyId, list] of copies) {
    if (list.length < 2) continue;
    const winner = [...list].sort((a, b) => {
      const ag = a.group_id == null ? 1 : 0, bg = b.group_id == null ? 1 : 0;
      if (ag !== bg) return bg - ag;
      const at = Date.parse(a.created_at) || 0, bt = Date.parse(b.created_at) || 0;
      if (at !== bt) return at - bt;
      return a.id < b.id ? -1 : 1;
    })[0];
    winners.set(storyId, winner.id);
  }
  if (!winners.size) return items;
  return items.filter(item =>
    !(item.is_auto_generated === true && item.shared_story_id && winners.has(item.shared_story_id)) ||
    winners.get(item.shared_story_id!) === item.id);
}

// Same rules as the web lib/feed/video-links.ts.
const EMBED_HOST = /(^|\.)(facebook\.com|fb\.watch|fb\.com|instagram\.com|youtu\.be|tiktok\.com|vimeo\.com)$|youtube/i;
export const isImageUrl = (url: string) => /\.(jpe?g|png|gif|webp|avif|bmp|svg)(\?|$)/i.test(url);
/** The cover saved beside a reel, by name (web: lib/create-video/poster.ts). Other videos have none. */
export const videoCoverUrl = (url: string) => (/\.cv\.mp4(\?|$)/i.test(url) ? url.replace(/\.cv\.mp4(\?.*)?$/i, '.cv.jpg') : null);
/** Width ÷ height of a reel, from its name `<name>.r9x16.cv.mp4` (web: studioVideoRatio). Null for other videos. */
export function reelRatio(url: string): number | null {
  const m = /\.r(\d{1,2})x(\d{1,2})\.cv\.mp4(?:[?#]|$)/i.exec(url);
  const ratio = m ? Number(m[1]) / Number(m[2]) : 0;
  return Number.isFinite(ratio) && ratio > 0 ? Math.min(16 / 9, Math.max(9 / 16, ratio)) : null;
}
/** Uploaded file video. Image extensions always win; embeddable platform links are not files. */
export function isVideoUrl(url: string): boolean {
  if (!url || isImageUrl(url)) return false;
  if (/\.(mp4|webm|ogg|mov|m4v)(\?|$)/i.test(url)) return true;
  const host = url.match(/^https?:\/\/([^/?#]+)/i)?.[1]?.replace(/^www\./, '').toLowerCase();
  if (!host || EMBED_HOST.test(host)) return false;
  return /\/videos?\//i.test(url) || /[?&](?:type|content[_-]?type)=video\b/i.test(url);
}
const embedUrlOf = (preview: LinkPreview) => (preview.embed_url || (preview.embedUrl as string | undefined) || null);
export function videoTypeOf(preview: LinkPreview | null | undefined): string | null {
  if (!preview) return null;
  if (preview.video_type) return String(preview.video_type);
  if (preview.type === 'video' && preview.url) {
    const url = preview.url;
    if (/(youtube\.com\/(watch|embed|shorts)|youtu\.be\/)/i.test(url)) return 'youtube';
    if (/vimeo\.com\/(?:.*\/)?\d+/i.test(url)) return 'vimeo';
    if (/tiktok\.com\/.*\/video\/\d+/i.test(url)) return 'tiktok';
    if (/instagram\.com\/(p|reel|tv)\//i.test(url)) return 'instagram';
    if (/(facebook\.com|fb\.watch)/i.test(url)) return 'facebook';
  }
  return null;
}
export function isEmbeddableVideoPreview(preview: LinkPreview | null | undefined) {
  return Boolean(preview && videoTypeOf(preview) && embedUrlOf(preview) && !preview.embed_error);
}
export const embedUrlFor = (preview: LinkPreview | null | undefined) => (preview ? embedUrlOf(preview) : null);
export function postHasVideoContent(item: Pick<FeedItem, 'media_urls' | 'link_preview'> & { shared_post?: FeedSharedPost | null }): boolean {
  if ((item.media_urls ?? []).some(isVideoUrl)) return true;
  if (isEmbeddableVideoPreview(item.link_preview)) return true;
  if (item.shared_post) return postHasVideoContent({ ...item.shared_post, shared_post: null, link_preview: item.shared_post.link_preview ?? null });
  return false;
}

export const displayName = (person: FeedPerson | null | undefined) =>
  person?.full_name || person?.nickname || 'Member';

export function timeAgo(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return '';
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: days > 300 ? 'numeric' : undefined });
}

export function totalReactions(summary: Record<string, number> | null | undefined) {
  return Object.values(summary ?? {}).reduce((sum, n) => sum + (Number(n) || 0), 0);
}

/** Optimistic reaction toggle: same rules as the web route (one reaction per member, tap again removes). */
export function applyReaction(item: Pick<FeedItem, 'reaction_summary' | 'user_reaction'>, type: string) {
  const summary = { ...(item.reaction_summary ?? {}) };
  const dec = (key: string) => { summary[key] = Math.max(0, (summary[key] ?? 0) - 1); if (!summary[key]) delete summary[key]; };
  if (item.user_reaction === type) { dec(type); return { reaction_summary: summary, user_reaction: null }; }
  if (item.user_reaction) dec(item.user_reaction);
  summary[type] = (summary[type] ?? 0) + 1;
  return { reaction_summary: summary, user_reaction: type };
}

export function canDismissAsMember(item: FeedItem, userId: string) {
  return item.author.id !== userId;
}

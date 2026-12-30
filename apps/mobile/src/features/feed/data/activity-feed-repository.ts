import { getSupabaseClient } from '@/infrastructure/auth/supabase-client';
import {
  ACTIVITY_FEED_PAGE_SIZE,
  dedupeStoryFeedItems,
  type ActivityFeedBatch,
  type ActivityFeedCursor,
  type ActivityFeedQuery,
  type FeedComment,
  type FeedItem,
  type FeedPerson,
  type FeedStats,
  type FeedTopic,
  type PollOption,
  type PostViewerState,
} from '../domain/activity-feed';
import type { FeaturedFields } from '../domain/featured';
import { webApi } from './web-api';

/**
 * Activity Feed data, mirroring the web app. Reads that the website does in the browser
 * (feed RPC, topics, saved/hidden/snoozed rows under RLS) go straight to Supabase; actions the
 * website sends through its API routes (reactions, comments, polls, share, report, pin, delete,
 * unfollow) go through the same routes with a bearer token, so points and notifications match.
 */
const supabase = () => getSupabaseClient();

async function currentUserId() {
  const { data } = await supabase().auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error('Please sign in again.');
  return id;
}

/** Web lib/feed/enrich-event-images.ts: fill event images the RPC left out. */
async function enrichEventImages(items: FeedItem[]): Promise<FeedItem[]> {
  const missing = new Set<string>();
  for (const item of items) {
    if (item.event?.id && !item.event.featured_image_url) missing.add(item.event.id);
    const shared = item.shared_post?.event;
    if (shared?.id && !shared.featured_image_url) missing.add(shared.id);
  }
  if (!missing.size) return items;
  const { data, error } = await supabase().from('events').select('id, featured_image_url').in('id', [...missing]);
  if (error || !data?.length) return items;
  const urls = new Map(data.filter(row => row.featured_image_url).map(row => [row.id as string, row.featured_image_url as string]));
  return items.map(item => {
    let next = item;
    if (item.event?.id && !item.event.featured_image_url && urls.has(item.event.id)) {
      next = { ...next, event: { ...item.event, featured_image_url: urls.get(item.event.id)! } };
    }
    const shared = next.shared_post?.event;
    if (next.shared_post && shared?.id && !shared.featured_image_url && urls.has(shared.id)) {
      next = { ...next, shared_post: { ...next.shared_post, event: { ...shared, featured_image_url: urls.get(shared.id)! } } };
    }
    return next;
  });
}

export async function fetchActivityFeedPage(query: ActivityFeedQuery, cursor: ActivityFeedCursor | null = null): Promise<ActivityFeedBatch> {
  const { data, error } = await supabase().rpc('get_activity_feed_tab', {
    p_tab: query.tab,
    p_limit: ACTIVITY_FEED_PAGE_SIZE,
    p_cursor_rank: cursor?.rank ?? null,
    p_cursor_sort_at: cursor?.sort_at ?? null,
    p_cursor_id: cursor?.id ?? null,
    p_topic_id: query.topicId,
    p_city: query.city.trim() || null,
    p_sort: query.sort,
  });
  if (error) throw error;
  const raw = Array.isArray(data) ? (data as FeedItem[]) : [];
  const last = raw[raw.length - 1];
  return {
    items: dedupeStoryFeedItems(await enrichEventImages(raw)),
    nextCursor: last?.feed_cursor ?? null,
    hasMore: raw.length >= ACTIVITY_FEED_PAGE_SIZE && !!last?.feed_cursor,
  };
}

/** One post with its reactions, poll and link preview, or null when this member can't see it (web: /dashboard/post/[id]). */
export async function fetchPost(postId: string): Promise<FeedItem | null> {
  const { data, error } = await supabase().rpc('get_post_detail', { p_post_id: postId, p_user_id: await currentUserId() });
  if (error) throw error;
  return data ? (await enrichEventImages([data as FeedItem]))[0] : null;
}

/** Same query as GET /api/topics?context=filter&surface=activity. */
export async function fetchFeedTopics(): Promise<FeedTopic[]> {
  const { data, error } = await supabase()
    .from('feed_topics')
    .select('id, name, slug, icon, color')
    .eq('activity_enabled', true)
    .eq('is_active', true)
    .order('display_order', { ascending: true });
  if (error) throw error;
  const order = ['general-update', 'things-to-see-and-do', 'local-finds', 'kindness', 'community-news', 'questions-and-recommendations', 'ykc-announcements'];
  return [...(data ?? [])].sort((a, b) => order.indexOf(a.slug) - order.indexOf(b.slug)) as FeedTopic[];
}

/** Activity Feed page header: KCI score and the three impact counts. */
export async function fetchFeedStats(): Promise<FeedStats> {
  const userId = await currentUserId();
  const db = supabase();
  const [profile, connections, stories, events] = await Promise.all([
    db.from('profiles').select('is_admin, full_name, avatar_url, kci_scores ( total_score, rank, kindness_impact, community_builder, inspirational_leadership )').eq('id', userId).single(),
    db.from('connections').select('*', { count: 'exact', head: true }).eq('requester_id', userId).eq('status', 'accepted'),
    db.from('stories').select('*', { count: 'exact', head: true }).eq('author_id', userId),
    db.from('event_attendees').select('*', { count: 'exact', head: true }).eq('user_id', userId),
  ]);
  const row = profile.data as { is_admin?: boolean; full_name?: string | null; avatar_url?: string | null; kci_scores?: FeedStats['kciScore'][] } | null;
  return {
    kciScore: row?.kci_scores?.[0] ?? null,
    connections: connections.count ?? 0,
    stories: stories.count ?? 0,
    events: events.count ?? 0,
    isAdmin: row?.is_admin === true,
    fullName: row?.full_name ?? null,
    avatarUrl: row?.avatar_url ?? null,
  };
}

// ---- Member feed controls (web lib/feed/member-feed-controls.ts) ----

const ignoreDuplicate = (error: { code?: string } | null) => {
  if (error && error.code !== '23505') throw error;
};

export async function fetchPostViewerState(postId: string, authorId: string, pageId?: string | null): Promise<PostViewerState> {
  const userId = await currentUserId();
  const db = supabase();
  const [saved, follows, pageFollow] = await Promise.all([
    db.from('member_saved_posts').select('post_id', { head: true, count: 'exact' }).eq('user_id', userId).eq('post_id', postId),
    authorId === userId ? Promise.resolve({ count: 0, error: null }) : db.from('follows').select('id', { head: true, count: 'exact' }).eq('follower_id', userId).eq('following_id', authorId),
    !pageId ? Promise.resolve({ count: 0, error: null }) : db.from('page_followers').select('id', { head: true, count: 'exact' }).eq('user_id', userId).eq('page_id', pageId),
  ]);
  for (const result of [saved, follows, pageFollow]) if (result.error) throw result.error;
  return { saved: (saved.count ?? 0) > 0, followsAuthor: (follows.count ?? 0) > 0, followsPage: (pageFollow.count ?? 0) > 0 };
}

export async function savePost(postId: string) {
  const { error } = await supabase().from('member_saved_posts').insert({ user_id: await currentUserId(), post_id: postId });
  ignoreDuplicate(error);
}
export async function unsavePost(postId: string) {
  const { error } = await supabase().from('member_saved_posts').delete().eq('user_id', await currentUserId()).eq('post_id', postId);
  if (error) throw error;
}
export async function hidePost(postId: string) {
  const { error } = await supabase().from('member_hidden_posts').insert({ user_id: await currentUserId(), post_id: postId });
  ignoreDuplicate(error);
}
export async function unhidePost(postId: string) {
  const { error } = await supabase().from('member_hidden_posts').delete().eq('user_id', await currentUserId()).eq('post_id', postId);
  if (error) throw error;
}
export async function snoozeMember(memberId: string) {
  const { error } = await supabase().rpc('snooze_feed_member', { p_member: memberId });
  if (error) throw error;
}
export async function unsnoozeMember(memberId: string) {
  const { error } = await supabase().from('member_feed_snoozes').delete().eq('user_id', await currentUserId()).eq('snoozed_user_id', memberId);
  if (error) throw error;
}
export const unfollowMember = (memberId: string) =>
  webApi('/api/connections/follow', { method: 'POST', body: { profileId: memberId, action: 'unfollow' } });
export const unfollowPage = (pageSlug: string) =>
  webApi(`/api/pages/${encodeURIComponent(pageSlug)}/follow`, { method: 'POST' });

// ---- Post actions (same API routes as the website) ----

export const reactToPost = (postId: string, reactionType: string) =>
  webApi<{ reactions: { user_id: string; reaction_type: string }[] }>(`/api/posts/${postId}/react`, { method: 'POST', body: { reaction_type: reactionType } });

export interface Reactor { id: string; user_id: string; reaction_type: string; person: FeedPerson | null }

/** Everyone who reacted to a post. */
export async function fetchReactors(postId: string): Promise<Reactor[]> {
  const { data, error } = await supabase()
    .from('post_reactions')
    .select('id, user_id, reaction_type, person:profiles!post_reactions_user_id_fkey ( id, full_name, nickname, avatar_url )')
    .eq('post_id', postId);
  if (error) throw error;
  return (data ?? []) as unknown as Reactor[];
}

export const fetchComments = (postId: string) =>
  webApi<{ comments: FeedComment[]; canModerate: boolean }>(`/api/posts/${postId}/comments`);

export const addComment = (postId: string, content: string, parentCommentId: string | null = null, mediaUrl: string | null = null) =>
  webApi<{ comment: FeedComment }>(`/api/posts/${postId}/comments`, { method: 'POST', body: { content, parent_comment_id: parentCommentId, media_url: mediaUrl } });

/** `mediaUrl`: a new photo, '' to remove it, or undefined to keep it. */
export const editComment = (postId: string, commentId: string, content: string, mediaUrl?: string) =>
  webApi<{ comment: FeedComment }>(`/api/posts/${postId}/comments`, { method: 'PATCH', body: { commentId, content, media_url: mediaUrl } });

export const deleteComment = (postId: string, commentId: string) =>
  webApi(`/api/posts/${postId}/comments?commentId=${encodeURIComponent(commentId)}`, { method: 'DELETE' });

export const reactToComment = (commentId: string, reactionType: string) =>
  webApi<{ reactions: { id: string; user_id: string; reaction_type: string }[] }>(`/api/comments/${commentId}/react`, { method: 'POST', body: { reaction_type: reactionType } });

export const votePoll = (postId: string, optionId: string) =>
  webApi<{ options: PollOption[] }>(`/api/posts/${postId}/poll/vote`, { method: 'POST', body: { option_id: optionId } });

export const checkShareStatus = (postId: string) => webApi<{ isFlagged: boolean }>(`/api/posts/${postId}/share`);
export const repostToFeed = (postId: string) => webApi(`/api/posts/${postId}/share`, { method: 'POST' });

export const togglePin = (postId: string) => webApi<{ is_pinned: boolean }>(`/api/posts/${postId}/pin`, { method: 'POST' });

export function deletePost(item: Pick<FeedItem, 'id' | 'group_id' | 'group' | 'page_id' | 'page'>) {
  const path = item.group_id || item.group ? `/api/groups/posts/${item.id}` : item.page_id || item.page ? `/api/pages/posts/${item.id}` : `/api/posts/${item.id}`;
  return webApi(path, { method: 'DELETE' });
}

export function reportPost(item: FeedItem, target: 'post' | 'member', reason: string, description: string) {
  const postType = item.group_id || item.group ? 'group_post' : item.page_id || item.page ? 'page_post' : 'post';
  const subject = target === 'member' ? { content_type: 'profile', content_id: item.author.id } : { content_type: postType, content_id: item.id };
  return webApi('/api/reports', { method: 'POST', body: { ...subject, author_id: item.author.id, reason, description: description.trim() || null } });
}

export type PostEdits = Partial<Pick<FeedItem, 'content' | 'visibility' | 'media_urls' | 'link_preview' | 'quote_text' | 'quote_author' | 'quote_source' | 'check_in_location'>> & {
  type?: 'quote' | 'check_in';
  check_in_coordinates?: { lat: number; lng: number } | null;
  check_in_place_id?: string;
  topic_id?: string;
  /** Google place id, or null to clear the city. Leave out to keep it. */
  feed_place_id?: string | null;
};

/** Same endpoints as the web PostEditForm. */
export function editPost(item: Pick<FeedItem, 'id' | 'group_id' | 'group' | 'page_id' | 'page'>, body: PostEdits) {
  const path = item.group_id || item.group ? `/api/groups/posts/${item.id}/edit` : item.page_id || item.page ? `/api/pages/posts/${item.id}` : `/api/posts/${item.id}/edit`;
  return webApi<{ post?: Partial<FeedItem> }>(path, { method: 'PATCH', body });
}

export const setCommentsEnabled = (postId: string, commentsEnabled: boolean) =>
  webApi(`/api/posts/${postId}`, { method: 'PATCH', body: { commentsEnabled } });

/**
 * Featured details for the Page posts in a batch (web: enrichFeedFeaturedFields). Optional extras:
 * failures return nothing, so the feed never waits on or breaks because of them.
 */
export async function fetchFeaturedFields(items: FeedItem[]): Promise<Record<string, FeaturedFields>> {
  const ids = items.filter(item => item.page_id || item.page).map(item => item.id);
  if (!ids.length) return {};
  try {
    const { fields } = await webApi<{ fields?: Record<string, FeaturedFields> }>(`/api/feed/featured-fields?ids=${encodeURIComponent(ids.join(','))}`);
    return fields ?? {};
  } catch {
    return {};
  }
}

/** Website path for an @mention, looked up only when it is tapped: member, then Page, then group. */
export async function findMentionPath(mention: string): Promise<string | null> {
  const name = mention.replace(/^@/, '').replace(/[.,;:!?]+$/, '');
  // "@maya Thanks" may capture the next word, so try the longer name first, then the first word.
  for (const key of new Set([name, name.split(/\s/)[0]])) {
    const db = supabase();
    const [member, pageBySlug, pageByName, groupBySlug, groupByName] = await Promise.all([
      db.from('public_profiles').select('nickname').eq('nickname', key).limit(1),
      db.from('pages').select('slug').eq('is_active', true).eq('slug', key).limit(1),
      db.from('pages').select('slug').eq('is_active', true).eq('name', key).limit(1),
      db.from('groups').select('slug').eq('slug', key).limit(1),
      db.from('groups').select('slug').eq('name', key).limit(1),
    ]);
    if (member.data?.[0]) return `/dashboard/profile/${encodeURIComponent(member.data[0].nickname)}`;
    const page = pageBySlug.data?.[0] ?? pageByName.data?.[0];
    if (page) return `/pages/${page.slug}`;
    const group = groupBySlug.data?.[0] ?? groupByName.data?.[0];
    if (group) return `/dashboard/groups/${group.slug}`;
  }
  return null;
}

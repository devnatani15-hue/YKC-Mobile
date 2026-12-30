import { getSupabaseClient } from '@/infrastructure/auth/supabase-client';
import { displayName, type FeedItem } from '@/features/feed/domain/activity-feed';
import { fetchDirectory } from '@/features/network/data/network-repository';
import { stripHtml, type DirectoryMember } from '@/features/network/domain/members';

/**
 * Member Home (web: lib/member-home). Everything is read under the member's own RLS with
 * the same SQL functions, rules and limits as the website's /dashboard.
 */
const db = () => getSupabaseClient();

async function userId() {
  const { data } = await db().auth.getSession();
  if (!data.session) throw new Error('Please sign in again.');
  return data.session.user.id;
}

// ---- Posts and discussions ----
export type LatestFeed = 'all' | 'community' | 'groups';
export type HomePost = FeedItem & { page: (FeedItem['page'] & { page_type?: string | null }) | null; member_home_relations?: string[] | null };
export interface Cursor { at: string; id: string }
export interface Batch<T> { items: T[]; next: Cursor | null }

/** One extra row is asked for, to learn whether another page exists. */
function toBatch<T extends { id: string }>(data: unknown, limit: number, at: (row: T) => string): Batch<T> {
  const all = Array.isArray(data) ? (data as T[]) : [];
  const items = all.slice(0, limit);
  const last = items[items.length - 1];
  return { items, next: all.length > limit && last ? { at: at(last), id: last.id } : null };
}

export async function fetchLatestPosts(feed: LatestFeed, limit: number, cursor: Cursor | null = null): Promise<Batch<HomePost>> {
  const page = { p_limit: limit + 1, p_cursor_created_at: cursor?.at ?? null, p_cursor_id: cursor?.id ?? null };
  const { data, error } = feed === 'groups'
    ? await db().rpc('get_member_home_group_posts', page)
    : await db().rpc('get_member_home_latest_posts', { p_scope: feed, ...page });
  if (error) throw error;
  return toBatch<HomePost>(data, limit, row => row.created_at);
}

export interface Discussion { id: string; title: string | null; slug: string; activity_at: string; reply_count: number | null; forum_title: string | null; group: { id: string; name: string | null } | null }
export async function fetchDiscussions(limit: number, cursor: Cursor | null = null): Promise<Batch<Discussion>> {
  const { data, error } = await db().rpc('get_member_home_discussions', { p_limit: limit + 1, p_cursor_activity_at: cursor?.at ?? null, p_cursor_id: cursor?.id ?? null });
  if (error) throw error;
  return toBatch<Discussion>(data, limit, row => row.activity_at);
}
export const discussionPath = (d: Discussion) =>
  (d.group ? `/dashboard/groups/${d.group.id}/discussions/${encodeURIComponent(d.slug)}` : '/dashboard/forums');

const plain = (html: string | null | undefined) => stripHtml(html).replace(/\s+/g, ' ').trim();
/** The first text a post has; a generic label when the shared item is hidden from this member. */
export function postTitle(post: FeedItem): string {
  const text = [post.help_title, post.story?.title, post.event?.title, post.quote_text, post.content, post.shared_post?.content].map(plain).find(Boolean);
  if (text) return text;
  if (post.shared_post_id) return 'Shared a post';
  if (post.shared_story_id) return 'Shared a Story';
  if (post.shared_event_id) return 'Shared an event';
  return 'Shared an update';
}

export function postAuthor(post: HomePost): { name: string; avatar: string | null; relation: string | null } {
  const page = post.page_id && post.page?.name ? post.page : null;
  const relations = post.member_home_relations ?? [];
  const kind = page?.page_type === 'non_profit' ? 'Nonprofit' : page?.page_type === 'business' ? 'Business' : null;
  const relation = relations.includes('connection') ? 'Connection' : relations.includes('following') ? 'Following' : null;
  return {
    name: page?.name ?? displayName(post.author),
    avatar: page ? page.logo_url : post.author.avatar_url,
    relation: [relation, kind].filter(Boolean).join(' · ') || null,
  };
}

// ---- YKC Community Groups ----
/** The two groups every member joins at sign-up (web: lib/member-home/config DEFAULT_OFFICIAL_GROUP_IDS). */
export const OFFICIAL_GROUPS = [
  { id: 'df11f390-9514-4b2e-96f5-feb55e8235c5', title: 'Community Support & Suggestions' },
  { id: 'acaf0180-e39e-4858-8d51-d9574e551205', title: 'Community Highlights & Updates' },
] as const;
const OFFICIAL_POSTS = 3;
const OFFICIAL_WINDOW = 20;
const OFFICIAL_MAX_PAGES = 5;

/** Newest posts by the group's creator, or null when this member can't see the group. */
export async function fetchOfficialPosts(groupId: string): Promise<HomePost[] | null> {
  const me = await userId();
  const { data: group, error } = await db().from('groups').select('id, creator_id').eq('id', groupId).maybeSingle();
  if (error) throw error;
  if (!group) return null;
  const posts = new Map<string, HomePost>();
  let cursor: string | null = null;
  let limit = OFFICIAL_WINDOW;
  for (let n = 0; n < OFFICIAL_MAX_PAGES && group.creator_id; n += 1) {
    const { data, error: feedError }: { data: unknown; error: Error | null } = await db().rpc('get_personalized_feed', {
      p_user_id: me, p_limit: limit, p_cursor: cursor, p_topic_id: null, p_group_id: groupId, p_page_id: null, p_sort: 'new', p_feed_surface: 'main',
    });
    if (feedError) throw feedError;
    const rows = Array.isArray(data) ? (data as HomePost[]) : [];
    for (const row of rows) {
      // This function doesn't check that shared items are visible to the member, so they are left out.
      if (row.group_id === groupId && row.author?.id === group.creator_id && row.posted_as !== 'page' && !row.is_auto_generated) posts.set(row.id, { ...row, story: null, event: null, shared_post: null });
    }
    if (rows.length < limit) break;
    const last: HomePost = rows[rows.length - 1];
    // Pinned posts come first whatever their age, so only an unpinned row shows how far we've read.
    if (last.is_pinned) { limit += OFFICIAL_WINDOW; continue; }
    if ([...posts.values()].filter(p => p.created_at >= last.created_at).length >= OFFICIAL_POSTS || (cursor && last.created_at >= cursor)) break;
    cursor = last.created_at;
    limit = OFFICIAL_WINDOW;
  }
  return [...posts.values()].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, OFFICIAL_POSTS);
}

// ---- Your network ----
export interface ActivePerson { id: string; full_name: string | null; nickname: string | null; avatar_url: string | null; status: 'online' | 'idle' }
/** Accepted connections who are Online (first) or Idle. */
export async function fetchActiveConnections(limit = 5): Promise<{ online: number; people: ActivePerson[] }> {
  const { data, error } = await db().rpc('get_my_connections_active', { p_limit: limit });
  if (error) throw error;
  const result = (data ?? {}) as { online_count?: number; people?: ActivePerson[] };
  return { online: result.online_count ?? 0, people: result.people ?? [] };
}

/** Newest members who aren't connected yet; people waiting on an answer have their own card. */
export async function fetchNewMembers(limit = 3): Promise<DirectoryMember[]> {
  const me = await userId();
  const members = await fetchDirectory({ view: 'all', role: 'all', sort: 'newest', limit: 30 });
  return members.filter(m => m.id !== me && ['none', 'pending_sent'].includes(m.connectionStatus)).slice(0, limit);
}

export type PageFilter = 'all' | 'non_profit' | 'business';
export interface NewPage { id: string; slug: string; name: string; page_type: string; city: string | null; state: string | null; logo_url: string | null; following: boolean }
const ids = (rows: { id?: string; page_id?: string; group_id?: string }[] | null) => (rows ?? []).map(r => r.id ?? r.page_id ?? r.group_id ?? '').filter(Boolean);

/** Newest active Pages the member doesn't own or help run. */
export async function fetchNewPages(filter: PageFilter, limit = 3): Promise<NewPage[]> {
  const me = await userId();
  const managed = await Promise.all([
    db().from('pages').select('id').eq('owner_id', me),
    db().from('page_admins').select('page_id').eq('user_id', me),
    db().from('page_team_members').select('page_id').eq('user_id', me).eq('status', 'active'),
  ]);
  const failed = managed.find(r => r.error);
  if (failed?.error) throw failed.error;
  const exclude = [...new Set(managed.flatMap(r => ids(r.data)))];
  let query = db().from('pages').select('id, slug, name, page_type, city, state, logo_url').eq('is_active', true).in('page_type', filter === 'all' ? ['non_profit', 'business'] : [filter]);
  if (exclude.length) query = query.not('id', 'in', `(${exclude.join(',')})`);
  const { data, error } = await query.order('created_at', { ascending: false }).limit(limit);
  if (error) throw error;
  if (!data?.length) return [];
  const { data: follows } = await db().from('page_followers').select('page_id').eq('user_id', me).in('page_id', data.map(p => p.id));
  const followed = new Set(ids(follows));
  return data.map(p => ({ ...p, following: followed.has(p.id) }));
}

export interface NewGroup { id: string; name: string; icon_url: string | null; detail: string }
/** Newest public or private groups the member didn't create and doesn't administer. */
export async function fetchNewGroups(limit = 3): Promise<NewGroup[]> {
  const me = await userId();
  const [created, administered] = await Promise.all([
    db().from('groups').select('id').eq('creator_id', me),
    db().from('group_members').select('group_id').eq('user_id', me).eq('status', 'member').eq('role', 'admin'),
  ]);
  if (created.error ?? administered.error) throw created.error ?? administered.error;
  const exclude = [...new Set([...ids(created.data), ...ids(administered.data)])];
  let query = db().from('groups').select('id, name, icon_url, privacy, group_category:group_categories(name)').in('privacy', ['public', 'private']);
  if (exclude.length) query = query.not('id', 'in', `(${exclude.join(',')})`);
  const { data, error } = await query.order('created_at', { ascending: false }).limit(limit);
  if (error) throw error;
  return (data ?? []).map(row => {
    const category = (Array.isArray(row.group_category) ? row.group_category[0] : row.group_category) as { name: string | null } | null;
    return { id: row.id, name: row.name, icon_url: row.icon_url, detail: category?.name || (row.privacy === 'private' ? 'Private group' : 'Public group') };
  });
}

// ---- Community Matters ----
export interface Article { id: string; title: string; slug: string; image: string | null; excerpt: string; author: string; published_at: string | null }
export async function fetchArticles(limit = 3): Promise<Article[]> {
  const { data, error } = await db().from('blogs').select('id, title, slug, cover_image_url, media, published_at, excerpt, author_name')
    .eq('status', 'published').eq('is_active', true).order('published_at', { ascending: false }).limit(limit);
  if (error) throw error;
  return (data ?? []).map(b => ({
    id: b.id, title: b.title, slug: b.slug, published_at: b.published_at, excerpt: plain(b.excerpt),
    image: b.cover_image_url || (b.media as { type: string; url: string }[] | null)?.find(m => m.type === 'image')?.url || null,
    author: b.author_name?.trim() || 'Your Kindness Corner Team',
  }));
}

import { getSupabaseClient } from '@/infrastructure/auth/supabase-client';
import { WebApiError } from '@/features/feed/data/web-api';

/** Following (web: app/dashboard/following/page.tsx + components/pages/FollowingContent.tsx). */
const db = () => getSupabaseClient();

export interface FollowedPerson {
  id: string; full_name: string | null; nickname: string | null; avatar_url: string | null; bio: string | null;
  role: string | null; city: string | null; country: string | null; followedAt: string;
}

export interface FollowedPage {
  id: string; name: string; slug: string; description: string | null; logo_url: string | null; cover_image_url: string | null;
  page_type: 'business' | 'non_profit'; page_category: string | null; business_category: string | null; nonprofit_category: string | null;
  city: string | null; state: string | null; country: string | null; website: string | null; followedAt: string;
}

export interface CategoryOption { id: string; name: string }

const one = <T,>(value: T | T[] | null): T | null => (Array.isArray(value) ? value[0] ?? null : value);

async function userId() {
  const { data } = await db().auth.getUser();
  if (!data.user) throw new WebApiError(401, 'Please sign in again.');
  return data.user.id;
}

export async function fetchFollowing(): Promise<{ people: FollowedPerson[]; pages: FollowedPage[] }> {
  const me = await userId();
  const [people, pages] = await Promise.all([
    db().from('follows')
      .select('following_id, created_at, profiles:following_id ( id, full_name, nickname, avatar_url, bio, role, location, city, country )')
      .eq('follower_id', me).order('created_at', { ascending: false }),
    db().from('page_followers')
      .select('page_id, created_at, pages ( id, name, slug, description, logo_url, cover_image_url, page_type, page_category, business_category, nonprofit_category, address, city, state, country, website )')
      .eq('user_id', me).order('created_at', { ascending: false }),
  ]);
  if (people.error) throw people.error;
  if (pages.error) throw pages.error;
  type PersonRow = { created_at: string; profiles: Omit<FollowedPerson, 'followedAt'> | Omit<FollowedPerson, 'followedAt'>[] | null };
  type PageRow = { created_at: string; pages: Omit<FollowedPage, 'followedAt'> | Omit<FollowedPage, 'followedAt'>[] | null };
  return {
    people: ((people.data ?? []) as unknown as PersonRow[]).flatMap(row => {
      const person = one(row.profiles);
      return person ? [{ ...person, followedAt: row.created_at }] : [];
    }),
    pages: ((pages.data ?? []) as unknown as PageRow[]).flatMap(row => {
      const page = one(row.pages);
      return page ? [{ ...page, followedAt: row.created_at }] : [];
    }),
  };
}

export async function unfollowPerson(personId: string) {
  const { error } = await db().from('follows').delete().eq('follower_id', await userId()).eq('following_id', personId);
  if (error) throw error;
}

export async function unfollowPage(pageId: string) {
  const { error } = await db().from('page_followers').delete().eq('user_id', await userId()).eq('page_id', pageId);
  if (error) throw error;
}

/** Category lists the admin keeps in platform_settings (web: FollowingContent fetchCategories). */
export async function fetchPageCategories(): Promise<{ page: CategoryOption[]; business: CategoryOption[] }> {
  const [page, business] = await Promise.all([
    db().from('platform_settings').select('setting_value').eq('setting_key', 'page_categories').maybeSingle(),
    db().from('platform_settings').select('setting_value').eq('setting_key', 'business_categories').maybeSingle(),
  ]);
  const list = (value: unknown) => (Array.isArray(value) ? (value as CategoryOption[]) : []);
  return { page: list(page.data?.setting_value), business: list(business.data?.setting_value) };
}

export const NON_PROFIT_CATEGORY_LABELS: Record<string, string> = {
  nonprofit_organization: 'Nonprofit Organization',
  registered_charity: 'Registered Charity',
  religious_organization: 'Religious Organization',
  service_club_fraternal_organization: 'Service Club / Fraternal Organization',
  foundation: 'Foundation',
  community_group_initiative: 'Community Group / Initiative',
};

export const pageTypeLabel = (page: Pick<FollowedPage, 'page_type' | 'nonprofit_category'>) =>
  page.page_type === 'business' ? 'Business' : (page.nonprofit_category && NON_PROFIT_CATEGORY_LABELS[page.nonprofit_category]) || 'Non-Profit';

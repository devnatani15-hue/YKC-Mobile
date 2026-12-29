import { getSupabaseClient } from '@/infrastructure/auth/supabase-client';
import type { OwnPost, OwnProfile } from '../domain/profile';

async function currentUser() {
  const { data, error } = await getSupabaseClient().auth.getUser();
  if (error || !data.user) throw new Error('Please sign in again.');
  return data.user;
}

/** Same profiles row the website loads for /dashboard/profile. */
export async function fetchOwnProfile(): Promise<OwnProfile> {
  const user = await currentUser();
  const { data, error } = await getSupabaseClient()
    .from('profiles')
    .select('id, full_name, nickname, avatar_url, cover_image_url, bio, location')
    .eq('id', user.id)
    .single();
  if (error) throw error;
  return {
    id: user.id,
    email: user.email ?? '',
    fullName: data?.full_name ?? null,
    nickname: data?.nickname ?? null,
    avatarUrl: data?.avatar_url ?? null,
    coverImageUrl: data?.cover_image_url ?? null,
    bio: data?.bio ?? null,
    location: data?.location ?? null,
  };
}

/** Same posts table the website profile timeline reads. */
export async function fetchOwnPosts(): Promise<OwnPost[]> {
  const user = await currentUser();
  const { data, error } = await getSupabaseClient()
    .from('posts')
    .select('id, content, created_at, media_urls')
    .eq('author_id', user.id)
    .eq('is_draft', false)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) throw error;
  return (data ?? []).map(row => ({
    id: row.id as string,
    content: (row.content as string | null) ?? null,
    createdAt: row.created_at as string,
    mediaUrls: Array.isArray(row.media_urls) ? row.media_urls.filter((url): url is string => typeof url === 'string') : [],
  }));
}

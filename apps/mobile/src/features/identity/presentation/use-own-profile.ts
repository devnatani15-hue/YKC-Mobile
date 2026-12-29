import { useQuery } from '@tanstack/react-query';
import { fetchOwnPosts, fetchOwnProfile } from '../data/profile-repository';
import { useAuth } from './auth-provider';

export function useOwnProfile() {
  const { session } = useAuth();
  const userId = session?.user.id ?? '';
  return useQuery({
    queryKey: ['identity', 'profile', userId],
    queryFn: fetchOwnProfile,
    enabled: !!userId,
  });
}

export function useOwnPosts() {
  const { session } = useAuth();
  const userId = session?.user.id ?? '';
  return useQuery({
    queryKey: ['identity', 'posts', userId],
    queryFn: fetchOwnPosts,
    enabled: !!userId,
  });
}

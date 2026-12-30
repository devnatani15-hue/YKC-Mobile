import { profileDisplayName } from '../domain/profile';
import { useAuth } from './auth-provider';
import { useOwnProfile } from './use-own-profile';

/** The signed-in member's real name. `firstName` is empty when no name is known, so greetings never show an email. */
export function useMemberName() {
  const { session } = useAuth();
  const { data: profile } = useOwnProfile();
  const known = profile?.fullName?.trim() || session?.user.fullName?.trim() || profile?.nickname?.trim() || '';
  return {
    firstName: known.split(/\s+/)[0] ?? '',
    displayName: known || profileDisplayName(profile, session?.user.email || 'Member'),
    avatarUrl: profile?.avatarUrl ?? null,
  };
}

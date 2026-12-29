import { Pressable, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { Avatar } from '@/features/feed/presentation/feed-ui';
import { profileDisplayName } from '../domain/profile';
import { useAuth } from './auth-provider';
import { useOwnProfile } from './use-own-profile';

export function HeaderProfileButton() {
  const router = useRouter();
  const { session } = useAuth();
  const profile = useOwnProfile();
  const name = profileDisplayName(profile.data, session?.user.fullName || session?.user.email || 'Member');
  return <Pressable
    accessibilityRole="button"
    accessibilityLabel={`${name} profile`}
    onPress={() => router.push('/account')}
    style={({ pressed }) => [s.button, pressed && { opacity: 0.7 }]}
  >
    <Avatar uri={profile.data?.avatarUrl} name={name} size={34} />
  </Pressable>;
}

const s = StyleSheet.create({
  button: { marginLeft: 3, width: 34, height: 34, borderRadius: 17, overflow: 'hidden' },
});

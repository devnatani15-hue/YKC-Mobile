import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { fonts, palette } from '@/design-system/theme';
import { Avatar } from '@/features/feed/presentation/feed-ui';
import { useMemberName } from './use-member-name';

/** The signed-in member at the top of My Corner. */
export function MemberCard() {
  const router = useRouter();
  const { displayName, avatarUrl } = useMemberName();
  return <Pressable accessibilityRole="button" accessibilityLabel={`${displayName}, view profile`} onPress={() => router.push('/account')} style={({ pressed }) => [s.card, pressed && { opacity: 0.65 }]}>
    <Avatar uri={avatarUrl} name={displayName} size={44} />
    <View style={{ flex: 1 }}>
      <Text style={s.name} numberOfLines={1}>{displayName}</Text>
      <Text style={s.link}>View profile</Text>
    </View>
    <Ionicons name="chevron-forward" size={18} color={palette.teal} />
  </Pressable>;
}

const s = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, marginVertical: 6, borderRadius: 14, backgroundColor: 'white', borderWidth: 1, borderColor: palette.border },
  name: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 22, color: palette.ink },
  link: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: palette.teal },
});

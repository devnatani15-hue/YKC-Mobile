import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { AuthButton } from './auth-ui';
import { useAuth } from './auth-provider';
import { ScreenShell } from '@/design-system/screen-shell';
import { fonts, palette } from '@/design-system/theme';

export function AccountScreen() {
  const router = useRouter();
  const { session, signOut } = useAuth();
  return <ScreenShell back>
    <View style={s.card}>
      <Text style={s.title}>Your account</Text>
      <Text style={s.body}>{session?.user.fullName || 'Member'}</Text>
      <Text style={s.caption}>{session?.user.email}</Text>
      <View style={s.links}>
        <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" style={({ pressed }) => [s.link, pressed && { opacity: 0.6 }]}>
          <Ionicons name="settings-outline" size={20} color={palette.teal} /><Text style={s.linkText}>Account Settings</Text><Ionicons name="chevron-forward" size={18} color={palette.muted} />
        </Pressable>
        <Pressable onPress={() => router.push('/following')} accessibilityRole="button" style={({ pressed }) => [s.link, pressed && { opacity: 0.6 }]}>
          <Ionicons name="heart-outline" size={20} color={palette.teal} /><Text style={s.linkText}>Following</Text><Ionicons name="chevron-forward" size={18} color={palette.muted} />
        </Pressable>
        <Pressable onPress={() => router.push('/my-pages')} accessibilityRole="button" style={({ pressed }) => [s.link, pressed && { opacity: 0.6 }]}>
          <Ionicons name="business-outline" size={20} color={palette.teal} /><Text style={s.linkText}>My Pages</Text><Ionicons name="chevron-forward" size={18} color={palette.muted} />
        </Pressable>
        <Pressable onPress={() => router.push('/directory')} accessibilityRole="button" style={({ pressed }) => [s.link, pressed && { opacity: 0.6 }]}>
          <Ionicons name="storefront-outline" size={20} color={palette.teal} /><Text style={s.linkText}>Page Directory</Text><Ionicons name="chevron-forward" size={18} color={palette.muted} />
        </Pressable>
      </View>
      <AuthButton title="Sign out" onPress={() => void signOut().then(() => router.replace('/welcome'))} />
    </View>
  </ScreenShell>;
}

const s = StyleSheet.create({
  card: { margin: 16, backgroundColor: 'white', borderRadius: 20, padding: 18, borderWidth: 1, borderColor: palette.border, gap: 8 },
  title: { fontFamily: fonts.bold, fontSize: 20, color: palette.ink },
  body: { fontFamily: fonts.bold, fontSize: 16, color: palette.ink },
  caption: { fontFamily: fonts.regular, fontSize: 13, color: palette.muted, marginBottom: 8 },
  links: { borderRadius: 14, borderWidth: 1, borderColor: palette.border, overflow: 'hidden', marginBottom: 8 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: palette.border },
  linkText: { flex: 1, fontFamily: fonts.bold, fontSize: 15, color: palette.ink },
});

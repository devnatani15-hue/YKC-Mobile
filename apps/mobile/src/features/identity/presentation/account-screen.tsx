import { StyleSheet, Text, View } from 'react-native';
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
      <AuthButton title="Sign out" onPress={() => void signOut().then(() => router.replace('/welcome'))} />
    </View>
  </ScreenShell>;
}

const s = StyleSheet.create({
  card: { margin: 16, backgroundColor: 'white', borderRadius: 20, padding: 18, borderWidth: 1, borderColor: palette.border, gap: 8 },
  title: { fontFamily: fonts.bold, fontSize: 20, color: palette.ink },
  body: { fontFamily: fonts.bold, fontSize: 16, color: palette.ink },
  caption: { fontFamily: fonts.regular, fontSize: 13, color: palette.muted, marginBottom: 8 },
});

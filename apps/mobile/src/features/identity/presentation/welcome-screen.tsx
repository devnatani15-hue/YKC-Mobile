import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AuthButton, AuthScreen } from './auth-ui';
import { fonts, palette } from '@/design-system/theme';

export function WelcomeScreen() {
  const router = useRouter();
  return <AuthScreen title="There's a place for you here." subtitle="Meet people nearby, find a cause you care about and see the difference you make together.">
    <Text style={s.copy}>Create an account or log in to open your dashboard.</Text>
    <AuthButton title="Join Free" onPress={() => router.push('/register')} />
    <View style={s.gap} />
    <AuthButton title="Log In" variant="secondary" onPress={() => router.push('/login')} />
  </AuthScreen>;
}

const s = StyleSheet.create({
  copy: { fontFamily: fonts.regular, color: palette.muted, fontSize: 13, lineHeight: 20, marginBottom: 8 },
  gap: { height: 10 },
});

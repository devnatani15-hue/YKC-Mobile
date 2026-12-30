import { Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import { ActivityIndicator, StatusBar, StyleSheet, Text, View } from 'react-native';
import { AppProviders } from '@/providers/app-providers';
import { AuthGate } from '@/features/identity/presentation/auth-gate';
import { palette } from '@/design-system/theme';

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Poppins: require('../../assets/handoff/Poppins-Regular.ttf'),
    PoppinsBold: require('../../assets/handoff/Poppins-Bold.ttf'),
  });
  if (error) return <View style={s.loading}><Text>Unable to load the app fonts. Please restart the preview.</Text></View>;
  if (!loaded) return <View style={s.loading}><ActivityIndicator color={palette.teal} /></View>;
  return <AppProviders>
    {/* Every screen is light, so the clock and battery stay dark even when the phone is in dark mode. */}
    <StatusBar barStyle="dark-content" />
    <AuthGate>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="welcome" />
        <Stack.Screen name="login" />
        <Stack.Screen name="register" />
        <Stack.Screen name="forgot-password" />
        <Stack.Screen name="reset-password" />
        <Stack.Screen name="auth/reset-password" />
        <Stack.Screen name="confirm-email" />
        <Stack.Screen name="account" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="screen/[id]" />
        <Stack.Screen name="screens" />
        <Stack.Screen name="compose" options={{ presentation: "modal" }} />
        <Stack.Screen name="reel" options={{ presentation: "fullScreenModal", gestureEnabled: false }} />
        <Stack.Screen name="members" />
        <Stack.Screen name="connections" />
        <Stack.Screen name="following" />
        <Stack.Screen name="settings" />
        <Stack.Screen name="my-pages" />
        <Stack.Screen name="create-page" />
        <Stack.Screen name="directory" />
        <Stack.Screen name="page-invites" />
        <Stack.Screen name="browse/[kind]" />
        <Stack.Screen name="latest/[kind]" />
        <Stack.Screen name="post/[id]" />
        <Stack.Screen name="volunteer-hub" />
        <Stack.Screen name="log-hours" />
        <Stack.Screen name="passport" />
        <Stack.Screen name="community-impact" />
        <Stack.Screen name="monthly-impact" />
      </Stack>
    </AuthGate>
  </AppProviders>;
}

const s = StyleSheet.create({ loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.background, padding: 24 } });

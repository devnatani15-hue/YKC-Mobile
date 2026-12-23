import { useEffect, type PropsWithChildren } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useRouter, useSegments } from 'expo-router';
import { useAuth } from './auth-provider';
import { palette } from '@/design-system/theme';

const publicRoutes = new Set(['welcome', 'login', 'register', 'forgot-password', 'reset-password', 'confirm-email']);

export function AuthGate({ children }: PropsWithChildren) {
  const { session, loading, recoveringPassword } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const root = String(segments[0] ?? '');
  const isPublic = publicRoutes.has(root);

  useEffect(() => {
    if (loading) return;
    if (recoveringPassword && root !== 'reset-password') {
      router.replace('/reset-password');
      return;
    }
    if (!session && !isPublic) {
      router.replace('/welcome');
      return;
    }
    if (session && !recoveringPassword && isPublic && root !== 'reset-password') {
      router.replace('/');
    }
  }, [isPublic, loading, recoveringPassword, root, router, session]);

  if (loading) {
    return <View style={s.loading}><ActivityIndicator color={palette.teal} /></View>;
  }
  return children;
}

const s = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.background },
});

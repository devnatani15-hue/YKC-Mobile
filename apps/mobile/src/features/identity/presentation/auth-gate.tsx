import { useEffect, type PropsWithChildren } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useRouter, useSegments } from 'expo-router';
import { useAuth } from './auth-provider';
import { palette } from '@/design-system/theme';

const publicRoutes = new Set(['welcome', 'login', 'register', 'forgot-password', 'reset-password', 'confirm-email']);

export function AuthGate({ children }: PropsWithChildren) {
  const { session, loading, recoveringPassword, resetLinkError } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const root = String(segments[0] ?? '');
  const isPublic = publicRoutes.has(root) || (root === 'auth' && String(segments[1] ?? '') === 'reset-password');

  useEffect(() => {
    if (loading) return;
    if ((recoveringPassword || resetLinkError) && root !== 'reset-password' && !(root === 'auth' && String(segments[1] ?? '') === 'reset-password')) {
      router.replace('/reset-password');
      return;
    }
    if (!session && !isPublic) {
      router.replace('/welcome');
      return;
    }
    if (session && !recoveringPassword && isPublic && root !== 'reset-password' && !(root === 'auth' && String(segments[1] ?? '') === 'reset-password')) {
      router.replace('/');
    }
  }, [isPublic, loading, recoveringPassword, resetLinkError, root, router, segments, session]);

  if (loading) {
    return <View style={s.loading}><ActivityIndicator color={palette.teal} /></View>;
  }
  return children;
}

const s = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.background },
});

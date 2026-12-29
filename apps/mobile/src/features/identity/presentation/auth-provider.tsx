import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import * as Linking from 'expo-linking';
import { useQueryClient } from '@tanstack/react-query';
import { supabaseAuthRepository } from '../data/supabase-auth-repository';
import type { AuthSession, RegisterInput } from '../domain/auth';
import { getSupabaseConfig } from '@/infrastructure/auth/env';

interface AuthContextValue {
  session: AuthSession | null;
  loading: boolean;
  recoveringPassword: boolean;
  configured: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: RegisterInput) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string, redirectTo: string) => Promise<void>;
  resendConfirmation: (email: string, redirectTo: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient();
  const configured = getSupabaseConfig().configured;
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(configured);
  const [recoveringPassword, setRecoveringPassword] = useState(false);

  useEffect(() => {
    if (!configured) return;
    let active = true;

    const applyUrl = async (url: string | null) => {
      if (!url) return;
      try {
        const next = await supabaseAuthRepository.createSessionFromUrl(url);
        if (!active || !next) return;
        setSession(next);
        if (url.includes('type=recovery') || url.includes('reset-password')) setRecoveringPassword(true);
      } catch {
        // Invalid or already-used links stay on the current auth screen.
      }
    };

    void (async () => {
      await applyUrl(await Linking.getInitialURL());
      if (!active) return;
      try {
        const current = await supabaseAuthRepository.getSession();
        if (!active) return;
        setSession(current);
      } catch {
        if (!active) return;
        setSession(null);
      } finally {
        if (active) setLoading(false);
      }
    })();

    const unsubscribe = supabaseAuthRepository.onAuthStateChange((next, event) => {
      setSession(next);
      setRecoveringPassword(event === 'PASSWORD_RECOVERY');
      setLoading(false);
      if (!next) queryClient.clear();
    });
    const linking = Linking.addEventListener('url', ({ url }) => {
      void applyUrl(url);
    });
    return () => {
      active = false;
      unsubscribe();
      linking.remove();
    };
  }, [configured, queryClient]);

  const value = useMemo<AuthContextValue>(() => ({
    session,
    loading,
    recoveringPassword,
    configured,
    signIn: async (email, password) => {
      setSession(await supabaseAuthRepository.signIn(email, password));
    },
    signUp: async input => {
      const result = await supabaseAuthRepository.signUp(input);
      if (result.session) setSession(result.session);
      return { needsEmailConfirmation: result.needsEmailConfirmation };
    },
    signOut: async () => {
      await supabaseAuthRepository.signOut();
      queryClient.clear();
      setSession(null);
    },
    requestPasswordReset: (email, redirectTo) => supabaseAuthRepository.requestPasswordReset(email, redirectTo),
    resendConfirmation: (email, redirectTo) => supabaseAuthRepository.resendConfirmation(email, redirectTo),
    updatePassword: async password => {
      await supabaseAuthRepository.updatePassword(password);
      setRecoveringPassword(false);
    },
  }), [configured, loading, queryClient, recoveringPassword, session]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}

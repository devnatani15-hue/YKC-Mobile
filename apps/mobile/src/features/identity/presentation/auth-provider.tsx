import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import * as Linking from 'expo-linking';
import { useQueryClient } from '@tanstack/react-query';
import { supabaseAuthRepository } from '../data/supabase-auth-repository';
import type { AuthSession, RegisterInput } from '../domain/auth';
import { INVALID_RESET_LINK_MESSAGE, isPasswordRecoveryUrl } from '../domain/auth-redirect';
import { getSupabaseConfig } from '@/infrastructure/auth/env';

interface AuthContextValue {
  session: AuthSession | null;
  loading: boolean;
  recoveringPassword: boolean;
  resetLinkError: string;
  configured: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: RegisterInput) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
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
  const [resetLinkError, setResetLinkError] = useState('');

  useEffect(() => {
    if (!configured) return;
    let active = true;
    const seenUrls = new Set<string>();
    let recovered = false;

    const applyUrl = async (url: string | null) => {
      if (!url || seenUrls.has(url)) return;
      seenUrls.add(url);
      const recovery = isPasswordRecoveryUrl(url);
      try {
        const next = await supabaseAuthRepository.createSessionFromUrl(url);
        if (!active || !next) return;
        setSession(next);
        setResetLinkError('');
        if (recovery) {
          recovered = true;
          setRecoveringPassword(true);
        }
      } catch {
        if (!active || !recovery || recovered) return;
        setRecoveringPassword(false);
        setResetLinkError(INVALID_RESET_LINK_MESSAGE);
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
      if (event === 'PASSWORD_RECOVERY') setResetLinkError('');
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
    resetLinkError,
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
      setRecoveringPassword(false);
      setResetLinkError('');
    },
    requestPasswordReset: email => supabaseAuthRepository.requestPasswordReset(email),
    resendConfirmation: (email, redirectTo) => supabaseAuthRepository.resendConfirmation(email, redirectTo),
    updatePassword: async password => {
      await supabaseAuthRepository.updatePassword(password);
      setRecoveringPassword(false);
      setResetLinkError('');
    },
  }), [configured, loading, queryClient, recoveringPassword, resetLinkError, session]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}

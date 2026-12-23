import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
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
    void supabaseAuthRepository.getSession().then(current => {
      if (!active) return;
      setSession(current);
      setLoading(false);
    }).catch(() => {
      if (!active) return;
      setSession(null);
      setLoading(false);
    });
    const unsubscribe = supabaseAuthRepository.onAuthStateChange((next, event) => {
      setSession(next);
      setRecoveringPassword(event === 'PASSWORD_RECOVERY');
      setLoading(false);
      if (!next) queryClient.clear();
    });
    return () => {
      active = false;
      unsubscribe();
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

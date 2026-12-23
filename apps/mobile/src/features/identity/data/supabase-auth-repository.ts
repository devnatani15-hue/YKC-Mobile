import type { Session, User } from '@supabase/supabase-js';
import { AuthError, type AuthRepository, type AuthSession, type RegisterInput } from '../domain/auth';
import { getSupabaseClient } from '@/infrastructure/auth/supabase-client';

function toSession(session: Session | null): AuthSession | null {
  if (!session?.user) return null;
  return { user: toUser(session.user) };
}

function toUser(user: User) {
  const fullName = typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : null;
  return { id: user.id, email: user.email ?? '', fullName };
}

function fail(error: { message: string } | null, fallback: string): never {
  throw new AuthError(error?.message || fallback);
}

export const supabaseAuthRepository: AuthRepository = {
  async getSession() {
    const { data, error } = await getSupabaseClient().auth.getSession();
    if (error) fail(error, 'Unable to restore your session.');
    return toSession(data.session);
  },
  onAuthStateChange(listener) {
    const { data } = getSupabaseClient().auth.onAuthStateChange((event, session) => {
      listener(toSession(session), event);
    });
    return () => data.subscription.unsubscribe();
  },
  async signIn(email, password) {
    const { data, error } = await getSupabaseClient().auth.signInWithPassword({ email, password });
    if (error) fail(error, 'Unable to sign in.');
    const session = toSession(data.session);
    if (!session) throw new AuthError('Unable to sign in.');
    return session;
  },
  async signUp(input: RegisterInput) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.signUp({
      email: input.email,
      password: input.password,
      options: {
        data: {
          full_name: input.fullName,
          nickname: input.nickname,
          role: input.role,
        },
      },
    });
    if (error) fail(error, 'Unable to create your account.');
    if (data.user) {
      const { error: profileError } = await supabase.from('profiles').insert({
        id: data.user.id,
        email: data.user.email ?? input.email,
        full_name: input.fullName,
        nickname: input.nickname,
        role: input.role,
      });
      if (profileError && !/duplicate|already exists|row-level security/i.test(profileError.message)) {
        console.warn('Profile insert after signup:', profileError.message);
      }
    }
    return {
      session: toSession(data.session),
      needsEmailConfirmation: !data.session,
    };
  },
  async signOut() {
    const { error } = await getSupabaseClient().auth.signOut();
    if (error) fail(error, 'Unable to sign out.');
  },
  async requestPasswordReset(email, redirectTo) {
    const { error } = await getSupabaseClient().auth.resetPasswordForEmail(email, { redirectTo });
    if (error) fail(error, 'Unable to send a reset email.');
  },
  async updatePassword(password) {
    const { error } = await getSupabaseClient().auth.updateUser({ password });
    if (error) fail(error, 'Unable to update your password.');
  },
};

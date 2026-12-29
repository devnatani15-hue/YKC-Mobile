import type { Session, User } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { AuthError, type AuthRepository, type AuthSession, type RegisterInput } from '../domain/auth';
import { authRedirectUrl, INVALID_RESET_LINK_MESSAGE, isPasswordRecoveryUrl } from '../domain/auth-redirect';
import { getYkcApiBaseUrl } from '@/infrastructure/auth/env';
import { getSupabaseClient } from '@/infrastructure/auth/supabase-client';
import { clearPendingProfile, readPendingProfile, savePendingProfile } from './pending-profile';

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

function metaString(user: User, key: string) {
  const value = user.user_metadata?.[key];
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

async function nicknameTaken(nickname: string) {
  const { data, error } = await getSupabaseClient()
    .from('public_profiles')
    .select('id')
    .eq('nickname', nickname)
    .maybeSingle();
  if (error) throw new AuthError(error.message || 'Unable to check that username.');
  return Boolean(data);
}

async function ensureOwnProfile(user: User) {
  const supabase = getSupabaseClient();
  const { data: existing } = await supabase.from('profiles').select('id').eq('id', user.id).maybeSingle();
  if (existing) {
    await clearPendingProfile();
    return;
  }

  const pending = await readPendingProfile();
  const email = user.email ?? pending?.email ?? '';
  const pendingMatches = pending && pending.email.toLowerCase() === email.toLowerCase();
  const { error } = await supabase.from('profiles').insert({
    id: user.id,
    email,
    full_name: (pendingMatches ? pending.fullName : null) || metaString(user, 'full_name'),
    nickname: (pendingMatches ? pending.nickname : null) || metaString(user, 'nickname'),
    role: (pendingMatches ? pending.role : null) || metaString(user, 'role'),
    mobile: (pendingMatches ? pending.mobile : null) || metaString(user, 'mobile'),
    address: (pendingMatches ? pending.address : null) || metaString(user, 'address'),
    age_range: (pendingMatches ? pending.ageRange || null : null) || metaString(user, 'age_range'),
  });
  if (error && !/duplicate|already exists/i.test(error.message)) {
    throw new AuthError(error.message || 'Unable to create your profile.');
  }
  await clearPendingProfile();
}

function paramsFromUrl(url: string) {
  const parsed = Linking.parse(url);
  const query = parsed.queryParams ?? {};
  const hash = url.includes('#') ? url.slice(url.indexOf('#') + 1) : '';
  const hashParams = new URLSearchParams(hash);
  const read = (key: string) => {
    const fromQuery = query[key];
    if (typeof fromQuery === 'string' && fromQuery) return fromQuery;
    return hashParams.get(key) || '';
  };
  return {
    code: read('code'),
    tokenHash: read('token_hash'),
    type: read('type'),
    accessToken: read('access_token'),
    refreshToken: read('refresh_token'),
    error: read('error') || read('error_code'),
  };
}

function failLink(url: string, error: { message: string } | null, fallback: string): never {
  if (isPasswordRecoveryUrl(url)) throw new AuthError(INVALID_RESET_LINK_MESSAGE);
  fail(error, fallback);
}

export const supabaseAuthRepository: AuthRepository = {
  async getSession() {
    const { data, error } = await getSupabaseClient().auth.getSession();
    if (error) fail(error, 'Unable to restore your session.');
    if (data.session?.user) await ensureOwnProfile(data.session.user).catch(() => undefined);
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
    if (data.session?.user) await ensureOwnProfile(data.session.user).catch(() => undefined);
    return session;
  },
  async signUp(input: RegisterInput) {
    if (await nicknameTaken(input.nickname)) {
      throw new AuthError('Username already taken. Please choose another one.');
    }
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.signUp({
      email: input.email,
      password: input.password,
      options: {
        emailRedirectTo: authRedirectUrl('/confirm-email'),
        data: {
          full_name: input.fullName,
          nickname: input.nickname,
          role: input.role,
          mobile: input.mobile,
          address: input.address,
          age_range: input.ageRange || null,
        },
      },
    });
    if (error) fail(error, 'Unable to create your account.');
    await savePendingProfile({
      email: input.email,
      fullName: input.fullName,
      nickname: input.nickname,
      role: input.role,
      mobile: input.mobile,
      address: input.address,
      ageRange: input.ageRange,
    });
    if (data.user && data.session) await ensureOwnProfile(data.user);
    return {
      session: toSession(data.session),
      needsEmailConfirmation: !data.session,
    };
  },
  async signOut() {
    const { error } = await getSupabaseClient().auth.signOut();
    if (error) fail(error, 'Unable to sign out.');
  },
  async requestPasswordReset(email) {
    const response = await fetch(`${getYkcApiBaseUrl()}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    if (!response.ok) {
      throw new AuthError(payload?.error || 'Unable to send a reset email.');
    }
  },
  async resendConfirmation(email, redirectTo) {
    const { error } = await getSupabaseClient().auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: redirectTo },
    });
    if (error) fail(error, 'Unable to resend the confirmation email.');
  },
  async createSessionFromUrl(url) {
    const params = paramsFromUrl(url);
    const supabase = getSupabaseClient();
    if (params.error) failLink(url, { message: params.error }, 'Unable to confirm your email.');
    if (params.code) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(params.code);
      if (error) failLink(url, error, 'Unable to confirm your email.');
      if (data.session?.user) await ensureOwnProfile(data.session.user);
      return toSession(data.session);
    }
    if (params.tokenHash && (params.type || isPasswordRecoveryUrl(url))) {
      const { data, error } = await supabase.auth.verifyOtp({
        token_hash: params.tokenHash,
        type: (params.type || 'recovery') as 'signup' | 'email' | 'recovery' | 'invite' | 'magiclink' | 'email_change',
      });
      if (error) failLink(url, error, 'Unable to confirm your email.');
      if (data.session?.user) await ensureOwnProfile(data.session.user);
      return toSession(data.session);
    }
    if (params.accessToken && params.refreshToken) {
      const { data, error } = await supabase.auth.setSession({
        access_token: params.accessToken,
        refresh_token: params.refreshToken,
      });
      if (error) failLink(url, error, 'Unable to confirm your email.');
      if (data.session?.user) await ensureOwnProfile(data.session.user);
      return toSession(data.session);
    }
    if (isPasswordRecoveryUrl(url) && (params.tokenHash || params.code || url.includes('error='))) {
      throw new AuthError(INVALID_RESET_LINK_MESSAGE);
    }
    return null;
  },
  async updatePassword(password) {
    const { error } = await getSupabaseClient().auth.updateUser({ password });
    if (error) fail(error, 'Unable to update your password.');
  },
};

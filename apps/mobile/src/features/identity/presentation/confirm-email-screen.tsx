import { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AuthButton, AuthFooter, AuthMessage, AuthScreen, AuthTextLink } from './auth-ui';
import { useAuth } from './auth-provider';
import { authRedirectUrl } from '../domain/auth-redirect';

export function ConfirmEmailScreen() {
  const router = useRouter();
  const { email } = useLocalSearchParams<{ email?: string }>();
  const { resendConfirmation, configured, session } = useAuth();
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (!cooldown) return;
    const timer = setTimeout(() => setCooldown(value => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (session) router.replace('/');
  }, [router, session]);

  const onResend = async () => {
    if (!email || sending || cooldown) return;
    setError('');
    if (!configured) {
      setError('Supabase is not configured for this app yet.');
      return;
    }
    setSending(true);
    try {
      await resendConfirmation(email, authRedirectUrl('/confirm-email'));
      setSent(true);
      setCooldown(60);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to resend the confirmation email.');
    } finally {
      setSending(false);
    }
  };

  return <AuthScreen title="Check your email" subtitle={email ? `We sent a confirmation link to ${email}.` : 'We sent a confirmation link to your email.'}>
    <AuthMessage tone="success">Open the link on this phone. After you confirm, the app signs you in.</AuthMessage>
    <AuthMessage>If you do not see it, check spam or junk, then request a new link.</AuthMessage>
    {sent ? <AuthMessage tone="success">A new confirmation link is on its way. The previous link no longer works.</AuthMessage> : null}
    {error ? <AuthMessage>{error}</AuthMessage> : null}
    {email ? <AuthButton title={cooldown ? `Resend in ${cooldown}s` : 'Resend confirmation email'} loading={sending} onPress={() => void onResend()} /> : null}
    <AuthFooter>
      <AuthTextLink label="Back to Log In" onPress={() => router.replace('/login')} />
      <AuthTextLink label="Create a different account" onPress={() => router.replace('/register')} />
    </AuthFooter>
  </AuthScreen>;
}

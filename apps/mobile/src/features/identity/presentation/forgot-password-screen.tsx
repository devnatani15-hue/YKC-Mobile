import { useState } from 'react';
import { Platform } from 'react-native';
import { useRouter } from 'expo-router';
import * as Linking from 'expo-linking';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { forgotPasswordSchema, type ForgotPasswordInput } from '@ykc/validation';
import { AuthButton, AuthField, AuthFooter, AuthMessage, AuthScreen, AuthTextLink } from './auth-ui';
import { useAuth } from './auth-provider';

function resetRedirectUrl() {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.origin}/reset-password`;
  return Linking.createURL('/reset-password');
}

export function ForgotPasswordScreen() {
  const router = useRouter();
  const { requestPasswordReset, configured } = useAuth();
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const form = useForm<ForgotPasswordInput>({ resolver: zodResolver(forgotPasswordSchema), defaultValues: { email: '' } });

  const onSubmit = form.handleSubmit(async values => {
    setError('');
    if (!configured) {
      setError('Supabase is not configured for this app yet.');
      return;
    }
    setSubmitting(true);
    try {
      await requestPasswordReset(values.email, resetRedirectUrl());
      setSent(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to send a reset email.');
    } finally {
      setSubmitting(false);
    }
  });

  return <AuthScreen title="Reset your password" subtitle="Enter your email and we will send a reset link if an account exists.">
    <Controller control={form.control} name="email" render={({ field, fieldState }) => (
      <AuthField label="Email address" value={field.value} onChangeText={field.onChange} placeholder="you@example.com" keyboardType="email-address" error={fieldState.error?.message} />
    )} />
    {error ? <AuthMessage>{error}</AuthMessage> : null}
    {sent ? <AuthMessage tone="success">If that email is registered, a reset link is on its way. Open the link to choose a new password.</AuthMessage> : null}
    <AuthButton title="Send reset link" loading={submitting} onPress={() => void onSubmit()} />
    <AuthFooter>
      <AuthTextLink label="Back to Log In" onPress={() => router.push('/login')} />
    </AuthFooter>
  </AuthScreen>;
}

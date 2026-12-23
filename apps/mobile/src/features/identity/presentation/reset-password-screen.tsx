import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { resetPasswordSchema, type ResetPasswordInput } from '@ykc/validation';
import { AuthButton, AuthField, AuthFooter, AuthMessage, AuthScreen, AuthTextLink } from './auth-ui';
import { useAuth } from './auth-provider';

export function ResetPasswordScreen() {
  const router = useRouter();
  const { updatePassword, session, recoveringPassword } = useAuth();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const form = useForm<ResetPasswordInput>({ resolver: zodResolver(resetPasswordSchema), defaultValues: { password: '', confirmPassword: '' } });
  const canReset = Boolean(session) || recoveringPassword;

  const onSubmit = form.handleSubmit(async values => {
    setError('');
    setSubmitting(true);
    try {
      await updatePassword(values.password);
      router.replace('/');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to update your password.');
    } finally {
      setSubmitting(false);
    }
  });

  return <AuthScreen title="Choose a new password" subtitle="Enter a new password for your account.">
    {!canReset ? <AuthMessage>Open the reset link from your email to continue.</AuthMessage> : null}
    <Controller control={form.control} name="password" render={({ field, fieldState }) => (
      <AuthField label="New password" value={field.value} onChangeText={field.onChange} placeholder="At least 8 characters" secureTextEntry error={fieldState.error?.message} />
    )} />
    <Controller control={form.control} name="confirmPassword" render={({ field, fieldState }) => (
      <AuthField label="Confirm password" value={field.value} onChangeText={field.onChange} placeholder="Re-enter password" secureTextEntry error={fieldState.error?.message} />
    )} />
    {error ? <AuthMessage>{error}</AuthMessage> : null}
    <AuthButton title="Reset password" loading={submitting} onPress={() => { if (canReset) void onSubmit(); else setError('Open the reset link from your email to continue.'); }} />
    <AuthFooter>
      <AuthTextLink label="Back to Log In" onPress={() => router.push('/login')} />
    </AuthFooter>
  </AuthScreen>;
}

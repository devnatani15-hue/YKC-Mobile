import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type LoginInput } from '@ykc/validation';
import { AuthButton, AuthField, AuthFooter, AuthMessage, AuthScreen, AuthTextLink } from './auth-ui';
import { useAuth } from './auth-provider';

export function LoginScreen() {
  const router = useRouter();
  const { signIn, configured } = useAuth();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const form = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  const onSubmit = form.handleSubmit(async values => {
    setError('');
    if (!configured) {
      setError('Supabase is not configured for this app yet.');
      return;
    }
    setSubmitting(true);
    try {
      await signIn(values.email, values.password);
      router.replace('/');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  });

  return <AuthScreen title="Welcome back." subtitle="Use the same email and password as the website.">
    <Controller control={form.control} name="email" render={({ field, fieldState }) => (
      <AuthField label="Email address" value={field.value} onChangeText={field.onChange} placeholder="you@example.com" keyboardType="email-address" error={fieldState.error?.message} />
    )} />
    <Controller control={form.control} name="password" render={({ field, fieldState }) => (
      <AuthField label="Password" value={field.value} onChangeText={field.onChange} placeholder="Password" secureTextEntry error={fieldState.error?.message} />
    )} />
    {error ? <AuthMessage>{error}</AuthMessage> : null}
    <AuthButton title="Log In" loading={submitting} onPress={() => void onSubmit()} />
    <AuthFooter>
      <AuthTextLink label="Forgot password?" onPress={() => router.push('/forgot-password')} />
      <AuthTextLink label="Join Free" onPress={() => router.push('/register')} />
    </AuthFooter>
  </AuthScreen>;
}

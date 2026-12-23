import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema, signupRoles, type RegisterInput, type SignupRole } from '@ykc/validation';
import { AuthButton, AuthField, AuthFooter, AuthMessage, AuthScreen, AuthTextLink } from './auth-ui';
import { useAuth } from './auth-provider';
import { fonts, palette } from '@/design-system/theme';

const roleLabels: Record<SignupRole, string> = {
  volunteer: 'Volunteer',
  student: 'Student',
  community_enthusiast: 'Community Member',
  non_profit: 'Nonprofit',
  business_member: 'Business',
};

export function RegisterScreen() {
  const router = useRouter();
  const { signUp, configured } = useAuth();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const form = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', nickname: '', email: '', password: '', role: 'volunteer' },
  });

  const onSubmit = form.handleSubmit(async values => {
    setError('');
    if (!configured) {
      setError('Supabase is not configured for this app yet.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await signUp(values);
      if (result.needsEmailConfirmation) {
        router.replace({ pathname: '/confirm-email', params: { email: values.email } });
        return;
      }
      router.replace('/');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to create your account.');
    } finally {
      setSubmitting(false);
    }
  });

  return <AuthScreen title="Let's get started." subtitle="Create your account to join Your Kindness Corner.">
    <Controller control={form.control} name="fullName" render={({ field, fieldState }) => (
      <AuthField label="Full name" value={field.value} onChangeText={field.onChange} placeholder="Your full name" autoCapitalize="words" error={fieldState.error?.message} />
    )} />
    <Controller control={form.control} name="nickname" render={({ field, fieldState }) => (
      <AuthField label="Username" value={field.value} onChangeText={field.onChange} placeholder="kindness_member" error={fieldState.error?.message} />
    )} />
    <Controller control={form.control} name="email" render={({ field, fieldState }) => (
      <AuthField label="Email address" value={field.value} onChangeText={field.onChange} placeholder="you@example.com" keyboardType="email-address" error={fieldState.error?.message} />
    )} />
    <Controller control={form.control} name="password" render={({ field, fieldState }) => (
      <AuthField label="Password" value={field.value} onChangeText={field.onChange} placeholder="At least 8 characters" secureTextEntry error={fieldState.error?.message} />
    )} />
    <Text style={s.label}>Member type</Text>
    <Controller control={form.control} name="role" render={({ field, fieldState }) => (
      <View>
        <View style={s.roles}>
          {signupRoles.map(role => {
            const selected = field.value === role;
            return <Pressable key={role} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => field.onChange(role)} style={[s.role, selected && s.roleSelected]}>
              <Text style={[s.roleText, selected && s.roleTextSelected]}>{roleLabels[role]}</Text>
            </Pressable>;
          })}
        </View>
        {fieldState.error?.message ? <Text style={s.error}>{fieldState.error.message}</Text> : null}
      </View>
    )} />
    {error ? <AuthMessage>{error}</AuthMessage> : null}
    <AuthButton title="Create account" loading={submitting} onPress={() => void onSubmit()} />
    <AuthFooter>
      <AuthTextLink label="Already a member? Log In" onPress={() => router.push('/login')} />
    </AuthFooter>
  </AuthScreen>;
}

const s = StyleSheet.create({
  label: { fontFamily: fonts.bold, color: palette.ink, fontSize: 13, marginBottom: 8 },
  roles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  role: { borderWidth: 1, borderColor: palette.border, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: palette.background },
  roleSelected: { backgroundColor: palette.mint, borderColor: palette.teal },
  roleText: { fontFamily: fonts.regular, color: palette.ink, fontSize: 12 },
  roleTextSelected: { fontFamily: fonts.bold, color: palette.teal },
  error: { fontFamily: fonts.regular, color: '#B42318', fontSize: 12, marginBottom: 8 },
});

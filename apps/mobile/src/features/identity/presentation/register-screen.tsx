import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema, signupAgeRanges, signupRoles, UNDER_13_SIGNUP_ERROR, type RegisterInput, type SignupRole } from '@ykc/validation';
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

const ageLabels: Record<(typeof signupAgeRanges)[number], string> = {
  under_18: 'Under 18',
  '19_30': '19-30',
  '31_50': '31-50',
  over_50: 'Over 50',
};

export function RegisterScreen() {
  const router = useRouter();
  const { signUp, configured } = useAuth();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const form = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', nickname: '', email: '', password: '', role: 'volunteer', mobile: '', address: '', ageRange: '', confirmAge13Plus: false },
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
    <Controller control={form.control} name="mobile" render={({ field, fieldState }) => (
      <AuthField label="Mobile number" value={field.value} onChangeText={field.onChange} placeholder="+1 416 555 0123" keyboardType="phone-pad" error={fieldState.error?.message} />
    )} />
    <Controller control={form.control} name="address" render={({ field, fieldState }) => (
      <AuthField label="City / location" value={field.value} onChangeText={field.onChange} placeholder="Toronto" autoCapitalize="words" error={fieldState.error?.message} />
    )} />
    <Text style={s.label}>Age demographic (optional)</Text>
    <Controller control={form.control} name="ageRange" render={({ field }) => (
      <View style={s.roles}>
        {signupAgeRanges.map(range => {
          const selected = field.value === range;
          return <Pressable key={range} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => field.onChange(selected ? '' : range)} style={[s.role, selected && s.roleSelected]}>
            <Text style={[s.roleText, selected && s.roleTextSelected]}>{ageLabels[range]}</Text>
          </Pressable>;
        })}
      </View>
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
    <Controller control={form.control} name="confirmAge13Plus" render={({ field, fieldState }) => (
      <View>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: field.value === true }} onPress={() => field.onChange(field.value === true ? false : true)} style={s.checkRow}>
          <View style={[s.box, field.value === true && s.boxOn]} />
          <Text style={s.checkText}>I confirm I am at least 13 years old.</Text>
        </Pressable>
        {fieldState.error?.message ? <Text style={s.error}>{fieldState.error.message || UNDER_13_SIGNUP_ERROR}</Text> : null}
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
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8, minHeight: 44 },
  box: { width: 20, height: 20, borderRadius: 6, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.background },
  boxOn: { backgroundColor: palette.teal, borderColor: palette.teal },
  checkText: { flex: 1, fontFamily: fonts.regular, color: palette.ink, fontSize: 13, lineHeight: 18 },
});

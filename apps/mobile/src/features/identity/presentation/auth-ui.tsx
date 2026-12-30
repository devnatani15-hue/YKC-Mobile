import type { PropsWithChildren, ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PasswordInput } from '@/design-system/password-input';
import { fonts, palette } from '@/design-system/theme';

export function AuthScreen({ title, subtitle, children }: PropsWithChildren<{ title: string; subtitle: string }>) {
  return <SafeAreaView style={s.safe}>
    <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <View style={s.card}>
          <Text style={s.brand}>Your Kindness Corner</Text>
          <Text style={s.title}>{title}</Text>
          <Text style={s.subtitle}>{subtitle}</Text>
          {children}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

export function AuthField({ label, value, onChangeText, placeholder, secureTextEntry, keyboardType, autoCapitalize, error }: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  keyboardType?: 'default' | 'email-address' | 'phone-pad';
  autoCapitalize?: 'none' | 'words';
  error?: string;
}) {
  const FieldInput = secureTextEntry ? PasswordInput : TextInput;
  return <View style={s.field}>
    <Text style={s.label}>{label}</Text>
    <FieldInput
      accessibilityLabel={label}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={palette.muted}
      keyboardType={keyboardType}
      autoCapitalize={autoCapitalize ?? 'none'}
      autoCorrect={false}
      style={[s.input, error ? s.inputError : null]}
    />
    {error ? <Text style={s.error}>{error}</Text> : null}
  </View>;
}

export function AuthButton({ title, onPress, loading, variant = 'primary' }: { title: string; onPress: () => void; loading?: boolean; variant?: 'primary' | 'secondary' }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={loading} onPress={onPress} style={[s.button, variant === 'secondary' && s.secondary, loading && s.disabled]}>
    {loading ? <ActivityIndicator color={variant === 'primary' ? 'white' : palette.teal} /> : <Text style={[s.buttonText, variant === 'secondary' && s.secondaryText]}>{title}</Text>}
  </Pressable>;
}

export function AuthMessage({ children, tone = 'error' }: { children: ReactNode; tone?: 'error' | 'success' | 'info' }) {
  return <Text style={[s.message, tone === 'success' ? s.success : tone === 'info' ? s.info : s.error]}>{children}</Text>;
}

export function AuthFooter({ children }: PropsWithChildren) {
  return <View style={s.footer}>{children}</View>;
}

export function AuthTextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="link" onPress={onPress}><Text style={s.link}>{label}</Text></Pressable>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.background },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 440, alignSelf: 'center', backgroundColor: 'white', borderRadius: 24, padding: 22, borderWidth: 1, borderColor: palette.border },
  brand: { fontFamily: fonts.bold, color: palette.teal, fontSize: 13, marginBottom: 10 },
  title: { fontFamily: fonts.bold, color: palette.ink, fontSize: 26, lineHeight: 34 },
  subtitle: { fontFamily: fonts.regular, color: palette.muted, fontSize: 14, lineHeight: 22, marginTop: 6, marginBottom: 18 },
  field: { marginBottom: 12 },
  label: { fontFamily: fonts.bold, color: palette.ink, fontSize: 13, marginBottom: 6 },
  input: { minHeight: 48, borderWidth: 1, borderColor: palette.border, borderRadius: 14, paddingHorizontal: 14, fontFamily: fonts.regular, color: palette.ink, backgroundColor: palette.background },
  inputError: { borderColor: '#B42318' },
  button: { minHeight: 48, borderRadius: 14, backgroundColor: palette.teal, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  secondary: { backgroundColor: palette.mint },
  disabled: { opacity: 0.7 },
  buttonText: { fontFamily: fonts.bold, color: 'white', fontSize: 15 },
  secondaryText: { color: palette.teal },
  error: { fontFamily: fonts.regular, color: '#B42318', fontSize: 12, marginTop: 4 },
  success: { color: palette.teal },
  info: { color: palette.muted },
  message: { marginBottom: 8, lineHeight: 20 },
  footer: { marginTop: 16, gap: 10, alignItems: 'center' },
  link: { fontFamily: fonts.bold, color: palette.teal, fontSize: 14 },
});

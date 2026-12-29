import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, TextInput, View, type TextInputProps } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PasswordInput } from '@/design-system/password-input';
import { fonts, palette } from '@/design-system/theme';
import { ui } from '@/features/feed/presentation/feed-ui';
import { tone } from '@/features/network/presentation/network-ui';

type Icon = keyof typeof Ionicons.glyphMap;

/** White settings card with an optional icon title (web: bg-white rounded-xl p-6). */
export function Card({ title, icon, subtitle, children, right }: { title?: string; icon?: Icon; subtitle?: string; children: ReactNode; right?: ReactNode }) {
  return <View style={s.card}>
    {title ? <View style={s.cardHead}>
      {icon ? <View style={s.cardIcon}><Ionicons name={icon} size={17} color={palette.teal} /></View> : null}
      <View style={{ flex: 1 }}>
        <Text style={s.cardTitle} accessibilityRole="header">{title}</Text>
        {subtitle ? <Text style={s.hint}>{subtitle}</Text> : null}
      </View>
      {right}
    </View> : null}
    {children}
  </View>;
}

export function Field({ label, hint, error, icon, children }: { label: string; hint?: string; error?: string | null; icon?: Icon; children: ReactNode }) {
  return <View style={{ gap: 6 }}>
    <View style={s.labelRow}>
      {icon ? <Ionicons name={icon} size={14} color={palette.muted} /> : null}
      <Text style={s.label}>{label}</Text>
    </View>
    {children}
    {error ? <Text style={s.error}>{error}</Text> : hint ? <Text style={s.hint}>{hint}</Text> : null}
  </View>;
}

export function Input({ invalid, style, multiline, secureTextEntry, ...props }: TextInputProps & { invalid?: boolean }) {
  const [focused, setFocused] = useState(false);
  const inputProps: TextInputProps = {
    ...props,
    placeholderTextColor: palette.muted,
    onFocus: e => { setFocused(true); props.onFocus?.(e); },
    onBlur: e => { setFocused(false); props.onBlur?.(e); },
    style: [s.input, multiline && s.multiline, focused && s.inputFocused, invalid && s.inputInvalid, props.editable === false && s.inputDisabled, style],
  };
  return secureTextEntry ? <PasswordInput {...inputProps} /> : <TextInput {...inputProps} multiline={multiline} />;
}

/** A labelled switch row (web: checkbox / toggle rows). */
export function ToggleRow({ label, hint, value, onChange, disabled, icon }: { label: string; hint?: string; value: boolean; onChange: (next: boolean) => void; disabled?: boolean; icon?: Icon }) {
  return <Pressable onPress={() => !disabled && onChange(!value)} disabled={disabled} accessibilityRole="switch" accessibilityState={{ checked: value, disabled }} accessibilityLabel={label}
    style={({ pressed }) => [s.toggleRow, pressed && !disabled && { backgroundColor: tone.canvas }, disabled && { opacity: 0.5 }]}>
    {icon ? <Ionicons name={icon} size={18} color={palette.teal} /> : null}
    <View style={{ flex: 1 }}>
      <Text style={s.toggleLabel}>{label}</Text>
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
    <Switch value={value} onValueChange={onChange} disabled={disabled} trackColor={{ false: '#D5E0E0', true: palette.teal }} thumbColor="white" ios_backgroundColor="#D5E0E0" importantForAccessibility="no" />
  </Pressable>;
}

/** Radio-style choice card (web: radio rows). */
export function ChoiceRow({ label, hint, selected, onPress, icon }: { label: string; hint?: string; selected: boolean; onPress: () => void; icon?: Icon }) {
  return <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: selected }}
    style={({ pressed }) => [s.choice, selected && s.choiceOn, pressed && ui.pressed]}>
    {icon ? <View style={[s.choiceIcon, selected && { backgroundColor: palette.teal }]}><Ionicons name={icon} size={16} color={selected ? 'white' : palette.teal} /></View> : null}
    <View style={{ flex: 1 }}>
      <Text style={s.toggleLabel}>{label}</Text>
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
    <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={22} color={selected ? palette.teal : palette.border} />
  </Pressable>;
}

export function PrimaryButton({ label, busyLabel, busy, onPress, disabled, icon, variant = 'primary', full }: {
  label: string; busyLabel?: string; busy?: boolean; onPress: () => void; disabled?: boolean; icon?: Icon; variant?: 'primary' | 'secondary' | 'danger'; full?: boolean;
}) {
  const off = disabled || busy;
  const fg = variant === 'primary' ? 'white' : variant === 'danger' ? 'white' : palette.ink;
  return <Pressable onPress={onPress} disabled={off} accessibilityRole="button" accessibilityState={{ disabled: off, busy }}
    style={({ pressed }) => [s.button, variant === 'secondary' && s.buttonSecondary, variant === 'danger' && s.buttonDanger, full && { alignSelf: 'stretch' }, off && { opacity: 0.55 }, pressed && ui.pressed]}>
    {busy ? <ActivityIndicator size="small" color={fg} /> : icon ? <Ionicons name={icon} size={17} color={fg} /> : null}
    <Text style={[s.buttonText, { color: fg }]}>{busy && busyLabel ? busyLabel : label}</Text>
  </Pressable>;
}

export function Notice({ children, tone: kind = 'info', icon }: { children: ReactNode; tone?: 'info' | 'success' | 'warning'; icon?: Icon }) {
  const colors = kind === 'success' ? { bg: tone.successSoft, fg: tone.success, border: '#BBF7D0' } : kind === 'warning' ? { bg: '#FEFCE8', fg: '#A16207', border: '#FEF08A' } : { bg: tone.tealSoft, fg: palette.teal, border: '#B5E4DF' };
  return <View style={[s.notice, { backgroundColor: colors.bg, borderColor: colors.border }]}>
    <Ionicons name={icon ?? (kind === 'success' ? 'checkmark-circle' : kind === 'warning' ? 'information-circle' : 'information-circle-outline')} size={18} color={colors.fg} />
    <View style={{ flex: 1 }}>{typeof children === 'string' ? <Text style={[s.noticeText, { color: palette.ink }]}>{children}</Text> : children}</View>
  </View>;
}

export function Divider() {
  return <View style={s.divider} />;
}

export const settingsStyles = StyleSheet.create({
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: palette.ink },
  muted: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: palette.muted },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 12, color: palette.muted, letterSpacing: 0.6, textTransform: 'uppercase' },
  row: { flexDirection: 'row', gap: 12 },
});

const s = StyleSheet.create({
  card: { backgroundColor: tone.surface, borderRadius: 20, padding: 16, gap: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: tone.line, ...tone.shadow },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: tone.tealSoft },
  cardTitle: { fontFamily: fonts.bold, fontSize: 17, color: palette.ink },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { fontFamily: fonts.bold, fontSize: 13, color: palette.ink },
  hint: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: palette.muted, marginTop: 1 },
  error: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: '#DC2626' },
  input: { minHeight: 50, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, backgroundColor: tone.canvas, borderWidth: 1, borderColor: 'transparent', fontFamily: fonts.regular, fontSize: 15, color: palette.ink },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
  inputFocused: { backgroundColor: 'white', borderColor: palette.teal },
  inputInvalid: { borderColor: '#DC2626', backgroundColor: '#FEF2F2' },
  inputDisabled: { color: palette.muted, backgroundColor: '#EDF2F2' },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: tone.line },
  toggleLabel: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: palette.ink },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: tone.line },
  choiceOn: { borderColor: palette.teal, backgroundColor: '#F0FAF9' },
  choiceIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: tone.tealSoft },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, paddingHorizontal: 22, borderRadius: 14, backgroundColor: palette.teal, alignSelf: 'flex-start' },
  buttonSecondary: { backgroundColor: tone.canvas, borderWidth: 1, borderColor: tone.line },
  buttonDanger: { backgroundColor: '#DC2626' },
  buttonText: { fontFamily: fonts.bold, fontSize: 15 },
  notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12, borderRadius: 14, borderWidth: 1 },
  noticeText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: palette.border, marginVertical: 2 },
});

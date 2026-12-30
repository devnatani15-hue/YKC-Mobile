import { useState, type ReactNode } from 'react';
import { Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { fonts, palette } from '@/design-system/theme';
import { Avatar, errorMessage, feedColors, ui } from '@/features/feed/presentation/feed-ui';
import { ScreenHeader, tone, useGrid } from '@/features/network/presentation/network-ui';
import { CardButton } from '@/features/organizations/presentation/page-card';
import { Input } from '@/features/settings/presentation/settings-ui';
import type { Leader } from '../data/impact-repository';

type Icon = keyof typeof Ionicons.glyphMap;

/** Scrolling page with the back header, used by every My Impact sub-screen. */
export function ImpactPage({ title, subtitle, onRefresh, children }: { title: string; subtitle?: string; onRefresh?: () => Promise<unknown>; children: ReactNode }) {
  const { gutter } = useGrid();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => { setRefreshing(true); await onRefresh?.(); setRefreshing(false); };
  return <SafeAreaView style={i.screen} edges={['top', 'left', 'right']}>
    <ScrollView style={{ width: '100%' }} contentContainerStyle={[i.page, { paddingHorizontal: gutter }]} keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={palette.teal} /> : undefined}>
      <ScreenHeader title={title} subtitle={subtitle} fallback="/impact" />
      {children}
    </ScrollView>
  </SafeAreaView>;
}

/** Loading bars, an error with a retry, an empty note, or the content. */
export function Loadable({ query, empty, children }: { query: { isPending: boolean; error: unknown; refetch: () => unknown }; empty?: string | false; children: ReactNode }) {
  if (query.isPending) return <View style={{ gap: 12 }} accessibilityLabel="Loading">{[0, 1, 2].map(n => <View key={n} style={i.bar} />)}</View>;
  if (query.error) return <View style={[i.card, { alignItems: 'center' }]}>
    <Text style={[i.text, { textAlign: 'center' }]}>{errorMessage(query.error)}</Text>
    <CardButton label="Try again" variant="solid" onPress={() => void query.refetch()} />
  </View>;
  if (empty) return <View style={i.card}><Text style={[i.text, { textAlign: 'center', paddingVertical: 12 }]}>{empty}</Text></View>;
  return <>{children}</>;
}

export function Heading({ children }: { children: string }) {
  return <Text style={i.heading} accessibilityRole="header">{children}</Text>;
}

const STATUS: Record<string, { label: string; fg: string; bg: string }> = {
  pending: { label: 'Pending', fg: '#92400E', bg: '#FEF3C7' },
  approved: { label: 'Approved', fg: '#15803D', bg: '#DCFCE7' },
  accepted: { label: 'Accepted', fg: '#15803D', bg: '#DCFCE7' },
  waitlisted: { label: 'Waitlisted', fg: '#92400E', bg: '#FEF3C7' },
  needs_changes: { label: 'Changes needed', fg: '#92400E', bg: '#FEF3C7' },
  rejected: { label: 'Not approved', fg: '#B33636', bg: '#FBE9E9' },
  declined: { label: 'Declined', fg: '#B33636', bg: '#FBE9E9' },
};
export function StatusTag({ status, label }: { status: string; label?: string }) {
  const look = STATUS[status] ?? { label: status.charAt(0).toUpperCase() + status.slice(1).replace(/_/g, ' '), fg: palette.muted, bg: '#E6EFEF' };
  return <View style={[i.tag, { backgroundColor: look.bg }]}><Text style={[i.tagText, { color: look.fg }]}>{label ?? look.label}</Text></View>;
}

export function LinkRow({ icon, title, text, onPress, external, badge, first }: { icon: Icon; title: string; text?: string; onPress: () => void; external?: boolean; badge?: number; first?: boolean }) {
  return <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [i.linkRow, !first && i.rowLine, pressed && ui.pressed]}>
    <View style={i.linkIcon}><Ionicons name={icon} size={20} color={palette.teal} /></View>
    <View style={{ flex: 1 }}>
      <Text style={i.title}>{title}</Text>
      {text ? <Text style={i.small}>{text}</Text> : null}
    </View>
    {badge ? <View style={i.badge}><Text style={i.badgeText}>{badge}</Text></View> : null}
    <Ionicons name={external ? 'open-outline' : 'chevron-forward'} size={18} color={palette.muted} />
  </Pressable>;
}

export const points = (value: number) => value.toLocaleString('en-US');
export const hoursLabel = (value: number) => `${Math.round(value * 100) / 100} ${value === 1 ? 'hour' : 'hours'}`;

/** Winners' podium: second, first, third. */
export function Podium({ leaders, onPress }: { leaders: Leader[]; onPress: (leader: Leader) => void }) {
  const medals = ['#FFB321', '#A9B8C2', '#C98A5B'];
  const heights = [84, 60, 44];
  return <View style={i.podium}>
    {[1, 0, 2].map(place => {
      const leader = leaders[place];
      if (!leader) return <View key={place} style={{ flex: 1 }} />;
      return <Pressable key={place} onPress={() => onPress(leader)} accessibilityRole="link" accessibilityLabel={`Number ${place + 1}: ${leader.name}, ${points(leader.points)} points`} style={({ pressed }) => [i.podiumSpot, pressed && ui.pressed]}>
        <View style={[i.podiumRing, { borderColor: medals[place] }]}><Avatar uri={leader.avatar_url} name={leader.name} size={place === 0 ? 72 : 56} /></View>
        <Text style={i.podiumName} numberOfLines={2}>{leader.name}</Text>
        <Text style={i.small} numberOfLines={1}>{points(leader.points)} pts</Text>
        <View style={[i.podiumStep, { height: heights[place], backgroundColor: medals[place] }]}><Text style={i.podiumPlace}>{place + 1}</Text></View>
      </Pressable>;
    })}
  </View>;
}

export function LeaderRow({ leader, rank, first, onPress }: { leader: Leader; rank: number; first?: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="link" style={({ pressed }) => [i.leader, !first && i.rowLine, pressed && ui.pressed]}>
    <Text style={i.rank}>{rank}</Text>
    <Avatar uri={leader.avatar_url} name={leader.name} size={38} />
    <Text style={[i.title, { flex: 1 }]} numberOfLines={1}>{leader.name}</Text>
    <Text style={i.points}>{points(leader.points)}</Text>
  </Pressable>;
}

const two = (n: number) => String(n).padStart(2, '0');
export const toDay = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
const toTime = (date: Date) => `${two(date.getHours())}:${two(date.getMinutes())}`;

/** Date (YYYY-MM-DD) or time (HH:MM): native picker on phones, typed on the web preview. */
export function DateTimeField({ mode, value, onChange, label }: { mode: 'date' | 'time'; value: string; onChange: (next: string) => void; label: string }) {
  if (Platform.OS === 'web') return <Input value={value} onChangeText={onChange} placeholder={mode === 'date' ? 'YYYY-MM-DD' : 'HH:MM (24-hour)'} accessibilityLabel={label} />;
  const parsed = new Date(mode === 'date' ? `${value}T12:00:00` : `2000-01-01T${value || '09:00'}:00`);
  const current = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const maximumDate = mode === 'date' ? new Date() : undefined;
  const pick = (date?: Date) => { if (date) onChange(mode === 'date' ? toDay(date) : toTime(date)); };
  if (Platform.OS === 'ios') return <View style={{ alignSelf: 'flex-start' }}>
    <DateTimePicker value={current} mode={mode} display="compact" maximumDate={maximumDate} onChange={(event, date) => { if (event.type === 'set') pick(date); }} accessibilityLabel={label} />
  </View>;
  return <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value || 'not set'}`} style={[ui.input, { justifyContent: 'center' }]}
    onPress={() => DateTimePickerAndroid.open({ value: current, mode, maximumDate, onChange: (event, date) => { if (event.type === 'set') pick(date); } })}>
    <Text style={ui.body}>{value || 'Choose'}</Text>
  </Pressable>;
}

export const i = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tone.canvas },
  page: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingTop: 12, paddingBottom: 40, gap: 18 },
  card: { backgroundColor: 'white', borderRadius: 20, padding: 16, gap: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: tone.line },
  list: { backgroundColor: 'white', borderRadius: 20, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: tone.line },
  bar: { height: 76, borderRadius: 18, backgroundColor: '#E6EFEF' },
  heading: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: palette.ink },
  title: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 21, color: palette.ink },
  text: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: '#3E5558' },
  small: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: palette.muted },
  error: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: feedColors.danger },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  spread: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tone.line },
  tag: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  tagText: { fontFamily: fonts.bold, fontSize: 11 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, paddingHorizontal: 14, paddingVertical: 12 },
  linkIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: tone.tealSoft },
  badge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.gold },
  badgeText: { fontFamily: fonts.bold, fontSize: 11, color: palette.ink },
  leader: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 14, paddingVertical: 10 },
  rank: { width: 22, textAlign: 'center', fontFamily: fonts.bold, fontSize: 14, color: palette.muted },
  points: { fontFamily: fonts.bold, fontSize: 14, color: palette.teal },
  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  podiumSpot: { flex: 1, alignItems: 'center', gap: 3 },
  podiumRing: { borderWidth: 3, borderRadius: 999, padding: 2 },
  podiumName: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18, color: palette.ink, textAlign: 'center' },
  podiumStep: { alignSelf: 'stretch', marginTop: 6, borderTopLeftRadius: 12, borderTopRightRadius: 12, alignItems: 'center', justifyContent: 'center' },
  podiumPlace: { fontFamily: fonts.bold, fontSize: 20, color: palette.ink },
});

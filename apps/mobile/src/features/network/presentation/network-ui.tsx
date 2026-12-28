import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { useRouter, type Href } from 'expo-router';
import { fonts, palette } from '@/design-system/theme';
import { OptionRow, Sheet, ui } from '@/features/feed/presentation/feed-ui';

type Icon = keyof typeof Ionicons.glyphMap;

/** Shared look for Members and Connections. */
export const tone = {
  surface: '#FFFFFF',
  canvas: '#F4F8F8',
  line: '#E3ECEC',
  soft: '#EAF4F3',
  tealSoft: '#E0F5F3',
  success: '#15803D',
  successSoft: '#DCFCE7',
  shadow: { shadowColor: '#0B2E30', shadowOpacity: 0.07, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
};

/**
 * Responsive grid: one column on phones, two on tablets and small laptops, three on wide
 * screens. Gutters and the reading width grow with the screen.
 */
export function useGrid() {
  const { width } = useWindowDimensions();
  const columns = width >= 1100 ? 3 : width >= 700 ? 2 : 1;
  const gutter = width < 360 ? 12 : width < 700 ? 16 : 24;
  const gap = columns > 1 ? 18 : 14;
  const contentWidth = Math.min(width, columns === 3 ? 1200 : columns === 2 ? 920 : 640);
  const itemWidth = (contentWidth - gutter * 2 - gap * (columns - 1)) / columns;
  return { width, columns, gutter, gap, contentWidth, itemWidth, wide: columns > 1, compact: width < 360 };
}

/** Large title with a round back button and an optional action on the right. */
export function ScreenHeader({ title, subtitle, fallback, right }: { title: string; subtitle?: string; fallback: Href; right?: ReactNode }) {
  const router = useRouter();
  const { wide, compact } = useGrid();
  return <View style={[s.header, wide && s.headerWide]}>
    <View style={s.headerMain}>
      <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback))} hitSlop={8} accessibilityRole="button" accessibilityLabel="Back" style={({ pressed }) => [s.back, pressed && ui.pressed]}>
        <Ionicons name="chevron-back" size={22} color={palette.ink} />
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={[s.title, compact && { fontSize: 24 }, wide && { fontSize: 32 }]} accessibilityRole="header">{title}</Text>
        {subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}
      </View>
    </View>
    {right ? <View style={wide ? undefined : s.headerRight}>{right}</View> : null}
  </View>;
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (text: string) => void; placeholder: string }) {
  const [focused, setFocused] = useState(false);
  return <View style={[s.search, focused && s.searchFocused]}>
    <Ionicons name="search" size={18} color={focused ? palette.teal : palette.muted} />
    <TextInput value={value} onChangeText={onChange} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} placeholder={placeholder} placeholderTextColor={palette.muted} style={s.searchInput} autoCorrect={false} autoCapitalize="none" returnKeyType="search" accessibilityLabel={placeholder} />
    {value ? <Pressable onPress={() => onChange('')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear search"><Ionicons name="close-circle" size={18} color={palette.muted} /></Pressable> : null}
  </View>;
}

/**
 * Pill chips, one selected. `solid` (teal) for the main choice, `soft` (mint) for filters.
 * Scrolls sideways on phones; wraps onto more lines when `wrap` is set (wide screens).
 */
export function ChipRow<T extends string | number>({ options, value, onChange, variant = 'solid', wrap }: { options: { value: T; label: string; icon?: Icon; badge?: number }[]; value: T; onChange: (next: T) => void; variant?: 'solid' | 'soft'; wrap?: boolean }) {
  const chips = options.map(option => {
    const on = option.value === value;
    const fg = on ? (variant === 'solid' ? 'white' : palette.teal) : palette.ink;
    return <Pressable key={String(option.value)} onPress={() => onChange(option.value)} accessibilityRole="button" accessibilityState={{ selected: on }} style={({ pressed }) => [s.chip, on && (variant === 'solid' ? s.chipSolid : s.chipSoft), pressed && ui.pressed]}>
      {option.icon ? <Ionicons name={option.icon} size={15} color={fg} /> : null}
      <Text style={[s.chipText, { color: fg }]}>{option.label}</Text>
      {option.badge ? <View style={[s.badge, on && variant === 'solid' && { backgroundColor: 'white' }]}><Text style={[s.badgeText, on && variant === 'solid' && { color: palette.teal }]}>{option.badge}</Text></View> : null}
    </Pressable>;
  });
  if (wrap) return <View style={[s.chips, { flexWrap: 'wrap' }]}>{chips}</View>;
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>{chips}</ScrollView>;
}

/** Segmented tabs with counts (web: the Connections tab bar). Fills the width when there is room. */
export function SegmentedTabs<T extends string>({ tabs, value, onChange, stretch }: { tabs: { value: T; label: string; icon: Icon; count?: number }[]; value: T; onChange: (next: T) => void; stretch?: boolean }) {
  const items = tabs.map(tab => {
    const on = tab.value === value;
    return <Pressable key={tab.value} onPress={() => onChange(tab.value)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[s.segment, stretch && { flex: 1 }, on && s.segmentOn]}>
      <Ionicons name={tab.icon} size={16} color={on ? palette.teal : palette.muted} />
      <Text style={[s.segmentText, on && { color: palette.ink }]} numberOfLines={1}>{tab.label}</Text>
      {tab.count ? <View style={[s.badge, on && { backgroundColor: palette.teal }]}><Text style={[s.badgeText, on && { color: 'white' }]}>{tab.count}</Text></View> : null}
    </Pressable>;
  });
  return <View style={s.segmentTrack} accessibilityRole="tablist">
    {stretch ? <View style={{ flexDirection: 'row', gap: 4 }}>{items}</View>
      : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4 }}>{items}</ScrollView>}
  </View>;
}

/** Labelled dropdown that opens a bottom sheet of options (web: <select>). */
export function SelectField<T extends string | number>({ label, value, options, onChange, icon }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (next: T) => void; icon?: Icon }) {
  const [open, setOpen] = useState(false);
  const current = options.find(o => o.value === value);
  return <>
    <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`${label}: ${current?.label ?? ''}`} style={({ pressed }) => [s.select, pressed && ui.pressed]}>
      {icon ? <Ionicons name={icon} size={16} color={palette.teal} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={s.selectLabel}>{label}</Text>
        <Text style={s.selectValue} numberOfLines={1}>{current?.label ?? '—'}</Text>
      </View>
      <Ionicons name="chevron-down" size={16} color={palette.muted} />
    </Pressable>
    <Sheet visible={open} onClose={() => setOpen(false)} title={label}>
      {options.map(o => <OptionRow key={String(o.value)} label={o.label} selected={o.value === value} onPress={() => { onChange(o.value); setOpen(false); }} />)}
    </Sheet>
  </>;
}

export function SectionLabel({ icon, children, right }: { icon?: Icon; children: ReactNode; right?: ReactNode }) {
  return <View style={s.sectionLabel}>
    {icon ? <Ionicons name={icon} size={14} color={palette.muted} /> : null}
    <Text style={s.sectionLabelText}>{children}</Text>
    {right ? <View style={{ marginLeft: 'auto' }}>{right}</View> : null}
  </View>;
}

/** White rounded panel with a soft shadow. */
export function Panel({ children, style }: { children: ReactNode; style?: object }) {
  return <View style={[s.panel, style]}>{children}</View>;
}

export function EmptyState({ icon, title, children }: { icon: Icon; title?: string; children?: ReactNode }) {
  return <View style={s.empty}>
    <View style={s.emptyIcon}><Ionicons name={icon} size={30} color={palette.teal} /></View>
    {title ? <Text style={s.emptyTitle}>{title}</Text> : null}
    <View style={{ alignItems: 'center', gap: 6 }}>{children}</View>
  </View>;
}

/** Gently pulsing placeholder cards in the grid while results load. */
export function SkeletonGrid({ count = 6, variant = 'member' }: { count?: number; variant?: 'member' | 'row' }) {
  const { itemWidth, gap, columns } = useGrid();
  const [pulse] = useState(() => new Animated.Value(0.55));
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(pulse, { toValue: 0.55, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  const n = variant === 'row' ? Math.max(3, columns) : Math.max(count, columns * 2);
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }} accessibilityLabel="Loading" accessibilityRole="progressbar">
    {Array.from({ length: n }, (_, i) => <Animated.View key={i} style={[s.skeleton, { width: itemWidth, opacity: pulse }]}>
      {variant === 'member' ? <View style={s.skeletonCover} /> : null}
      <View style={{ padding: 16, gap: 10, paddingTop: variant === 'member' ? 44 : 16 }}>
        <View style={[s.skeletonBar, { width: '55%', height: 14 }]} />
        <View style={[s.skeletonBar, { width: '35%' }]} />
        <View style={[s.skeletonBar, { width: '90%' }]} />
        {variant === 'member' ? <View style={[s.skeletonBar, { height: 40, borderRadius: 12, marginTop: 8 }]} /> : null}
      </View>
    </Animated.View>)}
  </View>;
}

/** Current position after asking for permission; throws a message the screen can show. */
export async function currentPosition(): Promise<{ lat: number; lng: number }> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) throw new Error('Unable to get your location. Please allow location access.');
  const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return { lat: position.coords.latitude, lng: position.coords.longitude };
}

export const s = StyleSheet.create({
  header: { gap: 14 },
  headerWide: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerMain: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, flexShrink: 1 },
  headerRight: { alignSelf: 'stretch' },
  back: { width: 40, height: 40, borderRadius: 20, backgroundColor: tone.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: tone.line, marginTop: 2 },
  title: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 36, color: palette.ink, letterSpacing: -0.4 },
  subtitle: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: palette.muted, marginTop: 2 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: 14, borderRadius: 16, backgroundColor: tone.canvas, borderWidth: 1, borderColor: 'transparent' },
  searchFocused: { backgroundColor: 'white', borderColor: palette.teal },
  searchInput: { flex: 1, minHeight: 48, fontFamily: fonts.regular, fontSize: 15, color: palette.ink },
  chips: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, minHeight: 38, borderRadius: 999, backgroundColor: tone.surface, borderWidth: 1, borderColor: tone.line },
  chipSolid: { backgroundColor: palette.teal, borderColor: palette.teal },
  chipSoft: { backgroundColor: tone.tealSoft, borderColor: '#9ED8D2' },
  chipText: { fontFamily: fonts.bold, fontSize: 13 },
  badge: { minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: tone.soft },
  badgeText: { fontFamily: fonts.bold, fontSize: 11, color: palette.teal },
  segmentTrack: { padding: 4, borderRadius: 16, backgroundColor: '#E6EFEF' },
  segment: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 42, paddingHorizontal: 14, borderRadius: 12 },
  segmentOn: { backgroundColor: 'white', ...tone.shadow, shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } },
  segmentText: { fontFamily: fonts.bold, fontSize: 13, color: palette.muted },
  select: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 14, backgroundColor: tone.canvas },
  selectLabel: { fontFamily: fonts.regular, fontSize: 11, color: palette.muted },
  selectValue: { fontFamily: fonts.bold, fontSize: 14, color: palette.ink },
  sectionLabel: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  sectionLabelText: { fontFamily: fonts.bold, fontSize: 12, color: palette.muted, letterSpacing: 0.6, textTransform: 'uppercase' },
  panel: { backgroundColor: tone.surface, borderRadius: 22, padding: 16, gap: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: tone.line, ...tone.shadow },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 48, paddingHorizontal: 24, borderRadius: 22, backgroundColor: tone.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: tone.line },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: tone.tealSoft, marginBottom: 4 },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 18, color: palette.ink },
  skeleton: { borderRadius: 22, backgroundColor: tone.surface, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: tone.line },
  skeletonCover: { height: 88, backgroundColor: '#E8F0F0' },
  skeletonBar: { height: 10, borderRadius: 6, backgroundColor: '#E8F0F0' },
});

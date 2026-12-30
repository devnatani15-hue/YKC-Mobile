import { useMemo, useState, type ReactNode } from 'react';
import { Image, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fonts, palette } from '@/design-system/theme';
import { siteUrl } from '@/features/feed/data/web-api';
import { OptionRow, Sheet, feedColors, ui } from '@/features/feed/presentation/feed-ui';
import { stripHtml } from '@/features/network/domain/members';
import { s as net, tone } from '@/features/network/presentation/network-ui';
import { pageTypeBadge, type OrgPage } from '../domain/pages';

type Icon = keyof typeof Ionicons.glyphMap;

/** Page profiles, management and the shop live on the website for now. */
export const openOnWebsite = (path: string) => { void Linking.openURL(siteUrl(path)).catch(() => {}); };

/**
 * Page card shared by My Pages and the directory (web: the cards in app/dashboard/pages and
 * components/pages/UnifiedDirectory): wide cover (1200 × 630 framing, falls back to the logo,
 * then the initial), type badge, inactive / category badges, verified tick, two lines of
 * description, followers and rating, then the screen's own actions.
 */
export function PageCard({ page, width, category, categoryOnCover, onPress, children }: {
  page: OrgPage; width: number; category: string | null; categoryOnCover?: boolean; onPress?: () => void; children?: ReactNode;
}) {
  const description = stripHtml(page.description);
  const cover = page.cover_image_url || page.logo_url;
  const body = <>
    <View style={s.cover}>
      {cover
        ? <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
        : <Text style={s.initial}>{page.name.charAt(0).toUpperCase()}</Text>}
      <View style={[s.badge, s.badgeRight, { backgroundColor: page.page_type === 'business' ? palette.teal : feedColors.secondaryDark }]}>
        <Text style={s.badgeText} numberOfLines={1}>{pageTypeBadge(page)}</Text>
      </View>
      {!page.is_active
        ? <View style={[s.badge, s.badgeLeft, { backgroundColor: '#6B7280' }]}><Text style={s.badgeText}>Inactive</Text></View>
        : categoryOnCover && category
          ? <View style={[s.badge, s.badgeLeft, { backgroundColor: 'rgba(255,255,255,0.94)' }]}><Text style={[s.badgeText, { color: palette.ink }]} numberOfLines={1}>{category}</Text></View>
          : null}
    </View>
    <View style={s.body}>
      <View style={s.titleRow}>
        <Text style={s.name} numberOfLines={2}>{page.name}</Text>
        {page.is_verified ? <Ionicons name="checkmark-circle" size={20} color={palette.teal} accessibilityLabel="Verified" /> : null}
      </View>
      <Text style={s.description} numberOfLines={2}>{description || 'No description'}</Text>
      {!categoryOnCover && category ? <View style={s.categoryPill}><Text style={s.categoryText}>{category}</Text></View> : null}
      <View style={s.stats}>
        <View style={s.stat}>
          <Ionicons name="people-outline" size={15} color={palette.muted} />
          <Text style={s.statText}>{page.followers_count ?? 0} followers</Text>
        </View>
        {(page.reviews_count ?? 0) > 0 ? <View style={s.stat}>
          <Ionicons name="star" size={14} color={feedColors.secondary} />
          <Text style={s.statText}>{(page.average_rating ?? 0).toFixed(1)} ({page.reviews_count})</Text>
        </View> : null}
      </View>
      {children}
    </View>
  </>;
  return onPress
    ? <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={`Open ${page.name}`} style={({ pressed }) => [s.card, { width }, pressed && { opacity: 0.92 }]}>{body}</Pressable>
    : <View style={[s.card, { width }]}>{body}</View>;
}

/** Outline / ghost / solid buttons for the card actions. */
export function CardButton({ label, icon, onPress, variant = 'outline', flex, accessibilityLabel, disabled }: {
  label?: string; icon?: Icon; onPress: () => void; variant?: 'outline' | 'ghost' | 'solid' | 'muted'; flex?: boolean; accessibilityLabel?: string; disabled?: boolean;
}) {
  const fg = variant === 'solid' ? 'white' : palette.ink;
  return <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label}
    style={({ pressed }) => [s.button, variant === 'outline' && s.buttonOutline, variant === 'ghost' && s.buttonGhost, variant === 'solid' && s.buttonSolid, variant === 'muted' && s.buttonMuted,
      flex && { flex: 1 }, !label && { width: 44, paddingHorizontal: 0 }, disabled && { opacity: 0.55 }, pressed && ui.pressed]}>
    {icon ? <Ionicons name={icon} size={17} color={fg} /> : null}
    {label ? <Text style={[s.buttonText, { color: fg }]}>{label}</Text> : null}
  </Pressable>;
}

/** Header action (Page invitations, Create Page, …): wraps under the title on phones. */
export function HeaderAction({ label, icon, onPress, primary }: { label: string; icon: Icon; onPress: () => void; primary?: boolean }) {
  return <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.action, primary && s.actionPrimary, pressed && ui.pressed]}>
    <Ionicons name={icon} size={16} color={primary ? 'white' : palette.ink} />
    <Text style={[s.actionText, primary && { color: 'white' }]}>{label}</Text>
  </Pressable>;
}

/**
 * Dropdown with a search box in its sheet, for long lists such as states and cities
 * (web: SearchSelect).
 */
export function SearchPickerField({ label, placeholder, value, options, onChange, disabled, emptyMessage, icon }: {
  label: string; placeholder: string; value: string; options: { value: string; label: string }[]; onChange: (next: string) => void;
  disabled?: boolean; emptyMessage: string; icon?: Icon;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const current = options.find(o => o.value === value);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter(o => o.label.toLowerCase().includes(q)) : options;
  }, [options, query]);
  const close = () => { setOpen(false); setQuery(''); };
  return <>
    <View>
      <Pressable onPress={() => setOpen(true)} disabled={disabled} accessibilityRole="button" accessibilityLabel={`${label}: ${current?.label ?? placeholder}`}
        style={({ pressed }) => [net.select, disabled && { opacity: 0.5 }, pressed && ui.pressed]}>
        {icon ? <Ionicons name={icon} size={16} color={palette.teal} /> : null}
        <View style={{ flex: 1 }}>
          <Text style={net.selectLabel}>{label}</Text>
          <Text style={[net.selectValue, !current && { color: palette.muted, fontFamily: fonts.regular }]} numberOfLines={1}>{current?.label ?? placeholder}</Text>
        </View>
        {current ? <View style={{ width: 24 }} /> : <Ionicons name="chevron-down" size={16} color={palette.muted} />}
      </Pressable>
      {current ? <Pressable onPress={() => onChange('')} disabled={disabled} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Clear ${label}`} style={s.clearOption}>
        <Ionicons name="close-circle" size={18} color={palette.muted} />
      </Pressable> : null}
    </View>
    <Sheet visible={open} onClose={close} title={label}>
      <View style={[net.search, { marginBottom: 8 }]}>
        <Ionicons name="search" size={18} color={palette.muted} />
        <TextInput value={query} onChangeText={setQuery} placeholder={`Search ${label.toLowerCase()}`} placeholderTextColor={palette.muted} style={net.searchInput} autoCorrect={false} accessibilityLabel={`Search ${label}`} />
      </View>
      {shown.length === 0 ? <Text style={s.emptyOptions}>{emptyMessage}</Text> : null}
      {shown.map(o => <OptionRow key={o.value} label={o.label} selected={o.value === value} onPress={() => { onChange(o.value); close(); }} />)}
    </Sheet>
  </>;
}

const s = StyleSheet.create({
  card: { backgroundColor: tone.surface, borderRadius: 20, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: tone.line, ...tone.shadow },
  cover: { width: '100%', aspectRatio: 1200 / 630, backgroundColor: palette.teal, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  initial: { fontFamily: fonts.bold, fontSize: 56, color: 'white', opacity: 0.5 },
  badge: { position: 'absolute', top: 12, maxWidth: '60%', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeRight: { right: 12 },
  badgeLeft: { left: 12, maxWidth: '45%' },
  badgeText: { fontFamily: fonts.bold, fontSize: 11, color: 'white' },
  body: { padding: 16, gap: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  name: { flex: 1, fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: palette.ink },
  description: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: palette.muted },
  categoryPill: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, backgroundColor: tone.canvas },
  categoryText: { fontFamily: fonts.bold, fontSize: 12, color: palette.muted },
  stats: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  statText: { fontFamily: fonts.regular, fontSize: 13, color: palette.muted },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: 12 },
  buttonOutline: { borderWidth: 1, borderColor: palette.teal, backgroundColor: 'white' },
  buttonGhost: { backgroundColor: tone.canvas },
  buttonSolid: { backgroundColor: palette.teal },
  buttonMuted: { backgroundColor: tone.canvas, borderWidth: 1, borderColor: tone.line },
  buttonText: { fontFamily: fonts.bold, fontSize: 14 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 42, paddingHorizontal: 14, borderRadius: 12, backgroundColor: 'white', borderWidth: 1, borderColor: tone.line },
  actionPrimary: { backgroundColor: palette.teal, borderColor: palette.teal },
  actionText: { fontFamily: fonts.bold, fontSize: 13, color: palette.ink },
  clearOption: { position: 'absolute', right: 8, top: 0, bottom: 0, width: 32, alignItems: 'center', justifyContent: 'center' },
  emptyOptions: { fontFamily: fonts.regular, fontSize: 14, color: palette.muted, textAlign: 'center', paddingVertical: 24 },
});

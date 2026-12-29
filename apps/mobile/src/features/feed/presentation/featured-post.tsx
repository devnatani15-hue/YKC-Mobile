import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fonts, palette } from '@/design-system/theme';
import { featuredLink, featuredRows, type FeaturedConfig, type FeaturedFieldType, type FeaturedMeta } from '../domain/featured';
import { ui } from './feed-ui';

const ICONS: Partial<Record<FeaturedFieldType, keyof typeof Ionicons.glyphMap>> = {
  date: 'calendar-outline', start_time: 'time-outline', end_time: 'time-outline', location: 'location-outline', price: 'pricetag-outline',
};

/** Featured Page post details: label, image, date/time, address, price and link (web: FeaturedPostFeedCard). */
export function FeaturedPostCard({ config, meta, image }: { config: FeaturedConfig; meta: FeaturedMeta; image: string | null }) {
  const link = featuredLink(meta.link);
  return <View style={s.card}>
    {image ? <Image source={{ uri: image }} style={s.image} resizeMode="cover" /> : null}
    <View style={s.body}>
      <View style={s.label}><Text style={s.labelText}>{config.tab_label}</Text></View>
      {featuredRows(config, meta).map(row => <View key={row.type} style={s.row}>
        <Ionicons name={ICONS[row.type] ?? 'ellipse-outline'} size={16} color={palette.teal} style={{ marginTop: 2 }} />
        <Text style={[ui.body, s.rowText]}><Text style={ui.bold}>{row.label}: </Text>{row.value}</Text>
      </View>)}
      {link ? <FeaturedLink url={link} label={config.cta_label} /> : null}
    </View>
  </View>;
}

export function FeaturedLink({ url, label = 'Learn More' }: { url: string; label?: string }) {
  return <Pressable onPress={() => void Linking.openURL(url).catch(() => {})} accessibilityRole="link" style={({ pressed }) => [ui.primaryButton, s.cta, pressed && ui.pressed]}>
    <Text style={[ui.primaryButtonText, { fontSize: 14 }]}>{label || 'Learn More'}</Text>
  </Pressable>;
}

const s = StyleSheet.create({
  card: { borderWidth: 1, borderColor: palette.border, borderRadius: 14, overflow: 'hidden' },
  image: { width: '100%', aspectRatio: 1.6, backgroundColor: palette.mint },
  body: { padding: 14, gap: 8 },
  label: { alignSelf: 'flex-start', backgroundColor: palette.mint, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  labelText: { fontFamily: fonts.bold, fontSize: 12, color: palette.teal },
  row: { flexDirection: 'row', gap: 8 },
  rowText: { flex: 1, fontSize: 14, lineHeight: 20 },
  cta: { alignSelf: 'flex-start', marginTop: 4 },
});

import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { openScreen } from '@/design-system/navigation';
import { ScreenShell } from '@/design-system/screen-shell';
import { fonts, palette } from '@/design-system/theme';
import { Avatar } from '@/features/feed/presentation/feed-ui';
import { useMemberName } from '@/features/identity/presentation/use-member-name';
import { tone } from '@/features/network/presentation/network-ui';

type Icon = keyof typeof Ionicons.glyphMap;

const POST_TYPES: { label: string; icon: Icon; href: Href }[] = [
  { label: 'Photo', icon: 'image-outline', href: '/compose?attach=photo' },
  { label: 'Video', icon: 'videocam-outline', href: '/compose?attach=video' },
  { label: 'Video link', icon: 'link-outline', href: '/compose?link=1' },
  { label: 'Quote', icon: 'chatbox-ellipses-outline', href: '/compose?mode=quote' },
];

/** `screen` ids go through openScreen, so a row picks up its real feature once navigation.ts maps it. */
const COMMUNITY: { label: string; hint: string; icon: Icon; screen: string }[] = [
  { label: 'Share a story', hint: 'Tell a longer story about kindness', icon: 'book-outline', screen: '86' },
  { label: 'Community help', hint: 'Ask for help or offer a hand', icon: 'heart-outline', screen: '87' },
  { label: 'Create a group', hint: 'Bring people together around an interest', icon: 'people-outline', screen: '57' },
  { label: 'Create a page', hint: 'For a business or non-profit', icon: 'business-outline', screen: '55' },
];

export function Screen() {
  const router = useRouter();
  const { firstName, displayName, avatarUrl } = useMemberName();
  return <ScreenShell>
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <View style={s.titleRow}>
        <Text style={s.title} accessibilityRole="header">Create</Text>
        <Pressable accessibilityRole="button" onPress={() => openScreen('51')} style={({ pressed }) => [s.drafts, pressed && s.pressed]}>
          <Ionicons name="document-text-outline" size={16} color={palette.teal} />
          <Text style={s.draftsText}>My drafts</Text>
        </Pressable>
      </View>

      <View style={s.card}>
        <Pressable accessibilityRole="button" accessibilityLabel="Create a post" onPress={() => router.push('/compose')} style={({ pressed }) => [s.prompt, pressed && s.pressed]}>
          <Avatar uri={avatarUrl} name={displayName} size={44} />
          <View style={s.promptBox}><Text style={s.promptText} numberOfLines={1}>{firstName ? `What’s new, ${firstName}?` : 'What’s new?'}</Text></View>
        </Pressable>
        <View style={s.grid}>
          {POST_TYPES.map(item => <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={`Create a post: ${item.label}`} onPress={() => router.push(item.href)} style={({ pressed }) => [s.tile, pressed && s.pressed]}>
            <Ionicons name={item.icon} size={24} color={palette.teal} />
            <Text style={s.tileText} numberOfLines={1}>{item.label}</Text>
          </Pressable>)}
        </View>
      </View>

      <Text style={s.section} accessibilityRole="header">Build your community</Text>
      <View style={[s.card, s.list]}>
        {COMMUNITY.map((item, index) => <Pressable key={item.label} accessibilityRole="button" onPress={() => openScreen(item.screen)} style={({ pressed }) => [s.row, index > 0 && s.rowLine, pressed && s.pressed]}>
          <View style={s.rowIcon}><Ionicons name={item.icon} size={20} color={palette.teal} /></View>
          <View style={s.rowBody}>
            <Text style={s.rowTitle}>{item.label}</Text>
            <Text style={s.rowHint}>{item.hint}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={palette.muted} />
        </Pressable>)}
      </View>

      <Pressable accessibilityRole="button" onPress={() => openScreen('13')} style={({ pressed }) => [s.banner, pressed && s.pressed]}>
        <View style={s.bannerIcon}><Ionicons name="sparkles-outline" size={22} color="white" /></View>
        <View style={s.rowBody}>
          <Text style={s.bannerTitle}>YKC Create</Text>
          <Text style={s.bannerText}>Share updates and events from a page you manage.</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color="white" />
      </Pressable>
    </ScrollView>
  </ScreenShell>;
}

const s = StyleSheet.create({
  content: { padding: 16, paddingBottom: 40 },
  pressed: { opacity: 0.65 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  title: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 34, color: palette.ink },
  drafts: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: 'white', borderWidth: 1, borderColor: tone.line },
  draftsText: { fontFamily: fonts.bold, fontSize: 13, color: palette.teal },
  card: { backgroundColor: 'white', borderRadius: 20, padding: 16, borderWidth: 1, borderColor: tone.line },
  prompt: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  promptBox: { flex: 1, minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 24, backgroundColor: tone.canvas, borderWidth: 1, borderColor: tone.line },
  promptText: { fontFamily: fonts.regular, fontSize: 14, color: palette.muted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
  tile: { flexBasis: '45%', flexGrow: 1, minHeight: 80, alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 16, backgroundColor: palette.mint },
  tileText: { fontFamily: fonts.bold, fontSize: 12, color: palette.ink },
  section: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 26, color: palette.ink, marginTop: 26, marginBottom: 12 },
  list: { paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  rowLine: { borderTopWidth: 1, borderTopColor: tone.line },
  rowIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.mint },
  rowBody: { flex: 1 },
  rowTitle: { fontFamily: fonts.bold, fontSize: 15, lineHeight: 22, color: palette.ink },
  rowHint: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: palette.muted },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 20, padding: 16, borderRadius: 20, backgroundColor: palette.teal },
  bannerIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
  bannerTitle: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 23, color: 'white' },
  bannerText: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 18, color: 'white' },
});

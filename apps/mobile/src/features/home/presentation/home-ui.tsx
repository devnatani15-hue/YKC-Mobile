import type { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { fonts, palette } from '@/design-system/theme';
import { Avatar, errorMessage, ui } from '@/features/feed/presentation/feed-ui';
import { isVideoUrl } from '@/features/feed/domain/activity-feed';
import { relativeTime } from '@/features/network/domain/members';
import { tone } from '@/features/network/presentation/network-ui';
import { openOnWebsite } from '@/features/organizations/presentation/page-card';
import { discussionPath, postAuthor, postTitle, type Discussion, type HomePost } from '../data/home-repository';

type Icon = keyof typeof Ionicons.glyphMap;
export interface QueryLike { isPending: boolean; error: unknown; refetch: () => unknown }

/** White card with a title, an optional filter row and a "see all" link. */
export function HomeCard({ title, icon, badge, filters, more, children }: { title: string; icon: Icon; badge?: number; filters?: ReactNode; more?: { label: string; onPress: () => void; external?: boolean }; children: ReactNode }) {
  return <View style={h.card}>
    <View style={h.head}>
      <View style={h.headIcon}><Ionicons name={icon} size={18} color={palette.teal} /></View>
      <Text style={h.title} accessibilityRole="header">{title}</Text>
      {badge ? <View style={h.badge}><Text style={h.badgeText}>{badge}</Text></View> : null}
    </View>
    {filters}
    <View>{children}</View>
    {more ? <Pressable onPress={more.onPress} hitSlop={6} accessibilityRole="button" style={({ pressed }) => [h.more, pressed && ui.pressed]}>
      <Text style={h.moreText}>{more.label}</Text>
      <Ionicons name={more.external ? 'open-outline' : 'chevron-forward'} size={15} color={palette.teal} />
    </Pressable> : null}
  </View>;
}

/** Loading bars, a retry, an empty note with a next step, or the rows. */
export function HomeRows({ query, empty, action, children }: { query: QueryLike; empty: string | false; action?: { label: string; onPress: () => void }; children: ReactNode }) {
  if (query.isPending) return <View style={{ gap: 10 }} accessibilityLabel="Loading">{[0, 1].map(n => <View key={n} style={h.bar} />)}</View>;
  if (query.error || empty) return <View style={h.note}>
    <Text style={h.muted}>{query.error ? errorMessage(query.error, 'This section couldn’t be loaded.') : empty}</Text>
    {query.error ? <Pressable onPress={() => void query.refetch()} hitSlop={8} accessibilityRole="button"><Text style={h.moreText}>Try again</Text></Pressable>
      : action ? <Pressable onPress={action.onPress} hitSlop={8} accessibilityRole="button"><Text style={h.moreText}>{action.label}</Text></Pressable> : null}
  </View>;
  return <>{children}</>;
}

/** Picture, title and one line of detail, with an optional button on the right. */
export function HomeRow({ first, avatar, icon, title, detail, onPress, right, label }: { first?: boolean; avatar?: { uri: string | null; name: string }; icon?: Icon; title: string; detail?: string | null; onPress: () => void; right?: ReactNode; label?: string }) {
  return <View style={[h.row, !first && h.line]}>
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label ?? title} style={({ pressed }) => [h.rowMain, pressed && ui.pressed]}>
      {avatar ? <Avatar uri={avatar.uri} name={avatar.name} size={42} /> : <View style={h.rowIcon}><Ionicons name={icon ?? 'ellipse-outline'} size={20} color={palette.teal} /></View>}
      <View style={{ flex: 1 }}>
        <Text style={h.rowTitle} numberOfLines={2}>{title}</Text>
        {detail ? <Text style={h.muted} numberOfLines={1}>{detail}</Text> : null}
      </View>
    </Pressable>
    {right}
  </View>;
}

export function SmallButton({ label, onPress, disabled, quiet, accessibilityLabel }: { label: string; onPress: () => void; disabled?: boolean; quiet?: boolean; accessibilityLabel: string }) {
  return <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={({ pressed }) => [h.small, quiet && h.smallQuiet, disabled && { opacity: 0.55 }, pressed && ui.pressed]}>
    <Text style={[h.smallText, quiet && { color: palette.ink }]}>{label}</Text>
  </Pressable>;
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** A post in a list; opens the full post with its reactions and comments. */
export function PostRow({ post, first, group }: { post: HomePost; first?: boolean; group?: boolean }) {
  const router = useRouter();
  const author = postAuthor(post);
  const image = [...(post.media_urls ?? []), post.story?.featured_image_url, post.event?.featured_image_url].find(url => url && !isVideoUrl(url));
  const open = () => router.push(`/post/${post.id}`);
  return <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`Post by ${author.name}: ${postTitle(post)}`} style={({ pressed }) => [h.post, !first && h.line, pressed && ui.pressed]}>
    <Avatar uri={author.avatar} name={author.name} size={40} />
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={h.muted} numberOfLines={1}><Text style={h.name}>{author.name}</Text>{(group ? post.group?.name : author.relation) ? ` · ${group ? post.group?.name : author.relation}` : ''}</Text>
      <Text style={h.postText} numberOfLines={2}>{postTitle(post)}</Text>
      <Text style={h.muted}>{relativeTime(post.created_at)} · {count(post.comment_count ?? 0, 'comment', 'comments')}</Text>
    </View>
    {image ? <Image source={{ uri: image }} style={h.thumb} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
  </Pressable>;
}

export function DiscussionRow({ item, first }: { item: Discussion; first?: boolean }) {
  return <HomeRow first={first} icon="chatbubbles-outline" title={item.title?.trim() || 'Untitled discussion'}
    detail={[item.group?.name || item.forum_title, relativeTime(item.activity_at), count(item.reply_count ?? 0, 'reply', 'replies')].filter(Boolean).join(' · ')}
    onPress={() => openOnWebsite(discussionPath(item))} />;
}

export const h = StyleSheet.create({
  card: { padding: 16, gap: 12, borderRadius: 22, backgroundColor: 'white', borderWidth: StyleSheet.hairlineWidth, borderColor: tone.line },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: tone.tealSoft },
  title: { flex: 1, fontFamily: fonts.bold, fontSize: 17, lineHeight: 23, color: palette.ink },
  badge: { minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.gold },
  badgeText: { fontFamily: fonts.bold, fontSize: 12, color: palette.ink },
  more: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', minHeight: 28 },
  moreText: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 19, color: palette.teal },
  bar: { height: 52, borderRadius: 14, backgroundColor: '#EDF3F3' },
  note: { gap: 8, paddingVertical: 4 },
  muted: { fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 18, color: palette.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 62 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tone.line },
  rowIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: tone.tealSoft },
  rowTitle: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: palette.ink },
  small: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 10, backgroundColor: palette.teal },
  smallQuiet: { backgroundColor: tone.canvas },
  smallText: { fontFamily: fonts.bold, fontSize: 13, color: 'white' },
  post: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12 },
  name: { fontFamily: fonts.bold, color: palette.ink },
  postText: { fontFamily: fonts.regular, fontSize: 14.5, lineHeight: 21, color: palette.ink },
  thumb: { width: 58, height: 58, borderRadius: 12, backgroundColor: tone.tealSoft },
});

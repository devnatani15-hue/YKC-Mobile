import { useCallback, useMemo, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type ListViewToken,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { VideoView } from 'expo-video';
import { useEvent } from 'expo';
import { fonts } from '@/design-system/theme';
import {
  REACTIONS,
  displayName,
  embedUrlFor,
  isEmbeddableVideoPreview,
  isVideoUrl,
  reactionFor,
  timeAgo,
  totalReactions,
  type FeedItem,
  reelRatio,
} from '../domain/activity-feed';
import { siteUrl } from '../data/web-api';
import { CommentsSheet } from './comments-sheet';
import { Avatar } from './feed-ui';
import { VideoCover, haptic, useControlledPlayer, useHeartBurst, useTaps } from './media';
import { ShareSheet } from './post-card';
import { usePostReaction } from './use-post-reaction';

const nativeDriver = Platform.OS !== 'web';

/** What a reel plays: the post's (or shared post's) first uploaded video, else an embeddable link. */
export function reelSourceOf(item: FeedItem): { kind: 'file'; url: string } | { kind: 'embed'; url: string; image?: string; title?: string; host: string } | null {
  const file = (item.media_urls ?? []).find(isVideoUrl) ?? (item.shared_post?.media_urls ?? []).find(isVideoUrl);
  if (file) return { kind: 'file', url: file };
  const preview = isEmbeddableVideoPreview(item.link_preview) ? item.link_preview : isEmbeddableVideoPreview(item.shared_post?.link_preview) ? item.shared_post!.link_preview! : null;
  if (!preview) return null;
  const url = preview.url || embedUrlFor(preview) || '';
  const host = url.match(/^https?:\/\/([^/?#]+)/i)?.[1]?.replace(/^www\./, '') ?? 'the web';
  return { kind: 'embed', url, image: preview.image, title: preview.title, host };
}

interface PagerProps {
  items: FeedItem[];
  startIndex?: number;
  currentUserId: string;
  isAdmin: boolean;
  /** Plays only while true (the screen is focused and nothing covers it). */
  enabled: boolean;
  onPostChanged: (postId: string, changes: Partial<FeedItem>) => void;
  onEndReached?: () => void;
  loadingMore?: boolean;
  /** Top-left control: close button (full-screen) or the Feed/Videos switch (Videos tab). */
  topLeft: ReactNode;
  emptyText?: string;
}

/** Full-height vertical video pager: one video per screen, swipe up for the next. */
export function ReelsPager({ items, startIndex = 0, currentUserId, isAdmin, enabled, onPostChanged, onEndReached, loadingMore, topLeft, emptyText }: PagerProps) {
  const insets = useSafeAreaInsets();
  /** Height of a page, and the video to line up on when that height changes (it settles just after opening). */
  const [{ height, first }, setPage] = useState({ height: 0, first: startIndex });
  const [active, setActive] = useState(startIndex);
  const [muted, setMuted] = useState(false);
  const [covered, setCovered] = useState(false);
  const reels = useMemo(() => items.filter(item => reelSourceOf(item)), [items]);
  const onLayout = (event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.height);
    if (next !== height) setPage({ height: next, first: active });
  };
  const [viewability] = useState({ itemVisiblePercentThreshold: 70 });
  const onViewable = useCallback(({ viewableItems }: { viewableItems: (ListViewToken & { item: FeedItem })[] }) => {
    const seen = viewableItems.find(token => token.isViewable && token.index !== null);
    if (seen?.index != null) setActive(seen.index);
  }, []);

  return <View style={r.pager} onLayout={onLayout}>
    <StatusBar barStyle="light-content" />
    {height > 0 && (reels.length === 0
      ? <View style={[r.center, { height }]}><Ionicons name="play-circle-outline" size={44} color="#FFFFFF88" /><Text style={r.emptyText}>{emptyText ?? 'No videos yet'}</Text></View>
      : <FlatList
          key={height}
          data={reels}
          keyExtractor={item => item.id}
          initialScrollIndex={Math.min(first, Math.max(reels.length - 1, 0))}
          getItemLayout={(_, index) => ({ length: height, offset: height * index, index })}
          pagingEnabled
          snapToInterval={height}
          snapToAlignment="start"
          decelerationRate="fast"
          disableIntervalMomentum
          showsVerticalScrollIndicator={false}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={viewability}
          onEndReached={onEndReached}
          onEndReachedThreshold={2}
          windowSize={3}
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          removeClippedSubviews
          ListFooterComponent={loadingMore ? <View style={[r.center, { height: 80 }]}><ActivityIndicator color="white" /></View> : undefined}
          renderItem={({ item, index }) => <Reel
            item={item}
            height={height}
            playing={enabled && !covered && index === active}
            near={Math.abs(index - active) <= 1}
            muted={muted}
            onToggleMute={() => setMuted(v => !v)}
            currentUserId={currentUserId}
            isAdmin={isAdmin}
            onPostChanged={onPostChanged}
            onCovered={setCovered}
            bottomInset={insets.bottom}
          />}
        />)}
    <View style={[r.topBar, { top: insets.top + 6 }]} pointerEvents="box-none">
      {topLeft}
      <Pressable onPress={() => { setMuted(v => !v); haptic.tap(); }} hitSlop={10} style={r.roundButton} accessibilityRole="button" accessibilityLabel={muted ? 'Turn sound on' : 'Mute'}>
        <Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={20} color="white" />
      </Pressable>
    </View>
  </View>;
}

/** Full-screen Videos opened from a feed video, starting at that post. */
export function ReelsModal({ visible, onClose, ...pager }: Omit<PagerProps, 'topLeft' | 'enabled'> & { visible: boolean; onClose: () => void }) {
  return <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent presentationStyle="fullScreen">
    <ReelsPager
      {...pager}
      enabled={visible}
      topLeft={<Pressable onPress={onClose} hitSlop={12} style={r.roundButton} accessibilityRole="button" accessibilityLabel="Close videos"><Ionicons name="chevron-down" size={24} color="white" /></Pressable>}
    />
  </Modal>;
}

function Reel({ item, height, playing, near, muted, onToggleMute, currentUserId, isAdmin, onPostChanged, onCovered, bottomInset }: {
  item: FeedItem; height: number; playing: boolean; near: boolean; muted: boolean; onToggleMute: () => void;
  currentUserId: string; isAdmin: boolean; onPostChanged: (id: string, changes: Partial<FeedItem>) => void; onCovered: (covered: boolean) => void; bottomInset: number;
}) {
  const source = reelSourceOf(item)!;
  const update = useCallback((changes: Partial<FeedItem>) => onPostChanged(item.id, changes), [onPostChanged, item.id]);
  const { react, doubleTapLove } = usePostReaction(item, currentUserId, update);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const [sheet, setSheet] = useState<null | 'comments' | 'share'>(null);
  const [picker, setPicker] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const { burst, heart } = useHeartBurst();
  const [flash] = useState(() => new Animated.Value(0));
  const [wasPlaying, setWasPlaying] = useState(playing);
  // A reel you scroll back to starts playing again instead of staying paused.
  if (wasPlaying !== playing) { setWasPlaying(playing); if (playing) setPaused(false); }

  const openSheet = (next: 'comments' | 'share') => { setSheet(next); onCovered(true); };
  const closeSheet = () => { setSheet(null); onCovered(false); };

  const onPress = useTaps({
    onSingle: () => {
      if (source.kind === 'embed') { void Linking.openURL(source.url).catch(() => {}); return; }
      setPaused(p => !p);
      haptic.tap();
      flash.setValue(1);
      Animated.timing(flash, { toValue: 0, duration: 500, delay: 250, useNativeDriver: nativeDriver }).start();
    },
    onDouble: () => { burst(); doubleTapLove(); },
  });

  const mine = reactionFor(item.user_reaction);
  const count = totalReactions(item.reaction_summary);
  const postedAsPage = !!(item.page_id || item.page) && item.posted_as === 'page' && !!item.page;
  const name = postedAsPage ? item.page!.name || 'Page' : displayName(item.author);
  const avatar = postedAsPage ? item.page!.logo_url : item.author.avatar_url;
  const caption = (item.content || item.shared_post?.content || '').trim();

  return <View style={{ height, backgroundColor: 'black' }}>
    <Pressable
      onPress={onPress}
      onLongPress={() => { if (source.kind === 'file') { setHeld(true); haptic.hold(); } }}
      onPressOut={() => { if (held) setHeld(false); }}
      delayLongPress={250}
      style={StyleSheet.absoluteFill}
      accessibilityRole="button"
      accessibilityLabel={source.kind === 'file' ? `Video by ${name}. Tap to ${paused ? 'play' : 'pause'}, double tap to like` : `Video link by ${name}. Tap to open`}
    >
      {source.kind === 'file'
        ? (near ? <ReelVideo url={source.url} playing={playing && !paused && !held} muted={muted} /> : null)
        : <EmbedCover image={source.image} title={source.title} host={source.host} />}
    </Pressable>

    {source.kind === 'file' && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, r.center, { opacity: flash }]}>
      <View style={r.flash}><Ionicons name={paused ? 'pause' : 'play'} size={34} color="white" /></View>
    </Animated.View>}
    {heart}

    {/* Right rail */}
    <View style={[r.rail, { bottom: bottomInset + 96 }]} pointerEvents="box-none">
      <Pressable onPress={() => void Linking.openURL(siteUrl(postedAsPage ? `/pages/${item.page!.slug || item.page!.id}` : `/dashboard/profile/${encodeURIComponent(item.author.nickname || item.author.id)}`)).catch(() => {})} accessibilityRole="link" accessibilityLabel={`${name} profile`}>
        <View style={r.avatarRing}><Avatar uri={avatar} name={name} size={42} /></View>
      </Pressable>
      <RailButton
        icon={mine ? undefined : 'heart-outline'}
        emoji={mine?.emoji}
        label={count ? String(count) : 'React'}
        onPress={() => void react(mine?.type ?? 'love')}
        onLongPress={() => { haptic.hold(); setPicker(v => !v); }}
        a11y={mine ? `${mine.label}. Tap to remove` : 'Love'}
      />
      <RailButton icon="chatbubble-ellipses-outline" label={item.comment_count ? String(item.comment_count) : 'Comment'} onPress={() => openSheet('comments')} a11y="Comments" />
      <RailButton icon="paper-plane-outline" label="Share" onPress={() => openSheet('share')} a11y="Share" />
      <RailButton icon={muted ? 'volume-mute-outline' : 'volume-high-outline'} label={muted ? 'Muted' : 'Sound'} onPress={() => { onToggleMute(); haptic.tap(); }} a11y={muted ? 'Turn sound on' : 'Mute'} />
    </View>

    {picker && <View style={[r.picker, { bottom: bottomInset + 260 }]}>
      {REACTIONS.map(reaction => <Pressable key={reaction.type} onPress={() => { setPicker(false); void react(reaction.type); }} accessibilityRole="button" accessibilityLabel={reaction.label} style={[r.pickerItem, item.user_reaction === reaction.type && r.pickerChosen]}>
        <Text style={{ fontSize: 26 }}>{reaction.emoji}</Text>
      </Pressable>)}
    </View>}

    {/* Caption */}
    <View style={[r.caption, { paddingBottom: bottomInset + 18 }]} pointerEvents="box-none">
      <Text style={r.name} numberOfLines={1}>{name} <Text style={r.time}>· {timeAgo(item.created_at)}</Text></Text>
      {caption ? <Pressable onPress={() => setExpanded(v => !v)} accessibilityRole="button" accessibilityLabel={expanded ? 'Show less' : 'Show more'}>
        <Text style={r.captionText} numberOfLines={expanded ? 12 : 2}>{caption}</Text>
      </Pressable> : null}
      {source.kind === 'embed' && <Pressable onPress={() => void Linking.openURL(source.url).catch(() => {})} style={r.watchButton} accessibilityRole="link">
        <Ionicons name="open-outline" size={14} color="white" /><Text style={r.watchText}>Watch on {source.host}</Text>
      </Pressable>}
    </View>

    {sheet === 'share' && <ShareSheet post={item} authorName={name} onClose={closeSheet} />}
    <CommentsSheet
      postId={item.id}
      visible={sheet === 'comments'}
      onClose={closeSheet}
      currentUserId={currentUserId}
      isAdmin={isAdmin}
      commentsEnabled={item.comments_enabled !== false}
      onCountChange={commentCount => update({ comment_count: commentCount })}
    />
  </View>;
}

function ReelVideo({ url, playing, muted }: { url: string; playing: boolean; muted: boolean }) {
  const { player, isPlaying, ratio } = useControlledPlayer(url, playing, muted);
  // Portrait videos fill the screen; landscape ones are letterboxed. Reels made here are also shown
  // whole, because phones are taller than 9:16 and filling the screen would cut text at the sides.
  const fit = reelRatio(url) || (ratio && ratio > 0.9) ? 'contain' : 'cover';
  return <>
    <VideoView player={player} style={StyleSheet.absoluteFill} contentFit={fit} nativeControls={false} fullscreenOptions={{ enable: false }} pointerEvents="none" />
    <VideoCover url={url} isPlaying={isPlaying} fit={fit} />
    <ReelProgress player={player} />
  </>;
}

function ReelProgress({ player }: { player: ReturnType<typeof useControlledPlayer>['player'] }) {
  const { currentTime } = useEvent(player, 'timeUpdate', { currentTime: 0, currentLiveTimestamp: null, currentOffsetFromLive: null, bufferedPosition: 0 });
  const pct = player.duration > 0 ? Math.min(100, (currentTime / player.duration) * 100) : 0;
  return <View style={r.progressTrack} pointerEvents="none"><View style={[r.progressFill, { width: `${pct}%` }]} /></View>;
}

function EmbedCover({ image, title, host }: { image?: string; title?: string; host: string }) {
  return <View style={[StyleSheet.absoluteFill, r.center]}>
    {image ? <Image source={{ uri: image }} style={StyleSheet.absoluteFill} resizeMode="contain" /> : null}
    <View style={r.embedPlay}><Ionicons name="play" size={34} color="white" /></View>
    <Text style={r.embedHost}>{title ? `${title} · ` : ''}{host}</Text>
  </View>;
}

function RailButton({ icon, emoji, label, onPress, onLongPress, a11y }: {
  icon?: keyof typeof Ionicons.glyphMap; emoji?: string; label: string; onPress: () => void; onLongPress?: () => void; a11y: string;
}) {
  const [scale] = useState(() => new Animated.Value(1));
  const bounce = () => {
    Animated.sequence([
      Animated.timing(scale, { toValue: 0.8, duration: 70, useNativeDriver: nativeDriver }),
      Animated.spring(scale, { toValue: 1, friction: 3, tension: 200, useNativeDriver: nativeDriver }),
    ]).start();
  };
  return <Pressable onPress={() => { bounce(); onPress(); }} onLongPress={onLongPress} delayLongPress={300} hitSlop={6} style={r.railButton} accessibilityRole="button" accessibilityLabel={a11y}>
    <Animated.View style={{ transform: [{ scale }] }}>
      {emoji ? <Text style={{ fontSize: 30 }}>{emoji}</Text> : <Ionicons name={icon!} size={32} color="white" style={r.iconShadow} />}
    </Animated.View>
    <Text style={r.railLabel} numberOfLines={1}>{label}</Text>
  </Pressable>;
}

export function useReelsLauncher(items: FeedItem[]) {
  const [startId, setStartId] = useState<string | null>(null);
  const reels = useMemo(() => items.filter(item => reelSourceOf(item)), [items]);
  const startIndex = startId ? Math.max(0, reels.findIndex(item => item.id === startId)) : 0;
  return { open: setStartId, close: () => setStartId(null), visible: startId !== null, startIndex };
}

const r = StyleSheet.create({
  pager: { flex: 1, backgroundColor: 'black' },
  center: { alignItems: 'center', justifyContent: 'center' },
  emptyText: { fontFamily: fonts.bold, color: '#FFFFFFAA', marginTop: 10 },
  topBar: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  roundButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#00000066', alignItems: 'center', justifyContent: 'center' },
  flash: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#00000077', alignItems: 'center', justifyContent: 'center' },
  rail: { position: 'absolute', right: 8, alignItems: 'center', gap: 16 },
  avatarRing: { borderWidth: 2, borderColor: 'white', borderRadius: 26, padding: 1 },
  railButton: { alignItems: 'center', minWidth: 56, gap: 2 },
  railLabel: { fontFamily: fonts.bold, fontSize: 12, color: 'white', textShadowColor: '#000000AA', textShadowRadius: 4 },
  iconShadow: { textShadowColor: '#00000088', textShadowRadius: 6 },
  picker: { position: 'absolute', right: 70, flexDirection: 'row', flexWrap: 'wrap', maxWidth: 260, backgroundColor: '#000000CC', borderRadius: 24, padding: 6, gap: 2 },
  pickerItem: { padding: 4, borderRadius: 16 },
  pickerChosen: { backgroundColor: '#FFFFFF33' },
  caption: { position: 'absolute', left: 0, right: 76, bottom: 0, paddingHorizontal: 14, gap: 6 },
  name: { fontFamily: fonts.bold, fontSize: 15, color: 'white', textShadowColor: '#000000AA', textShadowRadius: 4 },
  time: { fontFamily: fonts.regular, fontSize: 13, color: '#FFFFFFCC' },
  captionText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: 'white', textShadowColor: '#000000AA', textShadowRadius: 4 },
  watchButton: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, backgroundColor: '#FFFFFF26', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  watchText: { fontFamily: fonts.bold, fontSize: 12, color: 'white' },
  embedPlay: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#00000099', alignItems: 'center', justifyContent: 'center', paddingLeft: 4 },
  embedHost: { position: 'absolute', top: '58%', left: 24, right: 24, textAlign: 'center', fontFamily: fonts.bold, color: 'white', fontSize: 13 },
  progressTrack: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 2, backgroundColor: '#FFFFFF33' },
  progressFill: { height: 2, backgroundColor: 'white' },
});

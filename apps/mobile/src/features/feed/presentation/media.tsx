import { createContext, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren, type ReactElement, type ReactNode } from 'react';
import {
  Animated,
  FlatList,
  Image,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useEvent } from 'expo';
import { useVideoPlayer, VideoView, type VideoPlayer } from 'expo-video';
import * as Haptics from 'expo-haptics';
import { fonts, palette } from '@/design-system/theme';
import { reelRatio, videoCoverUrl } from '../domain/activity-feed';

const nativeDriver = Platform.OS !== 'web';

// ---- Haptics (no-ops on web) ----
export const haptic = {
  tap: () => { if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => {}); },
  like: () => { if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); },
  hold: () => { if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); },
};

// ---- Playback: one video plays at a time; mute is one app-wide switch, like Instagram ----
interface Playback {
  /** Post whose first video should play (the most visible one), or null. */
  activeKey: string | null;
  muted: boolean;
  setMuted: (muted: boolean) => void;
  /** False while the screen is in the background, another tab is open, or a full-screen viewer covers it. */
  enabled: boolean;
}
const PlaybackContext = createContext<Playback>({ activeKey: null, muted: true, setMuted: () => {}, enabled: false });
export const usePlayback = () => useContext(PlaybackContext);
export function PlaybackProvider({ value, children }: PropsWithChildren<{ value: Playback }>) {
  return <PlaybackContext.Provider value={value}>{children}</PlaybackContext.Provider>;
}

/** Tap vs double tap on the same target, without delaying the double tap. */
export function useTaps({ onSingle, onDouble, delay = 260 }: { onSingle?: () => void; onDouble?: (event: GestureResponderEvent) => void; delay?: number }) {
  const last = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (event: GestureResponderEvent) => {
    const now = Date.now();
    if (now - last.current < delay) {
      clearTimeout(timer.current);
      last.current = 0;
      onDouble?.(event);
      return;
    }
    last.current = now;
    if (!onDouble) { last.current = 0; onSingle?.(); return; }
    timer.current = setTimeout(() => { last.current = 0; onSingle?.(); }, delay);
  };
}

/** Big white heart that pops where you double-tapped. */
export function useHeartBurst() {
  const [scale] = useState(() => new Animated.Value(0));
  const [opacity] = useState(() => new Animated.Value(0));
  const burst = () => {
    scale.setValue(0.3);
    opacity.setValue(1);
    Animated.sequence([
      Animated.spring(scale, { toValue: 1.15, friction: 4, tension: 160, useNativeDriver: nativeDriver }),
      Animated.parallel([
        Animated.timing(scale, { toValue: 1.4, duration: 220, delay: 260, useNativeDriver: nativeDriver }),
        Animated.timing(opacity, { toValue: 0, duration: 220, delay: 260, useNativeDriver: nativeDriver }),
      ]),
    ]).start();
  };
  const heart = <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, m.center, { opacity, transform: [{ scale }] }]}>
    <Ionicons name="heart" size={96} color="white" style={m.heartShadow} />
  </Animated.View>;
  return { burst, heart };
}

function ProgressBar({ player }: { player: VideoPlayer }) {
  const { currentTime } = useEvent(player, 'timeUpdate', { currentTime: 0, currentLiveTimestamp: null, currentOffsetFromLive: null, bufferedPosition: 0 });
  const duration = player.duration || 0;
  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  return <View style={m.progressTrack} pointerEvents="none"><View style={[m.progressFill, { width: `${pct}%` }]} /></View>;
}

/** Keeps a player's play/pause and mute in step with what the screen wants. */
export function useControlledPlayer(url: string, shouldPlay: boolean, muted: boolean) {
  const player = useVideoPlayer(url, p => {
    p.loop = true;
    p.muted = true;
    p.timeUpdateEventInterval = 0.25;
  });
  useEffect(() => {
    // expo-video exposes mute only as a property on the native player object.
    // eslint-disable-next-line react-hooks/immutability
    player.muted = muted;
  }, [player, muted]);
  useEffect(() => {
    if (shouldPlay) player.play(); else player.pause();
  }, [player, shouldPlay]);
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing, oldIsPlaying: undefined });
  const load = useEvent(player, 'sourceLoad');
  const size = load?.availableVideoTracks?.[0]?.size;
  const ratio = size?.width && size.height ? size.width / size.height : null;
  return { player, isPlaying, ratio };
}

/** A reel's chosen cover, shown over the video until it first plays. */
export function VideoCover({ url, isPlaying, fit = 'cover' }: { url: string; isPlaying: boolean; fit?: 'cover' | 'contain' }) {
  const cover = videoCoverUrl(url);
  const [started, setStarted] = useState(false);
  if (isPlaying && !started) setStarted(true);
  if (!cover || started) return null;
  return <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} resizeMode={fit} accessibilityIgnoresInvertColors />;
}

/**
 * Video in a feed card: plays muted when it is the most visible post, pauses when scrolled away.
 * Tap = sound on/off, double tap = like, hold = pause, expand = full-screen Videos.
 */
export function FeedVideo({ url, postId, current, width, height, onDoubleTap, onExpand }: {
  /** The slide on screen; only it plays. `height` fixes the frame when several videos share it. */
  url: string; postId: string; current: boolean; width: number; height?: number; onDoubleTap: () => void; onExpand: () => void;
}) {
  const { activeKey, muted, setMuted, enabled } = usePlayback();
  const [held, setHeld] = useState(false);
  const shouldPlay = enabled && activeKey === postId && current && !held;
  const { player, isPlaying, ratio } = useControlledPlayer(url, shouldPlay, muted);
  const { burst, heart } = useHeartBurst();
  const [flash] = useState(() => new Animated.Value(0));
  // A reel is shown whole, so its text is never cut off (as on the website). Other videos get
  // Instagram feed frames: no taller than 4:5, no wider than 16:9.
  const frameRatio = reelRatio(url) ?? Math.min(Math.max(ratio ?? 0.8, 0.8), 1.78);
  const onPress = useTaps({
    onSingle: () => {
      setMuted(!muted);
      haptic.tap();
      flash.setValue(1);
      Animated.timing(flash, { toValue: 0, duration: 700, delay: 300, useNativeDriver: nativeDriver }).start();
    },
    onDouble: () => { burst(); haptic.like(); onDoubleTap(); },
  });
  // The tap surface and the expand button are siblings: a button inside a button is invalid
  // on web (<button> in <button>) and confuses screen readers on phones.
  return <View style={[m.videoFrame, { width, height: height ?? width / frameRatio }]}>
    <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} fullscreenOptions={{ enable: false }} pointerEvents="none" />
    <VideoCover url={url} isPlaying={isPlaying} />
    {!isPlaying && !shouldPlay && <View style={[StyleSheet.absoluteFill, m.center]} pointerEvents="none"><View style={m.playBadge}><Ionicons name="play" size={30} color="white" /></View></View>}
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, m.center, { opacity: flash }]}>
      <View style={m.flashBadge}><Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={28} color="white" /></View>
    </Animated.View>
    {heart}
    <Pressable
      onPress={onPress}
      onLongPress={() => { setHeld(true); haptic.hold(); }}
      onPressOut={() => { if (held) setHeld(false); }}
      delayLongPress={300}
      style={StyleSheet.absoluteFill}
      accessibilityRole="button"
      accessibilityLabel={muted ? 'Video, muted. Tap for sound, double tap to like' : 'Video with sound. Tap to mute, double tap to like'}
    />
    <Pressable onPress={onExpand} hitSlop={10} style={[m.cornerButton, { top: 10, right: 10 }]} accessibilityRole="button" accessibilityLabel="Open full screen">
      <Ionicons name="expand" size={16} color="white" />
    </Pressable>
    <View style={[m.cornerButton, { bottom: 12, right: 10 }]} pointerEvents="none">
      <Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={16} color="white" />
    </View>
    <ProgressBar player={player} />
  </View>;
}

/** Sideways pager for photos and videos: snaps per item, "2/5" counter, dots, and arrows for mouse users on web. */
function MediaPager({ urls, width, height, index, onIndexChange, renderSlide, overlay }: {
  urls: string[]; width: number; height: number; index: number; onIndexChange: (index: number) => void;
  renderSlide: (url: string, index: number) => ReactElement; overlay?: ReactNode;
}) {
  const list = useRef<FlatList<string>>(null);
  const many = urls.length > 1;
  // onScroll rather than onMomentumScrollEnd, which never fires on web.
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.min(urls.length - 1, Math.max(0, Math.round(event.nativeEvent.contentOffset.x / width)));
    if (next !== index) { onIndexChange(next); haptic.tap(); }
  };
  const arrow = (step: -1 | 1) => <Pressable onPress={() => list.current?.scrollToIndex({ index: index + step, animated: true })} style={[m.arrow, { top: height / 2 - 18 }, step < 0 ? { left: 10 } : { right: 10 }]} accessibilityRole="button" accessibilityLabel={step < 0 ? 'Previous' : 'Next'}>
    <Ionicons name={step < 0 ? 'chevron-back' : 'chevron-forward'} size={20} color="white" />
  </Pressable>;
  return <View>
    <View style={[m.photoFrame, { width, height }]}>
      <FlatList
        ref={list}
        data={urls}
        extraData={index}
        horizontal
        pagingEnabled
        nestedScrollEnabled
        scrollEnabled={many}
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={32}
        initialNumToRender={1}
        windowSize={3}
        keyExtractor={(url, i) => url + i}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item, index: i }) => renderSlide(item, i)}
      />
      {overlay}
      {many && <View style={m.counter} pointerEvents="none"><Text style={m.counterText}>{index + 1}/{urls.length}</Text></View>}
      {many && Platform.OS === 'web' && index > 0 && arrow(-1)}
      {many && Platform.OS === 'web' && index < urls.length - 1 && arrow(1)}
    </View>
    {many && <View style={m.dots} accessibilityElementsHidden>
      {urls.slice(0, 10).map((u, i) => <View key={u + i} style={[m.dot, i === index && m.dotOn]} />)}
    </View>}
  </View>;
}

/** Instagram-style swipeable photos: tap for full screen, double tap to like. */
export function PhotoCarousel({ urls, width, onDoubleTap }: { urls: string[]; width: number; onDoubleTap: () => void }) {
  const [index, setIndex] = useState(0);
  const [viewerAt, setViewerAt] = useState<number | null>(null);
  const [ratio, setRatio] = useState(urls.length > 1 ? 0.8 : 4 / 3);
  const { burst, heart } = useHeartBurst();
  const first = urls[0];
  useEffect(() => {
    let active = true;
    Image.getSize(first, (w, h) => { if (active && w && h) setRatio(Math.min(Math.max(w / h, 0.8), 1.91)); }, () => {});
    return () => { active = false; };
  }, [first]);
  const height = width / ratio;
  const onPress = useTaps({
    onSingle: () => setViewerAt(index),
    onDouble: () => { burst(); haptic.like(); onDoubleTap(); },
  });
  return <>
    <MediaPager urls={urls} width={width} height={height} index={index} onIndexChange={setIndex} overlay={heart} renderSlide={(url, i) => (
      <Pressable onPress={onPress} accessibilityRole="imagebutton" accessibilityLabel={`Photo ${i + 1} of ${urls.length}. Double tap to like`}>
        <Image source={{ uri: url }} style={{ width, height, backgroundColor: palette.mint }} resizeMode="cover" />
      </Pressable>
    )} />
    {viewerAt !== null ? <PhotoViewer urls={urls} index={viewerAt} onClose={() => setViewerAt(null)} /> : null}
  </>;
}

/** One video as is; several share a 4:5 frame and are swiped through, with only the visible one playing. */
export function VideoCarousel({ urls, ...video }: { urls: string[]; postId: string; width: number; onDoubleTap: () => void; onExpand: () => void }) {
  const [index, setIndex] = useState(0);
  if (urls.length === 1) return <FeedVideo {...video} url={urls[0]} current />;
  const height = video.width / 0.8;
  return <MediaPager urls={urls} width={video.width} height={height} index={index} onIndexChange={setIndex}
    renderSlide={(url, i) => <FeedVideo {...video} url={url} height={height} current={i === index} />} />;
}

/** Full-screen photos: swipe sideways, pinch or double tap to zoom, drag down to close. */
export function PhotoViewer({ urls, index, onClose }: { urls: string[]; index: number | null; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [current, setCurrent] = useState(index ?? 0);
  const [openedAt, setOpenedAt] = useState(index);
  const [zoomed, setZoomed] = useState(false);
  const [dragY] = useState(() => new Animated.Value(0));
  if (openedAt !== index) { setOpenedAt(index); if (index !== null) { setCurrent(index); setZoomed(false); } }

  const dismiss = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => !zoomed && Math.abs(g.dy) > 12 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
    onPanResponderMove: (_, g) => dragY.setValue(Math.max(0, g.dy)),
    onPanResponderRelease: (_, g) => {
      if (g.dy > 120 || g.vy > 1.2) {
        Animated.timing(dragY, { toValue: height, duration: 180, useNativeDriver: nativeDriver }).start(() => { dragY.setValue(0); onClose(); });
      } else {
        Animated.spring(dragY, { toValue: 0, useNativeDriver: nativeDriver }).start();
      }
    },
  }), [zoomed, dragY, height, onClose]);

  const backdrop = dragY.interpolate({ inputRange: [0, height / 2], outputRange: [1, 0.3], extrapolate: 'clamp' });
  return <Modal visible={index !== null} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
    <Animated.View style={[m.viewer, { opacity: backdrop }]} />
    <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: dragY }] }]} {...dismiss.panHandlers}>
      <FlatList
        data={urls}
        horizontal
        pagingEnabled
        scrollEnabled={!zoomed}
        initialScrollIndex={index ?? 0}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onMomentumScrollEnd={event => setCurrent(Math.round(event.nativeEvent.contentOffset.x / width))}
        keyExtractor={(url, i) => url + i}
        showsHorizontalScrollIndicator={false}
        renderItem={({ item }) => <ZoomableImage uri={item} width={width} height={height} onZoomChange={setZoomed} />}
      />
    </Animated.View>
    <View style={[m.viewerBar, { top: insets.top + 8 }]} pointerEvents="box-none">
      <Text style={m.viewerCount}>{urls.length > 1 ? `${current + 1} / ${urls.length}` : ''}</Text>
      <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close photos"><Ionicons name="close" size={30} color="white" /></Pressable>
    </View>
  </Modal>;
}

function distance(touches: readonly { pageX: number; pageY: number }[]) {
  const [a, b] = touches;
  return Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
}

/**
 * Pinch-zoom state and gestures for one photo, created once per image. The gesture state lives
 * here (not in React state) because it changes on every touch move.
 */
function createZoomController(onZoomChange: (zoomed: boolean) => void) {
  const scale = new Animated.Value(1);
  const pan = new Animated.ValueXY({ x: 0, y: 0 });
  const g = { scale: 1, startScale: 1, startDistance: 0, x: 0, y: 0, startX: 0, startY: 0, width: 0, height: 0 };
  const settle = (next: number) => {
    g.scale = next; g.x = 0; g.y = 0;
    Animated.parallel([
      Animated.spring(scale, { toValue: next, useNativeDriver: nativeDriver, friction: 7 }),
      Animated.spring(pan, { toValue: { x: 0, y: 0 }, useNativeDriver: nativeDriver, friction: 7 }),
    ]).start();
    onZoomChange(next > 1.01);
  };
  const responder = PanResponder.create({
    onStartShouldSetPanResponder: event => event.nativeEvent.touches.length === 2,
    onMoveShouldSetPanResponder: (event, d) => event.nativeEvent.touches.length === 2 || (g.scale > 1.01 && (Math.abs(d.dx) > 4 || Math.abs(d.dy) > 4)),
    onPanResponderGrant: event => {
      g.startScale = g.scale; g.startX = g.x; g.startY = g.y;
      g.startDistance = event.nativeEvent.touches.length === 2 ? distance(event.nativeEvent.touches) : 0;
    },
    onPanResponderMove: (event, d) => {
      const touches = event.nativeEvent.touches;
      if (touches.length === 2) {
        if (!g.startDistance) { g.startDistance = distance(touches); g.startScale = g.scale; return; }
        g.scale = Math.min(4, Math.max(1, g.startScale * (distance(touches) / g.startDistance)));
        scale.setValue(g.scale);
      } else if (g.scale > 1.01) {
        const maxX = (g.width * (g.scale - 1)) / 2, maxY = (g.height * (g.scale - 1)) / 2;
        g.x = Math.min(maxX, Math.max(-maxX, g.startX + d.dx));
        g.y = Math.min(maxY, Math.max(-maxY, g.startY + d.dy));
        pan.setValue({ x: g.x, y: g.y });
      }
    },
    onPanResponderRelease: () => {
      g.startDistance = 0;
      if (g.scale <= 1.05) settle(1); else onZoomChange(true);
    },
    onPanResponderTerminationRequest: () => g.scale <= 1.01,
  });
  return {
    scale,
    pan,
    responder,
    /** Double tap: 2.5x in, or back to fit. */
    toggle: () => settle(g.scale > 1.01 ? 1 : 2.5),
    setSize: (width: number, height: number) => { g.width = width; g.height = height; },
  };
}

/** Pinch to zoom (1x to 4x), drag while zoomed, double tap toggles 2.5x. */
function ZoomableImage({ uri, width, height, onZoomChange }: { uri: string; width: number; height: number; onZoomChange: (zoomed: boolean) => void }) {
  const [zoom] = useState(() => createZoomController(onZoomChange));
  useEffect(() => zoom.setSize(width, height), [zoom, width, height]);
  const onTap = useTaps({ onDouble: zoom.toggle });
  return <View style={{ width, height, overflow: 'hidden' }} {...zoom.responder.panHandlers}>
    <Pressable onPress={onTap} style={StyleSheet.absoluteFill} accessibilityLabel="Photo. Double tap to zoom">
      <Animated.Image source={{ uri }} resizeMode="contain" style={{ width, height, transform: [{ translateX: zoom.pan.x }, { translateY: zoom.pan.y }, { scale: zoom.scale }] }} />
    </Pressable>
  </View>;
}

export function MediaSlot({ children }: { children: ReactNode }) {
  return <View style={m.bleed}>{children}</View>;
}

const m = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  heartShadow: { textShadowColor: '#00000066', textShadowRadius: 12, textShadowOffset: { width: 0, height: 2 } },
  videoFrame: { backgroundColor: 'black', overflow: 'hidden', alignSelf: 'center' },
  photoFrame: { overflow: 'hidden', backgroundColor: palette.mint, alignSelf: 'center' },
  playBadge: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#00000088', alignItems: 'center', justifyContent: 'center', paddingLeft: 4 },
  flashBadge: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#00000088', alignItems: 'center', justifyContent: 'center' },
  cornerButton: { position: 'absolute', width: 30, height: 30, borderRadius: 15, backgroundColor: '#000000AA', alignItems: 'center', justifyContent: 'center' },
  progressTrack: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, backgroundColor: '#FFFFFF40' },
  progressFill: { height: 3, backgroundColor: 'white' },
  arrow: { position: 'absolute', width: 36, height: 36, borderRadius: 18, backgroundColor: '#00000088', alignItems: 'center', justifyContent: 'center' },
  counter: { position: 'absolute', top: 10, left: 10, backgroundColor: '#000000AA', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  counterText: { fontFamily: fonts.bold, fontSize: 12, color: 'white' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 5, paddingTop: 8 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: palette.border },
  dotOn: { backgroundColor: palette.teal, width: 7, height: 7, borderRadius: 3.5 },
  viewer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'black' },
  viewerBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  viewerCount: { fontFamily: fonts.bold, color: 'white', fontSize: 14 },
  bleed: { marginHorizontal: -14 },
});

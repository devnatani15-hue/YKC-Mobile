import { memo, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fonts, palette } from '@/design-system/theme';
import { clipSeconds, formatSeconds, locate, reelSeconds, type ReelClipDraft, type ReelProject } from '../../domain/reel';
import { useDrag } from './reel-ui';

const HEIGHT = 48;
const PICTURE = 28;

/** The whole reel as one filmstrip: slide along it to move through the reel, tap a clip to edit it. */
export function Timeline({ project, time, selectedClip, onScrub, onScrubEnd, onClip, onAdd }: {
  project: ReelProject; time: number; selectedClip: string | null;
  onScrub: (seconds: number) => void; onScrubEnd: (seconds: number) => void; onClip: (id: string, seconds: number) => void; onAdd: () => void;
}) {
  const [width, setWidth] = useState(0);
  const from = useRef({ x: 0, slid: false });
  const total = Math.max(0.1, reelSeconds(project));
  const at = (x: number) => Math.min(total - 0.05, Math.max(0, (x / Math.max(1, width)) * total));
  const handlers = useDrag({
    onStart: x => { from.current = { x, slid: false }; },
    onMove: dx => {
      if (!from.current.slid && Math.abs(dx) < 5) return;
      from.current.slid = true;
      onScrub(at(from.current.x + dx));
    },
    onEnd: dx => {
      const seconds = at(from.current.x + dx);
      if (from.current.slid) onScrubEnd(seconds); else onClip(project.clips[locate(project, seconds).index].id, seconds);
    },
  });
  return <View style={s.row}>
    <View
      {...handlers}
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      style={s.film}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Reel timeline"
      accessibilityValue={{ text: `${formatSeconds(time)} of ${formatSeconds(total)}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }, { name: 'activate', label: 'Edit this clip' }]}
      onAccessibilityAction={({ nativeEvent: { actionName } }) => {
        if (actionName === 'activate') onClip(project.clips[locate(project, time).index].id, time);
        else onScrubEnd(Math.min(total - 0.05, Math.max(0, time + (actionName === 'increment' ? 1 : -1))));
      }}
    >
      {width ? project.clips.map(clip => <Film key={clip.id} clip={clip} width={(clipSeconds(clip) / total) * width} selected={clip.id === selectedClip} />) : null}
      <View pointerEvents="none" style={[s.playhead, { left: Math.min(1, time / total) * Math.max(0, width - 3) }]} />
    </View>
    <Pressable onPress={onAdd} hitSlop={6} accessibilityRole="button" accessibilityLabel="Add a clip" style={({ pressed }) => [s.add, pressed && { opacity: 0.7 }]}><Ionicons name="add" size={24} color={palette.ink} /></Pressable>
  </View>;
}

/** Memoised: the playhead moves many times a second, the pictures don't. */
const Film = memo(function Film({ clip, width, selected }: { clip: ReelClipDraft; width: number; selected: boolean }) {
  const count = clip.thumbs.length ? Math.max(1, Math.ceil(width / PICTURE)) : 0;
  return <View pointerEvents="none" style={[s.clip, { width: Math.max(4, width - 2) }]}>
    {Array.from({ length: count }, (_, i) => {
      const seconds = clip.start + ((clip.end - clip.start) * (i + 0.5)) / count;
      return <Image key={i} source={{ uri: clip.thumbs[Math.min(clip.thumbs.length - 1, Math.floor((seconds / clip.duration) * clip.thumbs.length))] }} style={s.picture} accessibilityIgnoresInvertColors />;
    })}
    {width > 34 ? <Text style={s.length}>{clip.sound ? '' : '🔇 '}{clipSeconds(clip).toFixed(1)}s</Text> : null}
    {selected ? <View style={[StyleSheet.absoluteFill, s.selected]} /> : null}
  </View>;
});

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8 },
  film: { flex: 1, height: HEIGHT, flexDirection: 'row', gap: 2 },
  clip: { height: HEIGHT, flexDirection: 'row', borderRadius: 7, overflow: 'hidden', backgroundColor: '#FFFFFF26' },
  picture: { width: PICTURE, height: HEIGHT, resizeMode: 'cover' },
  length: { position: 'absolute', left: 4, bottom: 3, paddingHorizontal: 4, borderRadius: 4, overflow: 'hidden', fontFamily: fonts.bold, fontSize: 9, lineHeight: 14, color: 'white', backgroundColor: '#00000099' },
  selected: { borderWidth: 3, borderColor: palette.gold, borderRadius: 7 },
  playhead: { position: 'absolute', top: -5, bottom: -5, width: 3, borderRadius: 2, backgroundColor: 'white', boxShadow: '0 0 3px #000000' },
  add: { width: 40, height: HEIGHT, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: 'white' },
});

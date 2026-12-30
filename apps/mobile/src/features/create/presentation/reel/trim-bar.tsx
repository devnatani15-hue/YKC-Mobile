import { useRef, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { palette } from '@/design-system/theme';
import { MIN_CLIP_SECONDS, formatSeconds } from '../../domain/reel';
import { useDrag } from './reel-ui';

const HANDLE = 26;
const NUDGE = 0.5;

interface Range {
  start: number;
  end: number;
  /** Length of the whole bar, in seconds. */
  length: number;
  onChange: (start: number, end: number) => void;
  /** The moment under the finger while dragging, then null. */
  onStill: (seconds: number | null) => void;
}

/** Bar with two handles: trims a clip, or sets when a text shows. */
export function TrimBar({ thumbs = [], label, ...range }: Range & { thumbs?: string[]; label: string }) {
  const [width, setWidth] = useState(0);
  const track = Math.max(1, width - HANDLE * 2);
  const x = (seconds: number) => (seconds / range.length) * track;
  return <View style={s.bar} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    {width ? <>
      <View style={s.strip}>{thumbs.map(uri => <Image key={uri} source={{ uri }} style={s.thumb} accessibilityIgnoresInvertColors />)}</View>
      <View style={[s.cut, { left: HANDLE, width: x(range.start) }]} pointerEvents="none" />
      <View style={[s.cut, { right: HANDLE, width: track - x(range.end) }]} pointerEvents="none" />
      <View style={[s.kept, { left: x(range.start) + HANDLE / 2, width: x(range.end) - x(range.start) + HANDLE }]} pointerEvents="none" />
      <Handle side="start" label={label} range={range} track={track} left={x(range.start)} />
      <Handle side="end" label={label} range={range} track={track} left={x(range.end) + HANDLE} />
    </> : null}
  </View>;
}

function Handle({ side, label, range, track, left }: { side: 'start' | 'end'; label: string; range: Range; track: number; left: number }) {
  const { start, end, length, onChange, onStill } = range;
  const move = (seconds: number) => {
    if (side === 'start') {
      const next = Math.min(end - MIN_CLIP_SECONDS, Math.max(0, seconds));
      onChange(next, end);
      return next;
    }
    const next = Math.max(start + MIN_CLIP_SECONDS, Math.min(length, seconds));
    onChange(start, next);
    return next;
  };
  const from = useRef(0);
  const handlers = useDrag({
    onStart: () => { from.current = range[side]; },
    onMove: dx => onStill(move(from.current + (dx / track) * length)),
    onEnd: () => onStill(null),
  });
  return <View
    {...handlers}
    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
    style={[s.handle, { left }, side === 'start' ? s.handleStart : s.handleEnd]}
    accessible
    accessibilityRole="adjustable"
    accessibilityLabel={`${label} ${side}`}
    accessibilityValue={{ text: formatSeconds(range[side]) }}
    accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
    onAccessibilityAction={event => move(range[side] + (event.nativeEvent.actionName === 'increment' ? NUDGE : -NUDGE))}
  >
    <Ionicons name={side === 'start' ? 'chevron-back' : 'chevron-forward'} size={16} color={palette.ink} />
  </View>;
}

const s = StyleSheet.create({
  bar: { height: 58, justifyContent: 'center' },
  strip: { position: 'absolute', left: HANDLE, right: HANDLE, top: 4, bottom: 4, flexDirection: 'row', overflow: 'hidden', backgroundColor: '#FFFFFF1F' },
  thumb: { flex: 1, height: '100%', resizeMode: 'cover' },
  cut: { position: 'absolute', top: 4, bottom: 4, backgroundColor: '#000000B3' },
  kept: { position: 'absolute', top: 1, bottom: 1, borderTopWidth: 3, borderBottomWidth: 3, borderColor: palette.gold },
  handle: { position: 'absolute', top: 1, bottom: 1, width: HANDLE, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.gold },
  handleStart: { borderTopLeftRadius: 10, borderBottomLeftRadius: 10 },
  handleEnd: { borderTopRightRadius: 10, borderBottomRightRadius: 10 },
});

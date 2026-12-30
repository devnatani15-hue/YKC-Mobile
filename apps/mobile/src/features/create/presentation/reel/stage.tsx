import { useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { haptic } from '@/features/feed/presentation/media';
import { SIZE_LIMITS, type ReelText } from '../../domain/reel';
import { CORNER, OverlayText } from './overlay-text';

type Point = { x: number; y: number };
type Place = Pick<ReelText, 'cx' | 'cy' | 'size' | 'angle'>;
type Grip = 'item' | 'corner' | 'stage';

const TAP = 6;
const SWIPE = 50;
const SNAP = 0.018;
const SNAP_DEGREES = 4;
const BIN = 56;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const between = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const distance = (a: Point, b: Point) => Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
const degrees = (from: Point, to: Point) => (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
/** Angle between -180 and 180, pulled straight when it is nearly level or upright. */
const straighten = (angle: number) => {
  const turn = ((((angle + 180) % 360) + 360) % 360) - 180;
  const square = Math.round(turn / 90) * 90;
  return Math.abs(turn - square) < SNAP_DEGREES ? square : turn;
};

/**
 * The picture and everything you can do on it with your fingers: drag, pinch and turn texts and stickers, drop
 * them in the bin, tap to play or pause, and swipe sideways for the next filter. One surface handles all touches,
 * so a second finger anywhere joins the gesture.
 */
export function Stage({ frame, items, selectedId, children, onGrab, onSelect, onOpen, onPlace, onRemove, onTap, onSwipe }: {
  frame: { width: number; height: number }; items: ReelText[]; selectedId: string | null; children: ReactNode;
  /** A drag started: nothing may move or resize the picture until it ends. */
  onGrab: (id: string) => void;
  onSelect: (id: string | null) => void; onOpen: (id: string) => void; onPlace: (id: string, place: Place) => void; onRemove: (id: string) => void;
  onTap: () => void; onSwipe: (step: -1 | 1) => void;
}) {
  const [moving, setMoving] = useState<({ id: string } & Place & { guideX: boolean; guideY: boolean; bin: 'hidden' | 'shown' | 'over' }) | null>(null);
  const boxes = useRef(new Map<string, { width: number; height: number }>());
  /** The gesture in progress; `base` is where things were when the number of fingers last changed. */
  const gesture = useRef<{ grip: Grip; id: string | null; origin: Point; first: Point; moved: boolean; pinched: boolean; wasSelected: boolean; now: Place | null; base: { place: Place; points: Point[] } | null } | null>(null);
  const bin = { x: frame.width / 2, y: frame.height - BIN };

  /** A point as seen from an item's centre, with the item's turn undone. */
  const inItem = (item: ReelText, point: Point) => {
    const dx = point.x - item.cx * frame.width, dy = point.y - item.cy * frame.height;
    const a = (-item.angle * Math.PI) / 180;
    return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) };
  };
  const find = (point: Point) => [...items].reverse().find(item => {
    const box = boxes.current.get(item.id);
    if (!box) return false;
    const at = inItem(item, point);
    return Math.abs(at.x) <= Math.max(22, box.width / 2 + 6) && Math.abs(at.y) <= Math.max(22, box.height / 2 + 6);
  });
  const placeOf = (item: ReelText): Place => ({ cx: item.cx, cy: item.cy, size: item.size, angle: item.angle });

  const start = ({ nativeEvent: e }: GestureResponderEvent) => {
    const point = { x: e.locationX, y: e.locationY };
    const origin = { x: e.pageX - point.x, y: e.pageY - point.y };
    const chosen = items.find(item => item.id === selectedId);
    const box = chosen && boxes.current.get(chosen.id);
    const begin = (grip: Grip, item?: ReelText) => {
      gesture.current = { grip, id: item?.id ?? null, origin, first: point, moved: false, pinched: false, wasSelected: !!item && item.id === selectedId, now: item ? placeOf(item) : null, base: null };
    };
    if (chosen && box) {
      const at = inItem(chosen, point);
      if (distance(at, { x: -box.width / 2, y: -box.height / 2 }) < CORNER * 0.8) { gesture.current = null; haptic.tap(); onRemove(chosen.id); return; }
      if (distance(at, { x: box.width / 2, y: box.height / 2 }) < CORNER * 0.8) { begin('corner', chosen); return; }
    }
    const hit = find(point);
    begin(hit ? 'item' : 'stage', hit);
  };

  const move = ({ nativeEvent: e }: GestureResponderEvent) => {
    const g = gesture.current;
    if (!g) return;
    const points = (e.touches.length ? e.touches : [e]).slice(0, 2).map(touch => ({ x: touch.pageX - g.origin.x, y: touch.pageY - g.origin.y }));
    if (points.length === 2 && !g.id) {
      // Pinching beside a text changes the selected one, or the one between the fingers.
      const item = items.find(i => i.id === selectedId) ?? find(points[0]) ?? find(points[1]) ?? find(between(points[0], points[1]));
      if (item) { g.id = item.id; g.grip = 'item'; g.now = placeOf(item); }
      g.pinched = true;
    }
    if (!g.moved && points.length === 1 && Math.hypot(points[0].x - g.first.x, points[0].y - g.first.y) < TAP) return;
    g.moved = true;
    const item = items.find(i => i.id === g.id);
    if (!item || !g.now) return;
    if (!g.base || g.base.points.length !== points.length) {
      g.base = { place: g.now, points: points.length === 1 && !g.pinched ? [g.first] : points };
      onGrab(item.id);
    }

    const { place, points: from } = g.base;
    const [low, high] = SIZE_LIMITS[item.kind];
    let next: Place;
    if (g.grip === 'corner') {
      const centre = { x: place.cx * frame.width, y: place.cy * frame.height };
      next = { ...place, size: clamp((place.size * distance(centre, points[0])) / distance(centre, from[0]), low, high), angle: straighten(place.angle + degrees(centre, points[0]) - degrees(centre, from[0])) };
    } else {
      const a = points.length === 2 ? between(from[0], from[1]) : from[0];
      const b = points.length === 2 ? between(points[0], points[1]) : points[0];
      next = { ...place, cx: clamp(place.cx + (b.x - a.x) / frame.width, 0, 1), cy: clamp(place.cy + (b.y - a.y) / frame.height, 0, 1) };
      if (points.length === 2) {
        g.pinched = true;
        next.size = clamp((place.size * distance(points[0], points[1])) / distance(from[0], from[1]), low, high);
        next.angle = straighten(place.angle + degrees(points[0], points[1]) - degrees(from[0], from[1]));
      }
    }
    const guideX = g.grip === 'item' && Math.abs(next.cx - 0.5) < SNAP;
    const guideY = g.grip === 'item' && Math.abs(next.cy - 0.5) < SNAP;
    if (guideX) next.cx = 0.5;
    if (guideY) next.cy = 0.5;
    const over = g.grip === 'item' && points.length === 1 && distance(points[0], bin) < BIN * 0.7;
    const state = g.grip === 'corner' ? 'hidden' : over ? 'over' : 'shown';
    if ((guideX && !moving?.guideX) || (guideY && !moving?.guideY) || (over && moving?.bin !== 'over')) haptic.tap();
    g.now = next;
    setMoving({ id: item.id, ...next, guideX, guideY, bin: state });
  };

  const finish = ({ nativeEvent: e }: GestureResponderEvent) => {
    const g = gesture.current;
    gesture.current = null;
    setMoving(null);
    if (!g) return;
    const dx = e.pageX - g.origin.x - g.first.x, dy = e.pageY - g.origin.y - g.first.y;
    // A quick flick on a slow phone can end without a single move in between.
    const flick = !g.id && Math.hypot(dx, dy) >= TAP;
    if (!g.moved && !g.pinched && !flick) {
      if (g.id) { if (g.wasSelected) onOpen(g.id); else onSelect(g.id); } else if (selectedId) onSelect(null); else onTap();
      return;
    }
    if (g.id && g.now) {
      if (moving?.bin === 'over') { haptic.hold(); onRemove(g.id); } else onPlace(g.id, g.now);
      return;
    }
    if (!g.pinched && Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy) * 1.5) { haptic.tap(); onSwipe(dx < 0 ? 1 : -1); }
  };

  return <View style={[s.frame, frame]}>
    {children}
    <View
      style={StyleSheet.absoluteFill}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={start}
      onResponderMove={move}
      onResponderRelease={finish}
      onResponderTerminate={() => { gesture.current = null; setMoving(null); }}
    />
    {items.map(item => {
      const live = moving?.id === item.id ? moving : null;
      const shown = live ? { ...item, cx: live.cx, cy: live.cy, size: live.size, angle: live.angle } : item;
      return <OverlayText
        key={item.id} item={shown} frame={frame} selected={item.id === selectedId && live?.bin !== 'over'} faded={live?.bin === 'over'}
        onBox={(width, height) => boxes.current.set(item.id, { width, height })}
        onEdit={() => onOpen(item.id)} onRemove={() => onRemove(item.id)}
        onNudge={(dx, dy) => onPlace(item.id, { ...placeOf(item), cx: clamp(item.cx + dx, 0, 1), cy: clamp(item.cy + dy, 0, 1) })}
      />;
    })}
    {moving?.guideX ? <View pointerEvents="none" style={[s.guide, { left: frame.width / 2, top: 0, bottom: 0, width: 1 }]} /> : null}
    {moving?.guideY ? <View pointerEvents="none" style={[s.guide, { top: frame.height / 2, left: 0, right: 0, height: 1 }]} /> : null}
    {moving && moving.bin !== 'hidden' ? <View pointerEvents="none" style={[s.bin, { left: bin.x - 24, top: bin.y - 24 }, moving.bin === 'over' && s.binOver]}><Ionicons name="trash-outline" size={24} color="white" /></View> : null}
  </View>;
}

const s = StyleSheet.create({
  frame: { borderRadius: 14, overflow: 'hidden', backgroundColor: 'black' },
  guide: { position: 'absolute', backgroundColor: '#5EEAD4' },
  bin: { position: 'absolute', width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000000A6', borderWidth: 1.5, borderColor: '#FFFFFFB3' },
  binOver: { backgroundColor: '#DC2626', borderColor: 'white', transform: [{ scale: 1.3 }] },
});

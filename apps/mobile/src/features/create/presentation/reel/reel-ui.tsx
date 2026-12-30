import { useRef, useState, type PropsWithChildren } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fonts, palette } from '@/design-system/theme';

export type Icon = keyof typeof Ionicons.glyphMap;
const KNOB = 24;

/** Drag handlers for a View; distances are from where the finger went down. */
export function useDrag({ onStart, onMove, onEnd }: {
  /** Where the finger went down inside the view. */
  onStart: (x: number, y: number) => void; onMove: (dx: number, dy: number) => void; onEnd: (dx: number, dy: number) => void;
}) {
  const from = useRef({ x: 0, y: 0 });
  const by = (run: (dx: number, dy: number) => void) => ({ nativeEvent: e }: GestureResponderEvent) => run(e.pageX - from.current.x, e.pageY - from.current.y);
  return {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: ({ nativeEvent: e }: GestureResponderEvent) => { from.current = { x: e.pageX, y: e.pageY }; onStart(e.locationX, e.locationY); },
    onResponderMove: by(onMove),
    onResponderRelease: by(onEnd),
    onResponderTerminate: () => onEnd(0, 0),
  };
}

/** Round see-through button used over the camera and the preview. */
export function RoundButton({ icon, label, caption, onPress, active, disabled }: { icon: Icon; label: string; caption?: string; onPress: () => void; active?: boolean; disabled?: boolean }) {
  return <Pressable onPress={onPress} disabled={disabled} hitSlop={6} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!active, disabled: !!disabled }} style={({ pressed }) => [t.roundWrap, (pressed || disabled) && { opacity: disabled ? 0.4 : 0.7 }]}>
    <View style={[t.round, active && { backgroundColor: 'white' }]}><Ionicons name={icon} size={22} color={active ? palette.ink : 'white'} /></View>
    {caption ? <Text style={t.caption}>{caption}</Text> : null}
  </Pressable>;
}

export function PillButton({ label, icon, onPress, quiet, disabled }: { label: string; icon?: Icon; onPress: () => void; quiet?: boolean; disabled?: boolean }) {
  return <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} style={({ pressed }) => [t.pill, quiet && t.pillQuiet, pressed && { opacity: 0.75 }, disabled && { opacity: 0.4 }]}>
    {icon ? <Ionicons name={icon} size={17} color={quiet ? 'white' : palette.ink} /> : null}
    <Text style={[t.pillText, quiet && { color: 'white' }]}>{label}</Text>
  </Pressable>;
}

export function Choices<T extends string | number>({ label, hideLabel, options, value, onChange }: { label: string; hideLabel?: boolean; options: readonly { label: string; value: T }[]; value: T; onChange: (value: T) => void }) {
  return <View style={t.choiceRow} accessibilityRole="radiogroup" accessibilityLabel={label}>
    {hideLabel ? null : <Text style={t.label}>{label}</Text>}
    <View style={t.choices}>
      {options.map(option => {
        const on = option.value === value;
        return <Pressable key={String(option.value)} onPress={() => onChange(option.value)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${label}: ${option.label}`} style={[t.choice, on && t.choiceOn]}>
          <Text style={[t.choiceText, on && { color: palette.ink }]} numberOfLines={1}>{option.label}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
}

/** Slider from `min` to `max`; upright ones grow upwards. */
export function Slider({ label, value, min = 0, max = 1, onChange, upright, format = v => `${Math.round(v * 100)}%` }: {
  label: string; value: number; min?: number; max?: number; onChange: (value: number) => void; upright?: boolean; format?: (value: number) => string;
}) {
  const [length, setLength] = useState(0);
  const from = useRef(0);
  const room = Math.max(1, length - KNOB);
  const set = (next: number) => onChange(Math.min(max, Math.max(min, next)));
  const handlers = useDrag({
    // The knob jumps to the finger, so tapping anywhere on the track works too.
    onStart: (x, y) => { from.current = min + ((upright ? length - y : x) - KNOB / 2) / room * (max - min); set(from.current); },
    onMove: (dx, dy) => set(from.current + ((upright ? -dy : dx) / room) * (max - min)),
    onEnd: () => {},
  });
  const at = ((value - min) / (max - min)) * room;
  const track = <View
    {...handlers}
    onLayout={({ nativeEvent: { layout } }) => setLength(upright ? layout.height : layout.width)}
    style={upright ? t.sliderUp : t.slider}
    accessible
    accessibilityRole="adjustable"
    accessibilityLabel={label}
    accessibilityValue={{ text: format(value) }}
    accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
    onAccessibilityAction={event => set(value + (event.nativeEvent.actionName === 'increment' ? 0.1 : -0.1) * (max - min))}
  >
    <View pointerEvents="none" style={upright ? t.sliderLineUp : t.sliderLine} />
    <View pointerEvents="none" style={[t.sliderFill, upright ? { width: 4, bottom: KNOB / 2, height: at } : { height: 4, left: KNOB / 2, width: at }]} />
    <View pointerEvents="none" style={[t.knob, upright ? { bottom: at } : { left: at }]} />
  </View>;
  if (upright) return track;
  return <View style={t.sliderRow}>
    <Text style={[t.label, { width: 92 }]} numberOfLines={1}>{label}</Text>
    {track}
    <Text style={t.sliderValue}>{format(value)}</Text>
  </View>;
}

/** Bottom panel for one tool. */
export function Panel({ title, onDone, children }: PropsWithChildren<{ title: string; onDone: () => void }>) {
  return <View style={t.panel}>
    <View style={t.panelHead}>
      <Text style={t.panelTitle} accessibilityRole="header">{title}</Text>
      <Pressable onPress={onDone} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Close ${title}`} style={t.done}><Text style={t.doneText}>Done</Text></Pressable>
    </View>
    <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={t.panelBody} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>{children}</ScrollView>
  </View>;
}

export function Progress({ value, color = '#EF4444', style }: { value: number; color?: string; style?: StyleProp<ViewStyle> }) {
  return <View style={[t.track, style]}><View style={{ height: '100%', width: `${Math.min(100, Math.max(0, value * 100))}%`, backgroundColor: color }} /></View>;
}

export const t = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'black' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 16 },
  title: { fontFamily: fonts.bold, fontSize: 19, lineHeight: 27, color: 'white', textAlign: 'center' },
  text: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: '#FFFFFFCC', textAlign: 'center' },
  label: { fontFamily: fonts.bold, fontSize: 13, color: 'white' },
  roundWrap: { alignItems: 'center', gap: 3, minWidth: 48 },
  round: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: '#00000073' },
  caption: { fontFamily: fonts.bold, fontSize: 11, color: 'white', textShadowColor: '#000000AA', textShadowRadius: 4 },
  pill: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 20, borderRadius: 23, backgroundColor: 'white' },
  pillQuiet: { backgroundColor: '#FFFFFF26' },
  pillText: { fontFamily: fonts.bold, fontSize: 14, color: palette.ink },
  choiceRow: { gap: 8 },
  choices: { flexDirection: 'row', gap: 6 },
  choice: { flex: 1, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#FFFFFF1F' },
  choiceOn: { backgroundColor: 'white' },
  choiceText: { fontFamily: fonts.bold, fontSize: 13, color: 'white' },
  sliderRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  slider: { flex: 1, height: 40, justifyContent: 'center' },
  sliderUp: { width: 40, height: 220, alignItems: 'center' },
  sliderLine: { height: 4, borderRadius: 2, marginHorizontal: KNOB / 2, backgroundColor: '#FFFFFF40' },
  sliderLineUp: { flex: 1, width: 4, borderRadius: 2, marginVertical: KNOB / 2, backgroundColor: '#FFFFFF66' },
  sliderFill: { position: 'absolute', borderRadius: 2, backgroundColor: 'white' },
  knob: { position: 'absolute', width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: 'white', elevation: 3, boxShadow: '0 1px 4px #00000066' },
  sliderValue: { width: 44, fontFamily: fonts.regular, fontSize: 12, color: '#FFFFFFCC', textAlign: 'right', fontVariant: ['tabular-nums'] },
  panel: { backgroundColor: '#171C1C', borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: 340 },
  panelHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 18, paddingRight: 8, paddingTop: 6 },
  panelTitle: { fontFamily: fonts.bold, fontSize: 16, color: 'white' },
  panelBody: { paddingHorizontal: 18, paddingBottom: 16, paddingTop: 4, gap: 14 },
  done: { minHeight: 44, minWidth: 60, alignItems: 'center', justifyContent: 'center' },
  doneText: { fontFamily: fonts.bold, fontSize: 14, color: palette.gold },
  track: { height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: '#FFFFFF40' },
});

import { useEffect, useEffectEvent, useState } from 'react';
import { BackHandler, Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { EdgeInsets } from 'react-native-safe-area-context';
import { fonts, palette } from '@/design-system/theme';
import { REEL_FONTS, SIZE_LIMITS, TEXT_COLORS, boxFor, type ReelText } from '../../domain/reel';
import { FONT_STYLES, boxColor, textStyle } from './overlay-text';
import { RoundButton, Slider, t } from './reel-ui';

const ALIGN = { left: 'center', center: 'right', right: 'left' } as const;

/** Types straight onto the picture, with the size at the side and fonts and colours above the keyboard. */
export function TextComposer({ initial, frameWidth, insets, onDone }: { initial: ReelText; frameWidth: number; insets: EdgeInsets; onDone: (item: ReelText) => void }) {
  const [item, setItem] = useState(initial);
  // The keyboard already covers the bottom edge of the phone.
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const subs = [Keyboard.addListener('keyboardDidShow', () => setTyping(true)), Keyboard.addListener('keyboardDidHide', () => setTyping(false))];
    return () => subs.forEach(sub => sub.remove());
  }, []);
  const set = (changes: Partial<ReelText>) => setItem(now => ({ ...now, ...changes }));
  const size = item.size * frameWidth;
  const done = () => onDone({ ...item, text: item.text.trim() });
  const onBack = useEffectEvent(() => { done(); return true; });
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => onBack());
    return () => sub.remove();
  }, []);
  // No box → solid box → see-through box.
  const nextBox = () => set(!item.background ? { background: boxFor(item.color), boxOpacity: 1 } : item.boxOpacity === 1 ? { boxOpacity: 0.5 } : { background: null, boxOpacity: 1 });
  return <View style={[StyleSheet.absoluteFill, s.scrim, { paddingBottom: typing ? 0 : insets.bottom }]} accessibilityViewIsModal>
    <View style={[s.top, { paddingTop: insets.top + 6 }]}>
      <RoundButton icon={item.align === 'center' ? 'reorder-three' : item.align === 'left' ? 'reorder-two' : 'reorder-four'} label={`Text lined up ${item.align}. Change`} caption={item.align === 'center' ? 'Centre' : item.align === 'left' ? 'Left' : 'Right'} onPress={() => set({ align: ALIGN[item.align] })} />
      <RoundButton icon={item.background ? 'square' : 'square-outline'} label="Change the box behind the text" caption={!item.background ? 'No box' : item.boxOpacity === 1 ? 'Box' : 'Soft box'} active={!!item.background} onPress={nextBox} />
      <View style={{ flex: 1 }} />
      <Pressable onPress={done} hitSlop={10} accessibilityRole="button" accessibilityLabel="Done with text" style={t.done}><Text style={s.doneText}>Done</Text></Pressable>
    </View>
    <View style={s.middle}>
      <Slider upright label="Text size" value={item.size} min={SIZE_LIMITS.text[0]} max={SIZE_LIMITS.text[1]} onChange={next => set({ size: next })} format={v => `${Math.round(v * 300)}`} />
      <View style={s.write}>
        <TextInput
          autoFocus multiline value={item.text} onChangeText={text => set({ text })} maxLength={120} placeholder="Type something" placeholderTextColor="#FFFFFF99" cursorColor={palette.gold}
          allowFontScaling={false} accessibilityLabel="Text on the reel"
          style={[textStyle(item, size), s.input, { paddingHorizontal: size * 0.35, paddingVertical: size * 0.175, borderRadius: size * 0.3, backgroundColor: item.text ? boxColor(item) : 'transparent' }]}
        />
      </View>
    </View>
    <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} style={s.bar} contentContainerStyle={s.row} accessibilityRole="radiogroup" accessibilityLabel="Font">
      {REEL_FONTS.map(({ id, label }) => <Pressable key={id} onPress={() => set({ font: id })} accessibilityRole="radio" accessibilityState={{ checked: item.font === id }} accessibilityLabel={label} style={[s.font, item.font === id && { backgroundColor: 'white' }]}>
        <Text allowFontScaling={false} style={[FONT_STYLES[id], { fontSize: 15, color: item.font === id ? palette.ink : 'white' }]}>{label}</Text>
      </Pressable>)}
    </ScrollView>
    <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} style={s.bar} contentContainerStyle={s.row} accessibilityRole="radiogroup" accessibilityLabel="Colour">
      {TEXT_COLORS.map(({ name, value }) => <Pressable key={value} onPress={() => set({ color: value, background: item.background && boxFor(value) })} accessibilityRole="radio" accessibilityLabel={name} accessibilityState={{ checked: item.color === value }} hitSlop={5} style={[s.color, { backgroundColor: value }, item.color === value && s.colorOn]} />)}
    </ScrollView>
  </View>;
}

const s = StyleSheet.create({
  scrim: { backgroundColor: '#000000B3' },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 12 },
  doneText: { fontFamily: fonts.bold, fontSize: 17, color: 'white' },
  middle: { flex: 1, minHeight: 0, flexDirection: 'row', alignItems: 'center' },
  write: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingRight: 40 },
  input: { minWidth: 160, maxWidth: '100%', maxHeight: '100%' },
  bar: { flexGrow: 0 },
  row: { gap: 10, paddingHorizontal: 14, paddingVertical: 7, alignItems: 'center' },
  font: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 15, borderRadius: 19, backgroundColor: '#FFFFFF2E' },
  color: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: '#FFFFFFB3' },
  colorOn: { borderWidth: 4, borderColor: palette.gold, transform: [{ scale: 1.12 }] },
});

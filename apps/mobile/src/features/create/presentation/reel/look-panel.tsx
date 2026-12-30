import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { fonts, palette } from '@/design-system/theme';
import { haptic } from '@/features/feed/presentation/media';
import { FILTERS, NO_LOOK, lookStyle, type ReelLook } from '../../domain/reel-look';
import { Choices, Panel, PillButton, Slider } from './reel-ui';

const ADJUST = [{ key: 'brightness', label: 'Brightness', min: 0.5, max: 1.5 }, { key: 'contrast', label: 'Contrast', min: 0.5, max: 1.5 }, { key: 'saturate', label: 'Colour', min: 0, max: 2 }] as const;

/** Filters shown on a picture from the reel, and fine tuning. */
export function LookPanel({ look, picture, onChange, onDone }: { look: ReelLook; picture?: string; onChange: (changes: Partial<ReelLook>) => void; onDone: () => void }) {
  const [tab, setTab] = useState<'filters' | 'adjust'>('filters');
  return <Panel title="Filters" onDone={onDone}>
    <Choices label="Show" hideLabel options={[{ value: 'filters', label: 'Filters' }, { value: 'adjust', label: 'Adjust' }]} value={tab} onChange={setTab} />
    {tab === 'filters' ? <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.strip} contentContainerStyle={{ gap: 10, paddingHorizontal: 18 }} accessibilityRole="radiogroup" accessibilityLabel="Filter">
        {FILTERS.map(({ id, label }) => {
          const on = look.filter === id;
          return <Pressable key={id} onPress={() => { haptic.tap(); onChange({ filter: id, strength: 1 }); }} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={label} style={s.filter}>
            <View style={[s.picture, on && { borderColor: palette.gold }]}>
              {picture ? <View style={{ flex: 1, filter: lookStyle({ ...NO_LOOK, filter: id }) }}><Image source={{ uri: picture }} style={{ flex: 1 }} accessibilityIgnoresInvertColors /></View> : null}
            </View>
            <Text style={[s.name, on && { fontFamily: fonts.bold, color: 'white' }]}>{label}</Text>
          </Pressable>;
        })}
      </ScrollView>
      {look.filter === 'none' ? null : <Slider label="Strength" value={look.strength} onChange={strength => onChange({ strength })} />}
    </> : <>
      {ADJUST.map(({ key, label, min, max }) => <Slider key={key} label={label} value={look[key]} min={min} max={max} onChange={value => onChange({ [key]: value })} />)}
      <PillButton quiet label="Reset" icon="refresh" onPress={() => onChange({ brightness: 1, contrast: 1, saturate: 1 })} />
    </>}
  </Panel>;
}

const s = StyleSheet.create({
  strip: { flexGrow: 0, marginHorizontal: -18 },
  filter: { alignItems: 'center', gap: 5 },
  picture: { width: 60, height: 80, borderRadius: 12, overflow: 'hidden', borderWidth: 3, borderColor: 'transparent', backgroundColor: '#FFFFFF1F' },
  name: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 16, color: '#FFFFFFB3' },
});

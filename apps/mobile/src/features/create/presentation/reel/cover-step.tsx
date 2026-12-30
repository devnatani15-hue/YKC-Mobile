import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, palette } from '@/design-system/theme';
import { ReelEditor } from '../../../../../modules/reel-editor';
import { REEL_RATIO, spread } from '../../domain/reel';
import { PillButton, RoundButton, t } from './reel-ui';

const FRAMES = 8;

/** Last step: the picture people see before the reel plays. */
export function CoverStep({ uri, onBack, onDone }: { uri: string; onBack: () => void; onDone: (cover: string) => void }) {
  const insets = useSafeAreaInsets();
  const [frames, setFrames] = useState<string[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        const { duration } = await ReelEditor!.probe(uri);
        const pictures = await ReelEditor!.frames(uri, spread(0, duration, FRAMES), 1080);
        if (current) { setFrames(pictures); setChosen(pictures[0] ?? null); }
      } catch {
        if (current) setFailed(true);
      }
    })();
    return () => { current = false; };
  }, [uri]);

  return <View style={[t.screen, { paddingTop: insets.top + 6, paddingBottom: insets.bottom + 12 }]}>
    <View style={s.top}>
      <RoundButton icon="chevron-back" label="Back to editing" onPress={onBack} />
      <Text style={t.title} accessibilityRole="header">Choose a cover</Text>
      <View style={{ width: 48 }} />
    </View>
    <View style={s.stage}>
      {chosen ? <Image source={{ uri: chosen }} style={s.cover} resizeMode="cover" accessibilityLabel="Chosen cover" />
        : failed ? <Text style={t.text}>Covers couldn’t be made. Go back and try again.</Text> : <ActivityIndicator color="white" size="large" />}
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={s.strip}>
      {frames.map((frame, i) => <Pressable key={frame} onPress={() => setChosen(frame)} accessibilityRole="radio" accessibilityState={{ checked: frame === chosen }} accessibilityLabel={`Cover ${i + 1} of ${frames.length}`} style={[s.frame, frame === chosen && { borderColor: palette.gold }]}>
        <Image source={{ uri: frame }} style={{ flex: 1 }} accessibilityIgnoresInvertColors />
      </Pressable>)}
    </ScrollView>
    <Text style={s.hint}>Next, add a caption and choose who can see it.</Text>
    <View style={s.actions}>
      <PillButton label="Add to post" disabled={!chosen} onPress={() => chosen && onDone(chosen)} />
    </View>
  </View>;
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 12 },
  cover: { height: '100%', aspectRatio: REEL_RATIO, maxWidth: '92%', borderRadius: 16 },
  strip: { gap: 8, paddingHorizontal: 16 },
  frame: { width: 48, height: 80, borderRadius: 10, overflow: 'hidden', borderWidth: 3, borderColor: 'transparent' },
  hint: { fontFamily: fonts.regular, fontSize: 13, color: '#FFFFFFB3', textAlign: 'center', paddingVertical: 12 },
  actions: { paddingHorizontal: 16 },
});

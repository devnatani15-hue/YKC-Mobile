import { useEffect, useState } from 'react';
import { Animated, AppState, BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { fonts, palette } from '@/design-system/theme';
import { haptic } from '@/features/feed/presentation/media';
import { useToast } from '@/features/feed/presentation/feed-ui';
import { ReelEditor } from '../../../../../modules/reel-editor';
import {
  MAX_REEL_SECONDS, PHRASES, REEL_RATIO, SPEEDS, STICKERS, clipSeconds, formatSeconds, isShown, isTooLong, locate, newId, reelSeconds, splitClip,
  type ReelClipDraft, type ReelMusic, type ReelProject, type ReelText,
} from '../../domain/reel';
import { FILTERS, lookStyle, type ReelLook } from '../../domain/reel-look';
import { LookPanel } from './look-panel';
import { ReelPreview, usePlayhead } from './preview';
import { Choices, Panel, PillButton, RoundButton, Slider, t, type Icon } from './reel-ui';
import { Stage } from './stage';
import { TextComposer } from './text-composer';
import { Timeline } from './timeline';
import { TrimBar } from './trim-bar';

type Tool = 'clip' | 'sticker' | 'look' | 'sound' | 'item';
const TOOLS: { id: Exclude<Tool, 'item'> | 'text'; label: string; icon: Icon }[] = [
  { id: 'text', label: 'Text', icon: 'text' },
  { id: 'sticker', label: 'Stickers', icon: 'happy-outline' },
  { id: 'look', label: 'Filters', icon: 'color-filter-outline' },
  { id: 'sound', label: 'Music', icon: 'musical-notes' },
  { id: 'clip', label: 'Clips', icon: 'cut' },
];

/** Edit on the picture itself: the reel fills the screen, tools sit at the side and the timeline below. */
export function Editor({ project, paused, history, onChange, onAddClip, onClose, onNext }: {
  project: ReelProject; paused: boolean; history: { undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean };
  /** Quick changes with the same `group` are undone together. */
  onChange: (update: (p: ReelProject) => ReelProject, group?: string) => void;
  onAddClip: () => void; onClose: () => void; onNext: () => void;
}) {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { playhead, setPlayhead, seek } = usePlayhead();
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);
  /** A held moment of the clip on screen, while a finger is on the timeline or a trim handle. */
  const [still, setStill] = useState<number | null>(null);
  const [tool, setTool] = useState<Tool | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [writing, setWriting] = useState<ReelText | null>(null);
  const [space, setSpace] = useState({ width: 0, height: 0 });
  const [notice, setNotice] = useState('');
  const [noticeFade] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const sub = AppState.addEventListener('change', next => { if (next !== 'active') setPlaying(false); });
    return () => sub.remove();
  }, []);

  const total = reelSeconds(project);
  const tooLong = isTooLong(project);
  const clipIndex = Math.min(playhead.index, project.clips.length - 1);
  const clip = project.clips[clipIndex];
  const selected = project.texts.find(item => item.id === selectedId) ?? null;
  const width = Math.min(space.width, space.height * REEL_RATIO);
  const frame = { width, height: width / REEL_RATIO };
  const panel: Tool | null = tool === 'item' && !selected ? null : tool;

  const setClip = (id: string, changes: Partial<ReelClipDraft>, group?: string) => onChange(p => ({ ...p, clips: p.clips.map(c => (c.id === id ? { ...c, ...changes } : c)) }), group);
  const setItem = (id: string, changes: Partial<ReelText>, group?: string) => onChange(p => ({ ...p, texts: p.texts.map(item => (item.id === id ? { ...item, ...changes } : item)) }), group);
  const setLook = (changes: Partial<ReelLook>) => onChange(p => ({ ...p, look: { ...p.look, ...changes } }), `look-${Object.keys(changes)[0]}`);
  const setMusic = (changes: Partial<ReelMusic>) => onChange(p => ({ ...p, music: p.music && { ...p.music, ...changes } }), `music-${Object.keys(changes)[0]}`);

  const go = (seconds: number, reel = project) => { setStill(null); setTime(seconds); seek(reel, seconds); };
  const say = (words: string) => {
    setNotice(words);
    noticeFade.setValue(1);
    Animated.timing(noticeFade, { toValue: 0, duration: 450, delay: 650, useNativeDriver: true }).start();
  };
  const closeTool = () => { setTool(null); setSelectedId(null); setStill(null); };
  // The phone's back button closes the open panel before it leaves the editor.
  useEffect(() => {
    if (!panel) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { setTool(null); setSelectedId(null); setStill(null); return true; });
    return () => sub.remove();
  }, [panel]);
  const select = (id: string | null) => { setSelectedId(id); setTool(id ? 'item' : null); };

  const newItem = (kind: ReelText['kind'], text: string, size: number, more: Partial<ReelText> = {}): ReelText => ({
    // Each new one lands a little lower, so it never hides the last.
    id: newId(), kind, text, size, cx: 0.5, cy: 0.35 + (project.texts.length % 4) * 0.1, angle: 0, color: '#FFFFFF', background: null, boxOpacity: 1, font: 'classic', align: 'center', start: 0, end: null, ...more,
  });
  const add = (item: ReelText) => { onChange(p => ({ ...p, texts: [...p.texts, item] })); select(item.id); haptic.tap(); };
  const remove = (id: string) => { onChange(p => ({ ...p, texts: p.texts.filter(item => item.id !== id) })); closeTool(); };
  const write = (item: ReelText) => { closeTool(); setPlaying(false); setWriting(item); };
  /** First tap opens the panel, the next one the text itself. */
  const open = (id: string) => {
    const item = project.texts.find(i => i.id === id);
    if (item?.kind === 'text' && panel === 'item') write(item); else select(id);
  };
  const finishWriting = (item: ReelText) => {
    setWriting(null);
    setPlaying(true);
    onChange(p => {
      const known = p.texts.some(i => i.id === item.id);
      if (!item.text) return known ? { ...p, texts: p.texts.filter(i => i.id !== item.id) } : p;
      return { ...p, texts: known ? p.texts.map(i => (i.id === item.id ? item : i)) : [...p.texts, item] };
    });
  };
  const openTool = (id: (typeof TOOLS)[number]['id']) => {
    if (id === 'text') { write(newItem('text', '', 0.085)); return; }
    setSelectedId(null);
    setTool(id);
  };
  const swipeFilter = (step: -1 | 1) => {
    const now = FILTERS.findIndex(f => f.id === project.look.filter);
    const next = FILTERS[(now + step + FILTERS.length) % FILTERS.length];
    setLook({ filter: next.id, strength: 1 });
    say(next.label);
  };

  // ---- Clips ----
  const startOf = (reel: ReelProject, index: number) => reel.clips.slice(0, index).reduce((sum, c) => sum + clipSeconds(c), 0);
  const moveClip = (step: -1 | 1) => {
    const clips = [...project.clips];
    const [moved] = clips.splice(clipIndex, 1);
    clips.splice(clipIndex + step, 0, moved);
    const next = { ...project, clips };
    onChange(() => next);
    go(startOf(next, clipIndex + step), next);
  };
  const removeClip = () => {
    if (project.clips.length === 1) { toast.show('A reel needs at least one clip.'); return; }
    const next = { ...project, clips: project.clips.filter(c => c.id !== clip.id) };
    onChange(() => next);
    go(startOf(next, Math.max(0, clipIndex - 1)), next);
  };
  const copyClip = () => {
    const next = { ...project, clips: project.clips.flatMap(c => (c.id === clip.id ? [c, { ...c, id: newId() }] : [c])) };
    onChange(() => next);
    go(startOf(next, clipIndex + 1), next);
  };
  const split = () => {
    const next = splitClip(project, clip.id, clip.start + (time - startOf(project, clipIndex)) * clip.speed);
    if (!next) { toast.show('Slide the timeline to where you want to cut, a little away from the ends of the clip.'); return; }
    haptic.hold();
    onChange(() => next);
    go(startOf(next, clipIndex + 1), next);
  };

  const chooseMusic = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({ type: 'audio/*' });
      if (picked.canceled) return;
      const file = picked.assets[0];
      const { duration } = await ReelEditor!.probe(file.uri);
      if (!(duration > 0)) throw new Error('empty');
      onChange(p => ({ ...p, music: { uri: file.uri, name: file.name, duration, offset: 0, volume: 0.6 } }));
      go(0);
      setPlaying(true);
    } catch {
      toast.show('This audio file couldn’t be opened. Try another one.', 'error');
    }
  };

  const next = () => {
    if (tooLong) { toast.show(`Reels can be up to ${formatSeconds(MAX_REEL_SECONDS)}. Trim or remove a clip.`, 'error'); return; }
    closeTool();
    setPlaying(false);
    onNext();
  };
  const shown = project.texts.filter(item => item.id === selectedId || isShown(item, time));

  return <KeyboardAvoidingView style={t.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <View style={[s.stage, { marginTop: insets.top + 4 }]} onLayout={({ nativeEvent: { layout } }) => { if (!writing) setSpace({ width: layout.width, height: layout.height }); }}>
      {width > 0 && clip ? <Stage
        frame={frame} items={writing ? [] : shown} selectedId={selectedId}
        onGrab={setSelectedId} onSelect={select} onOpen={open} onRemove={remove} onPlace={(id, place) => setItem(id, place)}
        onTap={() => (panel ? closeTool() : setPlaying(v => !v))} onSwipe={swipeFilter}
      >
        <View style={[StyleSheet.absoluteFill, { filter: lookStyle(project.look) }]}>
          <ReelPreview project={project} playing={playing && !paused} playhead={playhead} onPlayhead={setPlayhead} onTime={setTime} still={still} loopClip={panel === 'clip'} />
        </View>
        {playing || writing || selected || still !== null ? null : <View pointerEvents="none" style={s.play}><Ionicons name="play" size={34} color="white" /></View>}
        <Animated.Text pointerEvents="none" style={[s.notice, { opacity: noticeFade }]}>{notice}</Animated.Text>
      </Stage> : null}

      {writing ? null : <View style={s.top} pointerEvents="box-none">
        <RoundButton icon="close" label="Close" onPress={onClose} />
        <View style={s.undo}>
          <RoundButton icon="arrow-undo" label="Undo" disabled={!history.canUndo} onPress={() => { closeTool(); history.undo(); }} />
          <RoundButton icon="arrow-redo" label="Redo" disabled={!history.canRedo} onPress={() => { closeTool(); history.redo(); }} />
        </View>
      </View>}
      {panel || writing ? null : <View style={s.rail}>
        {TOOLS.map(({ id, label, icon }) => <RoundButton key={id} icon={icon} label={label} caption={label} onPress={() => openTool(id)} />)}
        <RoundButton icon={project.volume ? 'volume-high' : 'volume-mute'} label={project.volume ? 'Mute the video' : 'Turn the video sound on'} caption={project.volume ? 'Sound' : 'Muted'} onPress={() => onChange(p => ({ ...p, volume: p.volume ? 0 : 1 }))} />
      </View>}
    </View>

    {writing ? null : <Timeline
      project={project} time={time} selectedClip={panel === 'clip' ? clip?.id ?? null : null} onAdd={onAddClip}
      onScrub={seconds => {
        const { index, at } = locate(project, seconds);
        setTime(seconds);
        setStill(at);
        if (index !== playhead.index) setPlayhead(p => ({ ...p, index, at }));
      }}
      onScrubEnd={go}
      onClip={(_, seconds) => { go(seconds); setSelectedId(null); setTool('clip'); }}
    />}
    {tooLong ? <Text style={s.warning} accessibilityRole="alert">Reels can be up to 1 minute. Trim or remove a clip.</Text> : null}

    {writing ? null : panel ? <View style={{ backgroundColor: '#171C1C', paddingBottom: insets.bottom, borderTopLeftRadius: 22, borderTopRightRadius: 22 }}>
      {panel === 'clip' && clip ? <Panel title={`Clip ${clipIndex + 1} of ${project.clips.length}`} onDone={closeTool}>
        <TrimBar label="Clip" thumbs={clip.thumbs} start={clip.start} end={clip.end} length={clip.duration} onChange={(start, end) => setClip(clip.id, { start, end }, `trim-${clip.id}`)} onStill={setStill} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.wide} contentContainerStyle={s.actions}>
          <RoundButton icon="cut" label="Split the clip here" caption="Split" onPress={split} />
          <RoundButton icon={clip.sound ? 'volume-high' : 'volume-mute'} label={clip.sound ? 'Turn clip sound off' : 'Turn clip sound on'} caption={clip.sound ? 'Sound' : 'Muted'} onPress={() => setClip(clip.id, { sound: !clip.sound })} />
          <RoundButton icon={clip.fit === 'fill' ? 'contract' : 'expand'} label={clip.fit === 'fill' ? 'Show the whole picture' : 'Fill the screen'} caption={clip.fit === 'fill' ? 'Show all' : 'Fill'} onPress={() => setClip(clip.id, { fit: clip.fit === 'fill' ? 'fit' : 'fill' })} />
          <RoundButton icon="copy-outline" label="Copy the clip" caption="Copy" onPress={copyClip} />
          <RoundButton icon="arrow-back" label="Move clip earlier" caption="Earlier" disabled={clipIndex === 0} onPress={() => moveClip(-1)} />
          <RoundButton icon="arrow-forward" label="Move clip later" caption="Later" disabled={clipIndex === project.clips.length - 1} onPress={() => moveClip(1)} />
          <RoundButton icon="trash-outline" label="Delete clip" caption="Delete" onPress={removeClip} />
        </ScrollView>
        <Choices label="Speed" options={SPEEDS.map(value => ({ value, label: `${value}×` }))} value={clip.speed} onChange={speed => setClip(clip.id, { speed })} />
      </Panel> : null}

      {panel === 'sticker' ? <Panel title="Stickers" onDone={closeTool}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.wide} contentContainerStyle={s.actions}>
          {PHRASES.map((phrase, i) => <Pressable key={phrase} onPress={() => add(newItem('text', phrase, 0.075, { background: ['#0F8A86', '#F2B84B', '#E5484D', '#8B5CF6'][i % 4], color: i % 4 === 1 ? '#111111' : '#FFFFFF' }))} accessibilityRole="button" accessibilityLabel={`Add ${phrase}`} style={({ pressed }) => [s.phrase, { backgroundColor: ['#0F8A86', '#F2B84B', '#E5484D', '#8B5CF6'][i % 4] }, pressed && { opacity: 0.7 }]}><Text style={[s.phraseText, i % 4 === 1 && { color: '#111111' }]}>{phrase}</Text></Pressable>)}
        </ScrollView>
        <View style={s.stickers}>{STICKERS.map(emoji => <Pressable key={emoji} onPress={() => add(newItem('sticker', emoji, 0.24))} accessibilityRole="button" accessibilityLabel={`Add ${emoji}`} style={({ pressed }) => [s.sticker, pressed && { opacity: 0.6 }]}><Text allowFontScaling={false} style={{ fontSize: 30 }}>{emoji}</Text></Pressable>)}</View>
      </Panel> : null}

      {panel === 'look' ? <LookPanel look={project.look} picture={clip?.thumbs[0]} onChange={setLook} onDone={closeTool} /> : null}

      {panel === 'sound' ? <Panel title="Music and sound" onDone={closeTool}>
        {project.music ? <>
          <View style={s.song}>
            <Ionicons name="musical-note" size={18} color={palette.gold} /><Text style={s.songName} numberOfLines={1}>{project.music.name}</Text>
            <RoundButton icon="swap-horizontal" label="Choose another song" onPress={() => void chooseMusic()} />
            <RoundButton icon="trash-outline" label="Remove the song" onPress={() => onChange(p => ({ ...p, music: null }))} />
          </View>
          <Slider label="Song starts" value={project.music.offset} max={Math.max(1, project.music.duration - 1)} format={formatSeconds} onChange={offset => setMusic({ offset })} />
          <Slider label="Music" value={project.music.volume} onChange={volume => setMusic({ volume })} />
        </> : <>
          <Text style={[t.text, { textAlign: 'left' }]}>Use a song or sound saved on your phone. Only add music you’re allowed to share.</Text>
          <PillButton icon="musical-notes-outline" label="Choose a song" onPress={() => void chooseMusic()} />
        </>}
        <Slider label="Video sound" value={project.volume} onChange={volume => onChange(p => ({ ...p, volume }), 'volume')} />
      </Panel> : null}

      {panel === 'item' && selected ? <Panel title={selected.kind === 'text' ? 'Text' : 'Sticker'} onDone={closeTool}>
        <Text style={t.text}>Drag to move. Use two fingers, or the corner, to resize and turn.</Text>
        <View style={s.actions}>
          {selected.kind === 'text' ? <RoundButton icon="create-outline" label="Edit the text" caption="Edit" onPress={() => write(selected)} /> : null}
          <RoundButton icon="copy-outline" label="Copy" caption="Copy" onPress={() => add({ ...selected, id: newId(), cx: Math.min(0.9, selected.cx + 0.06), cy: Math.min(0.9, selected.cy + 0.06) })} />
          <RoundButton icon="layers-outline" label="Bring to the front" caption="To front" onPress={() => onChange(p => ({ ...p, texts: [...p.texts.filter(i => i.id !== selected.id), selected] }))} />
          <RoundButton icon="trash-outline" label="Delete" caption="Delete" onPress={() => remove(selected.id)} />
        </View>
        <Text style={t.label}>Shows from {selected.start.toFixed(1)}s to {(selected.end ?? total).toFixed(1)}s</Text>
        <TrimBar label="Shown" start={Math.min(selected.start, total - 0.5)} end={Math.min(selected.end ?? total, total)} length={total}
          onChange={(start, end) => setItem(selected.id, { start, end: end >= total - 0.05 ? null : end }, `when-${selected.id}`)}
          onStill={seconds => {
            if (seconds === null) { go(time); return; }
            const { index, at } = locate(project, seconds);
            setTime(seconds);
            setStill(at);
            if (index !== playhead.index) setPlayhead(p => ({ ...p, index, at }));
          }} />
      </Panel> : null}
    </View> : <View style={[s.bottom, { paddingBottom: insets.bottom + 8 }]}>
      <RoundButton icon={playing ? 'pause' : 'play'} label={playing ? 'Pause' : 'Play'} onPress={() => setPlaying(v => !v)} />
      <Text style={[s.time, tooLong && { color: '#FCA5A5' }]}>{formatSeconds(Math.min(time, total))} / {formatSeconds(total)}</Text>
      <PillButton label="Next" disabled={paused} onPress={next} />
    </View>}

    {writing ? <TextComposer initial={writing} frameWidth={width} insets={insets} onDone={finishWriting} /> : null}
  </KeyboardAvoidingView>;
}

const s = StyleSheet.create({
  stage: { flex: 1, minHeight: 0, alignItems: 'center', justifyContent: 'center' },
  top: { position: 'absolute', top: 6, left: 8, right: 8, flexDirection: 'row', justifyContent: 'space-between' },
  undo: { flexDirection: 'row', gap: 4 },
  rail: { position: 'absolute', top: 72, right: 8, gap: 9 },
  play: { position: 'absolute', alignSelf: 'center', top: '50%', marginTop: -34, width: 68, height: 68, borderRadius: 34, alignItems: 'center', justifyContent: 'center', paddingLeft: 4, backgroundColor: '#00000080' },
  notice: { position: 'absolute', alignSelf: 'center', top: '45%', fontFamily: fonts.bold, fontSize: 26, lineHeight: 36, color: 'white', textShadowColor: '#000000AA', textShadowRadius: 8 },
  warning: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 18, color: '#FCA5A5', textAlign: 'center', paddingBottom: 6, paddingHorizontal: 16 },
  bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  time: { fontFamily: fonts.bold, fontSize: 14, color: 'white', fontVariant: ['tabular-nums'] },
  wide: { flexGrow: 0, marginHorizontal: -18 },
  actions: { flexDirection: 'row', justifyContent: 'space-around', gap: 12, paddingHorizontal: 18 },
  phrase: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 12 },
  phraseText: { fontFamily: fonts.bold, fontSize: 14, color: 'white' },
  stickers: { flexDirection: 'row', flexWrap: 'wrap' },
  sticker: { width: '12.5%', minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  song: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  songName: { flex: 1, fontFamily: fonts.bold, fontSize: 14, color: 'white' },
});

import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions, useMicrophonePermissions, type CameraType } from 'expo-camera';
import { fonts } from '@/design-system/theme';
import { haptic } from '@/features/feed/presentation/media';
import { useToast } from '@/features/feed/presentation/feed-ui';
import { MAX_REEL_SECONDS, formatSeconds, reelSeconds, type ReelProject } from '../../domain/reel';
import { PillButton, Progress, RoundButton, t } from './reel-ui';

const TIMER_SECONDS = 3;

/** Full-screen camera: tap to start and stop; every take becomes a clip, up to a minute altogether. */
export function Capture({ project, onClose, onRecorded, onUndo, onUpload, onNext }: {
  project: ReelProject; onClose: () => void; onRecorded: (uri: string) => Promise<unknown>; onUndo: () => void; onUpload: () => void; onNext: () => void;
}) {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const camera = useRef<CameraView>(null);
  const [cameraAccess, askCamera] = useCameraPermissions();
  const [micAccess, askMic] = useMicrophonePermissions();
  const [facing, setFacing] = useState<CameraType>('back');
  const [torch, setTorch] = useState(false);
  const [timer, setTimer] = useState(false);
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<'idle' | 'recording' | 'saving'>('idle');
  const [countdown, setCountdown] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const clock = useRef<ReturnType<typeof setInterval>>(undefined);

  const used = reelSeconds(project);
  const left = MAX_REEL_SECONDS - used;
  const total = used + (state !== 'idle' ? Math.min(elapsed, left) : 0);
  const clips = project.clips.length;
  const free = state === 'idle' && countdown === 0;

  const record = async () => {
    if (!camera.current) return;
    setState('recording');
    setElapsed(0);
    haptic.hold();
    const started = Date.now();
    clock.current = setInterval(() => setElapsed((Date.now() - started) / 1000), 100);
    try {
      const video = await camera.current.recordAsync({ maxDuration: left });
      clearInterval(clock.current);
      setState('saving');
      if (video?.uri) await onRecorded(video.uri);
    } catch {
      toast.show('That clip couldn’t be saved. Please try again.', 'error');
    } finally {
      clearInterval(clock.current);
      setState('idle');
    }
  };
  const recordRef = useRef(record);
  useEffect(() => { recordRef.current = record; });

  useEffect(() => {
    if (countdown <= 0) return;
    const tick = setTimeout(() => {
      haptic.tap();
      setCountdown(countdown - 1);
      if (countdown === 1) void recordRef.current();
    }, 1000);
    return () => clearTimeout(tick);
  }, [countdown]);

  // Leaving the app ends the take, so nothing recorded so far is lost.
  useEffect(() => {
    const sub = AppState.addEventListener('change', next => {
      if (next === 'active') return;
      setCountdown(0);
      camera.current?.stopRecording();
    });
    return () => sub.remove();
  }, []);

  const press = () => {
    if (state === 'recording') {
      haptic.hold();
      camera.current?.stopRecording();
      // The phone can take a moment to finish the file; the clip itself ended here.
      clearInterval(clock.current);
      setState('saving');
      return;
    }
    if (state === 'saving') return;
    if (countdown > 0) { setCountdown(0); return; }
    if (left < 0.5) { toast.show('You’ve reached 1 minute. Tap Next to edit your reel.'); return; }
    if (timer) setCountdown(TIMER_SECONDS); else void record();
  };

  if (!cameraAccess || !micAccess) return <View style={[t.screen, t.center]}><ActivityIndicator color="white" /></View>;
  if (!cameraAccess.granted || !micAccess.granted) {
    const blocked = (!cameraAccess.granted && !cameraAccess.canAskAgain) || (!micAccess.granted && !micAccess.canAskAgain);
    const allow = async () => {
      if (blocked) { void Linking.openSettings(); return; }
      if (!cameraAccess.granted && !(await askCamera()).granted) return;
      if (!micAccess.granted) await askMic();
    };
    return <View style={[t.screen, t.center]}>
      <Text style={t.title}>Record your reel</Text>
      <Text style={t.text}>{blocked ? 'Turn on the camera and microphone for YKC in Settings, then come back.' : 'YKC needs your camera and microphone to record. You can also use a video from your phone.'}</Text>
      <PillButton label={blocked ? 'Open Settings' : 'Allow camera and microphone'} onPress={() => void allow()} />
      <PillButton quiet label="Choose a video" icon="images-outline" onPress={onUpload} />
      <PillButton quiet label="Go back" onPress={onClose} />
    </View>;
  }

  return <View style={t.screen}>
    <CameraView
      ref={camera}
      style={StyleSheet.absoluteFill}
      mode="video"
      facing={facing}
      enableTorch={torch && facing === 'back'}
      videoQuality="720p"
      mirror={facing === 'front'}
      onCameraReady={() => setReady(true)}
      onMountError={() => toast.show('The camera couldn’t start. Close this screen and try again.', 'error')}
    />

    <View style={[s.top, { paddingTop: insets.top + 8 }]}>
      <Progress value={total / MAX_REEL_SECONDS} />
      <View style={s.topRow}>
        <RoundButton icon={clips ? 'chevron-back' : 'close'} label={clips ? 'Back to editing' : 'Close'} onPress={onClose} disabled={!free} />
        <View style={[s.clock, state === 'recording' && { backgroundColor: '#DC2626' }]} accessibilityRole="timer"><Text style={s.clockText}>{formatSeconds(total)} / {formatSeconds(MAX_REEL_SECONDS)}</Text></View>
        <View style={{ width: 48 }} />
      </View>
    </View>

    {state === 'recording' ? null : <View style={[s.rail, { top: insets.top + 90 }]}>
      <RoundButton icon="camera-reverse-outline" label="Switch camera" caption="Flip" disabled={!free} onPress={() => { setReady(false); setFacing(f => (f === 'back' ? 'front' : 'back')); }} />
      <RoundButton icon="timer-outline" label="3 second timer" caption={timer ? '3s' : 'Timer'} active={timer} disabled={!free} onPress={() => setTimer(v => !v)} />
      {facing === 'back' ? <RoundButton icon={torch ? 'flash' : 'flash-off'} label="Light" caption="Light" active={torch} disabled={!free} onPress={() => setTorch(v => !v)} /> : null}
    </View>}

    <View style={[StyleSheet.absoluteFill, s.middle]} pointerEvents="none">
      {countdown > 0 ? <Text style={s.countdown} accessibilityLiveRegion="assertive">{countdown}</Text> : null}
      {state === 'saving' || !ready ? <ActivityIndicator color="white" size="large" /> : null}
    </View>

    <View style={[s.bottom, { paddingBottom: insets.bottom + 22 }]}>
      <View style={s.side}>
        {state === 'recording' ? null : <>
          <RoundButton icon="images-outline" label="Upload videos" caption="Upload" disabled={!free} onPress={onUpload} />
          {clips ? <RoundButton icon="arrow-undo-outline" label="Delete last clip" caption="Undo" disabled={!free} onPress={onUndo} /> : null}
        </>}
      </View>
      <Pressable onPress={press} disabled={!ready || state === 'saving'} accessibilityRole="button" accessibilityLabel={countdown ? 'Cancel timer' : state === 'recording' ? 'Stop recording' : 'Start recording'} style={[s.shutter, (!ready || state === 'saving') && { opacity: 0.4 }]}>
        <View style={state === 'recording' ? s.stop : s.start} />
      </Pressable>
      <View style={[s.side, { justifyContent: 'flex-end' }]}>{clips && state !== 'recording' ? <PillButton label="Next" onPress={onNext} disabled={!free} /> : null}</View>
    </View>
  </View>;
}

const s = StyleSheet.create({
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 12, gap: 10 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  clock: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 16, backgroundColor: '#00000073' },
  clockText: { fontFamily: fonts.bold, fontSize: 14, color: 'white', fontVariant: ['tabular-nums'] },
  rail: { position: 'absolute', right: 10, gap: 14 },
  middle: { alignItems: 'center', justifyContent: 'center' },
  countdown: { fontFamily: fonts.bold, fontSize: 110, color: 'white', textShadowColor: '#000000AA', textShadowRadius: 12 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 },
  side: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 },
  shutter: { width: 82, height: 82, borderRadius: 41, borderWidth: 5, borderColor: 'white', alignItems: 'center', justifyContent: 'center' },
  start: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#EF4444' },
  stop: { width: 32, height: 32, borderRadius: 8, backgroundColor: '#EF4444' },
});

import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, StatusBar, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { errorMessage, useToast } from '@/features/feed/presentation/feed-ui';
import { ReelEditor } from '../../../../../modules/reel-editor';
import { pickMedia } from '../../data/pick-media';
import { deliverReel, reelProject } from '../../data/reel-store';
import { MIN_CLIP_SECONDS, emptyReel, newId, spread, toSpec, type ReelClipDraft, type ReelProject } from '../../domain/reel';
import { Capture } from './capture';
import { CoverStep } from './cover-step';
import { Editor } from './editor';
import { PillButton, Progress, t } from './reel-ui';
import { useHistory } from './use-history';

const editor = ReelEditor!;
type Step = 'capture' | 'edit' | 'cover';

/** Record → edit → cover → post (web: components/create-video/CreateVideoStudio.tsx). */
export function ReelStudio({ fromComposer, projectId }: { fromComposer: boolean; projectId?: string }) {
  const router = useRouter();
  const toast = useToast();
  /** Set when changing a reel that is already in the post, which keeps it whatever happens here. */
  const [saved] = useState(() => reelProject(projectId));
  const { value: project, previous, change: setProject, ...history } = useHistory<ReelProject>(() => saved ?? emptyReel());
  const [step, setStep] = useState<Step>(project.clips.length ? 'edit' : 'capture');
  const [busy, setBusy] = useState<string | null>(null);
  const [exporting, setExporting] = useState<number | null>(null);
  /** The finished video, and the project it was made from: unchanged projects aren't exported twice. */
  const [result, setResult] = useState<{ uri: string; project: ReelProject } | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; void editor.cancel(); }; }, []);

  const leave = useCallback(() => { if (router.canGoBack()) router.back(); else router.replace('/feed'); }, [router]);
  const hasClips = project.clips.length > 0;
  const changed = saved ? project !== saved : hasClips;
  const close = useCallback(() => {
    if (!changed) { leave(); return; }
    Alert.alert(saved ? 'Discard your changes?' : 'Leave the reel maker?', saved ? 'The reel in your post will stay as it was.' : 'Your clips and edits will be lost.', [{ text: 'Keep editing', style: 'cancel' }, { text: 'Leave', style: 'destructive', onPress: leave }]);
  }, [changed, saved, leave]);

  const goBack = useEffectEvent(() => {
    if (exporting !== null) void editor.cancel();
    else if (step === 'cover') setStep('edit');
    else if (step === 'capture' && hasClips) setStep('edit');
    else close();
  });
  // Registered once, so open panels in the editor get the back button first.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { goBack(); return true; });
    return () => sub.remove();
  }, []);

  /** Reads length and stills, then adds the videos to the end of the reel. Returns how many were added. */
  const addVideos = async (uris: string[]) => {
    const added: ReelClipDraft[] = [];
    let problem: string | null = null;
    for (const uri of uris) {
      try {
        const info = await editor.probe(uri);
        if (!info.hasVideo || info.duration < MIN_CLIP_SECONDS) { problem = 'That clip is too short. Record a little longer.'; continue; }
        const thumbs = await editor.frames(uri, spread(0, info.duration, Math.min(12, Math.max(6, Math.round(info.duration)))), 160).catch(() => []);
        added.push({ id: newId(), uri, duration: info.duration, start: 0, end: info.duration, speed: 1, sound: true, fit: info.width > info.height ? 'fit' : 'fill', thumbs });
      } catch {
        problem = 'This video couldn’t be added. Try another one.';
      }
    }
    if (!alive.current) return 0;
    if (added.length) setProject(p => ({ ...p, clips: [...p.clips, ...added] }));
    if (problem) toast.show(problem, 'error');
    return added.length;
  };

  const importVideos = async () => {
    try {
      const picked = await pickMedia('video');
      if (!picked.length) return;
      setBusy(picked.length > 1 ? `Adding ${picked.length} videos…` : 'Adding your video…');
      if (await addVideos(picked.map(file => file.uri))) setStep('edit');
    } catch (e) {
      toast.show(errorMessage(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  const finishEditing = async () => {
    if (result?.project === project) { setStep('cover'); return; }
    setExporting(0);
    const sub = editor.addListener('onProgress', event => setExporting(now => (now === null ? null : Math.max(now, event.progress))));
    try {
      const uri = await editor.exportReel(toSpec(project));
      if (!alive.current) return;
      setResult({ uri, project });
      setStep('cover');
    } catch (e) {
      if (alive.current && (e as { code?: string }).code !== 'ERR_REEL_CANCELLED') toast.show('Your reel couldn’t be created. Please try again.', 'error');
    } finally {
      sub.remove();
      if (alive.current) setExporting(null);
    }
  };

  const addToPost = (cover: string) => {
    if (!result) return;
    deliverReel({ uri: result.uri, name: 'reel.mp4', mimeType: 'video/mp4', size: null, kind: 'video', reel: { projectId: project.id, cover } }, project);
    if (fromComposer && router.canGoBack()) router.back(); else router.replace('/compose');
  };

  return <View style={t.screen}>
    <StatusBar barStyle="light-content" />
    {step === 'capture' ? <Capture
      project={project}
      onClose={hasClips ? () => setStep('edit') : close}
      onRecorded={uri => addVideos([uri])}
      onUndo={() => setProject(p => ({ ...p, clips: p.clips.slice(0, -1) }))}
      onUpload={() => void importVideos()}
      onNext={() => setStep('edit')}
    /> : step === 'edit' ? <Editor
      project={project}
      paused={exporting !== null}
      onChange={setProject}
      // Nothing to go back to before the first clip.
      history={{ ...history, canUndo: !!previous?.clips.length }}
      onAddClip={() => setStep('capture')}
      onClose={close}
      onNext={() => void finishEditing()}
    /> : result ? <CoverStep uri={result.uri} onBack={() => setStep('edit')} onDone={addToPost} /> : null}

    {exporting !== null || busy ? <SafeAreaView style={[t.screen, { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000000E6' }]}>
      <View style={t.center} accessibilityLiveRegion="polite">
        {exporting !== null ? <>
          <Text style={t.title}>Creating your reel… {Math.round(exporting * 100)}%</Text>
          <Progress value={exporting} color="#F2B84B" style={{ width: '80%', height: 6 }} />
          <Text style={t.text}>Keep the app open.</Text>
          <PillButton quiet label="Cancel" onPress={() => void editor.cancel()} />
        </> : <><ActivityIndicator color="white" size="large" /><Text style={t.text}>{busy}</Text></>}
      </View>
    </SafeAreaView> : null}
  </View>;
}

import { Suspense, lazy } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ToastProvider } from '@/features/feed/presentation/feed-ui';
import { ReelEditor } from '../../../../../modules/reel-editor';
import { PillButton, t } from './reel-ui';

// Loaded only where it can run: the camera library fails to load without its native half.
const ReelStudio = lazy(() => import('./reel-studio').then(m => ({ default: m.ReelStudio })));

export function ReelScreen(props: { fromComposer: boolean; projectId?: string }) {
  if (!ReelEditor) return <Unavailable />;
  return <ToastProvider>
    <Suspense fallback={<View style={[t.screen, t.center]}><ActivityIndicator color="white" /></View>}><ReelStudio {...props} /></Suspense>
  </ToastProvider>;
}

/** Web preview, or an app installed before the reel maker existed. */
function Unavailable() {
  const router = useRouter();
  return <SafeAreaView style={t.screen}>
    <View style={t.center}>
      <Text style={t.title}>Reels are made in the phone app</Text>
      <Text style={t.text}>Install the latest version of the app to record and edit a reel. You can still post a video you already have.</Text>
      <PillButton label="Upload a video" icon="cloud-upload-outline" onPress={() => router.replace('/compose?attach=video')} />
      <PillButton quiet label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/feed'))} />
    </View>
  </SafeAreaView>;
}

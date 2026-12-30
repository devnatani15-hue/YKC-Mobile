import { useLocalSearchParams } from 'expo-router';
import { ReelScreen } from '@/features/create/presentation/reel/reel-screen';

/** /reel, or /reel?from=compose&project=<id> to go back to an open post (and edit its reel). */
export default function ReelRoute() {
  const { from, project } = useLocalSearchParams<{ from?: string; project?: string }>();
  return <ReelScreen fromComposer={from === 'compose'} projectId={project} />;
}

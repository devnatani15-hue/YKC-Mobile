import { Redirect, useLocalSearchParams } from 'expo-router';
import { LATEST_KINDS, LatestScreen, type LatestKind } from '@/features/home/presentation/latest-screen';

/** /latest/all | community | groups | discussions */
export default function LatestRoute() {
  const { kind } = useLocalSearchParams<{ kind: string }>();
  if (!LATEST_KINDS.includes(kind as LatestKind)) return <Redirect href="/" />;
  return <LatestScreen kind={kind as LatestKind} />;
}

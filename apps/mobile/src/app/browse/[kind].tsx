import { Redirect, useLocalSearchParams } from 'expo-router';
import { isBrowseKind } from '@/features/explore/domain/discover';
import { BrowseScreen } from '@/features/explore/presentation/browse-screen';

/** /browse/events | volunteer | shops | groups | forums | stories, with &search=… */
export default function BrowseRoute() {
  const { kind, search } = useLocalSearchParams<{ kind: string; search?: string }>();
  if (!isBrowseKind(kind)) return <Redirect href="/explore" />;
  return <BrowseScreen key={kind} kind={kind} initialSearch={search ?? ''} />;
}

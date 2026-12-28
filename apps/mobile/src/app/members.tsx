import { useLocalSearchParams } from 'expo-router';
import { MembersScreen } from '@/features/network/presentation/members-screen';
import type { DirectoryView } from '@/features/network/domain/members';

/** /members?view=all|connections|following&search=… */
export default function MembersRoute() {
  const params = useLocalSearchParams<{ view?: string; search?: string }>();
  const view: DirectoryView = params.view === 'connections' || params.view === 'following' ? params.view : 'all';
  return <MembersScreen initialView={view} initialSearch={params.search ?? ''} />;
}

import { useLocalSearchParams } from 'expo-router';
import { ConnectionsScreen } from '@/features/network/presentation/connections-screen';
import { CONNECTION_TABS, type ConnectionTab } from '@/features/network/domain/members';

/** /connections?tab=all-members|connections|requests|sent */
export default function ConnectionsRoute() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const initialTab = (CONNECTION_TABS as readonly string[]).includes(tab ?? '') ? (tab as ConnectionTab) : 'connections';
  return <ConnectionsScreen key={initialTab} initialTab={initialTab} />;
}

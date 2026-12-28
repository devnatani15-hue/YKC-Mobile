import { useLocalSearchParams } from 'expo-router';
import { FollowingScreen } from '@/features/network/presentation/following-screen';

/** /following?tab=people|pages (web: /dashboard/following). */
export default function FollowingRoute() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const initialTab = tab === 'pages' ? 'pages' : 'people';
  return <FollowingScreen key={initialTab} initialTab={initialTab} />;
}

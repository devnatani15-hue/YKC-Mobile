import { useLocalSearchParams } from 'expo-router';
import { PageDirectoryScreen } from '@/features/organizations/presentation/page-directory-screen';

/** /directory?type=business|non_profit&following=true (web: /dashboard/directory/business and /organizations). */
export default function DirectoryRoute() {
  const { type, following } = useLocalSearchParams<{ type?: string; following?: string }>();
  const initialType = type === 'non_profit' ? 'non_profit' : 'business';
  return <PageDirectoryScreen key={initialType} initialType={initialType} followingOnly={following === 'true'} />;
}

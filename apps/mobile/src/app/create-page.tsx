import { useLocalSearchParams } from 'expo-router';
import { CreatePageScreen } from '@/features/organizations/presentation/create-page-screen';

/** /create-page?type=business|non_profit (web: /pages/create). */
export default function CreatePageRoute() {
  const { type } = useLocalSearchParams<{ type?: string }>();
  return <CreatePageScreen initialType={type === 'business' || type === 'non_profit' ? type : undefined} />;
}

import { useLocalSearchParams } from 'expo-router';
import { SettingsScreen } from '@/features/settings/presentation/settings-screen';
import { isSettingsTab } from '@/features/settings/domain/settings';

/** /settings (menu) and /settings?tab=login|personal|notifications|… (web: /dashboard/settings?tab=…). */
export default function SettingsRoute() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  return <SettingsScreen tab={isSettingsTab(tab) ? tab : null} />;
}

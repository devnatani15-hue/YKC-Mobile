import { useLocalSearchParams } from 'expo-router';
import { HUB_TABS, VolunteerHubScreen, type HubTab } from '@/features/impact/presentation/volunteer-hub-screen';

/** /volunteer-hub?tab=hours|review|applications|saved */
export default function VolunteerHubRoute() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const initial = HUB_TABS.includes(tab as HubTab) ? (tab as HubTab) : 'hours';
  return <VolunteerHubScreen key={initial} initialTab={initial} />;
}

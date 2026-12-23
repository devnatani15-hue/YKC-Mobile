import { useLocalSearchParams } from 'expo-router';
import { HandoffScreen } from '@/design-system/handoff-screen';
export default function DetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <HandoffScreen id={id} nested />;
}

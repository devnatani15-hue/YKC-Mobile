import { useLocalSearchParams } from 'expo-router';
import { PostScreen } from '@/features/home/presentation/post-screen';

export default function PostRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PostScreen key={id} id={id} />;
}

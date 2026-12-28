import { useLocalSearchParams } from 'expo-router';
import { PostComposerScreen } from '@/features/create/presentation/post-composer-screen';
import type { PostMode } from '@/features/create/domain/composer';

/** /compose?mode=quote|check_in&attach=photo|video&poll=1&link=1 */
export default function ComposeRoute() {
  const params = useLocalSearchParams<{ mode?: string; attach?: string; poll?: string; link?: string }>();
  const mode: PostMode = params.mode === 'quote' || params.mode === 'check_in' ? params.mode : 'regular';
  const attach = params.attach === 'photo' || params.attach === 'video' ? params.attach : undefined;
  return <PostComposerScreen mode={mode} attach={attach} poll={params.poll === '1'} videoLink={params.link === '1'} />;
}

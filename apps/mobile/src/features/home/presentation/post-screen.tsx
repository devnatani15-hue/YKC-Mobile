import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchFeedStats, fetchPost } from '@/features/feed/data/activity-feed-repository';
import { PlaybackProvider } from '@/features/feed/presentation/media';
import { PostCard, type FeedCardControls } from '@/features/feed/presentation/post-card';
import { ReelsModal, useReelsLauncher } from '@/features/feed/presentation/reels';
import { ToastProvider } from '@/features/feed/presentation/feed-ui';
import { useAuth } from '@/features/identity/presentation/auth-provider';
import { ScreenHeader, tone, useGrid } from '@/features/network/presentation/network-ui';
import type { FeedItem } from '@/features/feed/domain/activity-feed';
import { HomeRows, h } from './home-ui';

/** One post opened from Home, with the same reactions, comments and menu as in the Activity Feed. */
export function PostScreen({ id }: { id: string }) {
  const { gutter } = useGrid();
  // Home's rows leave out reactions, polls and link previews, so the whole post is loaded here, fresh each time.
  const query = useQuery({ queryKey: ['home', 'post', id], queryFn: () => fetchPost(id), gcTime: 0 });
  return <ToastProvider>
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.content, { paddingHorizontal: gutter }]}>
        <ScreenHeader title="Post" fallback="/" />
        {query.data ? <Post initial={query.data} /> : <View style={h.card}>
          <HomeRows query={query} empty="This post isn’t available. It may have been removed or shared with a smaller group.">{null}</HomeRows>
        </View>}
      </ScrollView>
    </SafeAreaView>
  </ToastProvider>;
}

function Post({ initial }: { initial: FeedItem }) {
  const router = useRouter();
  const client = useQueryClient();
  const focused = useIsFocused();
  const { session } = useAuth();
  const me = session?.user.id ?? '';
  const stats = useQuery({ queryKey: ['activity-feed', 'stats', me], queryFn: fetchFeedStats, enabled: !!me });
  const [item, setItem] = useState(initial);
  const [muted, setMuted] = useState(true);
  const items = useMemo(() => [item], [item]);
  const reels = useReelsLauncher(items);
  const openReels = reels.open;
  const isAdmin = stats.data?.isAdmin ?? false;
  const controls = useMemo<FeedCardControls>(() => {
    const reload = () => void client.invalidateQueries({ queryKey: ['home'], predicate: q => q.queryKey[1] !== 'post' });
    return {
      setMemberSnoozed: reload, setMemberUnfollowed: reload, setPageUnfollowed: reload,
      onPostChanged: (_, changes) => { setItem(prev => ({ ...prev, ...changes }) as FeedItem); reload(); },
      onPostRemoved: () => { reload(); if (router.canGoBack()) router.back(); else router.replace('/'); },
      onOpenVideos: openReels,
    };
  }, [client, router, openReels]);
  const playback = useMemo(() => ({ activeKey: item.id, muted, setMuted, enabled: focused && !reels.visible }), [item.id, muted, focused, reels.visible]);
  return <PlaybackProvider value={playback}>
    <PostCard item={item} currentUserId={me} isAdmin={isAdmin} videosOnly={false} controls={controls} />
    <ReelsModal visible={reels.visible} onClose={reels.close} items={items} startIndex={reels.startIndex} currentUserId={me} isAdmin={isAdmin} onPostChanged={controls.onPostChanged} onEndReached={() => {}} loadingMore={false} />
  </PlaybackProvider>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tone.canvas },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingTop: 12, paddingBottom: 40, gap: 16 },
});

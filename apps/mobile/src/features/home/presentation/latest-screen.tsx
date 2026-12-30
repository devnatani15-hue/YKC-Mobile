import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useInfiniteQuery } from '@tanstack/react-query';
import { palette } from '@/design-system/theme';
import { SegmentedTabs, ScreenHeader, tone, useGrid } from '@/features/network/presentation/network-ui';
import { fetchDiscussions, fetchLatestPosts, type Batch, type Cursor, type Discussion, type HomePost } from '../data/home-repository';
import { DiscussionRow, HomeRows, PostRow, h } from './home-ui';

export const LATEST_KINDS = ['all', 'community', 'groups', 'discussions'] as const;
export type LatestKind = (typeof LATEST_KINDS)[number];
type Row = HomePost | Discussion;
const PAGE = 20;

/** Every row behind a Home card (web: /dashboard/latest-posts, /groups/posts, /groups/discussions). */
export function LatestScreen({ kind }: { kind: LatestKind }) {
  const router = useRouter();
  const { gutter } = useGrid();
  const query = useInfiniteQuery({
    queryKey: ['home', 'latest-all', kind],
    queryFn: ({ pageParam }): Promise<Batch<Row>> => (kind === 'discussions' ? fetchDiscussions(PAGE, pageParam) : fetchLatestPosts(kind, PAGE, pageParam)),
    initialPageParam: null as Cursor | null,
    getNextPageParam: last => last.next,
  });
  const rows = [...new Map((query.data?.pages ?? []).flatMap(p => p.items).map(row => [row.id, row])).values()];
  const title = kind === 'groups' ? 'Group posts' : kind === 'discussions' ? 'Discussions' : 'Latest posts';
  return <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
    <FlatList
      data={rows}
      keyExtractor={row => row.id}
      renderItem={({ item, index }) => <View style={s.row}>{'activity_at' in item ? <DiscussionRow item={item} first={index === 0} /> : <PostRow post={item} first={index === 0} group={kind === 'groups'} />}</View>}
      ListHeaderComponent={<View style={{ gap: 14, paddingBottom: 14 }}>
        <ScreenHeader title={title} fallback="/" />
        {kind === 'all' || kind === 'community' ? <SegmentedTabs<'all' | 'community'> stretch value={kind} onChange={next => router.setParams({ kind: next })} tabs={[{ value: 'all', label: 'Your network', icon: 'people-outline' }, { value: 'community', label: 'Community', icon: 'earth-outline' }]} /> : null}
      </View>}
      ListEmptyComponent={<View style={h.card}><HomeRows query={query} empty={kind === 'discussions' ? 'No discussions in your groups yet.' : 'No new posts here yet.'}>{null}</HomeRows></View>}
      ListFooterComponent={query.isFetchingNextPage ? <ActivityIndicator color={palette.teal} style={{ marginTop: 16 }} /> : query.isFetchNextPageError ? <Text style={[h.muted, { textAlign: 'center', padding: 16 }]}>Couldn’t load more. Pull down to try again.</Text> : undefined}
      onEndReached={() => { if (query.hasNextPage && !query.isFetching) void query.fetchNextPage(); }}
      onEndReachedThreshold={0.6}
      refreshControl={<RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} tintColor={palette.teal} />}
      style={{ width: '100%' }}
      contentContainerStyle={[s.content, { paddingHorizontal: gutter }]}
    />
  </SafeAreaView>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tone.canvas },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingTop: 12, paddingBottom: 40 },
  row: { backgroundColor: 'white', paddingHorizontal: 16 },
});

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, type ListRenderItem, type ListViewToken, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused, useNavigation, useRouter, type Href } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { fonts, palette } from '@/design-system/theme';
import { useAuth } from '@/features/identity/presentation/auth-provider';
import {
  ACTIVITY_FEED_TABS,
  ACTIVITY_FEED_TAB_LABELS,
  DEFAULT_ACTIVITY_FEED_TAB,
  QUICK_TOPICS,
  SORT_OPTIONS,
  appendUnique,
  matchesFilters,
  postHasVideoContent,
  type ActivityFeedCursor,
  type ActivityFeedQuery,
  type ActivityFeedSort,
  type FeedItem,
  type FeedMediaView,
  type FeedStats,
} from '../domain/activity-feed';
import { fetchActivityFeedPage, fetchFeaturedFields, fetchFeedStats, fetchFeedTopics } from '../data/activity-feed-repository';
import { webApiBaseUrl } from '../data/web-api';
import { Avatar, ToastProvider, feedColors, ui, useFeedLayout, useToast } from './feed-ui';
import { onFeedRefresh } from '../domain/feed-events';
import { PostCard, type FeedCardControls } from './post-card';
import { PlaybackProvider, haptic } from './media';
import { ReelsModal, ReelsPager, useReelsLauncher } from './reels';
import { isVideoUrl } from '../domain/activity-feed';

/** Activity Feed (web: app/dashboard/activity-feed + components/feed/ActivityFeedTabs.tsx), laid out for phones. */
export function ActivityFeedScreen() {
  return <ToastProvider><ActivityFeed /></ToastProvider>;
}

function ActivityFeed() {
  const { session } = useAuth();
  const userId = session?.user.id ?? '';
  const layout = useFeedLayout();
  const listRef = useRef<FlatList<FeedItem>>(null);

  const [query, setQuery] = useState<ActivityFeedQuery>({ tab: DEFAULT_ACTIVITY_FEED_TAB, topicId: null, sort: 'new', city: '' });
  const [items, setItems] = useState<FeedItem[]>([]);
  const [cursor, setCursor] = useState<ActivityFeedCursor | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mediaView, setMediaView] = useState<FeedMediaView>('feed');
  const [showGuide, setShowGuide] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [snoozed, setSnoozed] = useState<ReadonlySet<string>>(() => new Set());
  // Playback: like Instagram, the most visible video plays muted; one mute switch for the feed.
  const [activeVideoPost, setActiveVideoPost] = useState<string | null>(null);
  const [muted, setMuted] = useState(true);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const focused = useIsFocused();
  const scrollY = useRef(0);
  const navigation = useNavigation();
  const router = useRouter();
  const [unfollowedMembers, setUnfollowedMembers] = useState<ReadonlySet<string>>(() => new Set());
  const [unfollowedPages, setUnfollowedPages] = useState<ReadonlySet<string>>(() => new Set());
  const requestId = useRef(0);
  const loadingMoreRef = useRef(false);

  const stats = useQuery({ queryKey: ['activity-feed', 'stats', userId], queryFn: fetchFeedStats, enabled: !!userId });
  const topics = useQuery({ queryKey: ['activity-feed', 'topics'], queryFn: fetchFeedTopics, staleTime: 10 * 60_000 });
  const isAdmin = stats.data?.isAdmin ?? false;

  /** Featured Page details arrive after the posts, so they never hold up the feed. */
  const addFeaturedFields = useCallback(async (batch: FeedItem[]) => {
    const fields = await fetchFeaturedFields(batch);
    if (Object.keys(fields).length) setItems(list => list.map(item => (fields[item.id] ? { ...item, ...fields[item.id] } : item)));
  }, []);

  /** Fetches page one into state; every state update happens after the request settles. */
  const fetchFirstPage = useCallback(async (id: number, next: ActivityFeedQuery) => {
    try {
      const batch = await fetchActivityFeedPage(next);
      if (id !== requestId.current) return;
      setItems(batch.items);
      void addFeaturedFields(batch.items);
      setCursor(batch.nextCursor);
      setHasMore(batch.hasMore);
    } catch (e) {
      console.error('Activity feed load error:', e);
      if (id !== requestId.current) return;
      setItems([]);
      setError('Unable to load feed.');
    } finally {
      if (id === requestId.current) { setLoading(false); setRefreshing(false); }
    }
  }, [addFeaturedFields]);

  const loadFirstPage = useCallback((next: ActivityFeedQuery, mode: 'initial' | 'refresh' = 'initial') => {
    const id = ++requestId.current;
    if (mode === 'refresh') setRefreshing(true); else setLoading(true);
    setError(null);
    setHasMore(false);
    return fetchFirstPage(id, next);
  }, [fetchFirstPage]);

  // First page for the signed-in member (loading starts true, so nothing to set up front).
  const [initialQuery] = useState(query);
  useEffect(() => {
    if (userId) void fetchFirstPage(++requestId.current, initialQuery);
  }, [userId, fetchFirstPage, initialQuery]);

  const changeQuery = (changes: Partial<ActivityFeedQuery>) => {
    const next = { ...query, ...changes };
    setQuery(next);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    void loadFirstPage(next);
  };

  const loadMore = useCallback(async () => {
    if (loadingMoreRef.current || loading || refreshing || !hasMore || !cursor) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    const id = requestId.current;
    try {
      const batch = await fetchActivityFeedPage(query, cursor);
      if (id !== requestId.current) return;
      setItems(prev => appendUnique(prev, batch.items));
      void addFeaturedFields(batch.items);
      setCursor(batch.nextCursor);
      setHasMore(batch.hasMore);
    } catch (e) {
      console.error('Activity feed load more error:', e);
      if (id === requestId.current) setHasMore(false);
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [cursor, hasMore, loading, refreshing, query, addFeaturedFields]);

  const refresh = () => {
    void stats.refetch();
    void loadFirstPage(query, 'refresh');
  };

  const queryRef = useRef(query);
  useEffect(() => { queryRef.current = query; }, [query]);

  const controls = useMemo<FeedCardControls>(() => ({
    setMemberSnoozed: (memberId, on) => setSnoozed(prev => { const next = new Set(prev); if (on) next.add(memberId); else next.delete(memberId); return next; }),
    setMemberUnfollowed: memberId => setUnfollowedMembers(prev => new Set(prev).add(memberId)),
    setPageUnfollowed: pageId => setUnfollowedPages(prev => new Set(prev).add(pageId)),
    // Recheck an edited post against the active filters without losing the scroll position.
    onPostChanged: (postId, changes) => setItems(list => {
      const next = list.map(item => (item.id === postId ? { ...item, ...changes } : item));
      return 'feed_topic_id' in changes || 'feed_city' in changes ? next.filter(item => item.id !== postId || matchesFilters(item, queryRef.current)) : next;
    }),
    onPostRemoved: postId => setItems(list => list.filter(item => item.id !== postId)),
    onOpenVideos: postId => reelsRef.current(postId),
  }), []);

  const reels = useReelsLauncher(items);
  const reelsRef = useRef(reels.open);
  useEffect(() => { reelsRef.current = reels.open; }, [reels.open]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => setAppActive(state === 'active'));
    return () => sub.remove();
  }, []);

  // A post published from the composer: back to the top with fresh results (web: notifyFeedRefresh).
  const toast = useToast();
  const refetchStats = stats.refetch;
  useEffect(() => onFeedRefresh(message => {
    if (message) toast.show(message);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    void loadFirstPage(queryRef.current);
    void refetchStats();
  }), [toast, loadFirstPage, refetchStats]);

  // Tapping the Feed tab again: back to the top, or refresh when already there.
  useEffect(() => {
    const tabs = navigation as unknown as { addListener: (event: 'tabPress', cb: () => void) => () => void };
    return tabs.addListener('tabPress', () => {
      if (!focused) return;
      haptic.tap();
      if (mediaView === 'videos') { setMediaView('feed'); return; }
      if (scrollY.current > 40) listRef.current?.scrollToOffset({ offset: 0, animated: true });
      else void loadFirstPage(query, 'refresh');
    });
  }, [navigation, focused, mediaView, loadFirstPage, query]);

  const [viewability] = useState({ itemVisiblePercentThreshold: 60, minimumViewTime: 150 });
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: (ListViewToken & { item: FeedItem })[] }) => {
    const withVideo = viewableItems.find(token => token.isViewable && ((token.item.media_urls ?? []).some(isVideoUrl) || (token.item.shared_post?.media_urls ?? []).some(isVideoUrl)));
    setActiveVideoPost(withVideo?.item.id ?? null);
  }, []);
  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => { scrollY.current = event.nativeEvent.contentOffset.y; }, []);
  const playback = useMemo(() => ({
    activeKey: activeVideoPost,
    muted,
    setMuted,
    enabled: focused && appActive && !reels.visible && mediaView === 'feed',
  }), [activeVideoPost, muted, focused, appActive, reels.visible, mediaView]);

  const isVideos = mediaView === 'videos';
  const visible = useMemo(() => (isVideos ? items.filter(postHasVideoContent) : items), [items, isVideos]);
  // Videos shows only video posts: keep paging until a few are loaded, so it never looks empty early.
  const videoCount = isVideos ? visible.length : Infinity;
  useEffect(() => {
    if (videoCount >= 3 || !hasMore || loading) return;
    const timer = setTimeout(() => void loadMore(), 0);
    return () => clearTimeout(timer);
  }, [videoCount, hasMore, loading, loadMore]);
  const quickTopics = QUICK_TOPICS.flatMap(quick => {
    const topic = topics.data?.find(t => t.slug === quick.slug);
    return topic ? [{ id: topic.id, label: quick.label }] : [];
  });
  const filtersActive = !!query.city || query.topicId !== null || query.sort !== 'new';

  const hiddenByControls = useCallback((item: FeedItem) => {
    if (item.author.id === userId) return false;
    const asPage = !!(item.page_id || item.page) && item.posted_as === 'page' && !!item.page;
    if (!asPage && snoozed.has(item.author.id)) return true;
    if (query.tab !== 'following') return false;
    if (!asPage && unfollowedMembers.has(item.author.id)) return true;
    return asPage && unfollowedPages.has(item.page?.id || item.page_id || '');
  }, [userId, snoozed, unfollowedMembers, unfollowedPages, query.tab]);

  const renderItem: ListRenderItem<FeedItem> = useCallback(({ item }) => (
    <View style={{ marginBottom: 12 }}>
      <PostCard item={item} currentUserId={userId} isAdmin={isAdmin} videosOnly={isVideos} controls={controls} hideWhenControlled={hiddenByControls(item)} />
    </View>
  ), [userId, isAdmin, isVideos, controls, hiddenByControls]);

  const header = <View style={{ gap: 12, marginBottom: 12 }}>
    <View style={s.titleRow}>
      <Text style={[s.title, layout.compact && { fontSize: 20 }]} accessibilityRole="header">Activity Feed</Text>
      {!webApiBaseUrl() && <Ionicons name="cloud-offline-outline" size={18} color={feedColors.amber} accessibilityLabel="Reactions and comments need the YKC server address" />}
    </View>
    <StatsStrip stats={stats.data} />
    <ComposeRow avatar={stats.data?.avatarUrl ?? null} name={stats.data?.fullName ?? session?.user.fullName ?? null} />
    <View style={[ui.card, s.bar]}>
      <View style={s.tabRow}>
        <View style={s.tabs} accessibilityRole="tablist">
          {ACTIVITY_FEED_TABS.map(key => {
            const selected = key === query.tab;
            return <Pressable key={key} onPress={() => { if (!selected) changeQuery({ tab: key }); }} accessibilityRole="tab" accessibilityState={{ selected }} accessibilityHint={ACTIVITY_FEED_TAB_LABELS[key].description} style={[s.tab, selected && s.tabSelected]}>
              <Text style={[s.tabText, selected && s.tabTextSelected, layout.compact && { fontSize: 12.5 }]} numberOfLines={1} adjustsFontSizeToFit>{ACTIVITY_FEED_TAB_LABELS[key].label}</Text>
            </Pressable>;
          })}
        </View>
        <Pressable onPress={() => setShowGuide(v => !v)} style={[s.iconButton, showGuide && s.iconButtonOn]} accessibilityRole="button" accessibilityLabel="About the feeds" accessibilityState={{ expanded: showGuide }}>
          <Ionicons name="information-circle-outline" size={22} color={showGuide ? feedColors.secondaryDark : palette.muted} />
        </Pressable>
      </View>
      {showGuide && <View style={s.guide}>
        {ACTIVITY_FEED_TABS.map(key => <Text key={key} style={[ui.caption, { color: palette.ink }]}><Text style={ui.bold}>{ACTIVITY_FEED_TAB_LABELS[key].label}</Text> · {ACTIVITY_FEED_TAB_LABELS[key].description}</Text>)}
      </View>}
      <View style={s.controlsRow}>
        <View style={s.segment} accessibilityRole="tablist" accessibilityLabel="Feed or videos">
          {(['feed', 'videos'] as const).map(view => <Pressable key={view} onPress={() => { haptic.tap(); setMediaView(view); }} accessibilityRole="tab" accessibilityState={{ selected: mediaView === view }} style={[s.segmentItem, mediaView === view && s.segmentOn]}>
            <Ionicons name={view === 'feed' ? 'reorder-three' : 'play-circle-outline'} size={16} color={mediaView === view ? 'white' : palette.ink} />
            <Text style={[s.segmentText, mediaView === view && { color: 'white' }]}>{view === 'feed' ? 'Feed' : 'Videos'}</Text>
          </Pressable>)}
        </View>
        <Pressable onPress={() => setShowFilters(v => !v)} style={[s.filterButton, showFilters && s.iconButtonOn]} accessibilityRole="button" accessibilityState={{ expanded: showFilters }} accessibilityLabel={`Filters${filtersActive ? ', active' : ''}`}>
          <Ionicons name="options-outline" size={18} color={palette.ink} />
          <Text style={s.filterText}>Filters</Text>
          {filtersActive && <View style={s.dot} />}
        </Pressable>
      </View>
      {quickTopics.length > 0 && <View style={s.quickRow}>
        {quickTopics.map(topic => {
          const selected = query.topicId === topic.id;
          return <Pressable key={topic.id} onPress={() => changeQuery({ topicId: selected ? null : topic.id })} accessibilityRole="button" accessibilityState={{ selected }} style={({ pressed }) => [s.quick, selected && s.quickOn, pressed && ui.pressed]}>
            <Text style={[s.quickText, layout.compact && { fontSize: 11 }, selected && { color: 'white' }]} numberOfLines={1} adjustsFontSizeToFit>{topic.label}</Text>
          </Pressable>;
        })}
      </View>}
      {showFilters && <Filters
        query={query}
        topics={topics.data ?? []}
        onTopic={topicId => changeQuery({ topicId })}
        onSort={sort => changeQuery({ sort })}
        onCity={city => changeQuery({ city })}
        onReset={() => { if (filtersActive) changeQuery({ topicId: null, sort: 'new', city: '' }); }}
      />}
    </View>
  </View>;

  const empty = loading ? <View style={[ui.card, s.state]}><ActivityIndicator color={palette.teal} size="large" /><Text style={ui.caption}>Loading feed...</Text></View>
    : error ? <View style={[ui.card, s.state]}><Text style={ui.body}>{error}</Text><Pressable onPress={() => void loadFirstPage(query)} accessibilityRole="button"><Text style={ui.link}>Try again</Text></Pressable></View>
    : <View style={[ui.card, s.state]}>
        <View style={s.emptyIcon}><Ionicons name={isVideos ? 'play-circle-outline' : 'chatbubble-outline'} size={28} color={palette.muted} /></View>
        <Text style={[ui.bold, { fontSize: 16 }]}>{isVideos ? 'No videos yet' : 'No activity yet'}</Text>
        <Text style={[ui.caption, { textAlign: 'center' }]}>{isVideos ? 'Uploaded and embedded video posts in this feed will show up here.' : 'Follow members and join the community to see their posts, stories, and events!'}</Text>
        {!isVideos && <Pressable onPress={() => router.push('/members')} accessibilityRole="link"><Text style={ui.link}>Discover Members →</Text></Pressable>}
      </View>;

  const footer = loadingMore ? <View style={s.footer}><ActivityIndicator color={palette.teal} /><Text style={ui.caption}>Loading more posts...</Text></View>
    : !loading && !error && !hasMore && items.length > 0 ? <Text style={[ui.caption, s.caughtUp]}>You’re all caught up!</Text>
    : undefined;

  const reelsModal = <ReelsModal
    visible={reels.visible}
    onClose={reels.close}
    items={items}
    startIndex={reels.startIndex}
    currentUserId={userId}
    isAdmin={isAdmin}
    onPostChanged={controls.onPostChanged}
    onEndReached={() => void loadMore()}
    loadingMore={loadingMore}
  />;

  if (isVideos) return <View style={s.videosScreen}>
    <ReelsPager
      items={items}
      currentUserId={userId}
      isAdmin={isAdmin}
      enabled={focused && appActive}
      onPostChanged={controls.onPostChanged}
      onEndReached={() => void loadMore()}
      loadingMore={loadingMore}
      emptyText={loading ? 'Loading videos…' : 'Uploaded and embedded video posts in this feed will show up here.'}
      topLeft={<View style={s.darkSegment} accessibilityRole="tablist" accessibilityLabel="Feed or videos">
        {(['feed', 'videos'] as const).map(view => <Pressable key={view} onPress={() => { haptic.tap(); setMediaView(view); }} accessibilityRole="tab" accessibilityState={{ selected: mediaView === view }} style={[s.darkSegmentItem, mediaView === view && s.darkSegmentOn]}>
          <Text style={[s.darkSegmentText, mediaView === view && { color: palette.ink }]}>{view === 'feed' ? 'Feed' : 'Videos'}</Text>
        </Pressable>)}
      </View>}
    />
  </View>;

  return <SafeAreaView style={s.screen} edges={['top']}>
    <PlaybackProvider value={playback}>
    <FlatList
      ref={listRef}
      onViewableItemsChanged={onViewableItemsChanged}
      viewabilityConfig={viewability}
      onScroll={onScroll}
      scrollEventThrottle={64}
      data={loading || error ? [] : visible}
      keyExtractor={item => item.id}
      renderItem={renderItem}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      ListFooterComponent={footer}
      onEndReached={() => void loadMore()}
      onEndReachedThreshold={1.5}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={palette.teal} colors={[palette.teal]} />}
      contentContainerStyle={[s.content, { paddingHorizontal: layout.gutter, width: layout.contentWidth }]}
      style={{ alignSelf: 'stretch' }}
      keyboardShouldPersistTaps="handled"
      removeClippedSubviews
      windowSize={7}
      initialNumToRender={4}
      maxToRenderPerBatch={4}
    />
    </PlaybackProvider>
    {reelsModal}
  </SafeAreaView>;
}

function Filters({ query, topics, onTopic, onSort, onCity, onReset }: {
  query: ActivityFeedQuery; topics: { id: string; name: string }[];
  onTopic: (id: string | null) => void; onSort: (sort: ActivityFeedSort) => void; onCity: (city: string) => void; onReset: () => void;
}) {
  const [city, setCity] = useState(query.city);
  const [appliedCity, setAppliedCity] = useState(query.city);
  if (appliedCity !== query.city) { setAppliedCity(query.city); setCity(query.city); }
  // Same 350 ms debounce as the web city field.
  useEffect(() => {
    if (city.trim() === query.city) return;
    const timer = setTimeout(() => onCity(city.trim()), 350);
    return () => clearTimeout(timer);
  }, [city]); // eslint-disable-line react-hooks/exhaustive-deps
  return <View style={s.filters}>
    <Text style={s.filterLabel}>Topic</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips} keyboardShouldPersistTaps="handled">
      <Chip label="All topics" selected={query.topicId === null} onPress={() => onTopic(null)} />
      {topics.map(topic => <Chip key={topic.id} label={`# ${topic.name}`} selected={query.topicId === topic.id} onPress={() => onTopic(topic.id)} />)}
    </ScrollView>
    <Text style={s.filterLabel}>Sort by</Text>
    <View style={s.chips}>
      {SORT_OPTIONS.map(option => <Chip key={option.value} label={option.label} selected={query.sort === option.value} onPress={() => onSort(option.value)} hint={option.description} />)}
    </View>
    <Text style={s.filterLabel}>City</Text>
    <View style={s.cityField}>
      <Ionicons name="location-outline" size={18} color={palette.muted} />
      <TextInput value={city} onChangeText={setCity} placeholder="Filter by city" placeholderTextColor={palette.muted} style={s.cityInput} autoCorrect={false} returnKeyType="search" accessibilityLabel="Filter by city" />
      {!!city && <Pressable onPress={() => setCity('')} hitSlop={8} accessibilityLabel="Clear city"><Ionicons name="close-circle" size={18} color={palette.muted} /></Pressable>}
    </View>
    <Pressable onPress={onReset} style={{ alignSelf: 'flex-end', paddingVertical: 6 }} accessibilityRole="button"><Text style={[ui.link, { fontSize: 13 }]}>Reset filters</Text></Pressable>
  </View>;
}

function Chip({ label, selected, onPress, hint }: { label: string; selected: boolean; onPress: () => void; hint?: string }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }} accessibilityHint={hint} style={[s.chip, selected && s.chipOn]}>
    <Text style={[s.chipText, selected && { color: 'white' }]} numberOfLines={1}>{label}</Text>
  </Pressable>;
}

/** Web MobileStatsSummary: KCI score and impact counts, tap to expand. */
function StatsStrip({ stats }: { stats?: FeedStats }) {
  const [open, setOpen] = useState(false);
  if (!stats) return null;
  const pills = [
    { icon: 'people-outline' as const, value: stats.connections, label: 'Connections' },
    { icon: 'document-text-outline' as const, value: stats.stories, label: 'Stories' },
    { icon: 'calendar-outline' as const, value: stats.events, label: 'Events' },
  ];
  return <Pressable onPress={() => setOpen(v => !v)} style={[ui.card, s.stats]} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel="Your impact">
    <View style={s.statsRow}>
      {stats.kciScore && <View style={s.kci}>
        <View style={s.kciIcon}><Ionicons name="sparkles-outline" size={18} color={palette.teal} /></View>
        <View><Text style={s.kciValue}>{stats.kciScore.total_score}</Text><Text style={ui.caption}>KCI Score</Text></View>
      </View>}
      <View style={s.pills}>
        {pills.map(p => <View key={p.label} style={s.pill} accessibilityLabel={`${p.value} ${p.label}`}><Ionicons name={p.icon} size={14} color={palette.teal} /><Text style={s.pillText}>{p.value}</Text></View>)}
      </View>
      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={palette.muted} />
    </View>
    {open && <View style={s.statsMore}>
      {stats.kciScore && <>
        <View style={s.rankRow}><Text style={ui.caption}>Rank</Text><Text style={[ui.bold, { color: feedColors.secondaryDark }]}>{stats.kciScore.rank}</Text></View>
        <StatLine icon="heart-outline" label="Kindness Impact" value={stats.kciScore.kindness_impact} />
        <StatLine icon="people-outline" label="Community Builder" value={stats.kciScore.community_builder} />
        <StatLine icon="sparkles-outline" label="Inspirational Leadership" value={stats.kciScore.inspirational_leadership} />
      </>}
      {pills.map(p => <StatLine key={p.label} icon={p.icon} label={p.label === 'Stories' ? 'Stories Shared' : p.label === 'Events' ? 'Events Attended' : p.label} value={p.value} />)}
    </View>}
  </Pressable>;
}

function StatLine({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: number }) {
  return <View style={s.rankRow}><View style={[s.pills, { gap: 8 }]}><Ionicons name={icon} size={16} color={palette.muted} /><Text style={ui.caption}>{label}</Text></View><Text style={ui.bold}>{value}</Text></View>;
}

/** Straight into the post composer, or into it with the photo picker open. */
const SHORTCUTS: { label: string; hint: string; icon: keyof typeof Ionicons.glyphMap; color: string; href: Href }[] = [
  { label: 'Photo', hint: 'Post a photo', icon: 'images', color: '#16A34A', href: '/compose?attach=photo' },
  { label: 'Reel', hint: 'Record or edit a reel', icon: 'film', color: '#DC2626', href: '/reel' },
  { label: 'Video link', hint: 'Post a video link', icon: 'link', color: '#2563EB', href: '/compose?link=1' },
  { label: 'Poll', hint: 'Post a poll', icon: 'bar-chart', color: '#D97706', href: '/compose?poll=1' },
];

function ComposeRow({ avatar, name }: { avatar: string | null; name: string | null }) {
  const router = useRouter();
  return <View style={[ui.card, s.compose]}>
    <Pressable onPress={() => router.push('/compose')} style={({ pressed }) => [s.composeMain, pressed && ui.pressed]} accessibilityRole="button" accessibilityLabel="Create a post">
      <Avatar uri={avatar} name={name} size={38} />
      <Text style={[ui.caption, { flex: 1, fontSize: 14 }]} numberOfLines={1}>What’s on your mind{name ? `, ${name.split(' ')[0]}` : ''}?</Text>
    </Pressable>
    <View style={s.shortcuts}>
      {SHORTCUTS.map(item => <Pressable key={item.label} onPress={() => { haptic.tap(); router.push(item.href); }} style={({ pressed }) => [s.shortcut, pressed && ui.pressed]} accessibilityRole="button" accessibilityLabel={item.hint}>
        <Ionicons name={item.icon} size={20} color={item.color} />
        <Text style={s.shortcutText} numberOfLines={1}>{item.label}</Text>
      </Pressable>)}
    </View>
  </View>;
}

const s = StyleSheet.create({
  videosScreen: { flex: 1, backgroundColor: 'black' },
  darkSegment: { flexDirection: 'row', borderRadius: 999, backgroundColor: '#00000066', padding: 3 },
  darkSegmentItem: { borderRadius: 999, paddingHorizontal: 14, minHeight: 34, justifyContent: 'center' },
  darkSegmentOn: { backgroundColor: 'white' },
  darkSegmentText: { fontFamily: fonts.bold, fontSize: 13, color: 'white' },
  screen: { flex: 1, backgroundColor: palette.background, alignItems: 'center' },
  content: { paddingTop: 12, paddingBottom: 32, alignSelf: 'center', flexGrow: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: fonts.bold, fontSize: 24, color: palette.ink },
  bar: { paddingHorizontal: 8, paddingTop: 4, paddingBottom: 10 },
  tabRow: { flexDirection: 'row', alignItems: 'stretch', borderBottomWidth: 1, borderBottomColor: palette.border },
  tabs: { flex: 1, flexDirection: 'row' },
  tab: { flexGrow: 1, flexShrink: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent', marginBottom: -1, paddingHorizontal: 2 },
  tabSelected: { borderBottomColor: feedColors.secondary },
  tabText: { fontFamily: fonts.bold, fontSize: 14, color: palette.muted },
  tabTextSelected: { color: feedColors.secondaryDark },
  iconButton: { width: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
  iconButtonOn: { backgroundColor: '#FFF4DB' },
  guide: { marginTop: 8, borderRadius: 10, backgroundColor: '#FFFAEE', padding: 12, gap: 8 },
  controlsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 10, paddingHorizontal: 2 },
  segment: { flexDirection: 'row', borderRadius: 12, borderWidth: 1, borderColor: palette.border, padding: 3, backgroundColor: 'white' },
  segmentItem: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 9, paddingHorizontal: 12, minHeight: 34 },
  segmentOn: { backgroundColor: feedColors.secondary },
  segmentText: { fontFamily: fonts.bold, fontSize: 13, color: palette.ink },
  filterButton: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 10, paddingHorizontal: 12, minHeight: 40 },
  filterText: { fontFamily: fonts.bold, fontSize: 13, color: palette.ink },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: feedColors.secondary },
  quickRow: { flexDirection: 'row', gap: 6, paddingTop: 10 },
  quick: { flexGrow: 1, flexShrink: 1, minHeight: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, backgroundColor: palette.mint },
  quickOn: { backgroundColor: palette.teal },
  quickText: { fontFamily: fonts.bold, fontSize: 12, color: palette.teal },
  filters: { paddingTop: 10, paddingHorizontal: 4, gap: 6 },
  filterLabel: { fontFamily: fonts.bold, fontSize: 12, color: palette.muted, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: palette.border, backgroundColor: palette.background, paddingHorizontal: 12, minHeight: 34, justifyContent: 'center' },
  chipOn: { backgroundColor: palette.teal, borderColor: palette.teal },
  chipText: { fontFamily: fonts.bold, fontSize: 13, color: palette.ink },
  cityField: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: palette.border, borderRadius: 12, paddingHorizontal: 12, minHeight: 44, backgroundColor: '#F8FBFB' },
  cityInput: { flex: 1, fontFamily: fonts.regular, fontSize: 15, color: palette.ink, paddingVertical: 8 },
  state: { padding: 28, alignItems: 'center', gap: 10 },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: palette.background, alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10, paddingVertical: 20 },
  caughtUp: { textAlign: 'center', paddingVertical: 20 },
  stats: { padding: 12 },
  statsRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  kci: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kciIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: palette.mint, alignItems: 'center', justifyContent: 'center' },
  kciValue: { fontFamily: fonts.bold, fontSize: 17, color: palette.teal, lineHeight: 20 },
  pills: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: palette.background, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  pillText: { fontFamily: fonts.bold, fontSize: 13, color: palette.ink },
  statsMore: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: palette.border, gap: 8 },
  rankRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  compose: { paddingHorizontal: 12, paddingBottom: 6 },
  shortcuts: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.border, paddingTop: 6 },
  shortcut: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 3 },
  shortcutText: { fontFamily: fonts.bold, fontSize: 12, color: palette.ink },
  composeMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 58 },
});

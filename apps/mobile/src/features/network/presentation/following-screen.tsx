import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Linking, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { fonts, palette } from '@/design-system/theme';
import { siteUrl } from '@/features/feed/data/web-api';
import { Avatar, ToastProvider, confirmAction, errorMessage, ui, useToast } from '@/features/feed/presentation/feed-ui';
import { MEMBER_ROLE_FILTERS, roleLabel, stripHtml } from '../domain/members';
import { fetchFollowing, fetchPageCategories, pageTypeLabel, unfollowPage, unfollowPerson, type FollowedPage, type FollowedPerson } from '../data/following-repository';
import { ChipRow, EmptyState, Panel, ScreenHeader, SegmentedTabs, SelectField, SkeletonGrid, tone, useGrid } from './network-ui';
import { profileUrl } from './member-card';

type Tab = 'people' | 'pages';
type PageType = 'all' | 'business' | 'non_profit';

const TYPE_FILTERS: { value: PageType; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'all', label: 'All Types', icon: 'people-outline' },
  { value: 'business', label: 'Businesses', icon: 'business-outline' },
  { value: 'non_profit', label: 'Non-Profits', icon: 'heart-outline' },
];

const ROLE_PLURAL: Record<string, string> = { business_member: 'businesses', non_profit: 'non-profits', community_enthusiast: 'enthusiasts', student: 'students', volunteer: 'volunteers' };
const open = (url: string) => { void Linking.openURL(url).catch(() => {}); };

/** People and organizations you follow (web: /dashboard/following). */
export function FollowingScreen({ initialTab = 'people' }: { initialTab?: Tab }) {
  return <ToastProvider><Following initialTab={initialTab} /></ToastProvider>;
}

function Following({ initialTab }: { initialTab: Tab }) {
  const router = useRouter();
  const toast = useToast();
  const grid = useGrid();
  const following = useQuery({ queryKey: ['network', 'following'], queryFn: fetchFollowing });
  const categories = useQuery({ queryKey: ['network', 'page-categories'], queryFn: fetchPageCategories, staleTime: 10 * 60_000 });

  const [tab, setTab] = useState<Tab>(initialTab);
  const [role, setRole] = useState('all');
  const [type, setType] = useState<PageType>('all');
  const [category, setCategory] = useState('');
  /** Unfollowed this visit: hidden at once, like the web list. */
  const [removed, setRemoved] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const people = useMemo(() => (following.data?.people ?? []).filter(p => !removed.has(p.id)), [following.data, removed]);
  const pages = useMemo(() => (following.data?.pages ?? []).filter(p => !removed.has(p.id)), [following.data, removed]);
  const shownPeople = role === 'all' ? people : people.filter(p => p.role === role);
  const shownPages = pages.filter(p => (type === 'all' || p.page_type === type)
    && (!category || (type === 'business' ? p.business_category === category : p.page_category === category)));

  const selectType = (next: PageType) => { setType(next); setCategory(''); };
  const categoryOptions = type === 'business' ? categories.data?.business ?? [] : type === 'non_profit' ? categories.data?.page ?? [] : [];

  const unfollow = async (id: string, name: string, kind: 'person' | 'page') => {
    if (!(await confirmAction(`Unfollow ${name}?`, kind === 'person' ? 'Their updates will no longer appear in your feed.' : 'You will stop seeing updates from this organization.', 'Unfollow'))) return;
    setBusy(id);
    try {
      await (kind === 'person' ? unfollowPerson(id) : unfollowPage(id));
      setRemoved(prev => new Set(prev).add(id));
      toast.show(`Unfollowed ${name}`);
    } catch (e) {
      toast.show(errorMessage(e, 'Failed to unfollow'), 'error');
    } finally {
      setBusy(null);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    await following.refetch();
    setRemoved(new Set());
    setRefreshing(false);
  };

  const header = <View style={{ gap: 16, paddingBottom: 16 }}>
    <ScreenHeader title="Following" subtitle="People and organizations you follow" fallback="/explore" />
    <SegmentedTabs stretch value={tab} onChange={setTab} tabs={[
      { value: 'people', label: 'People', icon: 'people-outline', count: people.length },
      { value: 'pages', label: 'Organizations', icon: 'business-outline', count: pages.length },
    ]} />
    <Panel style={{ gap: 12 }}>
      {tab === 'people'
        ? <ChipRow options={MEMBER_ROLE_FILTERS} value={role} onChange={setRole} variant="soft" wrap={grid.wide} />
        : <>
          <ChipRow options={TYPE_FILTERS} value={type} onChange={selectType} variant="soft" wrap={grid.wide} />
          {type !== 'all' && categoryOptions.length > 0
            ? <SelectField label="Category" icon="pricetags-outline" value={category} onChange={setCategory}
              options={[{ value: '', label: 'All Categories' }, ...categoryOptions.map(c => ({ value: c.id, label: c.name }))]} />
            : null}
        </>}
    </Panel>
  </View>;

  const loading = following.isPending;
  const error = following.error;
  const empty = error
    ? <EmptyState icon="cloud-offline-outline" title="Couldn't load who you follow">
      <Text style={s.emptyText}>{errorMessage(error)}</Text>
      <Pressable onPress={() => void following.refetch()} accessibilityRole="button" style={({ pressed }) => [s.cta, pressed && ui.pressed]}><Text style={s.ctaText}>Try again</Text></Pressable>
    </EmptyState>
    : tab === 'people'
      ? <EmptyState icon="people-outline" title={role !== 'all' ? `No ${ROLE_PLURAL[role] ?? role} followed` : 'No people followed'}>
        <Text style={s.emptyText}>Start following people to see their updates in your feed</Text>
        <Pressable onPress={() => router.push('/members')} accessibilityRole="button" style={({ pressed }) => [s.cta, pressed && ui.pressed]}><Text style={s.ctaText}>Browse Members</Text></Pressable>
      </EmptyState>
      : <EmptyState icon="business-outline" title={type !== 'all' ? `No ${type === 'business' ? 'businesses' : 'non-profits'} followed` : 'No organizations followed'}>
        <Text style={s.emptyText}>Start following organizations to see their updates</Text>
        <Pressable onPress={() => router.push('/directory')} accessibilityRole="button" style={({ pressed }) => [s.cta, pressed && ui.pressed]}><Text style={s.ctaText}>Browse Directory</Text></Pressable>
      </EmptyState>;

  const data: (FollowedPerson | FollowedPage)[] = loading || error ? [] : tab === 'people' ? shownPeople : shownPages;
  return <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
    <FlatList
      key={`${tab}-${grid.columns}`}
      data={data}
      numColumns={grid.columns}
      keyExtractor={item => item.id}
      columnWrapperStyle={grid.columns > 1 ? { gap: grid.gap } : undefined}
      ItemSeparatorComponent={() => <View style={{ height: grid.gap }} />}
      renderItem={({ item }) => tab === 'people'
        ? <PersonCard person={item as FollowedPerson} width={grid.itemWidth} busy={busy === item.id} onUnfollow={p => void unfollow(p.id, p.full_name || p.nickname || 'member', 'person')} />
        : <PageCard page={item as FollowedPage} width={grid.itemWidth} busy={busy === item.id} onUnfollow={p => void unfollow(p.id, p.name, 'page')} />}
      ListHeaderComponent={header}
      ListEmptyComponent={loading ? <SkeletonGrid variant="row" count={4} /> : empty}
      contentContainerStyle={[s.content, { width: grid.contentWidth, paddingHorizontal: grid.gutter }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={palette.teal} />}
    />
  </SafeAreaView>;
}

function UnfollowButton({ busy, onPress, label }: { busy: boolean; onPress: () => void; label: string }) {
  return <Pressable onPress={onPress} disabled={busy} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Unfollow ${label}`} style={({ pressed }) => [s.unfollow, pressed && ui.pressed]}>
    {busy ? <ActivityIndicator size="small" color="#DC2626" /> : <Ionicons name="heart" size={20} color="#DC2626" />}
  </Pressable>;
}

function PersonCard({ person, width, busy, onUnfollow }: { person: FollowedPerson; width: number; busy: boolean; onUnfollow: (p: FollowedPerson) => void }) {
  const name = person.full_name || person.nickname || 'Member';
  const bio = stripHtml(person.bio);
  const place = [person.city, person.country].filter(Boolean).join(', ');
  return <View style={[s.card, { width }]}>
    <View style={s.cardHead}>
      <Pressable onPress={() => open(profileUrl(person))} accessibilityRole="link" accessibilityLabel={`Open ${name}'s profile`} style={s.cardWho}>
        <Avatar uri={person.avatar_url} name={name} size={56} />
        <View style={{ flex: 1 }}>
          <Text style={s.name} numberOfLines={1}>{name}</Text>
          {person.nickname ? <Text style={s.handle} numberOfLines={1}>@{person.nickname}</Text> : null}
        </View>
      </Pressable>
      <UnfollowButton busy={busy} onPress={() => onUnfollow(person)} label={name} />
    </View>
    {bio ? <Text style={s.bio} numberOfLines={3}>{bio}</Text> : null}
    <View style={s.metaRow}>
      {person.role ? <View style={s.rolePill}><Text style={s.roleText}>{roleLabel(person.role)}</Text></View> : null}
      {place ? <View style={s.meta}><Ionicons name="location-outline" size={14} color={palette.muted} /><Text style={s.metaText} numberOfLines={1}>{place}</Text></View> : null}
    </View>
  </View>;
}

function PageCard({ page, width, busy, onUnfollow }: { page: FollowedPage; width: number; busy: boolean; onUnfollow: (p: FollowedPage) => void }) {
  const place = [page.city, page.state, page.country].filter(Boolean).join(', ');
  const description = stripHtml(page.description);
  return <View style={[s.card, { width, padding: 0, overflow: 'hidden' }]}>
    {page.cover_image_url ? <Image source={{ uri: page.cover_image_url }} style={s.cover} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
    <View style={{ padding: 16, gap: 10 }}>
      <View style={s.cardHead}>
        <Pressable onPress={() => open(siteUrl(`/pages/${page.slug}`))} accessibilityRole="link" accessibilityLabel={`Open ${page.name}`} style={s.cardWho}>
          {page.logo_url
            ? <Image source={{ uri: page.logo_url }} style={s.logo} accessibilityIgnoresInvertColors />
            : <View style={[s.logo, s.logoFallback]}><Text style={s.logoText}>{page.name[0]?.toUpperCase()}</Text></View>}
          <View style={{ flex: 1 }}>
            <Text style={s.name} numberOfLines={1}>{page.name}</Text>
            <Text style={s.handle} numberOfLines={1}>{pageTypeLabel(page)}</Text>
          </View>
        </Pressable>
        <UnfollowButton busy={busy} onPress={() => onUnfollow(page)} label={page.name} />
      </View>
      {description ? <Text style={s.bio} numberOfLines={2}>{description}</Text> : null}
      {place ? <View style={s.meta}><Ionicons name="location-outline" size={14} color={palette.muted} /><Text style={s.metaText} numberOfLines={1}>{place}</Text></View> : null}
      {page.website ? <Pressable onPress={() => open(page.website!)} accessibilityRole="link" style={s.meta}>
        <Ionicons name="globe-outline" size={14} color={palette.teal} />
        <Text style={[s.metaText, { color: palette.teal }]} numberOfLines={1}>{page.website.replace(/^https?:\/\//, '')}</Text>
      </Pressable> : null}
    </View>
  </View>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tone.canvas, alignItems: 'center' },
  content: { alignSelf: 'center', paddingTop: 12, paddingBottom: 40, flexGrow: 1 },
  card: { backgroundColor: tone.surface, borderRadius: 20, padding: 16, gap: 10, borderWidth: StyleSheet.hairlineWidth, borderColor: tone.line, ...tone.shadow },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  cardWho: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontFamily: fonts.bold, fontSize: 16, color: palette.ink },
  handle: { fontFamily: fonts.regular, fontSize: 13, color: palette.muted, marginTop: 1 },
  unfollow: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FEF2F2' },
  bio: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: palette.muted },
  metaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 },
  metaText: { fontFamily: fonts.regular, fontSize: 13, color: palette.muted, flexShrink: 1 },
  rolePill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, backgroundColor: '#DBEAFE' },
  roleText: { fontFamily: fonts.bold, fontSize: 12, color: '#1E40AF' },
  cover: { width: '100%', aspectRatio: 1200 / 630, backgroundColor: palette.mint },
  logo: { width: 56, height: 56, borderRadius: 14, backgroundColor: palette.mint },
  logoFallback: { alignItems: 'center', justifyContent: 'center' },
  logoText: { fontFamily: fonts.bold, fontSize: 22, color: palette.teal },
  emptyText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: palette.muted, textAlign: 'center', maxWidth: 420 },
  cta: { marginTop: 8, minHeight: 46, paddingHorizontal: 22, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.teal },
  ctaText: { fontFamily: fonts.bold, fontSize: 14, color: 'white' },
});

import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fonts, palette } from '@/design-system/theme';
import { ToastProvider, errorMessage, ui, useToast } from '@/features/feed/presentation/feed-ui';
import { stripHtml } from '@/features/network/domain/members';
import { EmptyState, Panel, ScreenHeader, SearchBox, SegmentedTabs, SelectField, SkeletonGrid, tone, useGrid } from '@/features/network/presentation/network-ui';
import { ToggleRow } from '@/features/settings/presentation/settings-ui';
import {
  NON_PROFIT_CATEGORY_OPTIONS,
  STATE_SELECT_OPTIONS,
  citySelectOptions,
  pageCategoryName,
  pageMatchesLocation,
  type OrgPage,
  type PageType,
} from '../domain/pages';
import { fetchAffiliatePageIds, fetchCategories, fetchDirectoryPages, fetchFollowedPageIds, fetchPageAccess, setPageFollow } from '../data/pages-repository';
import { CardButton, HeaderAction, PageCard, SearchPickerField, openOnWebsite } from './page-card';

type Sort = 'newly_created' | 'alphabetical' | 'followed';

const COPY: Record<PageType, { title: string; description: string; icon: keyof typeof Ionicons.glyphMap }> = {
  business: { title: 'Business Directory', description: 'Discover and connect with businesses in the community.', icon: 'storefront-outline' },
  non_profit: { title: 'Organization Directory', description: 'Discover and connect with organizations making a difference in the community.', icon: 'heart-outline' },
};

/**
 * Page listing (web: app/dashboard/directory/business and /organizations, both
 * components/pages/UnifiedDirectory): search, location, category and sort, with Follow.
 */
export function PageDirectoryScreen({ initialType = 'business', followingOnly = false }: { initialType?: PageType; followingOnly?: boolean }) {
  return <ToastProvider><Directory initialType={initialType} followingOnly={followingOnly} /></ToastProvider>;
}

function Directory({ initialType, followingOnly }: { initialType: PageType; followingOnly: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const grid = useGrid();
  const queryClient = useQueryClient();
  const [type, setType] = useState<PageType>(initialType);
  const pages = useQuery({ queryKey: ['pages', 'directory', type], queryFn: () => fetchDirectoryPages(type) });
  const access = useQuery({ queryKey: ['pages', 'access'], queryFn: fetchPageAccess });
  const categories = useQuery({ queryKey: ['pages', 'categories'], queryFn: fetchCategories, staleTime: 10 * 60_000 });
  const followed = useQuery({ queryKey: ['pages', 'followed-ids'], queryFn: fetchFollowedPageIds });
  const affiliates = useQuery({ queryKey: ['pages', 'affiliates'], queryFn: fetchAffiliatePageIds, enabled: type === 'non_profit', staleTime: 10 * 60_000 });

  const [search, setSearch] = useState('');
  const [locationSearch, setLocationSearch] = useState('');
  const [state, setState] = useState('');
  const [city, setCity] = useState('');
  const [category, setCategory] = useState('');
  const [nonprofitCategory, setNonprofitCategory] = useState('');
  const [affiliatesOnly, setAffiliatesOnly] = useState(false);
  const [showFollowing, setShowFollowing] = useState(followingOnly);
  const [sort, setSort] = useState<Sort>('newly_created');
  const [filtersOpen, setFiltersOpen] = useState(false);
  /** Follow changes made here, shown at once (web: followedPageIds state). */
  const [followOverride, setFollowOverride] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const me = access.data?.userId;
  const canCreatePage = access.data?.role === 'business_member' || access.data?.role === 'non_profit';
  const followedIds = useMemo(() => new Set(followed.data ?? []), [followed.data]);
  const isFollowing = (id: string) => followOverride[id] ?? followedIds.has(id);
  const affiliateIds = useMemo(() => new Set(affiliates.data ?? []), [affiliates.data]);
  const cats = categories.data ?? { page: [], business: [] };
  const categoryOptions = [...(type === 'business' ? cats.business : cats.page)].sort((a, b) => a.name.localeCompare(b.name));
  const all = useMemo(() => pages.data ?? [], [pages.data]);
  const cityOptions = useMemo(() => citySelectOptions(state, all), [state, all]);

  const shown = all.filter(page => {
    const q = search.trim().toLowerCase();
    if (q && !page.name.toLowerCase().includes(q) && !stripHtml(page.description).toLowerCase().includes(q) && !(page.description ?? '').toLowerCase().includes(q)) return false;
    if (category && (type === 'business' ? page.business_category : page.page_category) !== category) return false;
    if (type === 'non_profit' && nonprofitCategory && page.nonprofit_category !== nonprofitCategory) return false;
    if (showFollowing && !isFollowing(page.id)) return false;
    if (affiliatesOnly && !affiliateIds.has(page.id)) return false;
    return pageMatchesLocation(page, state, city, locationSearch);
  });
  if (sort === 'alphabetical') shown.sort((a, b) => a.name.localeCompare(b.name));
  else if (sort === 'followed') shown.sort((a, b) => Number(isFollowing(b.id)) - Number(isFollowing(a.id)));

  const changeType = (next: PageType) => { setType(next); setCategory(''); setNonprofitCategory(''); setAffiliatesOnly(false); };
  const activeFilters = [locationSearch.trim(), state, city, category, nonprofitCategory, affiliatesOnly, showFollowing, sort !== 'newly_created'].filter(Boolean).length;
  const clearFilters = () => { setLocationSearch(''); setState(''); setCity(''); setCategory(''); setNonprofitCategory(''); setAffiliatesOnly(false); setShowFollowing(false); setSort('newly_created'); };

  const toggleFollow = async (page: OrgPage) => {
    const next = !isFollowing(page.id);
    setBusy(page.id);
    setFollowOverride(prev => ({ ...prev, [page.id]: next }));
    try {
      await setPageFollow(page.id, next);
      void queryClient.invalidateQueries({ queryKey: ['network', 'following'] });
    } catch (e) {
      setFollowOverride(prev => ({ ...prev, [page.id]: !next }));
      toast.show(errorMessage(e, next ? 'Failed to follow' : 'Failed to unfollow'), 'error');
    } finally {
      setBusy(null);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([pages.refetch(), followed.refetch()]);
    setFollowOverride({});
    setRefreshing(false);
  };

  const copy = COPY[type];
  const filterFields = <>
    <SearchBox value={locationSearch} onChange={setLocationSearch} placeholder="Search by location..." />
    <View style={[s.row, !grid.wide && { flexDirection: 'column' }]}>
      <View style={{ flex: 1 }}>
        <SearchPickerField label="State / Province" placeholder="Select State / Province" icon="map-outline" value={state} options={STATE_SELECT_OPTIONS}
          onChange={code => { setState(code); setCity(''); }} emptyMessage="No states found" />
      </View>
      <View style={{ flex: 1 }}>
        <SearchPickerField label="City" placeholder={state ? 'Select City' : 'Select state first'} icon="business-outline" value={city} options={cityOptions}
          onChange={setCity} disabled={!state} emptyMessage={state ? 'No cities found' : 'Choose a state first'} />
      </View>
    </View>
    <View style={[s.row, !grid.wide && { flexDirection: 'column' }]}>
      <View style={{ flex: 1 }}>
        <SelectField<string> label={type === 'non_profit' ? 'Cause' : 'Category'} icon="pricetags-outline" value={category} onChange={setCategory}
          options={[{ value: '', label: type === 'non_profit' ? 'All causes' : 'All categories' }, ...categoryOptions.map(c => ({ value: c.id, label: c.name }))]} />
      </View>
      {type === 'non_profit' ? <View style={{ flex: 1 }}>
        <SelectField<string> label="Category" icon="ribbon-outline" value={nonprofitCategory} onChange={setNonprofitCategory}
          options={[{ value: '', label: 'All categories' }, ...NON_PROFIT_CATEGORY_OPTIONS.map(c => ({ value: c.id, label: c.name }))]} />
      </View> : null}
      <View style={{ flex: 1 }}>
        <SelectField<Sort> label="Sort by" icon="swap-vertical-outline" value={sort} onChange={setSort}
          options={[{ value: 'newly_created', label: 'Newly Created' }, { value: 'alphabetical', label: 'Alphabetical' }, ...(me ? [{ value: 'followed' as const, label: 'Followed Pages' }] : [])]} />
      </View>
    </View>
    {type === 'non_profit' ? <ToggleRow label="Perks Pass Providers only" icon="gift-outline" value={affiliatesOnly} onChange={setAffiliatesOnly} /> : null}
    <ToggleRow label="Pages I follow" icon="heart-outline" value={showFollowing} onChange={setShowFollowing} />
    {activeFilters > 0 ? <Pressable onPress={clearFilters} accessibilityRole="button" style={s.clear}><Text style={s.clearText}>Clear filters</Text></Pressable> : null}
  </>;

  const header = <View style={{ gap: 14, paddingBottom: 16 }}>
    <ScreenHeader title={copy.title} subtitle={copy.description} fallback="/explore" />
    <View style={s.actions}>
      <HeaderAction label="Page invitations" icon="mail-outline" onPress={() => router.push('/page-invites')} />
      {canCreatePage ? <HeaderAction label="Create Page" icon="add" primary onPress={() => router.push(`/create-page?type=${type}`)} /> : null}
    </View>
    <SegmentedTabs stretch value={type} onChange={changeType} tabs={[
      { value: 'business', label: 'Businesses', icon: 'storefront-outline' },
      { value: 'non_profit', label: 'Organizations', icon: 'heart-outline' },
    ]} />
    <Panel style={{ gap: 12 }}>
      <View style={s.searchRow}>
        <View style={{ flex: 1 }}><SearchBox value={search} onChange={setSearch} placeholder="Search page..." /></View>
        {!grid.wide ? <Pressable onPress={() => setFiltersOpen(v => !v)} accessibilityRole="button" accessibilityState={{ expanded: filtersOpen }} accessibilityLabel="Filters"
          style={({ pressed }) => [s.filterButton, (filtersOpen || activeFilters > 0) && s.filterButtonOn, pressed && ui.pressed]}>
          <Ionicons name="options-outline" size={20} color={filtersOpen || activeFilters > 0 ? 'white' : palette.ink} />
          {activeFilters > 0 ? <View style={s.filterBadge}><Text style={s.filterBadgeText}>{activeFilters}</Text></View> : null}
        </Pressable> : null}
      </View>
      {grid.wide || filtersOpen ? filterFields : null}
    </Panel>
    {pages.isSuccess ? <Text style={s.count}>
      Showing {shown.length} {shown.length === 1 ? 'page' : 'pages'} · {type === 'business' ? 'Businesses' : 'Non-Profits'}{affiliatesOnly ? ' · Perks Pass Providers only' : ''}
    </Text> : null}
  </View>;

  const empty = pages.error
    ? <EmptyState icon="cloud-offline-outline" title="Couldn't load the directory">
      <Text style={s.emptyText}>{errorMessage(pages.error)}</Text>
      <CardButton label="Try again" variant="solid" onPress={() => void pages.refetch()} />
    </EmptyState>
    : <EmptyState icon={copy.icon} title="No pages found">
      <Text style={s.emptyText}>{search || category || affiliatesOnly || activeFilters > 0 ? 'Try adjusting your search or filters' : 'No pages have been created yet'}</Text>
    </EmptyState>;

  return <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
    <FlatList
      key={`${type}-${grid.columns}`}
      data={pages.isPending || pages.error ? [] : shown}
      numColumns={grid.columns}
      keyExtractor={item => item.id}
      columnWrapperStyle={grid.columns > 1 ? { gap: grid.gap } : undefined}
      ItemSeparatorComponent={() => <View style={{ height: grid.gap }} />}
      renderItem={({ item }) => {
        const following = isFollowing(item.id);
        return <PageCard page={item} width={grid.itemWidth} category={pageCategoryName(item, cats, true)} categoryOnCover onPress={() => openOnWebsite(`/pages/${item.slug}`)}>
          {me && item.owner_id !== me ? <Pressable onPress={() => void toggleFollow(item)} disabled={busy === item.id} accessibilityRole="button" accessibilityState={{ selected: following }}
            accessibilityLabel={`${following ? 'Unfollow' : 'Follow'} ${item.name}`} style={({ pressed }) => [s.follow, following && s.following, pressed && ui.pressed]}>
            {busy === item.id ? <ActivityIndicator size="small" color={following ? palette.ink : 'white'} />
              : <Ionicons name={following ? 'checkmark' : 'add'} size={17} color={following ? palette.ink : 'white'} />}
            <Text style={[s.followText, following && { color: palette.ink }]}>{following ? 'Following' : 'Follow'}</Text>
          </Pressable> : null}
        </PageCard>;
      }}
      ListHeaderComponent={header}
      ListEmptyComponent={pages.isPending ? <SkeletonGrid count={4} /> : empty}
      contentContainerStyle={[s.content, { width: grid.contentWidth, paddingHorizontal: grid.gutter }]}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={palette.teal} />}
    />
  </SafeAreaView>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tone.canvas, alignItems: 'center' },
  content: { alignSelf: 'center', paddingTop: 12, paddingBottom: 40, flexGrow: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', gap: 12 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  filterButton: { width: 50, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: tone.canvas },
  filterButtonOn: { backgroundColor: palette.teal },
  filterBadge: { position: 'absolute', top: 6, right: 6, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: 'white' },
  filterBadgeText: { fontFamily: fonts.bold, fontSize: 10, color: palette.teal },
  clear: { alignSelf: 'flex-start', paddingVertical: 6 },
  clearText: { fontFamily: fonts.bold, fontSize: 13, color: palette.teal },
  count: { fontFamily: fonts.regular, fontSize: 13, color: palette.muted },
  follow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, borderRadius: 12, backgroundColor: palette.teal, marginTop: 2 },
  following: { backgroundColor: tone.canvas, borderWidth: 1, borderColor: tone.line },
  followText: { fontFamily: fonts.bold, fontSize: 14, color: 'white' },
  emptyText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: palette.muted, textAlign: 'center', maxWidth: 420 },
});

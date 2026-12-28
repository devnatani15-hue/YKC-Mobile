import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { fonts, palette } from '@/design-system/theme';
import { OptionRow, Sheet, ToastProvider, errorMessage, ui, useToast } from '@/features/feed/presentation/feed-ui';
import { SuggestInput } from '@/features/create/presentation/suggest-input';
import {
  MEMBER_RADIUS_OPTIONS,
  MEMBER_ROLE_FILTERS,
  MEMBER_SORT_OPTIONS,
  type DirectoryMember,
  type DirectorySort,
  type DirectoryView,
} from '../domain/members';
import { fetchDirectory, fetchMyNetworkProfile, searchAddresses, type AddressSuggestion } from '../data/network-repository';
import { MemberCard } from './member-card';
import { ChipRow, EmptyState, Panel, ScreenHeader, SearchBox, SectionLabel, SelectField, SkeletonGrid, currentPosition, tone, useGrid } from './network-ui';

/** Member Directory (web: app/dashboard/members/page.tsx), laid out for phones. */
export function MembersScreen({ initialView = 'all', initialSearch = '' }: { initialView?: DirectoryView; initialSearch?: string }) {
  return <ToastProvider><Members initialView={initialView} initialSearch={initialSearch} /></ToastProvider>;
}

const VIEWS: { value: DirectoryView; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'all', label: 'All Members', icon: 'people-outline' },
  { value: 'connections', label: 'My Connections', icon: 'person-add-outline' },
  { value: 'following', label: 'Following', icon: 'heart-outline' },
  { value: 'nearby', label: 'Near By Me', icon: 'location-outline' },
];

function Members({ initialView, initialSearch }: { initialView: DirectoryView; initialSearch: string }) {
  const toast = useToast();
  const grid = useGrid();
  const me = useQuery({ queryKey: ['network', 'me'], queryFn: fetchMyNetworkProfile });

  const [search, setSearch] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [view, setView] = useState<DirectoryView>(initialView === 'nearby' ? 'all' : initialView);
  const [sort, setSort] = useState<DirectorySort>('recent');
  const [role, setRole] = useState('all');
  const [showFilters, setShowFilters] = useState(false);
  const [showLocation, setShowLocation] = useState(false);
  const [locationText, setLocationText] = useState('');
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [radius, setRadius] = useState(100);
  /** Latest results, tagged with the filters they answer; `loading` is "no answer for these filters yet". */
  const [result, setResult] = useState<{ key: string; members: DirectoryMember[] } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const near = view === 'nearby' && location ? { ...location, radiusKm: radius } : null;
  const filters = { view, role, sort, limit: 100, search: debouncedSearch, near };
  const key = JSON.stringify(filters);
  const loading = result?.key !== key;
  const members = result?.key === key ? result.members : [];

  /** "Near By Me" without a location yet shows nothing (web: same). */
  const fetchMembers = useCallback(async (filtersKey: string) => {
    const f = JSON.parse(filtersKey) as typeof filters;
    if (f.view === 'nearby' && !f.near) return [];
    try {
      return await fetchDirectory(f);
    } catch (e) {
      console.error('Error loading members:', e);
      toast.show(errorMessage(e, 'Failed to load members'), 'error');
      return [];
    }
  }, [toast]);

  useEffect(() => {
    let cancelled = false;
    void fetchMembers(key).then(list => { if (!cancelled) setResult({ key, members: list }); });
    return () => { cancelled = true; };
  }, [key, fetchMembers]);

  const refresh = async () => {
    setRefreshing(true);
    const list = await fetchMembers(key);
    setResult({ key, members: list });
    setRefreshing(false);
  };

  const locateMe = async () => {
    try {
      toast.show('Getting your location...');
      const position = await currentPosition();
      setLocation(position);
      setView('nearby');
      toast.show('Location found!');
    } catch (e) {
      toast.show(errorMessage(e, 'Unable to get your location. Please allow location access.'), 'error');
    }
  };

  const selectView = (next: DirectoryView) => {
    if (next !== 'nearby') { setView(next); return; }
    // web: the Near By Me button toggles the location panel; opening it with no location asks for one.
    if (!showLocation) {
      setShowLocation(true);
      if (!location) void locateMe(); else setView('nearby');
    } else {
      setShowLocation(false);
      setView('all');
      setLocation(null);
    }
  };

  const pickAddress = (item: AddressSuggestion | null, label: string) => {
    setLocationText(item ? item.formatted : label);
    if (!item) return;
    setLocation({ lat: item.lat, lng: item.lng });
    setView('nearby');
    toast.show(`Searching near ${item.city || item.formatted}`);
  };
  const addressSearch = useCallback((q: string) => searchAddresses(q), []);

  const activeFilters = (role !== 'all' ? 1 : 0) + (sort !== 'recent' ? 1 : 0);
  const resetFilters = () => { setRole('all'); setSort('recent'); };

  const roleChips = <ChipRow options={MEMBER_ROLE_FILTERS} value={role} onChange={setRole} variant="soft" wrap={grid.wide} />;

  const header = <View style={{ gap: 18, paddingBottom: 18 }}>
    <ScreenHeader title="Member Directory" subtitle="Connect with passionate people making a difference" fallback="/explore" />

    <Panel>
      <View style={s.searchRow}>
        <View style={{ flex: 1 }}><SearchBox value={search} onChange={setSearch} placeholder="Search members by name..." /></View>
        {!grid.wide ? <Pressable onPress={() => setShowFilters(true)} accessibilityRole="button" accessibilityLabel={`Filters${activeFilters ? `, ${activeFilters} active` : ''}`} style={({ pressed }) => [s.filterButton, activeFilters > 0 && s.filterButtonOn, pressed && ui.pressed]}>
          <Ionicons name="options-outline" size={20} color={activeFilters ? 'white' : palette.ink} />
          {activeFilters ? <View style={s.filterCount}><Text style={s.filterCountText}>{activeFilters}</Text></View> : null}
        </Pressable> : null}
      </View>

      <View>
        <SectionLabel icon="eye-outline">View</SectionLabel>
        <ChipRow options={VIEWS} value={view} onChange={selectView} wrap={grid.wide} />
      </View>

      {showLocation ? <View style={s.locationPanel}>
        <View style={s.locationHead}>
          <View style={s.locationIcon}><Ionicons name="navigate" size={16} color={palette.teal} /></View>
          <View style={{ flex: 1 }}>
            <Text style={s.locationTitle}>Find members near a place</Text>
            <Text style={ui.caption}>Select a location from the suggestions</Text>
          </View>
        </View>
        <View style={[s.locationGrid, grid.wide && { flexDirection: 'row', alignItems: 'flex-start' }]}>
          <View style={{ flex: grid.wide ? 2 : undefined }}>
            <SuggestInput<AddressSuggestion>
              text={locationText}
              onTextChange={setLocationText}
              selected={false}
              onSelect={pickAddress}
              search={addressSearch}
              keyOf={a => a.placeId}
              labelOf={a => a.formatted}
              placeholder="Search by city, address, or region..."
              accessibilityLabel="Search location"
            />
          </View>
          <View style={{ flex: grid.wide ? 1 : undefined }}><SelectField label="Search radius" icon="radio-outline" value={radius} options={MEMBER_RADIUS_OPTIONS} onChange={setRadius} /></View>
        </View>
        <View style={s.orRow}><View style={s.orLine} /><Text style={ui.caption}>or</Text><View style={s.orLine} /></View>
        <Pressable onPress={() => void locateMe()} accessibilityRole="button" style={({ pressed }) => [s.locateButton, pressed && ui.pressed]}>
          <Ionicons name="locate" size={17} color="white" /><Text style={s.locateText}>Use My Current Location</Text>
        </Pressable>
        {location ? <View style={s.locationOk}><Ionicons name="checkmark-circle" size={16} color={tone.success} /><Text style={[ui.caption, { color: tone.success, flex: 1 }]}>Showing members within {radius}km of your location</Text></View> : null}
      </View> : null}

      {grid.wide ? <View style={s.inlineFilters}>
        <View style={{ flex: 1 }}>
          <SectionLabel icon="people-outline" right={activeFilters ? <Pressable onPress={resetFilters} accessibilityRole="button"><Text style={[ui.link, { fontSize: 13 }]}>Reset</Text></Pressable> : null}>Filter by role</SectionLabel>
          {roleChips}
        </View>
        <View style={{ width: 240 }}>
          <SectionLabel icon="swap-vertical-outline">Sort by</SectionLabel>
          <SelectField label="Sort by" value={sort} options={MEMBER_SORT_OPTIONS} onChange={setSort} />
        </View>
      </View> : null}
    </Panel>

    <View style={s.resultsRow}>
      <Text style={s.resultsText}>{loading ? 'Finding members…' : `${members.length} member${members.length === 1 ? '' : 's'}`}</Text>
      <Text style={ui.caption}>{MEMBER_SORT_OPTIONS.find(o => o.value === sort)?.label}</Text>
    </View>
  </View>;

  const currentUserId = me.data?.id ?? '';
  const isLoading = loading || !currentUserId;
  return <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
    <FlatList
      key={`cols-${grid.columns}`}
      data={isLoading ? [] : members}
      numColumns={grid.columns}
      keyExtractor={m => m.id}
      columnWrapperStyle={grid.columns > 1 ? { gap: grid.gap } : undefined}
      renderItem={({ item }) => <MemberCard member={item} currentUserId={currentUserId} isAdmin={me.data?.isAdmin ?? false} initialStatus={item.connectionStatusWithCurrentUser ?? 'none'} initialFollowing={item.isFollowedByCurrentUser} width={grid.itemWidth} />}
      ItemSeparatorComponent={() => <View style={{ height: grid.gap }} />}
      ListHeaderComponent={header}
      ListEmptyComponent={isLoading
        ? <SkeletonGrid />
        : <EmptyState icon={view === 'nearby' ? 'location-outline' : 'people-outline'} title="No Members Found">
          {view === 'nearby' ? <>
            <Text style={s.emptyText}>No members found with location data in this area.</Text>
            <Text style={s.emptyText}>Members need to add their address in their profile to appear in &quot;Near Me&quot; searches.</Text>
            <Pressable onPress={() => setView('all')} accessibilityRole="button" style={({ pressed }) => [s.locateButton, { marginTop: 8, paddingHorizontal: 22 }, pressed && ui.pressed]}><Text style={s.locateText}>View All Members</Text></Pressable>
          </> : <Text style={s.emptyText}>Try adjusting your filters or search terms</Text>}
        </EmptyState>}
      contentContainerStyle={[s.content, { width: grid.contentWidth, paddingHorizontal: grid.gutter }]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={palette.teal} />}
    />

    <Sheet visible={showFilters && !grid.wide} onClose={() => setShowFilters(false)} title="Filters" footer={<View style={s.sheetFooter}>
      <Pressable onPress={resetFilters} accessibilityRole="button" style={({ pressed }) => [s.sheetReset, pressed && ui.pressed]}><Text style={ui.secondaryButtonText}>Reset</Text></Pressable>
      <Pressable onPress={() => setShowFilters(false)} accessibilityRole="button" style={({ pressed }) => [s.sheetApply, pressed && ui.pressed]}><Text style={[ui.primaryButtonText]}>Show results</Text></Pressable>
    </View>}>
      <View style={{ gap: 18, paddingVertical: 6 }}>
        <View><SectionLabel icon="people-outline">Filter by role</SectionLabel><ChipRow options={MEMBER_ROLE_FILTERS} value={role} onChange={setRole} variant="soft" wrap /></View>
        <View>
          <SectionLabel icon="swap-vertical-outline">Sort by</SectionLabel>
          {MEMBER_SORT_OPTIONS.map(o => <OptionRow key={o.value} label={o.label} selected={o.value === sort} onPress={() => setSort(o.value)} />)}
        </View>
      </View>
    </Sheet>
  </SafeAreaView>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tone.canvas, alignItems: 'center' },
  content: { alignSelf: 'center', paddingTop: 12, paddingBottom: 40, flexGrow: 1 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  filterButton: { width: 50, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: tone.canvas, borderWidth: 1, borderColor: tone.line },
  filterButtonOn: { backgroundColor: palette.teal, borderColor: palette.teal },
  filterCount: { position: 'absolute', top: 6, right: 6, minWidth: 16, height: 16, borderRadius: 8, paddingHorizontal: 4, backgroundColor: palette.gold, alignItems: 'center', justifyContent: 'center' },
  filterCountText: { fontFamily: fonts.bold, fontSize: 10, color: palette.ink },
  locationPanel: { gap: 12, padding: 14, borderRadius: 18, backgroundColor: tone.canvas, borderWidth: 1, borderColor: tone.line },
  locationHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  locationIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: tone.tealSoft },
  locationTitle: { fontFamily: fonts.bold, fontSize: 14, color: palette.ink },
  locationGrid: { gap: 10 },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  orLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: palette.border },
  locateButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 46, borderRadius: 14, backgroundColor: palette.teal },
  locateText: { fontFamily: fonts.bold, fontSize: 14, color: 'white' },
  locationOk: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10, borderRadius: 12, backgroundColor: tone.successSoft },
  inlineFilters: { flexDirection: 'row', gap: 20, alignItems: 'flex-start', paddingTop: 4, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tone.line },
  resultsRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 4 },
  resultsText: { fontFamily: fonts.bold, fontSize: 15, color: palette.ink },
  emptyText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: palette.muted, textAlign: 'center', maxWidth: 420 },
  sheetFooter: { flexDirection: 'row', gap: 10, paddingHorizontal: 18, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.border },
  sheetReset: { flex: 1, minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: tone.canvas },
  sheetApply: { flex: 2, minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.teal },
});

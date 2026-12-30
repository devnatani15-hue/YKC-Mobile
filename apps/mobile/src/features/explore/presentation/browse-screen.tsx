import { useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fonts, palette } from '@/design-system/theme';
import { ToastProvider, errorMessage, ui, useToast } from '@/features/feed/presentation/feed-ui';
import { ChipRow, Panel, ScreenHeader, SearchBox, SegmentedTabs, SelectField, SkeletonGrid, tone, useGrid } from '@/features/network/presentation/network-ui';
import { PageCard, openOnWebsite } from '@/features/organizations/presentation/page-card';
import { fetchEvents, fetchGroups, fetchOpportunities, fetchShops, fetchStories, fetchStoryOptions, type OpportunityFilters } from '../data/discover-repository';
import {
  COMMITMENTS, OPPORTUNITY_SORTS, OPPORTUNITY_TYPES, eventTypeLabel, inDatePreset, matches,
  type BrowseKind, type DatePreset, type Opportunity,
} from '../domain/discover';
import { DetailSheet, type DetailItem } from './detail-sheets';
import { EventCard, GroupCard, ListMessage, OpportunityCard, StoryCard } from './discover-ui';
import { useMemberships, useMyRsvps, useVolunteerMarks } from './use-discover';

type Icon = keyof typeof Ionicons.glyphMap;
const COPY: Record<BrowseKind, { title: string; subtitle: string; search: string; icon: Icon; none: string }> = {
  events: { title: 'Events', subtitle: 'Find something happening near you.', search: 'Search events', icon: 'calendar-outline', none: 'No events found' },
  volunteer: { title: 'Volunteer Opportunities', subtitle: 'Give your time to a cause you care about.', search: 'Search opportunities', icon: 'hand-left-outline', none: 'No opportunities found' },
  shops: { title: 'Community Shops', subtitle: 'Buy from local pages and support their work.', search: 'Search shops', icon: 'bag-handle-outline', none: 'No shops found' },
  groups: { title: 'Groups', subtitle: 'Join people who share your interests.', search: 'Search by name or place', icon: 'people-circle-outline', none: 'No groups found' },
  forums: { title: 'Forums', subtitle: 'Groups with an open discussion forum.', search: 'Search forums', icon: 'chatbubbles-outline', none: 'No forums found' },
  stories: { title: 'Stories', subtitle: 'Kindness, told by the community.', search: 'Search stories', icon: 'book-outline', none: 'No stories found' },
};

export function BrowseScreen({ kind, initialSearch }: { kind: BrowseKind; initialSearch: string }) {
  const [search, setSearch] = useState(initialSearch);
  const [open, setOpen] = useState<DetailItem | null>(null);
  const props = { search, setSearch, onOpen: setOpen };
  return <ToastProvider>
    {kind === 'events' ? <Events {...props} /> : kind === 'volunteer' ? <Volunteer {...props} /> : kind === 'shops' ? <Shops {...props} />
      : kind === 'stories' ? <Stories {...props} /> : <Groups {...props} forums={kind === 'forums'} />}
    <DetailSheet item={open} onClose={() => setOpen(null)} />
  </ToastProvider>;
}
interface ListProps { search: string; setSearch: (text: string) => void; onOpen: (item: DetailItem) => void }

/** Header, search, filters and a responsive grid, shared by every listing. */
function Listing<T extends { id: string }>({ kind, query, items, search, setSearch, filters, more, active = 0, onClear, render }: {
  kind: BrowseKind;
  query: { isPending: boolean; error: unknown; refetch: () => Promise<unknown> };
  items: T[];
  search: string;
  setSearch: (text: string) => void;
  /** Always shown. */
  filters?: ReactNode;
  /** Dropdowns: behind the filter button on phones, always open on wide screens. */
  more?: ReactNode;
  /** How many dropdowns are set. */
  active?: number;
  onClear?: () => void;
  render: (item: T, width: number) => ReactElement;
}) {
  const grid = useGrid();
  const [refreshing, setRefreshing] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const copy = COPY[kind];
  const refresh = async () => { setRefreshing(true); await query.refetch(); setRefreshing(false); };
  const ready = !query.isPending && !query.error;
  return <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
    <FlatList
      key={grid.columns}
      data={ready ? items : []}
      numColumns={grid.columns}
      keyExtractor={item => item.id}
      renderItem={({ item }) => render(item, grid.itemWidth)}
      columnWrapperStyle={grid.columns > 1 ? { gap: grid.gap } : undefined}
      ItemSeparatorComponent={() => <View style={{ height: grid.gap }} />}
      ListHeaderComponent={<View style={s.header}>
        <ScreenHeader title={copy.title} subtitle={copy.subtitle} fallback="/explore" />
        <Panel style={{ gap: 12 }}>
          <View style={s.searchRow}>
            <View style={{ flex: 1 }}><SearchBox value={search} onChange={setSearch} placeholder={copy.search} /></View>
            {more && !grid.wide ? <Pressable onPress={() => setShowMore(v => !v)} accessibilityRole="button" accessibilityState={{ expanded: showMore }} accessibilityLabel={active ? `Filters, ${active} on` : 'Filters'}
              style={({ pressed }) => [s.filterButton, (showMore || active > 0) && { backgroundColor: palette.teal }, pressed && ui.pressed]}>
              <Ionicons name="options-outline" size={20} color={showMore || active > 0 ? 'white' : palette.ink} />
            </Pressable> : null}
          </View>
          {filters}
          {grid.wide || showMore ? more : null}
          {active > 0 && onClear ? <Pressable onPress={onClear} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'flex-start' }}><Text style={ui.link}>Clear filters</Text></Pressable> : null}
        </Panel>
        {ready && items.length ? <Text style={s.count}>{items.length} {items.length === 1 ? 'result' : 'results'}</Text> : null}
      </View>}
      ListEmptyComponent={query.isPending ? <SkeletonGrid count={4} />
        : <ListMessage error={query.error} onRetry={() => void query.refetch()} icon={copy.icon} title={copy.none} text="Try a different search or filter." />}
      contentContainerStyle={[s.content, { width: grid.contentWidth, paddingHorizontal: grid.gutter }]}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={palette.teal} />}
    />
  </SafeAreaView>;
}

/** Two dropdowns side by side, or stacked on very small phones. */
function Pair({ children }: { children: ReactNode }) {
  const { compact } = useGrid();
  return <View style={{ flexDirection: compact ? 'column' : 'row', gap: 10 }}>{children}</View>;
}
const Cell = ({ children }: { children: ReactNode }) => <View style={{ flexGrow: 1, flexBasis: 0, minHeight: 52 }}>{children}</View>;
const option = (label: string) => ({ value: '', label });

function Events({ search, setSearch, onOpen }: ListProps) {
  const [when, setWhen] = useState<'upcoming' | 'previous'>('upcoming');
  const [preset, setPreset] = useState<DatePreset>('');
  const [format, setFormat] = useState('');
  const [type, setType] = useState('');
  const [city, setCity] = useState('');
  const query = useQuery({ queryKey: ['discover', 'events', when], queryFn: () => fetchEvents(when) });
  const { rsvps } = useMyRsvps();
  const all = useMemo(() => query.data ?? [], [query.data]);
  const cities = useMemo(() => [...new Set(all.map(e => e.venue_city?.trim()).filter(Boolean) as string[])].sort(), [all]);
  const types = useMemo(() => [...new Set(all.map(e => e.event_type ?? 'other'))].sort(), [all]);
  const items = all.filter(e => matches(search, e.title, e.description, e.location, e.page?.name)
    && inDatePreset(e.start_date, preset)
    && (!format || (e.location_type || 'in-person') === format)
    && (!type || (e.event_type ?? 'other') === type)
    && (!city || e.venue_city?.trim() === city));
  const change = (next: typeof when) => { setWhen(next); setPreset(''); setCity(''); setType(''); };
  return <Listing kind="events" query={query} items={items} search={search} setSearch={setSearch}
    render={(event, width) => <EventCard event={event} width={width} rsvp={rsvps[event.id]} onPress={() => onOpen({ type: 'event', event })} />}
    filters={<>
      <SegmentedTabs stretch value={when} onChange={change} tabs={[{ value: 'upcoming', label: 'Upcoming', icon: 'calendar-outline' }, { value: 'previous', label: 'Previous', icon: 'time-outline' }]} />
      {when === 'upcoming' ? <ChipRow<DatePreset> value={preset} onChange={setPreset} variant="soft" options={[{ value: '', label: 'Any date' }, { value: 'today', label: 'Today' }, { value: 'week', label: 'This week' }, { value: 'month', label: 'This month' }]} /> : null}
    </>}
    active={[format, type, city].filter(Boolean).length} onClear={() => { setFormat(''); setType(''); setCity(''); }}
    more={<>
      <Pair>
        <Cell><SelectField label="Format" value={format} onChange={setFormat} options={[option('All formats'), { value: 'in-person', label: 'In person' }, { value: 'virtual', label: 'Virtual' }, { value: 'hybrid', label: 'Hybrid' }]} /></Cell>
        <Cell><SelectField label="Category" value={type} onChange={setType} options={[option('All categories'), ...types.map(value => ({ value, label: eventTypeLabel(value) }))]} /></Cell>
      </Pair>
      {cities.length ? <SelectField label="City" icon="business-outline" value={city} onChange={setCity} options={[option('All cities'), ...cities.map(value => ({ value, label: value }))]} /> : null}
    </>} />;
}

const NO_FILTERS: OpportunityFilters = { type: 'all', commitment: '', locationType: '', cause: '', city: '', sort: 'newest' };
function Volunteer({ search, setSearch, onOpen }: ListProps) {
  const toast = useToast();
  const [filters, setFilters] = useState(NO_FILTERS);
  const put = (patch: Partial<OpportunityFilters>) => setFilters(prev => ({ ...prev, ...patch }));
  const query = useQuery({ queryKey: ['discover', 'volunteer', filters], queryFn: () => fetchOpportunities(filters), placeholderData: keepPreviousData });
  const { isSaved, isApplied, toggleSaved } = useVolunteerMarks();
  const items = (query.data?.opportunities ?? []).filter(o => matches(search, o.title, o.description, o.page?.name));
  const save = async (item: Opportunity) => {
    try { toast.show((await toggleSaved(item)) ? 'Saved' : 'Removed from saved'); }
    catch (e) { toast.show(errorMessage(e), 'error'); }
  };
  return <Listing kind="volunteer" query={query} items={items} search={search} setSearch={setSearch}
    render={(opportunity, width) => <OpportunityCard item={opportunity} width={width} saved={isSaved(opportunity.id)} applied={isApplied(opportunity.id)} onSave={() => void save(opportunity)} onPress={() => onOpen({ type: 'opportunity', opportunity })} />}
    filters={<>
      <ChipRow value={filters.type} onChange={type => put({ type })} variant="soft" options={OPPORTUNITY_TYPES} />
    </>}
    active={[filters.commitment, filters.locationType, filters.cause, filters.city, filters.sort !== 'newest'].filter(Boolean).length} onClear={() => setFilters({ ...NO_FILTERS, type: filters.type })}
    more={<>
      <Pair>
        <Cell><SelectField label="Commitment" value={filters.commitment} onChange={commitment => put({ commitment })} options={COMMITMENTS} /></Cell>
        <Cell><SelectField label="Location" value={filters.locationType} onChange={locationType => put({ locationType })} options={[option('Anywhere'), { value: 'in_person', label: 'In person' }, { value: 'virtual', label: 'Virtual' }, { value: 'hybrid', label: 'Hybrid' }]} /></Cell>
      </Pair>
      <Pair>
        <Cell><SelectField label="Cause" value={filters.cause} onChange={cause => put({ cause })} options={[option('All causes'), ...(query.data?.causes ?? []).map(value => ({ value, label: value }))]} /></Cell>
        <Cell><SelectField label="City" value={filters.city} onChange={city => put({ city })} options={[option('All cities'), ...(query.data?.cities ?? []).map(value => ({ value, label: value }))]} /></Cell>
      </Pair>
      <SelectField label="Sort by" icon="swap-vertical-outline" value={filters.sort} onChange={sort => put({ sort })} options={OPPORTUNITY_SORTS} />
    </>} />;
}

function Shops({ search, setSearch }: ListProps) {
  const query = useQuery({ queryKey: ['discover', 'shops'], queryFn: fetchShops });
  const items = (query.data ?? []).filter(p => matches(search, p.name, p.description));
  return <Listing kind="shops" query={query} items={items} search={search} setSearch={setSearch}
    render={(page, width) => <PageCard page={page} width={width} category={null} onPress={() => openOnWebsite(`/pages/${page.slug}?tab=merch`)} />} />;
}

type GroupSort = 'active' | 'alphabetical' | 'members';
function Groups({ search, setSearch, onOpen, forums }: ListProps & { forums: boolean }) {
  const [privacy, setPrivacy] = useState('');
  const [sort, setSort] = useState<GroupSort>('active');
  const query = useQuery({ queryKey: ['discover', 'groups', forums], queryFn: () => fetchGroups(forums) });
  const { membershipOf } = useMemberships();
  const items = (query.data ?? []).filter(g => matches(search, g.name, g.location_address) && (!privacy || g.privacy === privacy));
  if (sort === 'alphabetical') items.sort((a, b) => a.name.localeCompare(b.name));
  else if (sort === 'members') items.sort((a, b) => b.members - a.members);
  return <Listing kind={forums ? 'forums' : 'groups'} query={query} items={items} search={search} setSearch={setSearch}
    render={(group, width) => <GroupCard group={group} width={width} membership={membershipOf(group.id)} onPress={() => onOpen({ type: 'group', group, forum: forums })} />}
    active={[privacy, sort !== 'active'].filter(Boolean).length} onClear={() => { setPrivacy(''); setSort('active'); }}
    more={<Pair>
      <Cell><SelectField label="Privacy" value={privacy} onChange={setPrivacy} options={[option('All groups'), { value: 'public', label: 'Public' }, { value: 'private', label: 'Private' }]} /></Cell>
      <Cell><SelectField<GroupSort> label="Sort by" value={sort} onChange={setSort} options={[{ value: 'active', label: 'Recently active' }, { value: 'alphabetical', label: 'Alphabetical' }, { value: 'members', label: 'Most members' }]} /></Cell>
    </Pair>} />;
}

function Stories({ search, setSearch, onOpen }: ListProps) {
  const [cause, setCause] = useState('');
  const [type, setType] = useState('');
  const [sort, setSort] = useState<'newest' | 'popular'>('newest');
  const query = useQuery({ queryKey: ['discover', 'stories'], queryFn: () => fetchStories() });
  const options = useQuery({ queryKey: ['discover', 'story-options'], queryFn: fetchStoryOptions, staleTime: 10 * 60_000 });
  const items = (query.data ?? []).filter(story => matches(search, story.title, story.excerpt, story.author?.name)
    && (!cause || story.category_id === cause) && (!type || story.story_category === type));
  if (sort === 'popular') items.sort((a, b) => (b.views_count ?? 0) - (a.views_count ?? 0));
  const pick = (first: string, list: { id: string; name: string }[] = []) => [option(first), ...list.map(o => ({ value: o.id, label: o.name }))];
  return <Listing kind="stories" query={query} items={items} search={search} setSearch={setSearch}
    render={(story, width) => <StoryCard story={story} width={width} onPress={() => onOpen({ type: 'story', story })} />}
    active={[cause, type].filter(Boolean).length} onClear={() => { setCause(''); setType(''); }}
    filters={<ChipRow<'newest' | 'popular'> value={sort} onChange={setSort} variant="soft" options={[{ value: 'newest', label: 'Newest' }, { value: 'popular', label: 'Most viewed' }]} />}
    more={
      <Pair>
        <Cell><SelectField label="Cause" value={cause} onChange={setCause} options={pick('All causes', options.data?.topics)} /></Cell>
        <Cell><SelectField label="Category" value={type} onChange={setType} options={pick('All categories', options.data?.types)} /></Cell>
      </Pair>} />;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tone.canvas, alignItems: 'center' },
  content: { alignSelf: 'center', paddingTop: 12, paddingBottom: 40, flexGrow: 1 },
  header: { gap: 14, paddingBottom: 16 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  filterButton: { width: 50, height: 50, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: tone.canvas },
  count: { fontFamily: fonts.regular, fontSize: 13, color: palette.muted },
});

import { useDeferredValue, useState, type ReactElement, type ReactNode } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ScreenShell } from '@/design-system/screen-shell';
import { fonts, palette } from '@/design-system/theme';
import { Avatar, ToastProvider, errorMessage, ui, useToast } from '@/features/feed/presentation/feed-ui';
import { fetchDirectory } from '@/features/network/data/network-repository';
import { memberName, roleLabel } from '@/features/network/domain/members';
import { SearchBox, tone, useGrid } from '@/features/network/presentation/network-ui';
import { fetchDirectoryPages } from '@/features/organizations/data/pages-repository';
import { openOnWebsite } from '@/features/organizations/presentation/page-card';
import { profileUrl } from '@/features/network/presentation/member-card';
import { fetchEvents, fetchGroups, fetchOpportunities, fetchStories } from '../data/discover-repository';
import { eventEnded, eventWhen, matches, type Opportunity } from '../domain/discover';
import { DetailSheet, type DetailItem } from './detail-sheets';
import { EventCard, GroupCard, OpportunityCard, StoryCard } from './discover-ui';
import { useMemberships, useMyRsvps, useVolunteerMarks } from './use-discover';

type Icon = keyof typeof Ionicons.glyphMap;
const PLACES: { label: string; icon: Icon; href?: Href; web?: string }[] = [
  { label: 'Members', icon: 'people-outline', href: '/members' },
  { label: 'Organizations', icon: 'heart-outline', href: '/directory?type=non_profit' },
  { label: 'Businesses', icon: 'storefront-outline', href: '/directory?type=business' },
  { label: 'Events', icon: 'calendar-outline', href: '/browse/events' },
  { label: 'Volunteer', icon: 'hand-left-outline', href: '/browse/volunteer' },
  { label: 'Shops', icon: 'bag-handle-outline', href: '/browse/shops' },
  { label: 'Groups', icon: 'people-circle-outline', href: '/browse/groups' },
  { label: 'Forums', icon: 'chatbubbles-outline', href: '/browse/forums' },
  { label: 'Stories', icon: 'book-outline', href: '/browse/stories' },
];
const WEBSITE: { label: string; icon: Icon; path: string }[] = [
  { label: 'Community Help', icon: 'help-buoy-outline', path: '/dashboard/community-help' },
  { label: 'Community Matters', icon: 'megaphone-outline', path: '/community-matters' },
  { label: 'Holiday Kindness Challenge', icon: 'gift-outline', path: '/holiday-kindness' },
];
const CARD = 272;

/** Discover tab (web: the Discover and Community menus): search everything, jump to a listing, or browse what's new. */
export function Screen() {
  return <ToastProvider><Discover /></ToastProvider>;
}

function Discover() {
  const router = useRouter();
  const { compact } = useGrid();
  const client = useQueryClient();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<DetailItem | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => { setRefreshing(true); await client.invalidateQueries({ queryKey: ['discover'] }); setRefreshing(false); };
  const term = useDeferredValue(search.trim());

  return <ScreenShell>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={palette.teal} />}>
      <View style={s.pad}>
        <Text style={s.title} accessibilityRole="header">Discover</Text>
        <View style={s.search}><SearchBox value={search} onChange={setSearch} placeholder="Search your community" /></View>
      </View>
      {term.length >= 2 ? <SearchResults term={term} onOpen={setOpen} /> : <>
        <View style={[s.pad, s.grid]}>
          {PLACES.map(place => <Pressable key={place.label} onPress={() => router.push(place.href!)} accessibilityRole="button" accessibilityLabel={place.label} style={({ pressed }) => [s.tile, pressed && ui.pressed]}>
            <View style={s.tileIcon}><Ionicons name={place.icon} size={22} color={palette.teal} /></View>
            <Text style={[s.tileText, compact && { fontSize: 10.5 }]} numberOfLines={1}>{place.label}</Text>
          </Pressable>)}
        </View>
        <Highlights onOpen={setOpen} />
        <View style={[s.pad, { gap: 10 }]}>
          <Text style={s.sectionTitle}>More on the website</Text>
          <View style={s.list}>
            {WEBSITE.map((link, i) => <ResultRow key={link.label} first={i === 0} icon={link.icon} title={link.label} trailing="open-outline" onPress={() => openOnWebsite(link.path)} />)}
          </View>
        </View>
      </>}
    </ScrollView>
    <DetailSheet item={open} onClose={() => setOpen(null)} />
  </ScreenShell>;
}

/** Everything the hub and its search need; the listings reuse the same cached queries. */
function useDiscoverData() {
  return {
    events: useQuery({ queryKey: ['discover', 'events', 'upcoming'], queryFn: () => fetchEvents('upcoming') }),
    volunteer: useQuery({ queryKey: ['discover', 'volunteer', 'hub'], queryFn: () => fetchOpportunities({ type: 'all', sort: 'newest' }) }),
    groups: useQuery({ queryKey: ['discover', 'groups', false], queryFn: () => fetchGroups() }),
    stories: useQuery({ queryKey: ['discover', 'stories'], queryFn: () => fetchStories() }),
  };
}

function Highlights({ onOpen }: { onOpen: (item: DetailItem) => void }) {
  const toast = useToast();
  const { events, volunteer, groups, stories } = useDiscoverData();
  const { rsvps } = useMyRsvps();
  const { isSaved, isApplied, toggleSaved } = useVolunteerMarks();
  const { membershipOf } = useMemberships();
  const [now] = useState(() => Date.now());
  const save = async (item: Opportunity) => {
    try { toast.show((await toggleSaved(item)) ? 'Saved' : 'Removed from saved'); }
    catch (e) { toast.show(errorMessage(e), 'error'); }
  };
  return <>
    <Shelf title="Upcoming events" href="/browse/events" query={events} empty="No upcoming events yet."
      items={(events.data ?? []).filter(e => !eventEnded(e, now)).slice(0, 8)} render={event => <EventCard event={event} width={CARD} rsvp={rsvps[event.id]} onPress={() => onOpen({ type: 'event', event })} />} />
    <Shelf title="Volunteer opportunities" href="/browse/volunteer" query={volunteer} empty="No open opportunities right now."
      items={(volunteer.data?.opportunities ?? []).slice(0, 8)} render={opportunity => <OpportunityCard item={opportunity} width={CARD} saved={isSaved(opportunity.id)} applied={isApplied(opportunity.id)} onSave={() => void save(opportunity)} onPress={() => onOpen({ type: 'opportunity', opportunity })} />} />
    <Shelf title="Stories" href="/browse/stories" query={stories} empty="No stories yet."
      items={(stories.data ?? []).slice(0, 8)} render={story => <StoryCard story={story} width={CARD} onPress={() => onOpen({ type: 'story', story })} />} />
    <Shelf title="Active groups" href="/browse/groups" query={groups} empty="No groups yet."
      items={(groups.data ?? []).slice(0, 8)} render={group => <GroupCard group={group} width={CARD} membership={membershipOf(group.id)} onPress={() => onOpen({ type: 'group', group })} />} />
  </>;
}

/** A titled sideways row with "See all". */
function Shelf<T extends { id: string }>({ title, href, query, items, empty, render }: {
  title: string; href: Href; query: { isPending: boolean; error: unknown; refetch: () => unknown }; items: T[]; empty: string; render: (item: T) => ReactElement;
}) {
  const router = useRouter();
  return <View style={{ gap: 10 }}>
    <View style={[s.pad, s.sectionHead]}>
      <Text style={s.sectionTitle} accessibilityRole="header">{title}</Text>
      <Pressable onPress={() => router.push(href)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`See all: ${title}`}><Text style={s.link}>See all</Text></Pressable>
    </View>
    {query.isPending ? <View style={[s.pad, { flexDirection: 'row', gap: 12, overflow: 'hidden' }]} accessibilityLabel="Loading">{[0, 1].map(i => <View key={i} style={s.placeholder} />)}</View>
      : query.error ? <View style={s.pad}><View style={s.note}>
        <Text style={s.noteText}>{errorMessage(query.error)}</Text>
        <Pressable onPress={() => void query.refetch()} accessibilityRole="button" hitSlop={8}><Text style={s.link}>Try again</Text></Pressable>
      </View></View>
        : items.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.shelf}>
          {items.map(item => <View key={item.id}>{render(item)}</View>)}
        </ScrollView>
          : <Text style={[s.pad, s.noteText]}>{empty}</Text>}
  </View>;
}

function SearchResults({ term, onOpen }: { term: string; onOpen: (item: DetailItem) => void }) {
  const router = useRouter();
  const { events, volunteer, groups, stories } = useDiscoverData();
  const members = useQuery({ queryKey: ['discover', 'members', term], queryFn: () => fetchDirectory({ view: 'all', role: 'all', sort: 'recent', limit: 5, search: term }) });
  const business = useQuery({ queryKey: ['pages', 'directory', 'business'], queryFn: () => fetchDirectoryPages('business') });
  const nonProfit = useQuery({ queryKey: ['pages', 'directory', 'non_profit'], queryFn: () => fetchDirectoryPages('non_profit') });
  const q = encodeURIComponent(term);
  const pages = [...(nonProfit.data ?? []), ...(business.data ?? [])].filter(p => matches(term, p.name, p.description)).slice(0, 5);
  const foundEvents = (events.data ?? []).filter(e => matches(term, e.title, e.description, e.location, e.page?.name)).slice(0, 5);
  const foundVolunteer = (volunteer.data?.opportunities ?? []).filter(o => matches(term, o.title, o.description, o.page?.name)).slice(0, 5);
  const foundGroups = (groups.data ?? []).filter(g => matches(term, g.name, g.location_address)).slice(0, 5);
  const foundStories = (stories.data ?? []).filter(x => matches(term, x.title, x.excerpt, x.author?.name)).slice(0, 5);
  const people = members.data ?? [];
  const queries = [members, business, nonProfit, events, volunteer, groups, stories];
  const loading = queries.some(x => x.isPending);
  const failed = queries.some(x => x.error);
  const nothing = !people.length && !pages.length && !foundEvents.length && !foundVolunteer.length && !foundGroups.length && !foundStories.length;

  return <View style={[s.pad, { gap: 20 }]}>
    <Results title="Members" onAll={() => router.push(`/members?search=${q}`)}>
      {people.map((m, i) => <ResultRow key={m.id} first={i === 0} avatar={{ uri: m.avatar_url, name: memberName(m) }} title={memberName(m)} subtitle={m.role ? roleLabel(m.role) : undefined} onPress={() => { void Linking.openURL(profileUrl(m)).catch(() => {}); }} />)}
    </Results>
    <Results title="Organizations and businesses">
      {pages.map((p, i) => <ResultRow key={p.id} first={i === 0} avatar={{ uri: p.logo_url, name: p.name }} title={p.name} subtitle={p.page_type === 'business' ? 'Business' : 'Organization'} onPress={() => openOnWebsite(`/pages/${p.slug}`)} />)}
    </Results>
    <Results title="Events" onAll={() => router.push(`/browse/events?search=${q}`)}>
      {foundEvents.map((event, i) => <ResultRow key={event.id} first={i === 0} icon="calendar-outline" title={event.title} subtitle={eventWhen(event)} onPress={() => onOpen({ type: 'event', event })} />)}
    </Results>
    <Results title="Volunteer opportunities" onAll={() => router.push(`/browse/volunteer?search=${q}`)}>
      {foundVolunteer.map((opportunity, i) => <ResultRow key={opportunity.id} first={i === 0} icon="hand-left-outline" title={opportunity.title} subtitle={opportunity.page?.name} onPress={() => onOpen({ type: 'opportunity', opportunity })} />)}
    </Results>
    <Results title="Groups" onAll={() => router.push(`/browse/groups?search=${q}`)}>
      {foundGroups.map((group, i) => <ResultRow key={group.id} first={i === 0} avatar={{ uri: group.icon_url, name: group.name }} title={group.name} subtitle={`${group.members} ${group.members === 1 ? 'member' : 'members'}`} onPress={() => onOpen({ type: 'group', group })} />)}
    </Results>
    <Results title="Stories" onAll={() => router.push(`/browse/stories?search=${q}`)}>
      {foundStories.map((story, i) => <ResultRow key={story.id} first={i === 0} icon="book-outline" title={story.title} subtitle={story.author?.name} onPress={() => onOpen({ type: 'story', story })} />)}
    </Results>
    {loading ? <Text style={s.noteText}>Searching…</Text>
      : failed ? <Text style={s.noteText}>Some results couldn’t be loaded. Please try again.</Text>
        : nothing ? <Text style={s.noteText}>Nothing found for “{term}”.</Text> : null}
  </View>;
}

function Results({ title, onAll, children }: { title: string; onAll?: () => void; children: ReactElement[] }) {
  if (!children.length) return null;
  return <View style={{ gap: 8 }}>
    <View style={s.sectionHead}>
      <Text style={[s.sectionTitle, { fontSize: 16 }]} accessibilityRole="header">{title}</Text>
      {onAll ? <Pressable onPress={onAll} hitSlop={10} accessibilityRole="button" accessibilityLabel={`See all: ${title}`}><Text style={s.link}>See all</Text></Pressable> : null}
    </View>
    <View style={s.list}>{children as ReactNode}</View>
  </View>;
}

function ResultRow({ first, icon, avatar, title, subtitle, onPress, trailing = 'chevron-forward' }: {
  first?: boolean; icon?: Icon; avatar?: { uri: string | null; name: string }; title: string; subtitle?: string; onPress: () => void; trailing?: Icon;
}) {
  return <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.row, !first && s.rowLine, pressed && ui.pressed]}>
    {avatar ? <Avatar uri={avatar.uri} name={avatar.name} size={40} /> : <View style={s.rowIcon}><Ionicons name={icon ?? 'ellipse-outline'} size={19} color={palette.teal} /></View>}
    <View style={{ flex: 1 }}>
      <Text style={s.rowTitle} numberOfLines={1}>{title}</Text>
      {subtitle ? <Text style={s.rowSubtitle} numberOfLines={1}>{subtitle}</Text> : null}
    </View>
    <Ionicons name={trailing} size={17} color={palette.muted} />
  </Pressable>;
}

const s = StyleSheet.create({
  content: { paddingTop: 16, paddingBottom: 36, gap: 24 },
  pad: { paddingHorizontal: 16 },
  title: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 36, color: palette.ink, marginBottom: 12 },
  search: { padding: 4, borderRadius: 20, backgroundColor: 'white', borderWidth: StyleSheet.hairlineWidth, borderColor: tone.line },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexGrow: 1, flexBasis: '30%', alignItems: 'center', gap: 8, paddingVertical: 14, paddingHorizontal: 4, borderRadius: 18, backgroundColor: 'white', borderWidth: StyleSheet.hairlineWidth, borderColor: tone.line },
  tileIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: tone.tealSoft },
  tileText: { fontFamily: fonts.bold, fontSize: 12, lineHeight: 17, color: palette.ink },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: palette.ink, flexShrink: 1 },
  link: { fontFamily: fonts.bold, fontSize: 13, color: palette.teal },
  shelf: { paddingHorizontal: 16, paddingBottom: 6, gap: 12 },
  placeholder: { width: CARD, height: 190, borderRadius: 20, backgroundColor: '#E6EFEF' },
  note: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 14, borderRadius: 14, backgroundColor: 'white' },
  noteText: { flexShrink: 1, fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: palette.muted },
  list: { backgroundColor: 'white', borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, borderColor: tone.line, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 14, paddingVertical: 10 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tone.line },
  rowIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: tone.tealSoft },
  rowTitle: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: palette.ink },
  rowSubtitle: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: palette.muted },
});

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, Linking, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { fonts, palette } from '@/design-system/theme';
import { Avatar, ToastProvider, errorMessage, feedColors, ui, useToast } from '@/features/feed/presentation/feed-ui';
import { siteUrl } from '@/features/feed/data/web-api';
import {
  CONNECTION_DISTANCE_OPTIONS,
  CONNECTION_ROLE_FILTERS,
  CONNECTION_SORT_OPTIONS,
  CONNECTION_TABS,
  CONNECTION_TAB_LABELS,
  connectionSortToApi,
  memberName,
  stripHtml,
  type ConnectionRequest,
  type ConnectionSort,
  type ConnectionTab,
  type DirectoryMember,
  type PresenceStatus,
} from '../domain/members';
import { connectionRequest, fetchConnectionPresence, fetchDirectory, fetchMyNetworkProfile, fetchPendingRequests } from '../data/network-repository';
import { MemberCard, profileUrl } from './member-card';
import { ChipRow, EmptyState, Panel, ScreenHeader, SearchBox, SectionLabel, SegmentedTabs, SelectField, SkeletonGrid, currentPosition, tone, useGrid } from './network-ui';

const openUrl = (url: string) => { void Linking.openURL(url).catch(() => {}); };
/** web: PRESENCE_VIEWER_REFRESH_MS. */
const PRESENCE_REFRESH_MS = 20_000;

/** Connections (web: app/dashboard/connections/page.tsx), laid out for phones. */
export function ConnectionsScreen({ initialTab = 'connections' }: { initialTab?: ConnectionTab }) {
  return <ToastProvider><Connections initialTab={initialTab} /></ToastProvider>;
}

type Row =
  | { kind: 'member'; member: DirectoryMember }
  | { kind: 'request'; request: ConnectionRequest; direction: 'received' | 'sent' };

function Connections({ initialTab }: { initialTab: ConnectionTab }) {
  const router = useRouter();
  const toast = useToast();
  const grid = useGrid();
  const focused = useIsFocused();
  const me = useQuery({ queryKey: ['network', 'me'], queryFn: fetchMyNetworkProfile });
  const userId = me.data?.id ?? '';

  const [tab, setTab] = useState<ConnectionTab>(initialTab);
  const [role, setRole] = useState('all');
  const [sort, setSort] = useState<ConnectionSort>('newest');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [distance, setDistance] = useState('');
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [showLocation, setShowLocation] = useState(false);
  /** Everything the tabs show, tagged with the filters it answers; `loading` is "no answer for these filters yet". */
  const [data, setData] = useState<{ key: string; allMembers: DirectoryMember[]; connections: DirectoryMember[]; requests: ConnectionRequest[]; sent: ConnectionRequest[] } | null>(null);
  const [reloads, setReloads] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  // web: the member's saved profile location is the starting point for proximity search.
  const origin = location ?? me.data?.location ?? null;
  const near = showLocation && origin && distance ? { ...origin, radiusKm: parseInt(distance, 10) || 50 } : null;
  const key = JSON.stringify({ userId, tab, role, sort: connectionSortToApi(sort), search: debouncedSearch, near, reloads });
  const loading = !userId || data?.key !== key;
  const current = data?.key === key ? data : null;
  const allMembers = current?.allMembers ?? [];
  const connections = current?.connections ?? [];
  const requests = current?.requests ?? [];
  const sent = current?.sent ?? [];

  /** Same reads as the web page's loadData: All Members (on that tab), My Connections, Requests, Sent. */
  const fetchAll = useCallback(async (filtersKey: string) => {
    const f = JSON.parse(filtersKey) as { userId: string; tab: ConnectionTab; role: string; sort: ReturnType<typeof connectionSortToApi>; search: string; near: { lat: number; lng: number; radiusKm: number } | null };
    try {
      const [all, mine, received, outgoing] = await Promise.all([
        f.tab === 'all-members'
          ? fetchDirectory({ view: f.near ? 'nearby' : 'all', role: f.role, sort: f.sort, limit: 500, search: f.search, near: f.near }).catch(() => [])
          : Promise.resolve([]),
        fetchDirectory({ view: 'connections', role: f.role, sort: f.sort, limit: 500, search: f.search, near: f.near }).catch(() => []),
        fetchPendingRequests(f.userId, 'received'),
        fetchPendingRequests(f.userId, 'sent'),
      ]);
      return { key: filtersKey, allMembers: all, connections: mine, requests: received, sent: outgoing };
    } catch (e) {
      toast.show(errorMessage(e), 'error');
      return { key: filtersKey, allMembers: [], connections: [], requests: [], sent: [] };
    }
  }, [toast]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void fetchAll(key).then(next => { if (!cancelled) setData(next); });
    return () => { cancelled = true; };
  }, [key, userId, fetchAll]);

  const refresh = async () => {
    setRefreshing(true);
    setData(await fetchAll(key));
    setRefreshing(false);
  };

  // Live presence for My Connections, refreshed while the screen is visible (web: useConnectionPresence).
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', next => setAppActive(next === 'active'));
    return () => sub.remove();
  }, []);
  const connectionIds = useMemo(() => (current?.connections ?? []).map(c => c.id).sort().join(','), [current]);
  const [presence, setPresence] = useState<Record<string, PresenceStatus>>({});
  useEffect(() => {
    if (tab !== 'connections' || !connectionIds || !focused || !appActive) return;
    let cancelled = false;
    let inFlight = false;
    const refresh = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const next = await fetchConnectionPresence(connectionIds.split(','));
        if (!cancelled) setPresence(next);
      } catch (e) {
        console.error('Connection presence lookup failed:', e);
      } finally { inFlight = false; }
    };
    void refresh();
    const timer = setInterval(() => void refresh(), PRESENCE_REFRESH_MS);
    return () => { cancelled = true; clearInterval(timer); };
  }, [tab, connectionIds, focused, appActive]);

  const searchByProximity = async () => {
    try {
      setLocation(await currentPosition());
      setShowLocation(true);
    } catch (e) {
      toast.show(errorMessage(e, 'Unable to get your location. Please enable location services.'), 'error');
    }
  };

  const respond = async (request: ConnectionRequest, action: 'accept' | 'decline' | 'cancel') => {
    if (!request.person) return;
    try {
      const data = await connectionRequest(request.person.id, action);
      toast.show(data.message || 'Request processed successfully');
      if (action === 'accept') setReloads(n => n + 1);
      else setData(d => d && (action === 'cancel'
        ? { ...d, sent: d.sent.filter(r => r.id !== request.id) }
        : { ...d, requests: d.requests.filter(r => r.id !== request.id) }));
    } catch (e) {
      toast.show(errorMessage(e), 'error');
    }
  };

  const counts: Record<ConnectionTab, number> = { 'all-members': 0, connections: connections.length, requests: requests.length, sent: sent.length };
  const showFilters = tab === 'all-members' || tab === 'connections';
  const roleLabelLower = CONNECTION_ROLE_FILTERS.find(f => f.value === role)?.label.toLowerCase();

  const rows: Row[] = loading ? [] : tab === 'all-members'
    ? allMembers.map(member => ({ kind: 'member', member }))
    : tab === 'connections'
      ? connections.map(member => ({ kind: 'member', member }))
      : (tab === 'requests' ? requests : sent).map(request => ({ kind: 'request', request, direction: tab === 'requests' ? 'received' : 'sent' }));

  const invite = <Pressable onPress={() => openUrl(siteUrl('/dashboard/invites'))} accessibilityRole="link" style={({ pressed }) => [s.invite, pressed && ui.pressed]}>
    <Ionicons name="mail" size={17} color={palette.gold} /><Text style={s.inviteText}>Invite Friends</Text>
  </Pressable>;

  const header = <View style={{ gap: 18, paddingBottom: 18 }}>
    <ScreenHeader title="Connections" subtitle="Connect with members, manage requests, and grow your network" fallback="/" right={invite} />

    <View style={s.banner}>
      <View style={s.bannerIcon}><Ionicons name="sparkles" size={18} color={palette.ink} /></View>
      <Text style={s.bannerText}>
        <Text style={{ fontFamily: fonts.bold }}>Grow your network!</Text> Invite friends, family, and colleagues to join Your Kindness Corner.{' '}
        <Text style={s.bannerLink} onPress={() => openUrl(siteUrl('/dashboard/invites'))}>Send invitations →</Text>
      </Text>
    </View>

    <SegmentedTabs
      stretch={grid.wide}
      value={tab}
      onChange={setTab}
      tabs={CONNECTION_TABS.map(key => ({ value: key, label: CONNECTION_TAB_LABELS[key].label, icon: CONNECTION_TAB_LABELS[key].icon, count: key === 'all-members' ? undefined : counts[key] }))}
    />

    {showFilters ? <Panel>
      <View style={[s.filterTop, grid.wide && { flexDirection: 'row', alignItems: 'center' }]}>
        <View style={{ flex: grid.wide ? 1 : undefined }}><SearchBox value={search} onChange={setSearch} placeholder="Search by name or username..." /></View>
        <View style={[s.proximity, grid.wide && { width: 320 }]}>
          {showLocation
            ? <View style={{ flex: 1 }}><SelectField label="Distance" icon="location-outline" value={distance} options={CONNECTION_DISTANCE_OPTIONS} onChange={setDistance} /></View>
            : <Pressable onPress={() => void searchByProximity()} accessibilityRole="button" style={({ pressed }) => [s.proximityButton, pressed && ui.pressed]}>
              <Ionicons name="locate-outline" size={18} color={palette.teal} /><Text style={s.proximityText}>Search by proximity</Text>
            </Pressable>}
          {showLocation ? <Pressable onPress={() => { setShowLocation(false); setDistance(''); }} accessibilityRole="button" accessibilityLabel="Clear proximity" style={({ pressed }) => [s.clear, pressed && ui.pressed]}><Ionicons name="close" size={18} color={feedColors.danger} /></Pressable> : null}
        </View>
      </View>
      <View>
        <SectionLabel icon="people-outline">Member type</SectionLabel>
        <ChipRow options={CONNECTION_ROLE_FILTERS} value={role} onChange={setRole} variant="soft" wrap={grid.wide} />
      </View>
      <View>
        <SectionLabel icon="swap-vertical-outline">Sort</SectionLabel>
        <ChipRow options={CONNECTION_SORT_OPTIONS} value={sort} onChange={setSort} wrap={grid.wide} />
      </View>
    </Panel> : null}

    {!loading && rows.length ? <Text style={s.resultsText}>
      {tab === 'requests' ? `${rows.length} pending request${rows.length === 1 ? '' : 's'}` : tab === 'sent' ? `${rows.length} sent request${rows.length === 1 ? '' : 's'}` : `${rows.length} member${rows.length === 1 ? '' : 's'}`}
    </Text> : null}
  </View>;

  const empty = loading
    ? <SkeletonGrid variant={showFilters ? 'member' : 'row'} />
    : tab === 'all-members' ? <EmptyState icon="people-outline" title="No members found"><Text style={s.emptyText}>Try a different name or member type.</Text></EmptyState>
      : tab === 'requests' ? <EmptyState icon="time-outline" title="You're all caught up"><Text style={s.emptyText}>No pending connection requests</Text></EmptyState>
        : tab === 'sent' ? <EmptyState icon="paper-plane-outline" title="Nothing waiting"><Text style={s.emptyText}>No sent connection requests</Text></EmptyState>
          : <EmptyState icon="people-circle-outline" title={role !== 'all' ? `No ${roleLabelLower} connections yet` : 'No connections yet'}>
            <Pressable onPress={() => router.push('/members')} accessibilityRole="link" style={({ pressed }) => [s.findButton, pressed && ui.pressed]}>
              <Ionicons name="search" size={16} color="white" /><Text style={s.findText}>Find members to connect with</Text>
            </Pressable>
          </EmptyState>;

  return <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
    <FlatList
      key={`cols-${grid.columns}`}
      data={rows}
      numColumns={grid.columns}
      columnWrapperStyle={grid.columns > 1 ? { gap: grid.gap } : undefined}
      keyExtractor={row => (row.kind === 'member' ? `m-${tab}-${row.member.id}` : `r-${row.request.id}`)}
      renderItem={({ item }) => item.kind === 'member'
        ? <MemberCard
          member={item.member}
          currentUserId={userId}
          isAdmin={me.data?.isAdmin ?? false}
          initialStatus={tab === 'connections' ? item.member.connectionStatus || 'connected' : item.member.connectionStatus || 'none'}
          initialFollowing={item.member.isFollowedByCurrentUser}
          presence={tab === 'connections' ? presence[item.member.id] ?? null : undefined}
          width={grid.itemWidth}
        />
        : <RequestCard request={item.request} direction={item.direction} width={grid.itemWidth} onAction={action => respond(item.request, action)} />}
      ItemSeparatorComponent={() => <View style={{ height: grid.gap }} />}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      contentContainerStyle={[s.content, { width: grid.contentWidth, paddingHorizontal: grid.gutter }]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={palette.teal} />}
    />
  </SafeAreaView>;
}

/** Received request (Accept / Decline) or sent request (Pending… / Cancel Request). */
function RequestCard({ request, direction, onAction, width }: { request: ConnectionRequest; direction: 'received' | 'sent'; onAction: (action: 'accept' | 'decline' | 'cancel') => Promise<void>; width: number }) {
  const [busy, setBusy] = useState<null | 'accept' | 'decline' | 'cancel'>(null);
  const person = request.person;
  const run = async (action: 'accept' | 'decline' | 'cancel') => { setBusy(action); try { await onAction(action); } finally { setBusy(null); } };
  const open = () => { if (person) openUrl(profileUrl(person)); };
  return <View style={[s.request, { width }]}>
    <Pressable onPress={open} accessibilityRole="link" style={({ pressed }) => [s.requestPerson, pressed && { opacity: 0.8 }]}>
      <View style={s.requestAvatar}><Avatar uri={person?.avatar_url} name={memberName(person)} size={56} /></View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={s.requestName} numberOfLines={1}>{person?.full_name || person?.nickname}</Text>
        <Text style={ui.caption} numberOfLines={1}>@{person?.nickname}</Text>
        {direction === 'received' && person?.bio ? <Text style={s.requestBio} numberOfLines={2}>{stripHtml(person.bio)}</Text> : null}
        {direction === 'sent' ? <View style={s.pendingPill}><Ionicons name="time-outline" size={12} color={feedColors.secondaryDark} /><Text style={s.pendingText}>Pending...</Text></View> : null}
      </View>
    </Pressable>
    <View style={s.requestActions}>
      {direction === 'received' ? <>
        <Pressable onPress={() => void run('accept')} disabled={!!busy} accessibilityRole="button" style={({ pressed }) => [s.reqButton, s.reqPrimary, pressed && ui.pressed, !!busy && { opacity: 0.6 }]}>
          {busy === 'accept' ? <ActivityIndicator size="small" color="white" /> : <Ionicons name="checkmark" size={17} color="white" />}<Text style={[s.reqText, { color: 'white' }]}>Accept</Text>
        </Pressable>
        <Pressable onPress={() => void run('decline')} disabled={!!busy} accessibilityRole="button" style={({ pressed }) => [s.reqButton, s.reqOutline, pressed && ui.pressed, !!busy && { opacity: 0.6 }]}>
          {busy === 'decline' ? <ActivityIndicator size="small" color={palette.ink} /> : <Ionicons name="close" size={17} color={palette.ink} />}<Text style={s.reqText}>Decline</Text>
        </Pressable>
      </> : <Pressable onPress={() => void run('cancel')} disabled={!!busy} accessibilityRole="button" style={({ pressed }) => [s.reqButton, s.reqOutline, pressed && ui.pressed, !!busy && { opacity: 0.6 }]}>
        {busy === 'cancel' ? <ActivityIndicator size="small" color={feedColors.danger} /> : null}<Text style={[s.reqText, { color: feedColors.danger }]}>Cancel Request</Text>
      </Pressable>}
    </View>
  </View>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tone.canvas, alignItems: 'center' },
  content: { alignSelf: 'center', paddingTop: 12, paddingBottom: 40, flexGrow: 1 },
  invite: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 46, paddingHorizontal: 20, borderRadius: 14, backgroundColor: palette.ink },
  inviteText: { fontFamily: fonts.bold, fontSize: 14, color: palette.gold },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 18, backgroundColor: '#FFF4DC', borderWidth: 1, borderColor: '#FBE3AE' },
  bannerIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.gold },
  bannerText: { flex: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: palette.ink },
  bannerLink: { fontFamily: fonts.bold, color: palette.teal },
  filterTop: { gap: 10 },
  proximity: { flexDirection: 'row', gap: 8 },
  proximityButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, borderRadius: 16, borderWidth: 1, borderColor: '#9ED8D2', backgroundColor: tone.tealSoft },
  proximityText: { fontFamily: fonts.bold, fontSize: 14, color: palette.teal },
  clear: { width: 52, minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FDECEC' },
  resultsText: { fontFamily: fonts.bold, fontSize: 15, color: palette.ink, paddingHorizontal: 4 },
  emptyText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: palette.muted, textAlign: 'center' },
  findButton: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 18, borderRadius: 14, backgroundColor: palette.teal, marginTop: 4 },
  findText: { fontFamily: fonts.bold, fontSize: 14, color: 'white' },
  request: { flexGrow: 1, padding: 16, gap: 14, borderRadius: 22, backgroundColor: 'white', borderWidth: StyleSheet.hairlineWidth, borderColor: tone.line, ...tone.shadow },
  requestPerson: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  requestAvatar: { borderRadius: 32, padding: 2, backgroundColor: tone.tealSoft },
  requestName: { fontFamily: fonts.bold, fontSize: 16, color: palette.ink },
  requestBio: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: '#3E5558', marginTop: 4 },
  pendingPill: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: 6, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: '#FFF4DC' },
  pendingText: { fontFamily: fonts.bold, fontSize: 11, color: feedColors.secondaryDark },
  requestActions: { flexDirection: 'row', gap: 8, marginTop: 'auto' },
  reqButton: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, borderRadius: 14, paddingHorizontal: 12 },
  reqPrimary: { backgroundColor: palette.teal },
  reqOutline: { backgroundColor: 'white', borderWidth: 1, borderColor: '#CFE0E0' },
  reqText: { fontFamily: fonts.bold, fontSize: 14, color: palette.ink },
});

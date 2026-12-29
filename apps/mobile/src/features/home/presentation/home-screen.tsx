import { useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useIsFocused, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ScreenShell } from '@/design-system/screen-shell';
import { fonts, palette } from '@/design-system/theme';
import { DetailSheet, type DetailItem } from '@/features/explore/presentation/detail-sheets';
import { StoryCard, placeOf } from '@/features/explore/presentation/discover-ui';
import { fetchNewestEvents, fetchOpportunities, fetchShops, fetchStories } from '@/features/explore/data/discover-repository';
import { eventWhen } from '@/features/explore/domain/discover';
import { Avatar, ToastProvider, errorMessage, ui, useToast } from '@/features/feed/presentation/feed-ui';
import { useAuth } from '@/features/identity/presentation/auth-provider';
import { useMemberName } from '@/features/identity/presentation/use-member-name';
import { connectionRequest, fetchPendingRequests } from '@/features/network/data/network-repository';
import { memberName, relativeTime, type ConnectionRequest } from '@/features/network/domain/members';
import { profileUrl } from '@/features/network/presentation/member-card';
import { ChipRow, SegmentedTabs } from '@/features/network/presentation/network-ui';
import { setPageFollow } from '@/features/organizations/data/pages-repository';
import { openOnWebsite } from '@/features/organizations/presentation/page-card';
import {
  OFFICIAL_GROUPS, fetchActiveConnections, fetchArticles, fetchDiscussions, fetchLatestPosts, fetchNewGroups, fetchNewMembers, fetchNewPages, fetchOfficialPosts,
  type PageFilter,
} from '../data/home-repository';
import { DiscussionRow, HomeCard, HomeRow, HomeRows, PostRow, SmallButton, h } from './home-ui';

type Section = 'community' | 'involved' | 'read';
const openProfile = (person: { id: string; nickname?: string | null }) => { void Linking.openURL(profileUrl(person)).catch(() => {}); };
const pageKind = (type: string) => (type === 'business' ? 'Business' : 'Nonprofit');

/** Home tab (web: Member Home, /dashboard). Each section loads when it is first opened. */
export function Screen() {
  return <ToastProvider><Home /></ToastProvider>;
}

function Home() {
  const router = useRouter();
  const client = useQueryClient();
  const { firstName } = useMemberName();
  const [section, setSection] = useState<Section>('community');
  const [open, setOpen] = useState<DetailItem | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => { setRefreshing(true); await client.invalidateQueries({ queryKey: ['home'] }); setRefreshing(false); };

  return <ScreenShell>
    <ScrollView contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={palette.teal} />}>
      <View style={s.hero}>
        <Text style={s.welcome} accessibilityRole="header">Welcome back{firstName ? <>, <Text style={{ color: palette.gold }}>{firstName}</Text></> : null}</Text>
        <Text style={s.heroText}>Ready to make a difference today? Connect, share, and see what’s happening in your community.</Text>
        <Pressable onPress={() => router.navigate('/feed')} accessibilityRole="button" style={({ pressed }) => [s.heroButton, pressed && ui.pressed]}><Text style={s.heroButtonText}>Open activity feed</Text></Pressable>
      </View>
      <Requests />
      <ConnectionsOnline />
      <SegmentedTabs<Section> stretch value={section} onChange={setSection} tabs={[
        { value: 'community', label: 'Latest', icon: 'newspaper-outline' },
        { value: 'involved', label: 'Explore', icon: 'compass-outline' },
        { value: 'read', label: 'Read', icon: 'book-outline' },
      ]} />
      {section === 'community' ? <Community /> : section === 'involved' ? <Explore onOpen={setOpen} /> : <Read onOpen={setOpen} />}
    </ScrollView>
    <DetailSheet item={open} onClose={() => setOpen(null)} />
  </ScreenShell>;
}

/** Members waiting for an answer. Hidden when there are none. */
function Requests() {
  const router = useRouter();
  const toast = useToast();
  const client = useQueryClient();
  const { session } = useAuth();
  const me = session?.user.id ?? '';
  const query = useQuery({ queryKey: ['home', 'requests', me], queryFn: () => fetchPendingRequests(me, 'received'), enabled: !!me });
  const [busy, setBusy] = useState<string | null>(null);
  const answer = async (request: ConnectionRequest, action: 'accept' | 'decline') => {
    if (!request.person) return;
    setBusy(request.id);
    try {
      await connectionRequest(request.person.id, action);
      client.setQueryData<ConnectionRequest[]>(['home', 'requests', me], list => list?.filter(r => r.id !== request.id));
      toast.show(action === 'accept' ? `You’re now connected with ${memberName(request.person)}` : 'Request declined');
      void client.invalidateQueries({ queryKey: ['network'] });
    } catch (e) {
      toast.show(errorMessage(e), 'error');
    } finally { setBusy(null); }
  };
  if (!query.data?.length) return null;
  return <HomeCard title="Members who want to connect" icon="person-add-outline" badge={query.data.length} more={{ label: 'See all requests', onPress: () => router.push('/connections?tab=requests') }}>
    {query.data.slice(0, 3).map((request, i) => {
      const name = memberName(request.person);
      return <View key={request.id} style={i ? h.line : undefined}>
        <HomeRow first avatar={{ uri: request.person?.avatar_url ?? null, name }} title={name} detail={relativeTime(request.created_at)} onPress={() => request.person && openProfile(request.person)} />
        <View style={s.answers}>
          <SmallButton label="Accept" accessibilityLabel={`Accept ${name}`} disabled={busy === request.id || !request.person} onPress={() => void answer(request, 'accept')} />
          <SmallButton quiet label="Decline" accessibilityLabel={`Decline ${name}`} disabled={busy === request.id || !request.person} onPress={() => void answer(request, 'decline')} />
        </View>
      </View>;
    })}
  </HomeCard>;
}

/** Kept current every 20 seconds while Home is on screen, as on the website. */
function ConnectionsOnline() {
  const router = useRouter();
  const focused = useIsFocused();
  const query = useQuery({ queryKey: ['home', 'online'], queryFn: () => fetchActiveConnections(), refetchInterval: focused ? 20_000 : false });
  const people = query.data?.people ?? [];
  return <HomeCard title="Connections online" icon="radio-outline" badge={query.data?.online} more={{ label: 'See all connections', onPress: () => router.push('/connections') }}>
    <HomeRows query={{ ...query, error: query.data ? null : query.error }} empty={people.length === 0 && 'None of your connections are active right now.'} action={{ label: 'Find people', onPress: () => router.push('/members') }}>
      <View style={s.people}>
        {people.map(person => {
          const name = memberName(person);
          return <Pressable key={person.id} onPress={() => openProfile(person)} accessibilityRole="link" accessibilityLabel={`${name}, ${person.status === 'online' ? 'Online' : 'Idle'}`} style={({ pressed }) => [s.person, pressed && ui.pressed]}>
            <View><Avatar uri={person.avatar_url} name={name} size={48} /><View style={[s.dot, { backgroundColor: person.status === 'online' ? '#25855E' : '#FBBF24' }]} /></View>
            <Text style={s.personName} numberOfLines={1}>{name.split(/\s+/)[0]}</Text>
          </Pressable>;
        })}
      </View>
    </HomeRows>
  </HomeCard>;
}

function Community() {
  const router = useRouter();
  const [tab, setTab] = useState<'all' | 'community'>('all');
  const latest = useQuery({ queryKey: ['home', 'latest', tab], queryFn: () => fetchLatestPosts(tab, 6) });
  const groups = useQuery({ queryKey: ['home', 'latest', 'groups'], queryFn: () => fetchLatestPosts('groups', 3) });
  const discussions = useQuery({ queryKey: ['home', 'discussions'], queryFn: () => fetchDiscussions(3) });
  const exploreGroups = { label: 'Explore groups', onPress: () => router.push('/browse/groups') };
  return <>
    <HomeCard title="Latest posts" icon="newspaper-outline" more={{ label: 'View all latest posts', onPress: () => router.push(`/latest/${tab}`) }}
      filters={<ChipRow<'all' | 'community'> variant="soft" wrap value={tab} onChange={setTab} options={[{ value: 'all', label: 'Connections & Following' }, { value: 'community', label: 'Community' }]} />}>
      <HomeRows query={latest} empty={latest.data?.items.length === 0 && (tab === 'all' ? 'No new posts from your connections or the people and Pages you follow yet.' : 'No new community posts yet.')} action={tab === 'all' ? { label: 'Find people', onPress: () => router.push('/members') } : undefined}>
        {latest.data?.items.map((post, i) => <PostRow key={post.id} post={post} first={i === 0} />)}
      </HomeRows>
    </HomeCard>
    <HomeCard title="Latest group posts" icon="people-circle-outline" more={{ label: 'View all group posts', onPress: () => router.push('/latest/groups') }}>
      <HomeRows query={groups} empty={groups.data?.items.length === 0 && 'No new posts from your groups yet.'} action={exploreGroups}>
        {groups.data?.items.map((post, i) => <PostRow key={post.id} post={post} first={i === 0} group />)}
      </HomeRows>
    </HomeCard>
    <HomeCard title="Latest discussions" icon="chatbubbles-outline" more={{ label: 'View all discussions', onPress: () => router.push('/latest/discussions') }}>
      <HomeRows query={discussions} empty={discussions.data?.items.length === 0 && 'No discussions in your groups yet.'} action={exploreGroups}>
        {discussions.data?.items.map((item, i) => <DiscussionRow key={item.id} item={item} first={i === 0} />)}
      </HomeRows>
    </HomeCard>
    {OFFICIAL_GROUPS.map(group => <OfficialGroup key={group.id} {...group} />)}
  </>;
}

function OfficialGroup({ id, title }: { id: string; title: string }) {
  const query = useQuery({ queryKey: ['home', 'official', id], queryFn: () => fetchOfficialPosts(id) });
  const open = () => openOnWebsite(`/dashboard/groups/${id}`);
  const empty = query.data === null ? 'You’re not in this group yet, so its posts aren’t shown here.' : query.data?.length === 0 && 'No posts you can see in this group yet.';
  return <HomeCard title={title} icon={id === OFFICIAL_GROUPS[0].id ? 'help-buoy-outline' : 'sparkles-outline'} more={{ label: 'Open group', onPress: open, external: true }}>
    <HomeRows query={query} empty={empty}>{query.data?.map((post, i) => <PostRow key={post.id} post={post} first={i === 0} />)}</HomeRows>
  </HomeCard>;
}

function Explore({ onOpen }: { onOpen: (item: DetailItem) => void }) {
  const router = useRouter();
  const events = useQuery({ queryKey: ['home', 'events'], queryFn: () => fetchNewestEvents(3) });
  const volunteer = useQuery({ queryKey: ['discover', 'volunteer', 'hub'], queryFn: () => fetchOpportunities({ type: 'all', sort: 'newest' }) });
  const shops = useQuery({ queryKey: ['discover', 'shops'], queryFn: fetchShops });
  const groups = useQuery({ queryKey: ['home', 'new-groups'], queryFn: () => fetchNewGroups() });
  // Listings made for volunteering; event ones already show under Latest events.
  const opportunities = (volunteer.data?.opportunities ?? []).filter(o => o.source !== 'event').slice(0, 3);
  return <>
    <HomeCard title="Latest events" icon="calendar-outline" more={{ label: 'Browse events', onPress: () => router.push('/browse/events') }}>
      <HomeRows query={events} empty={events.data?.length === 0 && 'No upcoming events right now.'}>
        {events.data?.map((event, i) => <HomeRow key={event.id} first={i === 0} avatar={event.featured_image_url ? { uri: event.featured_image_url, name: event.title } : undefined} icon="calendar-outline" title={event.title} detail={`${eventWhen({ ...event, end_date: null })} · ${event.page?.name ?? placeOf(event)}`} onPress={() => onOpen({ type: 'event', event })} />)}
      </HomeRows>
    </HomeCard>
    <HomeCard title="Volunteer opportunities" icon="hand-left-outline" more={{ label: 'Browse opportunities', onPress: () => router.push('/browse/volunteer') }}>
      <HomeRows query={volunteer} empty={opportunities.length === 0 && 'No open volunteer opportunities right now.'}>
        {opportunities.map((opportunity, i) => <HomeRow key={opportunity.id} first={i === 0} icon="hand-left-outline" title={opportunity.title} detail={[opportunity.page?.name, opportunity.location_type === 'virtual' ? 'Virtual' : opportunity.page?.city].filter(Boolean).join(' · ')} onPress={() => onOpen({ type: 'opportunity', opportunity })} />)}
      </HomeRows>
    </HomeCard>
    <NewPages />
    <NewMembers />
    <HomeCard title="New groups" icon="people-circle-outline" more={{ label: 'Explore groups', onPress: () => router.push('/browse/groups') }}>
      <HomeRows query={groups} empty={groups.data?.length === 0 && 'No new groups to show right now.'}>
        {groups.data?.map((group, i) => <HomeRow key={group.id} first={i === 0} avatar={{ uri: group.icon_url, name: group.name }} title={group.name} detail={group.detail} onPress={() => openOnWebsite(`/dashboard/groups/${group.id}`)} />)}
      </HomeRows>
    </HomeCard>
    <HomeCard title="Latest shops" icon="bag-handle-outline" more={{ label: 'Browse community shops', onPress: () => router.push('/browse/shops') }}>
      <HomeRows query={shops} empty={shops.data?.length === 0 && 'No community shops yet.'}>
        {shops.data?.slice(0, 3).map((shop, i) => <HomeRow key={shop.id} first={i === 0} avatar={{ uri: shop.logo_url, name: shop.name }} title={shop.name} detail={pageKind(shop.page_type)} onPress={() => openOnWebsite(`/pages/${shop.slug}?tab=merch`)} />)}
      </HomeRows>
    </HomeCard>
  </>;
}

function NewPages() {
  const router = useRouter();
  const toast = useToast();
  const client = useQueryClient();
  const [filter, setFilter] = useState<PageFilter>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const query = useQuery({ queryKey: ['home', 'new-pages', filter], queryFn: () => fetchNewPages(filter) });
  const follow = async (id: string, next: boolean) => {
    setBusy(id);
    try {
      await setPageFollow(id, next);
      await Promise.all([client.invalidateQueries({ queryKey: ['home', 'new-pages'] }), client.invalidateQueries({ queryKey: ['pages', 'followed-ids'] }), client.invalidateQueries({ queryKey: ['network', 'following'] })]);
    } catch (e) {
      toast.show(errorMessage(e, next ? 'Failed to follow' : 'Failed to unfollow'), 'error');
    } finally { setBusy(null); }
  };
  return <HomeCard title="New community pages" icon="storefront-outline" more={{ label: 'Explore pages', onPress: () => router.push(`/directory?type=${filter === 'business' ? 'business' : 'non_profit'}`) }}
    filters={<ChipRow<PageFilter> variant="soft" wrap value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'non_profit', label: 'Nonprofits' }, { value: 'business', label: 'Businesses' }]} />}>
    <HomeRows query={query} empty={query.data?.length === 0 && 'No new Pages to show right now.'}>
      {query.data?.map((page, i) => <HomeRow key={page.id} first={i === 0} avatar={{ uri: page.logo_url, name: page.name }} title={page.name} detail={[pageKind(page.page_type), page.city].filter(Boolean).join(' · ')} onPress={() => openOnWebsite(`/pages/${page.slug}`)}
        right={<SmallButton label={page.following ? 'Following' : 'Follow'} quiet={page.following} disabled={busy === page.id} accessibilityLabel={`${page.following ? 'Unfollow' : 'Follow'} ${page.name}`} onPress={() => void follow(page.id, !page.following)} />} />)}
    </HomeRows>
  </HomeCard>;
}

function NewMembers() {
  const router = useRouter();
  const toast = useToast();
  const query = useQuery({ queryKey: ['home', 'new-members'], queryFn: () => fetchNewMembers() });
  const [sent, setSent] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const toggle = async (id: string, requested: boolean) => {
    setBusy(id);
    try {
      await connectionRequest(id, requested ? 'cancel' : 'send');
      setSent(prev => ({ ...prev, [id]: !requested }));
      toast.show(requested ? 'Request withdrawn' : 'Connection request sent!');
    } catch (e) {
      toast.show(errorMessage(e), 'error');
    } finally { setBusy(null); }
  };
  return <HomeCard title="New members" icon="person-outline" more={{ label: 'Find people', onPress: () => router.push('/members') }}>
    <HomeRows query={query} empty={query.data?.length === 0 && 'No new members to show right now.'}>
      {query.data?.map((member, i) => {
        const requested = sent[member.id] ?? member.connectionStatus === 'pending_sent';
        const name = memberName(member);
        return <HomeRow key={member.id} first={i === 0} avatar={{ uri: member.avatar_url, name }} title={name} detail={member.created_at ? `Joined ${relativeTime(member.created_at)}` : null} onPress={() => openProfile(member)}
          right={<SmallButton label={requested ? 'Requested' : 'Connect'} quiet={requested} disabled={busy === member.id} accessibilityLabel={requested ? `Withdraw request to ${name}` : `Connect with ${name}`} onPress={() => void toggle(member.id, requested)} />} />;
      })}
    </HomeRows>
  </HomeCard>;
}

function Read({ onOpen }: { onOpen: (item: DetailItem) => void }) {
  const router = useRouter();
  const stories = useQuery({ queryKey: ['home', 'stories'], queryFn: () => fetchStories(3) });
  const articles = useQuery({ queryKey: ['home', 'articles'], queryFn: () => fetchArticles() });
  return <>
    <HomeCard title="Real stories. Real impact." icon="book-outline" more={{ label: 'View all stories', onPress: () => router.push('/browse/stories') }}>
      <HomeRows query={stories} empty={stories.data?.length === 0 && 'No published stories yet.'}>
        <View style={{ gap: 14 }}>
          {stories.data?.map(story => <StoryCard key={story.id} story={story} width="100%" onPress={() => onOpen({ type: 'story', story })} />)}
        </View>
      </HomeRows>
    </HomeCard>
    <HomeCard title="Community Matters" icon="megaphone-outline" more={{ label: 'View all articles', external: true, onPress: () => openOnWebsite('/community-matters') }}>
      <HomeRows query={articles} empty={articles.data?.length === 0 && 'No Community Matters articles yet.'}>
        {articles.data?.map((article, i) => <HomeRow key={article.id} first={i === 0} avatar={article.image ? { uri: article.image, name: article.title } : undefined} icon="newspaper-outline" title={article.title} detail={[article.author, relativeTime(article.published_at)].filter(Boolean).join(' · ')} onPress={() => openOnWebsite(`/community-matters/${article.slug}`)} />)}
      </HomeRows>
    </HomeCard>
  </>;
}

const s = StyleSheet.create({
  content: { padding: 16, paddingBottom: 36, gap: 16 },
  hero: { padding: 20, gap: 8, borderRadius: 24, backgroundColor: palette.ink },
  welcome: { fontFamily: fonts.bold, fontSize: 26, lineHeight: 35, color: 'white' },
  heroText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: '#CFE3E3' },
  heroButton: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 12, backgroundColor: palette.gold, marginTop: 6 },
  heroButtonText: { fontFamily: fonts.bold, fontSize: 14, color: palette.ink },
  answers: { flexDirection: 'row', gap: 8, paddingLeft: 54, paddingBottom: 10 },
  people: { flexDirection: 'row', gap: 4 },
  person: { width: '20%', flexShrink: 1, alignItems: 'center', gap: 5 },
  personName: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: palette.ink, maxWidth: '100%' },
  dot: { position: 'absolute', right: 0, bottom: 0, width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: 'white' },
});

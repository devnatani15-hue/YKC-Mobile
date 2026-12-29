import { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { profileUrl } from '@/features/network/presentation/member-card';
import { SegmentedTabs } from '@/features/network/presentation/network-ui';
import { CardButton } from '@/features/organizations/presentation/page-card';
import { fetchLeaderboard, type Leader, type LeaderCategory, type Period } from '../data/impact-repository';
import { Heading, ImpactPage, LeaderRow, Loadable, Podium, i } from './impact-ui';

const CATEGORIES: { key: LeaderCategory; title: string }[] = [
  { key: 'kindness_impact', title: 'Kindness Impact' },
  { key: 'community_builder', title: 'Community Builder' },
  { key: 'inspiration', title: 'Inspirational Leadership' },
];
export const openMember = (leader: Leader) => { void Linking.openURL(profileUrl(leader)).catch(() => {}); };

/** web: Community Impact (/dashboard/leaderboard). */
export function CommunityImpactScreen() {
  const [period, setPeriod] = useState<Period>('overall');
  const [open, setOpen] = useState<LeaderCategory | null>(null);
  const query = useQuery({ queryKey: ['impact', 'leaderboard', period], queryFn: () => fetchLeaderboard(period), placeholderData: keepPreviousData });
  const top = query.data?.top ?? [];
  return <ImpactPage title="Community Impact" subtitle="Members leading the way in kindness." onRefresh={query.refetch}>
    <SegmentedTabs stretch value={period} onChange={setPeriod} tabs={[
      { value: 'overall', label: 'All time', icon: 'trophy-outline' }, { value: 'month', label: 'Month', icon: 'calendar-outline' }, { value: 'week', label: 'Week', icon: 'time-outline' },
    ]} />
    <Loadable query={query} empty={!!query.data && top.length === 0 && 'No points earned in this period yet.'}>
      <View style={[i.card, { paddingBottom: 0 }]}><Podium leaders={top} onPress={openMember} /></View>
      {top.length > 3 ? <View style={i.list}>{top.slice(3, 10).map((leader, n) => <LeaderRow key={leader.id} first={n === 0} leader={leader} rank={n + 4} onPress={() => openMember(leader)} />)}</View> : null}
      {CATEGORIES.map(({ key, title }) => {
        const list = query.data?.categories[key] ?? [];
        return <View key={key} style={{ gap: 10 }}>
          <Heading>{title}</Heading>
          {list.length ? <View style={i.list}>{list.slice(0, open === key ? 15 : 5).map((leader, n) => <LeaderRow key={leader.id} first={n === 0} leader={leader} rank={n + 1} onPress={() => openMember(leader)} />)}</View>
            : <Text style={i.text}>No points in this category yet.</Text>}
          {list.length > 5 ? <CardButton label={open === key ? 'Show fewer' : 'Show more'} variant="ghost" onPress={() => setOpen(open === key ? null : key)} /> : null}
        </View>;
      })}
    </Loadable>
  </ImpactPage>;
}

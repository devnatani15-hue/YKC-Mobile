import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { fonts, palette } from '@/design-system/theme';
import { ui } from '@/features/feed/presentation/feed-ui';
import { SelectField } from '@/features/network/presentation/network-ui';
import { openOnWebsite } from '@/features/organizations/presentation/page-card';
import { fetchMonthlyImpact, fetchSponsors, type SponsorPackage } from '../data/impact-repository';
import { openMember } from './community-impact-screen';
import { Heading, ImpactPage, LeaderRow, LinkRow, Loadable, Podium, i } from './impact-ui';

const PRIZES: { place: string; amount: number; tier: SponsorPackage; background: string }[] = [
  { place: '1st', amount: 500, tier: 'gold', background: '#FFF8E7' },
  { place: '2nd', amount: 250, tier: 'silver', background: '#F0F4F8' },
  { place: '3rd', amount: 150, tier: 'bronze', background: '#FFF0E8' },
];

/** web: Monthly Community Impact Recognition (/dashboard/monthly-impact). */
export function MonthlyImpactScreen() {
  const router = useRouter();
  const [picked, setPicked] = useState<string | null>(null);
  const query = useQuery({ queryKey: ['impact', 'monthly', picked], queryFn: () => fetchMonthlyImpact(picked), placeholderData: keepPreviousData });
  const month = query.data?.month;
  const sponsors = useQuery({ queryKey: ['impact', 'sponsors', month?.monthKey], queryFn: () => fetchSponsors(month!.monthKey), enabled: !!month });
  const leaders = query.data?.leaders ?? [];
  const months = query.data?.months ?? [];

  return <ImpactPage title="Monthly Impact" subtitle="Three members are recognized every month." onRefresh={query.refetch}>
    <Loadable query={query} empty={!!query.data && !month && 'Monthly recognition hasn’t started yet.'}>
      {month ? <>
        {months.length > 1 ? <View style={s.month}><SelectField label="Month" icon="calendar-outline" value={month.monthKey} onChange={setPicked} options={[...months].reverse().map(m => ({ value: m.monthKey, label: m.label }))} /></View> : <Heading>{month.label}</Heading>}
        {month.daysRemaining > 0 ? <Text style={i.text}>{month.daysRemaining} {month.daysRemaining === 1 ? 'day' : 'days'} left in {month.monthName}. The order can still change.</Text> : null}
        {leaders.length ? <>
          <View style={[i.card, { paddingBottom: 0 }]}><Podium leaders={leaders} onPress={openMember} /></View>
          {leaders.length > 3 ? <View style={i.list}>{leaders.slice(3).map((leader, n) => <LeaderRow key={leader.id} first={n === 0} leader={leader} rank={n + 4} onPress={() => openMember(leader)} />)}</View> : null}
        </> : <View style={i.card}><Text style={i.text}>No points earned in {month.monthName} yet.</Text></View>}

        <Heading>Prizes</Heading>
        {PRIZES.map(prize => {
          const sponsor = sponsors.data?.[prize.tier];
          return <View key={prize.tier} style={[i.card, { backgroundColor: prize.background }]}>
            <View style={i.spread}>
              <Text style={i.title}>{prize.place} recognition</Text>
              <Text style={s.amount}>${prize.amount}</Text>
            </View>
            <Text style={i.text}>${prize.amount} for the member, plus ${prize.amount} for a non-profit.</Text>
            <Pressable disabled={!sponsor} onPress={() => sponsor && openOnWebsite(`/pages/${sponsor.slug}`)} accessibilityRole={sponsor ? 'link' : undefined} style={({ pressed }) => pressed && ui.pressed}>
              <Text style={i.small}>Sponsored by <Text style={sponsor ? ui.link : undefined}>{sponsor?.name ?? 'Your Kindness Corner'}</Text></Text>
            </Pressable>
          </View>;
        })}
        <View style={i.card}>
          <Text style={i.title}>How it works</Text>
          <Text style={i.text}>Members are ranked by the Kindness Points they earn in the month. From December 2026, a member who places in the top 3 can’t be recognized again for the next three full months.</Text>
        </View>
        <Heading>Build your impact</Heading>
        <View style={i.list}>
          <LinkRow first icon="create-outline" title="Share something kind" onPress={() => router.push('/compose')} />
          <LinkRow icon="hand-left-outline" title="Volunteer" onPress={() => router.push('/browse/volunteer')} />
          <LinkRow icon="calendar-outline" title="Go to an event" onPress={() => router.push('/browse/events')} />
          <LinkRow icon="people-outline" title="Meet members" onPress={() => router.push('/members')} />
        </View>
      </> : null}
    </Loadable>
  </ImpactPage>;
}

const s = StyleSheet.create({ month: { padding: 4, borderRadius: 18, backgroundColor: 'white' }, amount: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 26, color: palette.ink } });

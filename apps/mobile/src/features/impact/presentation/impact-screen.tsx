import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ScreenShell } from '@/design-system/screen-shell';
import { fonts, palette } from '@/design-system/theme';
import { errorMessage, ui } from '@/features/feed/presentation/feed-ui';
import { useMemberName } from '@/features/identity/presentation/use-member-name';
import { tone } from '@/features/network/presentation/network-ui';
import { openOnWebsite } from '@/features/organizations/presentation/page-card';
import { PrimaryButton } from '@/features/settings/presentation/settings-ui';
import { fetchHourGroups, fetchHoursToReview, fetchPassport, fetchScores } from '../data/impact-repository';
import { LinkRow, i, points } from './impact-ui';

/** My Impact tab (web: the My Impact menu): the member's own numbers and the way into each section. */
export function Screen() {
  const router = useRouter();
  const client = useQueryClient();
  const { displayName } = useMemberName();
  const scores = useQuery({ queryKey: ['impact', 'summary'], queryFn: fetchScores });
  const passport = useQuery({ queryKey: ['impact', 'passport'], queryFn: fetchPassport });
  const hours = useQuery({ queryKey: ['impact', 'hours'], queryFn: fetchHourGroups });
  const review = useQuery({ queryKey: ['impact', 'review'], queryFn: fetchHoursToReview });
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => { setRefreshing(true); await client.invalidateQueries({ queryKey: ['impact'] }); setRefreshing(false); };

  const needsChanges = (hours.data ?? []).flatMap(g => g.entries).filter(e => e.status === 'needs_changes').length;
  const error = scores.error ?? passport.error;
  const kci = scores.data?.kci;
  const bars = kci ? [
    { label: 'Kindness Impact', value: Number(kci.kindness_impact) || 0 },
    { label: 'Community Builder', value: Number(kci.community_builder) || 0 },
    { label: 'Inspirational Leadership', value: Number(kci.inspirational_leadership) || 0 },
  ] : [];
  const most = Math.max(1, ...bars.map(b => b.value));

  return <ScreenShell>
    <ScrollView contentContainerStyle={s.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={palette.teal} />}>
      <View>
        <Text style={s.title} accessibilityRole="header">My Impact</Text>
        <Text style={i.text} numberOfLines={1}>{displayName}</Text>
      </View>

      <View style={s.hero}>
        <Text style={s.heroLabel}>Kindness Points</Text>
        <Text style={s.heroValue} adjustsFontSizeToFit numberOfLines={1}>{scores.data ? points(scores.data.points) : '–'}</Text>
        <View style={s.heroStats}>
          <HeroStat value={passport.data ? String(Math.round(passport.data.verifiedHours * 10) / 10) : '–'} label="Verified hours" />
          <HeroStat value={passport.data ? String(passport.data.causes.length) : '–'} label="Causes" />
          <HeroStat value={kci ? points(kci.total_score) : '–'} label="KCI score" />
        </View>
      </View>
      {error ? <View style={i.card}>
        <Text style={i.text}>{errorMessage(error)}</Text>
        <Pressable onPress={() => void refresh()} accessibilityRole="button" hitSlop={8}><Text style={ui.link}>Try again</Text></Pressable>
      </View> : null}

      <PrimaryButton full label="Log volunteer hours" icon="add" onPress={() => router.push('/log-hours')} />

      {kci ? <View style={i.card}>
        <View style={i.spread}>
          <Text style={i.title}>Your KCI score</Text>
          {kci.rank ? <Text style={i.points}>{kci.rank}</Text> : null}
        </View>
        {bars.map(bar => <View key={bar.label} style={{ gap: 5 }}>
          <View style={i.spread}><Text style={i.text}>{bar.label}</Text><Text style={i.title}>{points(bar.value)}</Text></View>
          <View style={s.track}><View style={[s.fill, { width: `${(bar.value / most) * 100}%` }]} /></View>
        </View>)}
      </View> : null}

      <View style={i.list}>
        <LinkRow first icon="time-outline" title="Volunteer Hub" text={needsChanges ? `${needsChanges} ${needsChanges === 1 ? 'entry needs' : 'entries need'} changes` : 'Hours, applications and saved opportunities'} badge={(review.data?.length ?? 0) + needsChanges} onPress={() => router.push('/volunteer-hub')} />
        <LinkRow icon="ribbon-outline" title="Verified Impact Passport" text="Your full volunteer record" onPress={() => router.push('/passport')} />
        <LinkRow icon="trophy-outline" title="Community Impact" text="See who is leading in kindness" onPress={() => router.push('/community-impact')} />
        <LinkRow icon="medal-outline" title="Monthly Impact" text="This month’s recognition and prizes" onPress={() => router.push('/monthly-impact')} />
      </View>
      <View style={i.list}>
        <LinkRow first external icon="star-outline" title="How Kindness Points work" onPress={() => openOnWebsite('/kindness-points')} />
        <LinkRow external icon="gift-outline" title="Holiday Kindness Challenge" onPress={() => openOnWebsite('/holiday-kindness')} />
      </View>
    </ScrollView>
  </ScreenShell>;
}

function HeroStat({ value, label }: { value: string; label: string }) {
  return <View style={{ flex: 1 }}>
    <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    <Text style={s.statLabel}>{label}</Text>
  </View>;
}

const s = StyleSheet.create({
  content: { padding: 16, paddingBottom: 36, gap: 18 },
  title: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 36, color: palette.ink },
  hero: { padding: 20, borderRadius: 24, backgroundColor: palette.ink },
  heroLabel: { fontFamily: fonts.regular, fontSize: 14, color: '#CFE3E3' },
  heroValue: { fontFamily: fonts.bold, fontSize: 46, lineHeight: 60, color: palette.gold },
  heroStats: { flexDirection: 'row', gap: 12, marginTop: 8, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#FFFFFF26' },
  statValue: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 27, color: 'white' },
  statLabel: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: '#CFE3E3' },
  track: { height: 8, borderRadius: 4, backgroundColor: tone.soft, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: palette.teal },
});

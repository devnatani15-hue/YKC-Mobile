import { StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { fonts, palette } from '@/design-system/theme';
import { Avatar } from '@/features/feed/presentation/feed-ui';
import { dayLabel } from '@/features/explore/domain/discover';
import { useMemberName } from '@/features/identity/presentation/use-member-name';
import { fetchCategories } from '@/features/organizations/data/pages-repository';
import { CardButton, openOnWebsite } from '@/features/organizations/presentation/page-card';
import { fetchPassport } from '../data/impact-repository';
import { Heading, ImpactPage, Loadable, StatusTag, hoursLabel, i } from './impact-ui';

/** web: Verified Impact Passport (components/profile/VolunteerExperienceTab). */
export function PassportScreen() {
  const { displayName, avatarUrl } = useMemberName();
  const query = useQuery({ queryKey: ['impact', 'passport'], queryFn: fetchPassport });
  const categories = useQuery({ queryKey: ['pages', 'categories'], queryFn: fetchCategories, staleTime: 10 * 60_000 });
  const p = query.data;
  const causes = (p?.causes ?? []).map(id => categories.data?.page.find(c => c.id === id)?.name).filter(Boolean) as string[];
  const empty = !!p && !p.verified.length && !p.manual.length && !p.care.length;

  return <ImpactPage title="Impact Passport" subtitle="Your volunteer record, confirmed by the organizations you helped." onRefresh={query.refetch}>
    <Loadable query={query}>
      {p ? <>
        <View style={s.cover}>
          <View style={i.row}>
            <Avatar uri={avatarUrl} name={displayName} size={52} />
            <Text style={s.name} numberOfLines={2}>{displayName}</Text>
          </View>
          <View>
            <Text style={s.total}>{hoursLabel(p.verifiedHours + p.manualHours + p.careHours)}</Text>
            <Text style={s.caption}>given to the community in total</Text>
          </View>
          <View style={s.split}>
            {[['Verified', p.verifiedHours], ['Self-reported', p.manualHours], ['Community help', p.careHours]].map(([label, value]) => <View key={label} style={{ flex: 1 }}>
              <Text style={s.value}>{Math.round(Number(value) * 10) / 10}</Text>
              <Text style={s.caption}>{label}</Text>
            </View>)}
          </View>
        </View>
        {causes.length ? <View style={i.card}><Text style={i.title}>Causes</Text><Text style={i.text}>{causes.join(', ')}</Text></View> : null}
        {empty ? <View style={i.card}><Text style={i.text}>Your record is empty for now. Log hours with an organization and they appear here once approved.</Text></View> : null}

        {p.verified.length ? <><Heading>Verified by organizations</Heading>
          {p.verified.map(item => <View key={item.id} style={i.card}>
            <View style={i.row}>
              <Avatar uri={item.page.logo_url} name={item.page.name} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={i.title}>{item.page.name}</Text>
                {item.role ? <Text style={i.small}>{item.role}</Text> : null}
              </View>
              <StatusTag status="approved" label="Verified" />
            </View>
            <Text style={i.text}>{hoursLabel(item.totalVerifiedHours)}{item.lastVerifiedAt ? ` · last confirmed ${dayLabel(item.lastVerifiedAt)}` : ''}</Text>
          </View>)}</> : null}
        {p.manual.length ? <><Heading>Added by you</Heading>
          {p.manual.map((org, n) => <View key={`${org.organizationName}-${n}`} style={i.card}>
            <View style={i.spread}><Text style={[i.title, { flex: 1 }]}>{org.organizationName}</Text><Text style={i.text}>{hoursLabel(org.totalHours || 0)}</Text></View>
            <Text style={i.small}>{[...new Set((org.roles ?? []).map(r => r.displayRole).filter(Boolean)), org.locationLabel].filter(Boolean).join(' · ')}</Text>
          </View>)}</> : null}
        {p.care.length ? <><Heading>Community help</Heading>
          {p.care.map(c => <View key={c.id} style={i.card}>
            <View style={i.spread}><Text style={[i.title, { flex: 1 }]}>{c.post_title}</Text><Text style={i.text}>{hoursLabel(Number(c.approved_hours))}</Text></View>
            {c.approved_at ? <Text style={i.small}>Approved {dayLabel(c.approved_at)}</Text> : null}
          </View>)}</> : null}
        <CardButton label="Download PDF or edit on the website" icon="open-outline" onPress={() => openOnWebsite('/dashboard/profile?tab=volunteer-experience')} />
      </> : null}
    </Loadable>
  </ImpactPage>;
}

const s = StyleSheet.create({
  cover: { gap: 16, padding: 20, borderRadius: 24, backgroundColor: palette.ink },
  name: { flex: 1, fontFamily: fonts.bold, fontSize: 19, lineHeight: 26, color: 'white' },
  total: { fontFamily: fonts.bold, fontSize: 32, lineHeight: 42, color: palette.gold },
  caption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: '#CFE3E3' },
  split: { flexDirection: 'row', gap: 12, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#FFFFFF26' },
  value: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 25, color: 'white' },
});

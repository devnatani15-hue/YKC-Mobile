import { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { fonts, palette } from '@/design-system/theme';
import { errorMessage } from '@/features/feed/presentation/feed-ui';
import { EmptyState, ScreenHeader, SkeletonGrid, tone, useGrid } from '@/features/network/presentation/network-ui';
import { pageCategoryName } from '../domain/pages';
import { fetchCategories, fetchMyPages, fetchPageAccess } from '../data/pages-repository';
import { CardButton, HeaderAction, PageCard, openOnWebsite } from './page-card';

/** My Pages (web: app/dashboard/pages/page.tsx): pages you own or help run. */
export function MyPagesScreen() {
  const router = useRouter();
  const grid = useGrid();
  const access = useQuery({ queryKey: ['pages', 'access'], queryFn: fetchPageAccess });
  const pages = useQuery({ queryKey: ['pages', 'mine'], queryFn: fetchMyPages });
  const categories = useQuery({ queryKey: ['pages', 'categories'], queryFn: fetchCategories, staleTime: 10 * 60_000 });
  const [refreshing, setRefreshing] = useState(false);

  const a = access.data;
  const canCreate = !!a && (a.isAdmin || a.canCreateBusiness || a.canCreateNonProfit);
  const canAccess = !!a && (canCreate || a.isTeamMember);
  const list = pages.data ?? [];
  const cats = categories.data ?? { page: [], business: [] };

  const subtitle = !a ? 'Manage your pages'
    : a.canCreateBusiness && a.canCreateNonProfit ? 'Manage your business and non-profit pages'
      : a.canCreateBusiness ? 'Manage your business pages' : 'Manage your non-profit pages';

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([access.refetch(), pages.refetch()]);
    setRefreshing(false);
  };

  const header = <View style={{ gap: 14, paddingBottom: 18 }}>
    <ScreenHeader title="My Pages" subtitle={subtitle} fallback="/explore" />
    {canAccess ? <View style={s.actions}>
      <HeaderAction label="Page invitations" icon="mail-outline" onPress={() => router.push('/page-invites')} />
      {list.length > 0 ? <HeaderAction label="Manage Sponsorships" icon="shield-checkmark-outline" onPress={() => openOnWebsite('/pages/manage')} /> : null}
      {list.length > 0 && canCreate ? <HeaderAction label={grid.wide ? 'Create New Page' : 'Create Page'} icon="add" primary onPress={() => router.push('/create-page')} /> : null}
    </View> : null}
  </View>;

  const loading = access.isPending || pages.isPending;
  const error = access.error ?? pages.error;
  const both = !!a && a.canCreateBusiness && a.canCreateNonProfit;
  const onlyBusiness = !!a && a.canCreateBusiness && !a.canCreateNonProfit;
  const onlyNonProfit = !!a && !a.canCreateBusiness && a.canCreateNonProfit;

  const empty = error
    ? <EmptyState icon="cloud-offline-outline" title="Couldn't load your pages">
      <Text style={s.emptyText}>{errorMessage(error)}</Text>
      <CardButton label="Try again" variant="solid" onPress={() => void refresh()} />
    </EmptyState>
    : !canAccess
      ? <EmptyState icon="lock-closed-outline" title="Pages aren't available for your account">
        <Text style={s.emptyText}>Only Non-Profit and Business Member roles can create pages. You can still follow pages in the directory.</Text>
        <CardButton label="Browse Directory" variant="solid" onPress={() => router.push('/directory')} />
      </EmptyState>
      : <View style={s.emptyCard}>
        <View style={s.emptyIcon}><Ionicons name={onlyNonProfit ? 'heart-outline' : 'business-outline'} size={40} color={palette.ink} /></View>
        <Text style={s.emptyTitle}>Create Your First {onlyBusiness ? 'Business ' : onlyNonProfit ? 'Non-Profit ' : ''}Page</Text>
        <Text style={s.emptyText}>
          {both ? 'Build a dedicated profile for your business or non-profit organization. Connect with the community, share updates, and grow your following.'
            : onlyBusiness ? 'Build a dedicated profile for your business. Showcase your products, services, and build customer relationships.'
              : 'Build a dedicated profile for your non-profit organization. Share your mission, attract volunteers, and grow your impact.'}
        </Text>
        <View style={[s.benefits, grid.wide && both && { flexDirection: 'row' }]}>
          {a?.canCreateBusiness || a?.isAdmin ? <Benefit icon="business-outline" color={palette.teal} title="Business Pages" text="Showcase your products, services, and build customer relationships" /> : null}
          {a?.canCreateNonProfit || a?.isAdmin ? <Benefit icon="heart-outline" color="#9A6400" title="Non-Profit Pages" text="Share your mission, attract volunteers, and grow your impact" /> : null}
        </View>
        {canCreate ? <CardButton label="Create a Page" icon="add" variant="solid" onPress={() => router.push('/create-page')} /> : null}
        <Text style={s.emptyText}>
          Or <Text style={s.link} onPress={() => router.push('/directory')} accessibilityRole="link">browse existing pages</Text> in our directory
        </Text>
      </View>;

  return <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
    <FlatList
      key={grid.columns}
      data={loading || error || !canAccess ? [] : list}
      numColumns={grid.columns}
      keyExtractor={item => item.id}
      columnWrapperStyle={grid.columns > 1 ? { gap: grid.gap } : undefined}
      ItemSeparatorComponent={() => <View style={{ height: grid.gap }} />}
      renderItem={({ item }) => <PageCard page={item} width={grid.itemWidth} category={pageCategoryName(item, cats)}>
        <View style={s.cardActions}>
          <CardButton label="View Page" flex onPress={() => openOnWebsite(`/pages/${item.slug}`)} />
          <CardButton icon="settings-outline" variant="ghost" accessibilityLabel={`Manage ${item.name}`} onPress={() => openOnWebsite(`/pages/${item.slug}?tab=manage`)} />
        </View>
      </PageCard>}
      ListHeaderComponent={header}
      ListEmptyComponent={loading ? <SkeletonGrid count={3} /> : empty}
      contentContainerStyle={[s.content, { width: grid.contentWidth, paddingHorizontal: grid.gutter }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={palette.teal} />}
    />
  </SafeAreaView>;
}

function Benefit({ icon, color, title, text }: { icon: keyof typeof Ionicons.glyphMap; color: string; title: string; text: string }) {
  return <View style={s.benefit}>
    <Ionicons name={icon} size={22} color={color} />
    <View style={{ flex: 1 }}>
      <Text style={s.benefitTitle}>{title}</Text>
      <Text style={s.benefitText}>{text}</Text>
    </View>
  </View>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tone.canvas, alignItems: 'center' },
  content: { alignSelf: 'center', paddingTop: 12, paddingBottom: 40, flexGrow: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cardActions: { flexDirection: 'row', gap: 8, marginTop: 2 },
  emptyCard: { alignItems: 'center', gap: 14, padding: 24, paddingVertical: 36, borderRadius: 22, backgroundColor: tone.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: tone.line, ...tone.shadow },
  emptyIcon: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.mint },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28, color: palette.ink, textAlign: 'center' },
  emptyText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: palette.muted, textAlign: 'center', maxWidth: 460 },
  link: { fontFamily: fonts.bold, color: palette.teal },
  benefits: { alignSelf: 'stretch', gap: 10 },
  benefit: { flex: 1, flexDirection: 'row', gap: 12, padding: 14, borderRadius: 14, backgroundColor: tone.canvas },
  benefitTitle: { fontFamily: fonts.bold, fontSize: 15, color: palette.ink, marginBottom: 2 },
  benefitText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: palette.muted },
});

import { useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fonts, palette } from '@/design-system/theme';
import { Avatar, ToastProvider, errorMessage, useToast } from '@/features/feed/presentation/feed-ui';
import { EmptyState, ScreenHeader, SkeletonGrid, tone, useGrid } from '@/features/network/presentation/network-ui';
import { fetchPageInvites, respondToPageInvite, type PageInvite } from '../data/pages-repository';
import { CardButton, openOnWebsite } from './page-card';

/** Page invitations (web: app/dashboard/pages/invites): pages that invited you to follow them. */
export function PageInvitesScreen() {
  return <ToastProvider><PageInvites /></ToastProvider>;
}

function PageInvites() {
  const router = useRouter();
  const toast = useToast();
  const grid = useGrid();
  const queryClient = useQueryClient();
  const invites = useQuery({ queryKey: ['pages', 'invites'], queryFn: fetchPageInvites });
  const [answered, setAnswered] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const list = (invites.data ?? []).filter(invite => !answered.has(invite.id));

  const respond = async (invite: PageInvite, action: 'accept' | 'decline') => {
    setBusy(invite.id);
    try {
      await respondToPageInvite(invite.id, action);
      setAnswered(prev => new Set(prev).add(invite.id));
      if (action === 'accept') {
        toast.show("You're now following this page!");
        void queryClient.invalidateQueries({ queryKey: ['network', 'following'] });
        void queryClient.invalidateQueries({ queryKey: ['pages', 'followed-ids'] });
      } else {
        toast.show('Invitation declined');
      }
    } catch (e) {
      toast.show(errorMessage(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    await invites.refetch();
    setAnswered(new Set());
    setRefreshing(false);
  };

  const subtitle = invites.isSuccess ? `You have ${list.length} pending page invitation${list.length !== 1 ? 's' : ''}` : undefined;

  return <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
    <FlatList
      data={invites.isPending ? [] : list}
      keyExtractor={item => item.id}
      ItemSeparatorComponent={() => <View style={{ height: 14 }} />}
      renderItem={({ item }) => {
        const page = item.page;
        const inviter = item.inviter?.full_name || item.inviter?.nickname || 'A member';
        return <View style={s.card}>
          {page?.logo_url
            ? <Image source={{ uri: page.logo_url }} style={s.logo} accessibilityIgnoresInvertColors />
            : <View style={[s.logo, s.logoFallback]}><Text style={s.logoText}>{(page?.name || 'P').charAt(0).toUpperCase()}</Text></View>}
          <View style={{ flex: 1, gap: 8 }}>
            <Pressable onPress={() => page?.slug && openOnWebsite(`/pages/${page.slug}`)} accessibilityRole="link">
              <Text style={s.name}>{page?.name || 'Page'}</Text>
            </Pressable>
            {item.message ? <Text style={s.message}>&ldquo;{item.message}&rdquo;</Text> : null}
            <View style={s.inviter}>
              <Avatar uri={item.inviter?.avatar_url} name={inviter} size={24} />
              <Text style={s.inviterText}>Invited by <Text style={{ fontFamily: fonts.bold, color: palette.ink }}>{inviter}</Text></Text>
            </View>
            {page?.slug ? <View style={s.buttons}>
              {busy === item.id ? <ActivityIndicator color={palette.teal} /> : <>
                <CardButton label="Accept" icon="checkmark" variant="solid" onPress={() => void respond(item, 'accept')} />
                <CardButton label="Decline" icon="close" variant="muted" onPress={() => void respond(item, 'decline')} />
              </>}
            </View> : null}
          </View>
        </View>;
      }}
      ListHeaderComponent={<View style={{ paddingBottom: 16 }}><ScreenHeader title="Page invitations" subtitle={subtitle} fallback="/my-pages" /></View>}
      ListEmptyComponent={invites.isPending ? <SkeletonGrid variant="row" /> : <EmptyState icon="mail-outline" title="No pending page invitations">
        <Text style={s.emptyText}>When someone invites you to follow their page, it will show up here.</Text>
        <CardButton label="Back to My Pages" variant="solid" onPress={() => (router.canGoBack() ? router.back() : router.replace('/my-pages'))} />
      </EmptyState>}
      contentContainerStyle={[s.content, { width: Math.min(grid.width, 760), paddingHorizontal: grid.gutter }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={palette.teal} />}
    />
  </SafeAreaView>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tone.canvas, alignItems: 'center' },
  content: { alignSelf: 'center', paddingTop: 12, paddingBottom: 40, flexGrow: 1 },
  card: { flexDirection: 'row', gap: 14, padding: 16, borderRadius: 20, backgroundColor: tone.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: tone.line, ...tone.shadow },
  logo: { width: 64, height: 64, borderRadius: 16, backgroundColor: palette.mint },
  logoFallback: { alignItems: 'center', justifyContent: 'center' },
  logoText: { fontFamily: fonts.bold, fontSize: 24, color: palette.teal },
  name: { fontFamily: fonts.bold, fontSize: 17, color: palette.ink },
  message: { fontFamily: fonts.regular, fontStyle: 'italic', fontSize: 14, lineHeight: 20, color: palette.muted },
  inviter: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  inviterText: { fontFamily: fonts.regular, fontSize: 13, color: palette.muted, flexShrink: 1 },
  buttons: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 },
  emptyText: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: palette.muted, textAlign: 'center', maxWidth: 420 },
});

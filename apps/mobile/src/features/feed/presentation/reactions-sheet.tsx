import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { fonts, palette } from '@/design-system/theme';
import { displayName, reactionFor } from '../domain/activity-feed';
import { fetchReactors } from '../data/activity-feed-repository';
import { siteUrl } from '../data/web-api';
import { Avatar, Sheet, ui } from './feed-ui';

/** Who reacted to a post, with a tab per reaction (web: ReactionsListModal). */
export function ReactionsSheet({ postId, onClose }: { postId: string; onClose: () => void }) {
  const [filter, setFilter] = useState<string | null>(null);
  const query = useQuery({ queryKey: ['post-reactors', postId], queryFn: () => fetchReactors(postId), staleTime: 0 });
  const reactors = useMemo(() => query.data ?? [], [query.data]);
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of reactors) map.set(r.reaction_type, (map.get(r.reaction_type) ?? 0) + 1);
    return [...map].sort((a, b) => b[1] - a[1]);
  }, [reactors]);
  const shown = filter ? reactors.filter(r => r.reaction_type === filter) : reactors;

  return <Sheet visible onClose={onClose} title="Reactions" scroll={false}>
    {query.isPending ? <ActivityIndicator color={palette.teal} style={s.state} />
      : query.isError ? <View style={s.state}><Text style={ui.caption}>Unable to load reactions.</Text><Pressable onPress={() => void query.refetch()} accessibilityRole="button"><Text style={ui.link}>Try again</Text></Pressable></View>
      : <>
        {counts.length > 1 ? <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.tabsScroll} contentContainerStyle={s.tabs}>
          <Tab label={`All ${reactors.length}`} selected={!filter} onPress={() => setFilter(null)} />
          {counts.map(([type, count]) => <Tab key={type} label={`${reactionFor(type)?.emoji ?? '👍'} ${count}`} a11y={`${reactionFor(type)?.label ?? type}, ${count}`} selected={filter === type} onPress={() => setFilter(type)} />)}
        </ScrollView> : null}
        <FlatList
          data={shown}
          keyExtractor={r => r.id}
          style={{ flexShrink: 1 }}
          ListEmptyComponent={<Text style={[ui.caption, { textAlign: 'center', padding: 20 }]}>No reactions yet.</Text>}
          renderItem={({ item }) => {
            const name = displayName(item.person);
            const reaction = reactionFor(item.reaction_type);
            return <Pressable onPress={() => void Linking.openURL(siteUrl(`/dashboard/profile/${encodeURIComponent(item.person?.nickname || item.user_id)}`)).catch(() => {})} accessibilityRole="link" accessibilityLabel={`${name}, ${reaction?.label ?? ''}`} style={({ pressed }) => [s.row, pressed && ui.pressed]}>
              <Avatar uri={item.person?.avatar_url} name={name} size={40} />
              <Text style={[ui.bold, s.name]} numberOfLines={1}>{name}</Text>
              <Text style={{ fontSize: 20 }}>{reaction?.emoji ?? '👍'}</Text>
            </Pressable>;
          }}
        />
      </>}
  </Sheet>;
}

function Tab({ label, selected, onPress, a11y }: { label: string; selected: boolean; onPress: () => void; a11y?: string }) {
  return <Pressable onPress={onPress} accessibilityRole="tab" accessibilityLabel={a11y} accessibilityState={{ selected }} style={[s.tab, selected && s.tabOn]}>
    <Text style={[s.tabText, selected && { color: 'white' }]}>{label}</Text>
  </Pressable>;
}

const s = StyleSheet.create({
  state: { alignItems: 'center', gap: 8, marginVertical: 28 },
  tabsScroll: { flexGrow: 0, flexShrink: 0 },
  tabs: { gap: 8, paddingBottom: 8 },
  tab: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 18, backgroundColor: palette.background },
  tabOn: { backgroundColor: palette.teal },
  tabText: { fontFamily: fonts.bold, fontSize: 13, color: palette.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  name: { flex: 1, fontSize: 15 },
});

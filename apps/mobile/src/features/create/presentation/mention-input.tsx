import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextStyle } from 'react-native';
import { palette } from '@/design-system/theme';
import { Avatar, ui } from '@/features/feed/presentation/feed-ui';
import { searchMentions, type MentionItem } from '../data/composer-repository';

/**
 * Text box with @mentions (web: components/common/MentionTextarea.tsx). Typing @ lists
 * members, pages and groups you belong to; picking one inserts @nickname (members) or
 * @slug (pages and groups), the tokens the server turns into mentions and notifications.
 */
export function MentionInput({ value, onChange, placeholder, minHeight = 96, currentUserId, style, editable = true }: {
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  minHeight?: number;
  currentUserId: string | null;
  style?: StyleProp<TextStyle>;
  editable?: boolean;
}) {
  const [cursor, setCursor] = useState(0);
  const [forcedSelection, setForcedSelection] = useState<{ start: number; end: number } | undefined>();
  /** Latest search result, tagged with the query it answers (stale ones are ignored). */
  const [result, setResult] = useState<{ query: string; items: MentionItem[] } | null>(null);
  /** End index after a completed `@name ` insert, so the list doesn't reopen for it. */
  const [completedEnd, setCompletedEnd] = useState<number | null>(null);

  // The mention being typed: text after the last @ before the cursor (spaces allowed, ≤ 60 chars).
  const before = value.slice(0, cursor);
  const at = before.lastIndexOf('@');
  const typed = at === -1 ? null : before.slice(at + 1);
  const active = at !== -1 && typed !== null && /^[a-zA-Z0-9_\s-]*$/.test(typed) && typed.length <= 60
    && !(completedEnd != null && at < completedEnd);
  const query = active ? typed : null;
  const suggestions = query !== null && result?.query === query ? result.items : [];
  const searching = query !== null && result?.query !== query;

  useEffect(() => {
    if (query === null) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      searchMentions(query, currentUserId)
        .then(items => { if (!cancelled) setResult({ query, items }); })
        .catch(() => { if (!cancelled) setResult({ query, items: [] }); });
    }, 150);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [query, currentUserId]);

  const insert = (item: MentionItem) => {
    if (!active || !item.token) return;
    const next = `${value.slice(0, at)}@${item.token} ${value.slice(at + 1 + (typed?.length ?? 0))}`;
    const end = at + item.token.length + 2;
    setCompletedEnd(end);
    onChange(next);
    setCursor(end);
    setForcedSelection({ start: end, end });
    requestAnimationFrame(() => setForcedSelection(undefined));
  };

  return <View>
    <TextInput
      value={value}
      onChangeText={text => {
        if (completedEnd != null && (completedEnd > text.length || !text.includes('@'))) setCompletedEnd(null);
        onChange(text);
      }}
      onSelectionChange={e => setCursor(e.nativeEvent.selection.start)}
      selection={forcedSelection}
      placeholder={placeholder}
      placeholderTextColor={palette.muted}
      multiline
      editable={editable}
      textAlignVertical="top"
      style={[ui.input, { minHeight }, style]}
      accessibilityLabel={placeholder}
    />
    {query === null ? <Text style={[ui.caption, { marginTop: 4 }]}>Type @ to mention members, pages or groups</Text> : null}
    {query !== null && (searching || suggestions.length > 0) ? <View style={s.list} accessibilityRole="list">
      {searching && !suggestions.length ? <ActivityIndicator color={palette.teal} style={{ margin: 10 }} /> : null}
      {suggestions.map(item => <Pressable key={`${item.type}-${item.id}`} onPress={() => insert(item)} accessibilityRole="button" accessibilityLabel={`Mention ${item.name}`} style={({ pressed }) => [s.row, pressed && ui.pressed]}>
        <Avatar uri={item.avatarUrl} name={item.name} size={30} />
        <View style={{ flex: 1 }}>
          <Text style={[ui.bold, { fontSize: 14 }]} numberOfLines={1}>{item.name}</Text>
          {item.subtitle ? <Text style={ui.caption} numberOfLines={1}>{item.subtitle}</Text> : null}
        </View>
      </Pressable>)}
    </View> : null}
  </View>;
}

const s = StyleSheet.create({
  list: { marginTop: 6, borderWidth: 1, borderColor: palette.border, borderRadius: 12, backgroundColor: 'white', overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 8, minHeight: 48 },
});

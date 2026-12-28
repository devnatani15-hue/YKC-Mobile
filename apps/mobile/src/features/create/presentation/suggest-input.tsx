import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fonts, palette } from '@/design-system/theme';
import { errorMessage, ui } from '@/features/feed/presentation/feed-ui';

/**
 * Text box that searches as you type (after `minChars`, debounced) and lists suggestions to
 * pick from. Used for the City field and the check-in place, which only count once a
 * suggestion is picked, as on the web.
 */
export function SuggestInput<T>({ text, onTextChange, selected, onSelect, search, keyOf, labelOf, sublabelOf, placeholder, minChars = 3, disabled, icon = 'location-outline', accessibilityLabel }: {
  text: string;
  onTextChange: (text: string) => void;
  selected: boolean;
  onSelect: (item: T | null, label: string) => void;
  search: (text: string) => Promise<T[]>;
  keyOf: (item: T) => string;
  labelOf: (item: T) => string;
  sublabelOf?: (item: T) => string | null;
  placeholder: string;
  minChars?: number;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  accessibilityLabel: string;
}) {
  /** Latest answer, tagged with the text it answers (older answers are ignored). */
  const [answer, setAnswer] = useState<{ query: string; items: T[]; error: string | null } | null>(null);
  const [dismissedFor, setDismissedFor] = useState<string | null>(null);
  const query = selected ? '' : text.trim();
  const searchable = query.length >= minChars;
  const current = searchable && answer?.query === query ? answer : null;
  const results = current && dismissedFor !== query ? current.items : [];
  const error = current?.error ?? null;
  const loading = searchable && !current;

  useEffect(() => {
    if (!searchable) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      search(query)
        .then(items => { if (!cancelled) setAnswer({ query, items, error: null }); })
        .catch(e => { if (!cancelled) setAnswer({ query, items: [], error: errorMessage(e) }); });
    }, 300);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [query, searchable, search]);

  return <View>
    <View style={[ui.input, s.box, disabled && { opacity: 0.5 }]}>
      <Ionicons name={icon} size={18} color={palette.muted} />
      <TextInput
        value={text}
        onChangeText={next => { onTextChange(next); if (selected) onSelect(null, next); }}
        placeholder={placeholder}
        placeholderTextColor={palette.muted}
        editable={!disabled}
        style={s.input}
        accessibilityLabel={accessibilityLabel}
        autoCorrect={false}
      />
      {loading ? <ActivityIndicator size="small" color={palette.teal} /> : null}
      {text ? <Pressable onPress={() => { onTextChange(''); onSelect(null, ''); }} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear"><Ionicons name="close-circle" size={18} color={palette.muted} /></Pressable> : null}
    </View>
    {error ? <Text style={[ui.caption, { color: '#92400E', marginTop: 4 }]}>{error}</Text> : null}
    {!selected && results.length > 0 ? <View style={s.list}>
      {results.map(item => <Pressable key={keyOf(item)} onPress={() => { onSelect(item, labelOf(item)); setDismissedFor(query); }} accessibilityRole="button" style={({ pressed }) => [s.row, pressed && ui.pressed]}>
        <Ionicons name="location-outline" size={16} color={palette.teal} />
        <View style={{ flex: 1 }}>
          <Text style={[ui.body, { fontSize: 14, lineHeight: 19 }]} numberOfLines={2}>{labelOf(item)}</Text>
          {sublabelOf?.(item) ? <Text style={ui.caption} numberOfLines={1}>{sublabelOf(item)}</Text> : null}
        </View>
      </Pressable>)}
    </View> : null}
  </View>;
}

const s = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 0, minHeight: 48, borderRadius: 14, backgroundColor: '#F4F8F8', borderColor: '#E3ECEC' },
  input: { flex: 1, minHeight: 42, fontFamily: fonts.regular, fontSize: 15, color: palette.ink },
  list: { marginTop: 6, borderWidth: 1, borderColor: '#E3ECEC', borderRadius: 16, backgroundColor: 'white', overflow: 'hidden', shadowColor: '#0B2E30', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, minHeight: 44 },
});

import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { fonts, palette } from '@/design-system/theme';
import { fetchComposerTopics, searchCities, searchPlaces, uploadPostMedia } from '@/features/create/data/composer-repository';
import { pickMedia } from '@/features/create/data/pick-media';
import { VISIBILITY_OPTIONS, cityNeedsSelection, type CheckInPlace, type CityChoice, type CityField, type PickedMedia } from '@/features/create/domain/composer';
import { MentionInput } from '@/features/create/presentation/mention-input';
import { SuggestInput } from '@/features/create/presentation/suggest-input';
import { useLinkPreview } from '@/features/create/presentation/use-link-preview';
import { isVideoUrl, type FeedItem } from '../domain/activity-feed';
import { editPost, type PostEdits } from '../data/activity-feed-repository';
import { Sheet, errorMessage, feedColors, ui, useToast } from './feed-ui';
import { LinkPreviewCard } from './post-content';

/** A photo or video in display order: already posted, or picked now and uploaded on Save. */
type MediaEntry = { key: string; url: string } | { key: string; file: PickedMedia };

const cityLabel = (city: NonNullable<FeedItem['feed_city']>) => [city.city, city.region, city.country].filter(Boolean).join(', ');

/** Edit a post: text, photos and videos, quote, place, topic, city and audience (web: PostEditForm). */
export function EditPostSheet({ post, currentUserId, onClose, onSaved }: { post: FeedItem; currentUserId: string; onClose: () => void; onSaved: (changes: Partial<FeedItem>) => void }) {
  const toast = useToast();
  const isGroup = !!(post.group_id || post.group);
  const isPage = !!(post.page_id || post.page);
  const isQuote = !!post.quote_text;
  const isCheckIn = !!post.check_in_location;
  // Topic and city belong to Activity Feed posts only.
  const hasTopic = !isGroup && !isPage && !!post.feed_topic_id;

  const [content, setContent] = useState(post.content ?? '');
  const [visibility, setVisibility] = useState(post.visibility ?? 'public');
  const [media, setMedia] = useState<MediaEntry[]>(() => (post.media_urls ?? []).map((url, i) => ({ key: `${i}-${url}`, url })));
  const [quote, setQuote] = useState({ text: post.quote_text ?? '', author: post.quote_author ?? '', source: post.quote_source ?? '' });
  const [placeText, setPlaceText] = useState(post.check_in_location ?? '');
  /** undefined = unchanged, null = cleared. */
  const [place, setPlace] = useState<CheckInPlace | null | undefined>();
  const [topicId, setTopicId] = useState(post.feed_topic_id);
  const originalPlaceId = post.feed_city?.placeId ?? null;
  const [city, setCity] = useState<CityField>(() => {
    if (!post.feed_city?.city) return { text: '', location: null };
    const label = cityLabel(post.feed_city);
    return { text: label, location: { placeId: originalPlaceId ?? '', label } };
  });
  const [saving, setSaving] = useState<string | null>(null);
  const link = useLinkPreview(post.link_preview, post.content ?? '');
  const topics = useQuery({ queryKey: ['composer', 'topics', currentUserId], queryFn: fetchComposerTopics, enabled: hasTopic, staleTime: 10 * 60_000 });

  const topicOptions = topics.data ?? [];
  const cityRequired = !!topicOptions.find(t => t.id === topicId)?.requires_location;
  const cityInvalid = hasTopic && (cityNeedsSelection(city) || (cityRequired && !city.location));
  const problem = isQuote ? (quote.text.trim() ? null : 'Quote text cannot be empty')
    : isCheckIn ? (place === null ? 'Choose a place from the suggestions' : null)
    : content.trim() || media.length ? null : 'Add some text, a photo or a video';
  const blocked = !!saving || !!problem || cityInvalid || !!link.contentLinkError;

  const changeContent = (next: string) => { link.handleContentForPreview(next, content); setContent(next); };
  const addMedia = async () => {
    try {
      const picked = await pickMedia('all');
      setMedia(list => [...list, ...picked.map(file => ({ key: file.uri, file }))]);
    } catch (error) { toast.show(errorMessage(error), 'error'); }
  };

  const save = async () => {
    if (blocked) return;
    setSaving('Saving…');
    try {
      const settled = await link.settleLinkPreview();
      if (settled.error) { toast.show(settled.error.message, 'error'); return; }
      const files = media.flatMap(entry => ('file' in entry ? [entry.file] : []));
      if (files.length) setSaving(`Uploading 1 of ${files.length}…`);
      const uploaded = await uploadPostMedia(post.author.id || currentUserId, files, done => setSaving(done < files.length ? `Uploading ${done + 1} of ${files.length}…` : 'Saving…'));
      const media_urls = media.map(entry => ('file' in entry ? uploaded.shift()! : entry.url));

      const shown: Pick<PostEdits, 'content' | 'visibility' | 'media_urls' | 'link_preview' | 'quote_text' | 'quote_author' | 'quote_source' | 'check_in_location'> = {
        content,
        visibility,
        media_urls,
        ...(settled.preview !== post.link_preview && { link_preview: settled.preview }),
        ...(isQuote && { quote_text: quote.text, quote_author: quote.author, quote_source: quote.source }),
        ...(isCheckIn && { check_in_location: place?.location ?? post.check_in_location }),
      };
      const nextPlaceId = city.location?.placeId || null;
      const { post: saved } = await editPost(post, {
        ...shown,
        ...(isQuote && { type: 'quote' as const }),
        ...(isCheckIn && { type: 'check_in' as const }),
        // Coordinates are sent only for a newly picked place; leaving them out keeps the saved ones.
        ...(place && { check_in_coordinates: place.coordinates, check_in_place_id: place.placeId }),
        ...(hasTopic && topicId !== post.feed_topic_id && { topic_id: topicId }),
        ...(hasTopic && nextPlaceId !== originalPlaceId && !(city.location && !nextPlaceId) && { feed_place_id: nextPlaceId }),
      });
      toast.show('Post updated');
      onSaved({ ...shown, ...(hasTopic && { feed_topic_id: topicId, feed_city: saved && 'feed_city' in saved ? saved.feed_city : post.feed_city }) });
    } catch (error) {
      toast.show(errorMessage(error, 'Failed to update post'), 'error');
    } finally { setSaving(null); }
  };

  const audience = isGroup ? VISIBILITY_OPTIONS.filter(v => v.value !== 'connections') : VISIBILITY_OPTIONS;
  const footer = <View style={s.footer}>
    <Pressable onPress={onClose} disabled={!!saving} style={[ui.secondaryButton, { flex: 1 }]} accessibilityRole="button"><Text style={ui.secondaryButtonText}>Cancel</Text></Pressable>
    <Pressable onPress={() => void save()} disabled={blocked} accessibilityRole="button" accessibilityState={{ disabled: blocked, busy: !!saving }} style={[ui.primaryButton, s.save, blocked && { opacity: 0.55 }]}>
      {saving ? <ActivityIndicator size="small" color="white" /> : null}
      <Text style={ui.primaryButtonText} numberOfLines={1}>{saving ?? 'Save'}</Text>
    </Pressable>
  </View>;

  return <Sheet visible onClose={saving ? () => {} : onClose} title="Edit post" footer={footer}>
    <View style={s.form}>
      {isQuote ? <View style={s.group}>
        <TextInput value={quote.text} onChangeText={text => setQuote(q => ({ ...q, text }))} placeholder="Quote" placeholderTextColor={palette.muted} multiline style={[ui.input, s.quote]} accessibilityLabel="Quote" />
        <View style={s.pair}>
          <TextInput value={quote.author} onChangeText={author => setQuote(q => ({ ...q, author }))} placeholder="Author" placeholderTextColor={palette.muted} style={[ui.input, s.half]} accessibilityLabel="Quote author" />
          <TextInput value={quote.source} onChangeText={source => setQuote(q => ({ ...q, source }))} placeholder="Source" placeholderTextColor={palette.muted} style={[ui.input, s.half]} accessibilityLabel="Quote source" />
        </View>
      </View> : null}
      {isCheckIn ? <View style={s.group}>
        <Text style={s.label}>Place</Text>
        <SuggestInput<CheckInPlace & { name: string }>
          text={placeText} onTextChange={setPlaceText} selected={place !== null}
          onSelect={(item, label) => { setPlace(item); setPlaceText(item ? item.location : label); }}
          search={searchPlaces} keyOf={p => p.placeId || p.location} labelOf={p => p.location} sublabelOf={p => (p.name !== p.location ? p.name : null)}
          placeholder="Search a place" accessibilityLabel="Place" disabled={!!saving}
        />
      </View> : null}

      <MentionInput value={content} onChange={changeContent} placeholder={isQuote || isCheckIn ? 'Add your thoughts (optional)' : 'What’s on your mind?'} minHeight={isQuote || isCheckIn ? 80 : 120} maxLength={10000} currentUserId={currentUserId} editable={!saving} />
      {link.contentLinkError ? <Text style={s.warning}>{link.contentLinkError.message}</Text> : null}
      {link.linkPreview?.url ? <View>
        <LinkPreviewCard preview={link.linkPreview} hideImage />
        <Pressable onPress={link.dismissLinkPreview} hitSlop={8} style={s.remove} accessibilityRole="button" accessibilityLabel="Remove link preview"><Ionicons name="close" size={15} color="white" /></Pressable>
      </View> : null}

      <View style={s.group}>
        <Text style={s.label}>Photos and videos</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.media} keyboardShouldPersistTaps="handled">
          {media.map((entry, i) => {
            const uri = 'file' in entry ? entry.file.uri : entry.url;
            const video = 'file' in entry ? entry.file.kind === 'video' : isVideoUrl(entry.url);
            return <View key={entry.key} style={s.tile}>
              {video ? <View style={[StyleSheet.absoluteFill, s.video]}><Ionicons name="videocam" size={26} color="white" /></View> : <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />}
              <Pressable onPress={() => setMedia(list => list.filter(m => m !== entry))} disabled={!!saving} hitSlop={8} style={s.remove} accessibilityRole="button" accessibilityLabel={`Remove ${video ? 'video' : 'photo'} ${i + 1}`}><Ionicons name="close" size={15} color="white" /></Pressable>
            </View>;
          })}
          <Pressable onPress={() => void addMedia()} disabled={!!saving} style={({ pressed }) => [s.tile, s.add, pressed && ui.pressed]} accessibilityRole="button" accessibilityLabel="Add photos or videos">
            <Ionicons name="add" size={26} color={palette.teal} /><Text style={s.addText}>Add</Text>
          </Pressable>
        </ScrollView>
      </View>

      {hasTopic ? <>
        {topicOptions.some(t => t.id === topicId) ? <View style={s.group}>
          <Text style={s.label}>Topic</Text>
          <View style={s.chips}>{topicOptions.map(t => <Choice key={t.id} label={t.name} selected={t.id === topicId} onPress={() => setTopicId(t.id)} />)}</View>
        </View> : null}
        <View style={s.group}>
          <Text style={s.label}>City <Text style={ui.caption}>({cityRequired ? 'required' : 'optional'})</Text></Text>
          <SuggestInput<CityChoice>
            text={city.text} onTextChange={text => setCity(c => ({ ...c, text }))} selected={!!city.location}
            onSelect={(item, label) => setCity({ text: item ? item.label : label, location: item })}
            search={searchCities} keyOf={c => c.placeId} labelOf={c => c.label} placeholder="Search for a city" accessibilityLabel="City" disabled={!!saving}
          />
          {cityInvalid ? <Text style={s.warning}>{cityNeedsSelection(city) ? 'Select a city from the suggestions or clear the field.' : 'Choose a city for this topic.'}</Text> : null}
        </View>
      </> : null}

      <View style={s.group}>
        <Text style={s.label}>Who can see this?</Text>
        <View style={s.chips}>{audience.map(v => <Choice key={v.value} icon={v.icon} label={v.value === 'members' ? (isPage ? 'Followers' : isGroup ? 'Group Members' : v.label) : v.label} selected={visibility === v.value} onPress={() => setVisibility(v.value)} />)}</View>
      </View>
      {problem ? <Text style={s.warning}>{problem}</Text> : null}
    </View>
  </Sheet>;
}

function Choice({ label, icon, selected, onPress }: { label: string; icon?: keyof typeof Ionicons.glyphMap; selected: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: selected }} style={({ pressed }) => [s.chip, selected && s.chipOn, pressed && ui.pressed]}>
    {icon ? <Ionicons name={icon} size={15} color={selected ? 'white' : palette.ink} /> : null}
    <Text style={[s.chipText, selected && { color: 'white' }]}>{label}</Text>
  </Pressable>;
}

const s = StyleSheet.create({
  form: { gap: 16, paddingBottom: 12 },
  group: { gap: 8 },
  label: { fontFamily: fonts.bold, fontSize: 13, color: palette.ink },
  warning: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: feedColors.amber },
  quote: { minHeight: 90, textAlignVertical: 'top', fontStyle: 'italic' },
  pair: { flexDirection: 'row', gap: 8 },
  half: { flex: 1, minWidth: 0 },
  media: { gap: 10 },
  tile: { width: 92, height: 92, borderRadius: 14, overflow: 'hidden', backgroundColor: palette.mint },
  video: { backgroundColor: palette.ink, alignItems: 'center', justifyContent: 'center' },
  add: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderStyle: 'dashed', borderColor: palette.teal },
  addText: { fontFamily: fonts.bold, fontSize: 12, color: palette.teal },
  remove: { position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, backgroundColor: '#000000AA', alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38, paddingHorizontal: 13, borderRadius: 19, borderWidth: 1, borderColor: palette.border, backgroundColor: 'white' },
  chipOn: { backgroundColor: palette.teal, borderColor: palette.teal },
  chipText: { fontFamily: fonts.bold, fontSize: 13, color: palette.ink },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 18, paddingTop: 10, borderTopWidth: 1, borderTopColor: feedColors.divider },
  save: { flex: 1.6, flexDirection: 'row', gap: 8 },
});

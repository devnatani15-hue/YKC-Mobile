import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { fonts, palette } from '@/design-system/theme';
import { useAuth } from '@/features/identity/presentation/auth-provider';
import { Avatar, OptionRow, Sheet, ToastProvider, errorMessage, feedColors, ui, useToast } from '@/features/feed/presentation/feed-ui';
import { LinkPreviewCard } from '@/features/feed/presentation/post-content';
import { isEmbeddableVideoPreview, videoTypeOf, type LinkPreview } from '@/features/feed/domain/activity-feed';
import { notifyFeedRefresh } from '@/features/feed/domain/feed-events';
import {
  MAX_POLL_OPTIONS,
  VIDEO_LINK_PLATFORMS_LABEL,
  VISIBILITY_OPTIONS,
  buildPollData,
  canSubmitPost,
  cityNeedsSelection,
  emptyCity,
  emptyPoll,
  isInstagramPostUrl,
  type CheckInPlace,
  type CityChoice,
  type CityField,
  type PickedMedia,
  type PollDraft,
  type PostMode,
  type Visibility,
} from '../domain/composer';
import { createPost, fetchComposerProfile, fetchComposerTopics, searchCities, searchPlaces, unfurlLink, uploadPostMedia, type CreatePostBody } from '../data/composer-repository';
import { pickMedia as pickFromLibrary } from '../data/pick-media';
import { takeReel } from '../data/reel-store';
import { ReelEditor } from '../../../../modules/reel-editor';
import { useLinkPreview } from './use-link-preview';
import { MentionInput } from './mention-input';
import { SuggestInput } from './suggest-input';

export interface ComposerLaunch {
  mode?: PostMode;
  /** Opens the photo or video picker straight away (Create hub shortcuts). */
  attach?: 'photo' | 'video';
  poll?: boolean;
  /** Focuses the "Add video link" box. */
  videoLink?: boolean;
}

/**
 * Activity Feed post composer (web: components/feed/UnifiedPostComposer.tsx with
 * context="feed" and activityFeedLayout), laid out as a full phone screen.
 */
export function PostComposerScreen(props: ComposerLaunch) {
  return <ToastProvider><PostComposer {...props} /></ToastProvider>;
}

const emptyCheckIn: CheckInPlace = { location: '', coordinates: null, placeId: '' };

function PostComposer({ mode: initialMode = 'regular', attach, poll: openPoll, videoLink: focusVideoLink }: ComposerLaunch) {
  const router = useRouter();
  const toast = useToast();
  const frame = useComposerFrame();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const profile = useQuery({ queryKey: ['composer', 'profile', userId], queryFn: fetchComposerProfile, enabled: !!userId });
  const topicsQuery = useQuery({ queryKey: ['composer', 'topics', userId], queryFn: fetchComposerTopics, enabled: !!userId, staleTime: 10 * 60_000 });
  const topics = useMemo(() => topicsQuery.data ?? [], [topicsQuery.data]);
  const pollsTopicId = topics.find(t => t.slug === 'polls')?.id ?? null;

  const [postMode, setPostMode] = useState<PostMode>(initialMode);
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [media, setMedia] = useState<PickedMedia[]>([]);
  const [poll, setPoll] = useState<PollDraft>(() => ({ ...emptyPoll(), show: !!openPoll }));
  const [quoteText, setQuoteText] = useState('');
  const [quoteAuthor, setQuoteAuthor] = useState('');
  const [quoteSource, setQuoteSource] = useState('');
  const [checkIn, setCheckIn] = useState<CheckInPlace>(emptyCheckIn);
  const [checkInText, setCheckInText] = useState('');
  const [topicChoice, setTopicChoice] = useState('');
  const [city, setCity] = useState<CityField>(emptyCity);
  const [visibility, setVisibility] = useState<Visibility>('public');
  const [sheet, setSheet] = useState<null | 'topic' | 'visibility' | 'video'>(null);
  const [videoLinkUrl, setVideoLinkUrl] = useState('');
  const [videoResult, setVideoResult] = useState<{ url: string; preview?: LinkPreview; error?: string } | null>(null);
  const videoLinkInput = useRef<ComponentRef<typeof TextInput>>(null);
  const { linkPreview: captionPreview, contentLinkError, handleContentForPreview, dismissLinkPreview, resetLinkPreview, settleLinkPreview } = useLinkPreview();

  // First topic by default; opening a poll switches to the Polls topic (web: same rules).
  const topicId = topicChoice || (poll.show && pollsTopicId) || topics[0]?.id || '';
  const togglePoll = () => {
    if (!poll.show && pollsTopicId) setTopicChoice(pollsTopicId);
    setPoll(p => ({ ...p, show: !p.show }));
  };

  const selectedTopic = topics.find(t => t.id === topicId);
  const cityRequired = !!selectedTopic?.requires_location;
  const cityInvalid = cityNeedsSelection(city) || (cityRequired && !city.location);

  // Video link: checked through /api/unfurl 400 ms after typing (web: same effect).
  const videoUrl = postMode === 'regular' ? videoLinkUrl.trim() : '';
  const activeVideo = videoUrl && videoResult?.url === videoUrl ? videoResult : null;
  const linkPreview = videoUrl ? activeVideo?.preview ?? null : captionPreview;
  const videoLinkError = activeVideo?.error;
  const videoPending = Boolean(videoUrl && !activeVideo?.preview);

  useEffect(() => {
    if (!videoUrl) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        if (!/^https?:\/\/\S+$/i.test(videoUrl)) {
          setVideoResult({ url: videoUrl, error: 'Enter a complete video link including https://.' });
          return;
        }
        const res = await unfurlLink(videoUrl, controller.signal);
        if (controller.signal.aborted) return;
        if (!res.ok || !isEmbeddableVideoPreview(res.data)) {
          setVideoResult({ url: videoUrl, error: res.data?.error || res.data?.embed_error || `Add a ${VIDEO_LINK_PLATFORMS_LABEL} video link, or clear this field.` });
          return;
        }
        setVideoResult({ url: videoUrl, preview: res.data ?? undefined });
      } catch {
        if (!controller.signal.aborted) setVideoResult({ url: videoUrl, error: 'Could not load the video. Paste the link again or clear this field.' });
      }
    }, 400);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [videoUrl]);

  const instagramAtVideoInput = Boolean(videoUrl) && isInstagramPostUrl(videoUrl);
  const instagramAtPreview = !videoUrl && videoTypeOf(linkPreview) === 'instagram' && Boolean(linkPreview?.embed_url);

  const handleContentChange = (next: string) => {
    handleContentForPreview(next, content);
    setContent(next);
  };

  // ---- Media ----
  const pickMedia = useCallback(async (kind: 'all' | 'photo' | 'video') => {
    try {
      const picked = await pickFromLibrary(kind);
      if (picked.length) setMedia(prev => [...prev, ...picked]);
    } catch (e) {
      toast.show(errorMessage(e), 'error');
    }
  }, [toast]);

  // Back from the reel maker: the finished reel joins the post, or replaces the one being edited.
  useFocusEffect(useCallback(() => {
    const reel = takeReel();
    if (!reel) return;
    const same = (file: PickedMedia) => file.reel?.projectId === reel.reel?.projectId;
    setPostMode('regular');
    setMedia(prev => (prev.some(same) ? prev.map(file => (same(file) ? reel : file)) : [...prev, reel]));
  }, []));

  // Create hub shortcuts: open the picker / poll / video link box once on arrival.
  useEffect(() => {
    if (!attach && !focusVideoLink) return;
    const timer = setTimeout(() => {
      if (attach) void pickMedia(attach);
      if (focusVideoLink) videoLinkInput.current?.focus();
    }, 350);
    return () => clearTimeout(timer);
  }, [attach, focusVideoLink, pickMedia]);

  // ---- Submit (web: handleSubmit, feed context) ----
  const canSubmit = canSubmitPost({
    mode: postMode, content, mediaCount: media.length, pollShown: poll.show, linkPreview,
    quoteText, checkInLocation: checkIn.location, hasTopic: !!selectedTopic, cityInvalid,
    videoPending, contentLinkError: !!contentLinkError,
  });

  const submit = async () => {
    if (loading || videoPending || cityInvalid || !selectedTopic || !userId) return;
    if (contentLinkError) { toast.show(contentLinkError.message, 'error'); return; }
    if (postMode === 'quote' && !quoteText.trim()) { toast.show('Please enter the quote text', 'error'); return; }
    if (postMode === 'check_in' && !checkIn.location.trim()) { toast.show('Please enter a location', 'error'); return; }
    // Without this an unfinished poll would be dropped and its question posted as plain text.
    if (postMode === 'regular' && poll.show && !buildPollData(poll)) { toast.show(poll.question.trim() ? 'Add at least two poll options' : 'Please enter a poll question', 'error'); return; }
    if (postMode === 'regular' && !content.trim() && media.length === 0 && !poll.show && !isEmbeddableVideoPreview(linkPreview)) return;

    setLoading(true);
    try {
      let finalLinkPreview = linkPreview;
      if (!videoUrl) {
        const settled = await settleLinkPreview();
        if (settled.error) { toast.show(settled.error.message, 'error'); return; }
        finalLinkPreview = settled.preview;
      }

      let mediaUrls: string[] = [];
      if (media.length) {
        setProgress(`Uploading ${media.length} file${media.length === 1 ? '' : 's'}…`);
        mediaUrls = await uploadPostMedia(userId, media, done => setProgress(`Uploading ${done < media.length ? done + 1 : done} of ${media.length}…`));
        setProgress(null);
      }

      const body: CreatePostBody = {
        content: content.trim() || (poll.show ? poll.question : ''),
        type: postMode,
        visibility,
        media_urls: mediaUrls,
        poll: buildPollData(poll),
        link_preview: finalLinkPreview,
        topic_id: topicId || null,
        feed_place_id: city.location?.placeId ?? null,
        target_user_id: null,
        social_platforms: [],
      };
      if (postMode === 'quote') {
        body.quote_text = quoteText.trim();
        body.quote_author = quoteAuthor.trim() || null;
        body.quote_source = quoteSource.trim() || null;
      } else if (postMode === 'check_in') {
        body.check_in_location = checkIn.location.trim();
        body.check_in_coordinates = checkIn.coordinates;
        body.check_in_place_id = checkIn.placeId;
      }
      await createPost(body);
      resetLinkPreview();
      notifyFeedRefresh('Post created!');
      if (router.canGoBack()) router.back(); else router.replace('/feed');
    } catch (e) {
      setProgress(null);
      toast.show(errorMessage(e), 'error');
    } finally {
      setLoading(false);
    }
  };

  const close = () => { if (router.canGoBack()) router.back(); else router.replace('/feed'); };
  const name = profile.data?.fullName || profile.data?.nickname || 'there';
  const visibilityOption = VISIBILITY_OPTIONS.find(o => o.value === visibility)!;
  const searchCity = useCallback((q: string) => searchCities(q), []);
  const searchPlace = useCallback((q: string) => searchPlaces(q), []);

  const disabledPost = !canSubmit || loading;
  const modeOptions = [['regular', 'Regular', 'create-outline'], ['quote', 'Quote', 'chatbox-ellipses-outline'], ['check_in', 'Check-in', 'location-outline']] as const;

  const topicField = !topics.length
    ? <View style={s.noticeBox}><ActivityIndicator size="small" color={palette.teal} /><Text style={[ui.caption, { flex: 1 }]} accessibilityLiveRegion="polite">
      {topicsQuery.isError ? errorMessage(topicsQuery.error, 'Could not load topics.') : 'Waiting for topics. If they do not appear, close and reopen Create.'}
    </Text></View>
    : <View style={s.field}>
      <Text style={s.label}>Topic</Text>
      <Pressable onPress={() => setSheet('topic')} accessibilityRole="button" accessibilityLabel={`Topic: ${selectedTopic?.name ?? 'choose'}`} style={({ pressed }) => [s.select, pressed && ui.pressed]}>
        <View style={[s.topicDot, { backgroundColor: selectedTopic?.color || palette.teal }]} />
        <Text style={s.selectText} numberOfLines={1}>{selectedTopic?.name ?? 'Choose a topic'}</Text>
        <Ionicons name="chevron-down" size={18} color={palette.muted} />
      </Pressable>
      {selectedTopic?.description ? <Text style={s.help}>{selectedTopic.description}</Text> : null}
      {poll.show && pollsTopicId && topicId === pollsTopicId ? <View style={s.inline}><Ionicons name="bar-chart" size={12} color={palette.teal} /><Text style={[s.help, { color: palette.teal }]}>Polls are automatically tagged for easy filtering</Text></View> : null}
    </View>;

  const cityField = <View style={s.field}>
    <Text style={s.label}>City <Text style={s.optional}>{cityRequired ? 'required' : 'optional'}</Text></Text>
    <SuggestInput<CityChoice>
      text={city.text}
      onTextChange={text => setCity(prev => ({ ...prev, text }))}
      selected={!!city.location}
      onSelect={(item, label) => setCity({ text: item ? item.label : label, location: item })}
      search={searchCity}
      keyOf={c => c.placeId}
      labelOf={c => c.label}
      placeholder="Search for a city"
      disabled={loading}
      accessibilityLabel="City"
    />
    {cityNeedsSelection(city) ? <Text style={[s.help, { color: feedColors.secondaryDark }]}>Select a city from the suggestions or clear the field.</Text> : null}
  </View>;

  return <SafeAreaView style={[s.screen, frame.wide && { backgroundColor: '#F4F8F8' }]} edges={['top', 'left', 'right']}>
    <View style={[s.header, { paddingHorizontal: frame.pad }]}>
      <View style={[s.headerInner, { maxWidth: frame.cardWidth }]}>
        <Pressable onPress={close} hitSlop={8} accessibilityRole="button" accessibilityLabel="Close" style={({ pressed }) => [s.iconButton, pressed && ui.pressed]}><Ionicons name="close" size={22} color={palette.ink} /></Pressable>
        <Text style={s.headerTitle} accessibilityRole="header">Create post</Text>
        <Pressable onPress={() => void submit()} disabled={disabledPost} accessibilityRole="button" accessibilityLabel="Post" accessibilityState={{ disabled: disabledPost }} style={({ pressed }) => [s.postButton, disabledPost && s.postButtonOff, pressed && { transform: [{ scale: 0.97 }] }]}>
          {loading ? <ActivityIndicator color="white" size="small" /> : <><Text style={[s.postButtonText, disabledPost && { color: '#8A9A9C' }]}>Post</Text><Ionicons name="arrow-up" size={16} color={disabledPost ? '#8A9A9C' : 'white'} /></>}
        </Pressable>
      </View>
    </View>
    {progress ? <View style={s.progress} accessibilityLiveRegion="polite"><ActivityIndicator size="small" color={palette.teal} /><Text style={s.progressText}>{progress}</Text></View> : null}

    <KeyboardAvoidingView style={{ flex: 1, width: '100%' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" contentContainerStyle={[s.scroll, frame.wide && { paddingVertical: 24 }]}>
        <View style={[s.card, { width: frame.cardWidth, padding: frame.pad }, frame.wide && s.cardWide]}>
          <View style={s.authorRow}>
            <Avatar uri={profile.data?.avatarUrl} name={name} size={48} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={s.author} numberOfLines={1}>{profile.data?.fullName || profile.data?.nickname || ' '}</Text>
              <Pressable onPress={() => setSheet('visibility')} accessibilityRole="button" accessibilityLabel={`Who can see this: ${visibilityOption.label}`} style={({ pressed }) => [s.visibilityChip, pressed && ui.pressed]}>
                <Ionicons name={visibilityOption.icon} size={13} color={palette.teal} />
                <Text style={s.visibilityText}>{visibilityOption.label}</Text>
                <Ionicons name="chevron-down" size={13} color={palette.teal} />
              </Pressable>
            </View>
          </View>

          <View style={s.modeTrack} accessibilityRole="tablist">
            {modeOptions.map(([value, label, icon]) => {
              const on = postMode === value;
              return <Pressable key={value} onPress={() => setPostMode(value)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[s.mode, on && s.modeOn]}>
                <Ionicons name={icon} size={15} color={on ? palette.teal : palette.muted} />
                <Text style={[s.modeText, on && { color: palette.ink }]}>{label}</Text>
              </Pressable>;
            })}
          </View>

          {postMode === 'quote' ? <View style={{ gap: 12 }}>
            <View style={s.quoteBox}>
              <Ionicons name="chatbox-ellipses" size={22} color={palette.gold} />
              <TextInput value={quoteText} onChangeText={setQuoteText} placeholder="Enter the quote..." placeholderTextColor={palette.muted} multiline textAlignVertical="top" style={s.quoteInput} accessibilityLabel="Quote" />
              <View style={[s.quoteMeta, frame.wide && { flexDirection: 'row' }]}>
                <TextInput value={quoteAuthor} onChangeText={setQuoteAuthor} placeholder="Author (optional)" placeholderTextColor={palette.muted} style={[s.softInput, frame.wide && { flex: 1 }]} accessibilityLabel="Author" />
                <TextInput value={quoteSource} onChangeText={setQuoteSource} placeholder="Source (optional)" placeholderTextColor={palette.muted} style={[s.softInput, frame.wide && { flex: 1 }]} accessibilityLabel="Source" />
              </View>
            </View>
            <MentionInput value={content} onChange={handleContentChange} placeholder="Add your thoughts (optional)..." minHeight={70} currentUserId={userId} editable={!loading} style={s.writeSmall} />
          </View> : postMode === 'check_in' ? <View style={{ gap: 12 }}>
            <View style={s.checkInBox}>
              <Text style={s.label}>Where are you?</Text>
              <SuggestInput<CheckInPlace & { name: string }>
                text={checkInText}
                onTextChange={setCheckInText}
                selected={!!checkIn.location}
                onSelect={(item, label) => {
                  setCheckIn(item ? { location: item.location, coordinates: item.coordinates, placeId: item.placeId } : emptyCheckIn);
                  setCheckInText(item ? item.location : label);
                }}
                search={searchPlace}
                keyOf={p => p.placeId || p.location}
                labelOf={p => p.location}
                sublabelOf={p => (p.name !== p.location ? p.name : null)}
                placeholder="Search a place"
                disabled={loading}
                icon="location"
                accessibilityLabel="Where are you?"
              />
              {checkIn.location ? <View style={s.inline}><Ionicons name="checkmark-circle" size={14} color="#15803D" /><Text style={[s.help, { color: '#15803D' }]} numberOfLines={1}>Checking in at {checkIn.location}</Text></View> : null}
            </View>
            <MentionInput value={content} onChange={handleContentChange} placeholder="What's happening here? (optional)" minHeight={70} currentUserId={userId} editable={!loading} style={s.writeSmall} />
          </View> : <MentionInput value={content} onChange={handleContentChange} placeholder={`What's on your mind, ${name}?`} minHeight={frame.wide ? 150 : 120} currentUserId={userId} editable={!loading} style={s.write} />}

          {contentLinkError ? <View style={s.errorBox} accessibilityRole="alert"><Ionicons name="alert-circle" size={16} color="#B91C1C" /><Text style={s.errorText}>{contentLinkError.message} Remove or fix the link to publish.</Text></View> : null}

          {media.length ? <View style={[s.mediaGrid, { gap: frame.tileGap }]}>
            {media.map((file, index) => <View key={`${file.uri}-${index}`} style={[s.mediaTile, { width: frame.tile, height: frame.tile * 0.8 }]}>
              {file.kind === 'image' ? <Image source={{ uri: file.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                : file.reel ? <Pressable onPress={() => router.push(`/reel?from=compose&project=${file.reel!.projectId}`)} disabled={loading} accessibilityRole="button" accessibilityLabel="Edit reel" style={StyleSheet.absoluteFill}>
                  <Image source={{ uri: file.reel.cover }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                  <View style={s.editReel}><Ionicons name="create-outline" size={13} color="white" /><Text style={s.editReelText}>Edit reel</Text></View>
                </Pressable>
                : <View style={[StyleSheet.absoluteFill, s.videoTile]}><View style={s.playCircle}><Ionicons name="play" size={20} color="white" /></View><Text style={s.videoName} numberOfLines={1}>{file.name}</Text></View>}
              <Pressable onPress={() => setMedia(prev => prev.filter((_, i) => i !== index))} style={s.removeBadge} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove ${file.name}`}>
                <Ionicons name="close" size={15} color="white" />
              </Pressable>
            </View>)}
          </View> : null}

          {linkPreview ? <View style={s.previewWrap}>
            <LinkPreviewCard preview={linkPreview} />
            {instagramAtPreview ? <View style={{ padding: 12 }}><InstagramNotice /></View> : null}
            <Pressable onPress={() => { if (videoLinkUrl.trim()) setVideoLinkUrl(''); else dismissLinkPreview(); }} style={s.removeBadge} hitSlop={8} accessibilityRole="button" accessibilityLabel="Remove preview">
              <Ionicons name="close" size={15} color="white" />
            </Pressable>
          </View> : null}

          {poll.show ? <PollCreator poll={poll} onChange={setPoll} wide={frame.wide} /> : null}

          {postMode === 'regular' ? <View style={s.videoBox}>
            <View style={s.inline}><Ionicons name="logo-youtube" size={16} color="#DC2626" /><Text style={s.label}>Add video link</Text></View>
            <Text style={s.help}>{VIDEO_LINK_PLATFORMS_LABEL}</Text>
            <View style={s.linkInputWrap}>
              <Ionicons name="link" size={16} color={palette.muted} />
              <TextInput ref={videoLinkInput} value={videoLinkUrl} onChangeText={setVideoLinkUrl} placeholder="https://www.youtube.com/watch?v=..." placeholderTextColor={palette.muted} autoCapitalize="none" autoCorrect={false} keyboardType="url" style={s.linkInput} accessibilityLabel="Video link" />
              {videoPending && !videoLinkError ? <ActivityIndicator size="small" color={palette.teal} /> : null}
            </View>
            {instagramAtVideoInput ? <InstagramNotice /> : null}
            {videoPending && !videoLinkError ? <Text style={s.help} accessibilityLiveRegion="polite">Checking video link…</Text> : null}
            {videoLinkError ? <View style={s.warnBox}><Ionicons name="warning-outline" size={15} color="#92400E" /><Text style={s.warnText}>{videoLinkError}</Text></View> : null}
          </View> : null}

          <View style={s.divider} />
          <Text style={s.sectionTitle}>Details</Text>
          <View style={[s.details, frame.wide && { flexDirection: 'row', alignItems: 'flex-start' }]}>
            <View style={frame.wide ? { flex: 1 } : undefined}>{topicField}</View>
            <View style={frame.wide ? { flex: 1 } : undefined}>{cityField}</View>
          </View>
        </View>
      </ScrollView>

      <View style={[s.toolbarWrap, { paddingBottom: Math.max(insets.bottom, 10), paddingHorizontal: frame.pad }]}>
        <View style={[s.toolbarInner, { maxWidth: frame.cardWidth }]}>
          <View style={s.toolbarTop}>
            <Text style={s.toolbarTitle}>Add to your post</Text>
            <Text style={s.toolbarHint} numberOfLines={1}>
              {media.length ? `${media.length} file${media.length === 1 ? '' : 's'} selected${media.some(f => f.kind === 'video') ? ' · large videos may take a few minutes' : ''}` : 'Photos and videos up to 500 MB per post'}
            </Text>
          </View>
          <View style={s.toolbar}>
            <ToolButton icon="images" color="#16A34A" label="Photo" onPress={() => void pickMedia('photo')} disabled={loading} showLabel={frame.width >= 380} />
            <ToolButton icon="videocam" color="#DC2626" label="Video" onPress={() => { if (ReelEditor) setSheet('video'); else void pickMedia('video'); }} disabled={loading} showLabel={frame.width >= 380} />
            <ToolButton icon="link" color="#2563EB" label="Link" onPress={() => { setPostMode('regular'); setTimeout(() => videoLinkInput.current?.focus(), 50); }} disabled={loading} showLabel={frame.width >= 380} />
            <ToolButton icon="bar-chart" color="#D97706" label="Poll" active={poll.show} onPress={togglePoll} disabled={loading} showLabel={frame.width >= 380} />
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>

    <Sheet visible={sheet === 'topic'} onClose={() => setSheet(null)} title="Topic">
      {topics.map(topic => <OptionRow key={topic.id} label={topic.name} hint={topic.description ?? undefined} selected={topic.id === topicId} onPress={() => { setTopicChoice(topic.id); setSheet(null); }} />)}
    </Sheet>
    <Sheet visible={sheet === 'video'} onClose={() => setSheet(null)} title="Add a video">
      <OptionRow icon="film-outline" label="Create a reel" hint="Record and edit with music, text and stickers" selected={false} onPress={() => { setSheet(null); router.push('/reel?from=compose'); }} />
      <OptionRow icon="cloud-upload-outline" label="Upload a video" hint="Post a video file as it is" selected={false} onPress={() => { setSheet(null); setTimeout(() => void pickMedia('video'), 400); }} />
    </Sheet>
    <Sheet visible={sheet === 'visibility'} onClose={() => setSheet(null)} title="Who can see this?">
      {VISIBILITY_OPTIONS.map(option => <OptionRow key={option.value} icon={option.icon} label={option.label} hint={option.description} selected={option.value === visibility} onPress={() => { setVisibility(option.value); setSheet(null); }} />)}
    </Sheet>
  </SafeAreaView>;
}

/** Phone: full-width sheet. Tablet and web: a centred card, wider media grid. */
function useComposerFrame() {
  const { width } = useWindowDimensions();
  const wide = width >= 768;
  const pad = width < 360 ? 14 : wide ? 28 : 18;
  const cardWidth = Math.min(wide ? width - 48 : width, 760);
  const columns = width >= 1024 ? 4 : wide ? 3 : 2;
  const tileGap = 8;
  const tile = (cardWidth - pad * 2 - tileGap * (columns - 1)) / columns;
  return { width, wide, pad, cardWidth, tile, tileGap };
}

function InstagramNotice() {
  return <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
    <Ionicons name="information-circle-outline" size={16} color={feedColors.secondaryDark} />
    <Text style={[ui.caption, { flex: 1 }]}>Instagram may restrict playback for certain videos. For uninterrupted viewing within YKC, consider uploading your original video directly.</Text>
  </View>;
}

function ToolButton({ icon, color, label, onPress, active, disabled, showLabel }: { icon: keyof typeof Ionicons.glyphMap; color: string; label: string; onPress: () => void; active?: boolean; disabled?: boolean; showLabel?: boolean }) {
  return <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!active, disabled }} style={({ pressed }) => [s.tool, active && { backgroundColor: `${color}1A`, borderColor: `${color}55` }, pressed && { transform: [{ scale: 0.96 }], opacity: 0.85 }, disabled && { opacity: 0.45 }]}>
    <View style={[s.toolIcon, { backgroundColor: `${color}1A` }]}><Ionicons name={icon} size={18} color={color} /></View>
    {showLabel ? <Text style={s.toolText}>{label}</Text> : null}
  </Pressable>;
}

/** web: the "Create a Poll" box. */
function PollCreator({ poll, onChange, wide }: { poll: PollDraft; onChange: (next: PollDraft) => void; wide: boolean }) {
  const set = (changes: Partial<PollDraft>) => onChange({ ...poll, ...changes });
  return <View style={s.pollBox}>
    <View style={s.rowBetween}>
      <View style={s.inline}><View style={s.pollIcon}><Ionicons name="bar-chart" size={15} color="#D97706" /></View><Text style={s.pollTitle}>Create a Poll</Text></View>
      <Pressable onPress={() => set({ show: false })} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close poll" style={({ pressed }) => [s.smallIconButton, pressed && ui.pressed]}><Ionicons name="close" size={18} color={palette.muted} /></Pressable>
    </View>
    <TextInput value={poll.question} onChangeText={question => set({ question })} placeholder="Ask a question..." placeholderTextColor={palette.muted} style={[s.softInput, s.pollQuestion]} accessibilityLabel="Poll question" />
    <View style={{ gap: 8 }}>
      {poll.options.map((option, index) => <View key={option.id} style={s.optionRow}>
        <View style={s.optionNumber}><Text style={s.optionNumberText}>{index + 1}</Text></View>
        <TextInput value={option.text} onChangeText={text => set({ options: poll.options.map(o => (o.id === option.id ? { ...o, text } : o)) })} placeholder={`Option ${index + 1}`} placeholderTextColor={palette.muted} style={[s.softInput, { flex: 1 }]} accessibilityLabel={`Option ${index + 1}`} />
        {poll.options.length > 2 ? <Pressable onPress={() => set({ options: poll.options.filter(o => o.id !== option.id) })} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove option ${index + 1}`} style={({ pressed }) => [s.smallIconButton, pressed && ui.pressed]}><Ionicons name="trash-outline" size={16} color={feedColors.danger} /></Pressable> : null}
      </View>)}
    </View>
    {poll.options.length < MAX_POLL_OPTIONS ? <Pressable onPress={() => set({ options: [...poll.options, { id: String(Math.max(...poll.options.map(o => Number(o.id))) + 1), text: '' }] })} accessibilityRole="button" style={({ pressed }) => [s.addOption, pressed && ui.pressed]}>
      <Ionicons name="add-circle" size={18} color={palette.teal} /><Text style={[ui.link, { fontSize: 14 }]}>Add option</Text>
    </Pressable> : null}
    <View style={[s.pollSettings, wide && { flexDirection: 'row', gap: 16 }]}>
      <View style={[{ gap: 6 }, wide && { flex: 1 }]}>
        <Text style={s.label}>Poll closing date <Text style={s.optional}>optional</Text></Text>
        <ClosingDateField value={poll.closingDate} onChange={closingDate => set({ closingDate })} />
      </View>
      <View style={[{ gap: 2 }, wide && { flex: 1 }]}>
        <ToggleRow label="Allow members to add options" value={poll.allowAddOptions} onChange={allowAddOptions => set({ allowAddOptions })} />
        <ToggleRow label="Hide results until voted" value={poll.hideResults} onChange={hideResults => set({ hideResults })} />
      </View>
    </View>
    <View style={{ gap: 6 }}>
      <Text style={s.label}>Follow-up message</Text>
      <TextInput value={poll.followUp} onChangeText={followUp => set({ followUp })} placeholder="Optional" placeholderTextColor={palette.muted} multiline textAlignVertical="top" style={[s.softInput, { minHeight: 64, paddingTop: 12 }]} accessibilityLabel="Follow-up message" />
    </View>
  </View>;
}

function ToggleRow({ label, value, onChange }: { label: string; value: boolean; onChange: (next: boolean) => void }) {
  return <Pressable onPress={() => onChange(!value)} accessibilityRole="switch" accessibilityState={{ checked: value }} style={[s.rowBetween, { minHeight: 44 }]}>
    <Text style={s.toggleText}>{label}</Text>
    <Switch value={value} onValueChange={onChange} trackColor={{ true: palette.teal, false: '#D6E2E2' }} thumbColor="white" accessibilityLabel={label} />
  </Pressable>;
}

const formatDateTime = (d: Date) => d.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Date and time picker (web: <input type="datetime-local">); local time, sent as UTC. */
function ClosingDateField({ value, onChange }: { value: Date | null; onChange: (next: Date | null) => void }) {
  const [webText, setWebText] = useState('');
  // Picker starting point (tomorrow) and earliest date, fixed when the field opens.
  const [{ now, tomorrow }] = useState(() => ({ now: new Date(), tomorrow: new Date(Date.now() + 86_400_000) }));
  if (Platform.OS === 'web') {
    return <TextInput value={webText} onChangeText={text => { setWebText(text); const d = new Date(text); onChange(text && !Number.isNaN(d.getTime()) ? d : null); }} placeholder="YYYY-MM-DD HH:MM" placeholderTextColor={palette.muted} style={ui.input} accessibilityLabel="Poll closing date" />;
  }
  if (Platform.OS === 'ios') {
    return <View style={s.rowBetween}>
      <DateTimePicker value={value ?? tomorrow} mode="datetime" display="compact" minimumDate={now} onChange={(event, date) => { if (event.type === 'set' && date) onChange(date); }} accessibilityLabel="Poll closing date" />
      {value ? <Pressable onPress={() => onChange(null)} accessibilityRole="button"><Text style={ui.link}>Clear</Text></Pressable> : <Text style={ui.caption}>Not set</Text>}
    </View>;
  }
  const openAndroid = () => {
    DateTimePickerAndroid.open({
      value: value ?? tomorrow, mode: 'date', minimumDate: new Date(),
      onChange: (event, date) => {
        if (event.type !== 'set' || !date) return;
        DateTimePickerAndroid.open({
          value: date, mode: 'time',
          onChange: (timeEvent, time) => { if (timeEvent.type === 'set' && time) onChange(time); },
        });
      },
    });
  };
  return <View style={s.rowBetween}>
    <Pressable onPress={openAndroid} accessibilityRole="button" accessibilityLabel="Poll closing date" style={[ui.input, s.select, { flex: 1 }]}>
      <Ionicons name="calendar-outline" size={18} color={palette.muted} />
      <Text style={[ui.body, { flex: 1 }]}>{value ? formatDateTime(value) : 'Choose date and time'}</Text>
    </Pressable>
    {value ? <Pressable onPress={() => onChange(null)} accessibilityRole="button" style={{ paddingLeft: 10 }}><Text style={ui.link}>Clear</Text></Pressable> : null}
  </View>;
}

const line = '#E3ECEC';
const canvas = '#F4F8F8';
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'white', alignItems: 'center' },
  header: { width: '100%', alignItems: 'center', paddingVertical: 10, backgroundColor: 'white', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: line },
  headerInner: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: canvas },
  smallIconButton: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: canvas },
  headerTitle: { flex: 1, textAlign: 'center', fontFamily: fonts.bold, fontSize: 17, color: palette.ink },
  postButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, minWidth: 84, justifyContent: 'center', borderRadius: 999, backgroundColor: palette.teal, paddingHorizontal: 18 },
  postButtonOff: { backgroundColor: '#E6EEEE' },
  postButtonText: { fontFamily: fonts.bold, fontSize: 15, color: 'white' },
  progress: { width: '100%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 8, backgroundColor: '#E0F5F3' },
  progressText: { fontFamily: fonts.bold, fontSize: 13, color: palette.teal },
  scroll: { alignItems: 'center', paddingBottom: 24, flexGrow: 1 },
  card: { gap: 18, backgroundColor: 'white' },
  cardWide: { borderRadius: 26, borderWidth: StyleSheet.hairlineWidth, borderColor: line, shadowColor: '#0B2E30', shadowOpacity: 0.08, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 3 },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  author: { fontFamily: fonts.bold, fontSize: 16, color: palette.ink },
  visibilityChip: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: '#E0F5F3' },
  visibilityText: { fontFamily: fonts.bold, fontSize: 12, color: palette.teal },
  modeTrack: { flexDirection: 'row', padding: 4, gap: 4, borderRadius: 16, backgroundColor: '#EDF3F3' },
  mode: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40, borderRadius: 12 },
  modeOn: { backgroundColor: 'white', shadowColor: '#0B2E30', shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  modeText: { fontFamily: fonts.bold, fontSize: 13, color: palette.muted },
  write: { borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 2, fontSize: 19, lineHeight: 28 },
  writeSmall: { borderWidth: 0, backgroundColor: canvas, borderRadius: 16, fontSize: 16, lineHeight: 23, paddingHorizontal: 14, paddingTop: 12 },
  field: { gap: 6 },
  label: { fontFamily: fonts.bold, fontSize: 13, color: palette.ink },
  optional: { fontFamily: fonts.regular, fontSize: 12, color: palette.muted },
  help: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: palette.muted },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  select: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 14, borderRadius: 14, backgroundColor: canvas, borderWidth: 1, borderColor: line },
  selectText: { flex: 1, fontFamily: fonts.bold, fontSize: 14, color: palette.ink },
  topicDot: { width: 10, height: 10, borderRadius: 5 },
  noticeBox: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: canvas },
  softInput: { minHeight: 46, paddingHorizontal: 14, borderRadius: 14, backgroundColor: canvas, borderWidth: 1, borderColor: line, fontFamily: fonts.regular, fontSize: 15, color: palette.ink },
  quoteBox: { gap: 10, padding: 16, borderRadius: 20, backgroundColor: '#FFF8E8', borderLeftWidth: 4, borderLeftColor: palette.gold },
  quoteInput: { minHeight: 90, fontFamily: fonts.bold, fontSize: 18, lineHeight: 26, color: palette.ink, textAlignVertical: 'top', padding: 0 },
  quoteMeta: { gap: 8 },
  checkInBox: { gap: 8, padding: 14, borderRadius: 20, backgroundColor: '#EEF6FF', borderWidth: 1, borderColor: '#D5E7FB' },
  errorBox: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', padding: 12, borderRadius: 14, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA' },
  errorText: { flex: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: '#991B1B' },
  warnBox: { flexDirection: 'row', gap: 8, alignItems: 'flex-start', padding: 10, borderRadius: 12, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A' },
  warnText: { flex: 1, fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: '#92400E' },
  videoBox: { gap: 8, padding: 14, borderRadius: 20, backgroundColor: canvas, borderWidth: 1, borderColor: line },
  linkInputWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 46, paddingHorizontal: 12, borderRadius: 14, backgroundColor: 'white', borderWidth: 1, borderColor: line },
  linkInput: { flex: 1, minHeight: 44, fontFamily: fonts.regular, fontSize: 14, color: palette.ink },
  previewWrap: { borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: line },
  removeBadge: { position: 'absolute', top: 8, right: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: '#123D40CC', alignItems: 'center', justifyContent: 'center' },
  mediaGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  mediaTile: { borderRadius: 16, overflow: 'hidden', backgroundColor: '#E0F5F3' },
  videoTile: { backgroundColor: '#123D40', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 10 },
  playCircle: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF33' },
  editReel: { position: 'absolute', left: 8, bottom: 8, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 12, backgroundColor: '#123D40CC' },
  editReelText: { fontFamily: fonts.bold, fontSize: 11, color: 'white' },
  videoName: { fontFamily: fonts.regular, fontSize: 11, color: 'white', opacity: 0.85 },
  pollBox: { gap: 14, padding: 16, borderRadius: 20, backgroundColor: '#FFFDF7', borderWidth: 1, borderColor: '#F6E3B4' },
  pollIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FDF0D5' },
  pollTitle: { fontFamily: fonts.bold, fontSize: 15, color: palette.ink },
  pollQuestion: { fontFamily: fonts.bold, backgroundColor: 'white' },
  pollSettings: { gap: 10, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#F0DFB4' },
  toggleText: { flex: 1, fontFamily: fonts.regular, fontSize: 14, color: palette.ink },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  optionNumber: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FDF0D5' },
  optionNumberText: { fontFamily: fonts.bold, fontSize: 12, color: '#B45309' },
  addOption: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 36, paddingHorizontal: 4 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: line },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 12, letterSpacing: 0.6, textTransform: 'uppercase', color: palette.muted, marginBottom: -6 },
  details: { gap: 14 },
  toolbarWrap: { width: '100%', alignItems: 'center', paddingTop: 10, backgroundColor: 'white', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: line, shadowColor: '#0B2E30', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: -4 }, elevation: 8 },
  toolbarInner: { width: '100%', gap: 8 },
  toolbarTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 },
  toolbarTitle: { fontFamily: fonts.bold, fontSize: 13, color: palette.ink },
  toolbarHint: { flexShrink: 1, fontFamily: fonts.regular, fontSize: 11, color: palette.muted },
  toolbar: { flexDirection: 'row', gap: 8 },
  tool: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 46, borderRadius: 14, borderWidth: 1, borderColor: line, backgroundColor: 'white' },
  toolIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  toolText: { fontFamily: fonts.bold, fontSize: 13, color: palette.ink },
});

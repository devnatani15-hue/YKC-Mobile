import { useMemo, useState, type ReactNode } from 'react';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fonts, palette } from '@/design-system/theme';
import {
  displayName,
  embedUrlFor,
  isEmbeddableVideoPreview,
  isVideoUrl,
  timeAgo,
  type FeedEventRef,
  type FeedItem,
  type FeedSharedPost,
  type FeedStoryRef,
  type LinkPreview,
  type PollData,
} from '../domain/activity-feed';
import { activeFeaturedConfig, featuredLink } from '../domain/featured';
import { findMentionPath, votePoll } from '../data/activity-feed-repository';
import { siteUrl } from '../data/web-api';
import { Avatar, errorMessage, feedColors, ui, useFeedLayout, useToast } from './feed-ui';
import { FeaturedLink, FeaturedPostCard } from './featured-post';
import { MediaSlot, PhotoCarousel, VideoCarousel } from './media';

const openUrl = (url: string) => { void Linking.openURL(url).catch(() => {}); };
/** Mentions are looked up on tap, so scrolling the feed costs no extra requests. */
const openMention = (mention: string) => {
  void findMentionPath(mention).then(path => { if (path) openUrl(siteUrl(path)); }).catch(() => {});
};
const TOKEN = /(https?:\/\/[^\s]+|@[A-Za-z][\w.'-]*(?:\s[A-Z][\w.'-]*)?)/g;

/** Post text with tappable links and highlighted @mentions; long posts fold behind "See more". */
export function RichText({ text, maxLines = 6, style }: { text: string; maxLines?: number; style?: object }) {
  const [expanded, setExpanded] = useState(false);
  const [overflow, setOverflow] = useState(false);
  const parts = useMemo(() => text.split(TOKEN).filter(Boolean), [text]);
  if (!text.trim()) return null;
  return <View>
    <Text
      style={[ui.body, style]}
      numberOfLines={expanded ? undefined : maxLines}
      onTextLayout={event => { if (!expanded) setOverflow(event.nativeEvent.lines.length > maxLines); }}
      selectable
    >
      {parts.map((part, index) => /^https?:\/\//.test(part)
        ? <Text key={index} style={ui.link} onPress={() => openUrl(part)} accessibilityRole="link">{part}</Text>
        : part.startsWith('@') ? <Text key={index} style={ui.link} onPress={() => openMention(part)} accessibilityRole="link">{part}</Text> : part)}
    </Text>
    {(overflow || (!expanded && text.length > 420)) && <Pressable onPress={() => setExpanded(v => !v)} hitSlop={8} accessibilityRole="button">
      <Text style={[ui.link, s.seeMore]}>{expanded ? 'See less' : 'See more'}</Text>
    </Pressable>}
  </View>;
}

/** Inner width of a feed card (inside its 14 pt padding); media in the main post bleeds to the card edge. */
function useMediaWidth() {
  return useFeedLayout().cardWidth - 28;
}

/** YouTube / Vimeo / TikTok / Instagram / Facebook links: thumbnail with play button that opens the video. */
function EmbeddedVideoCard({ preview }: { preview: LinkPreview }) {
  const width = useMediaWidth();
  const url = preview.url || embedUrlFor(preview) || '';
  return <Pressable onPress={() => openUrl(url)} accessibilityRole="button" accessibilityLabel={`Play video: ${preview.title || 'video'}`} style={[s.videoFrame, { width, height: width * 0.5625 }]}>
    {preview.image ? <Image source={{ uri: preview.image }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
    <View style={s.playOverlay}><View style={s.playButton}><Ionicons name="play" size={30} color="white" /></View></View>
    {preview.title ? <Text style={s.videoTitle} numberOfLines={2}>{preview.title}</Text> : null}
  </Pressable>;
}

function hostOf(url?: string) {
  return url?.match(/^https?:\/\/([^/?#]+)/i)?.[1]?.replace(/^www\./, '') ?? '';
}

export function LinkPreviewCard({ preview, hideImage }: { preview: LinkPreview; hideImage?: boolean }) {
  const width = useMediaWidth();
  if (!preview.url) return null;
  if (preview.embed_error) return <View style={s.notice}>
    <Text style={ui.caption}>{preview.embed_error}</Text>
    <Pressable onPress={() => openUrl(preview.url!)} accessibilityRole="link"><Text style={[ui.link, { fontSize: 13 }]}>Open original link</Text></Pressable>
  </View>;
  const host = hostOf(preview.url);
  return <Pressable onPress={() => openUrl(preview.url!)} accessibilityRole="link" style={s.linkCard}>
    {preview.image && !hideImage ? <Image source={{ uri: preview.image }} style={{ width: width - 2, height: (width - 2) * 0.52, backgroundColor: palette.mint }} resizeMode="cover" /> : null}
    <View style={s.linkBody}>
      <View style={s.row}>
        {!preview.image && preview.icon ? <Image source={{ uri: preview.icon }} style={s.favicon} /> : <Ionicons name="link" size={13} color={palette.muted} />}
        <Text style={[ui.caption, { flex: 1 }]} numberOfLines={1}>{host}</Text>
      </View>
      {preview.title && preview.title !== host ? <Text style={[ui.bold, s.linkTitle]} numberOfLines={2}>{preview.title}</Text> : null}
      {preview.description ? <Text style={ui.caption} numberOfLines={2}>{preview.description}</Text> : null}
    </View>
  </Pressable>;
}

export function PollView({ postId, initial, currentUserId }: { postId: string; initial: PollData; currentUserId: string }) {
  const [poll, setPoll] = useState(initial);
  const [voting, setVoting] = useState(false);
  const toast = useToast();
  const [source, setSource] = useState(initial);
  if (source !== initial) { setSource(initial); setPoll(initial); }
  const votesOf = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);
  const total = poll.options.reduce((sum, o) => sum + votesOf(o.votes).length, 0);
  const hasVoted = poll.options.some(o => votesOf(o.votes).includes(currentUserId));
  const closed = !!(poll.closing_date && new Date(poll.closing_date) < new Date());
  const showResults = hasVoted || closed || !poll.hide_results_until_vote;

  const vote = async (optionId: string) => {
    if (voting || closed || (!poll.multiple_choice && hasVoted)) return;
    const previous = poll;
    setVoting(true);
    setPoll(p => ({ ...p, options: p.options.map(o => o.id === optionId ? { ...o, votes: [...votesOf(o.votes), currentUserId] } : o) }));
    try {
      const result = await votePoll(postId, optionId);
      setPoll(p => ({ ...p, options: result.options }));
    } catch (error) {
      setPoll(previous);
      toast.show(errorMessage(error, 'Unable to vote. Please try again.'), 'error');
    } finally {
      setVoting(false);
    }
  };

  return <View style={s.poll}>
    {poll.question ? <Text style={[ui.bold, { fontSize: 15 }]}>{poll.question}</Text> : null}
    {poll.options.map(option => {
      const count = votesOf(option.votes).length;
      const pct = total ? Math.round((count / total) * 100) : 0;
      const chosen = votesOf(option.votes).includes(currentUserId);
      const canVote = !closed && !(!poll.multiple_choice && hasVoted) && !chosen;
      return <Pressable key={option.id} onPress={() => void vote(option.id)} disabled={!canVote || voting} accessibilityRole="button" accessibilityState={{ selected: chosen, disabled: !canVote }} accessibilityLabel={`${option.text}${showResults ? `, ${pct} percent` : ''}`} style={[s.pollOption, chosen && s.pollChosen]}>
        {showResults && <View style={[s.pollFill, { width: `${pct}%` }]} />}
        <Text style={[ui.body, { flex: 1, fontSize: 14 }, chosen && ui.bold]}>{option.text}</Text>
        {chosen && <Ionicons name="checkmark-circle" size={18} color={palette.teal} />}
        {showResults && <Text style={[ui.caption, ui.bold]}>{pct}% · {count}</Text>}
      </Pressable>;
    })}
    <Text style={ui.caption}>
      {total} {total === 1 ? 'vote' : 'votes'}
      {poll.multiple_choice ? ' · Multiple choice' : ''}
      {poll.closing_date ? ` · ${closed ? 'Ended' : 'Ends'} ${new Date(poll.closing_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : ''}
    </Text>
    {hasVoted && poll.follow_up_message ? <Text style={[ui.caption, { color: palette.teal }]}>{poll.follow_up_message}</Text> : null}
  </View>;
}

function Quote({ text, author, source }: { text: string; author?: string | null; source?: string | null }) {
  return <View style={s.quote}>
    <Text style={[ui.body, { fontStyle: 'italic', fontSize: 16 }]}>“{text}”</Text>
    {author ? <Text style={ui.caption}>— {author}{source ? `, ${source}` : ''}</Text> : null}
  </View>;
}

function CheckIn({ location }: { location: string }) {
  return <View style={s.row}><Ionicons name="location" size={16} color={palette.teal} /><Text style={[ui.caption, { color: palette.ink, flex: 1 }]}>{location}</Text></View>;
}

function StoryCard({ story }: { story: FeedStoryRef }) {
  const width = useMediaWidth();
  return <Pressable style={s.linkCard} accessibilityRole="link" onPress={() => openUrl(siteUrl(`/stories/${story.slug || story.id}`))}>
    {story.featured_image_url ? <Image source={{ uri: story.featured_image_url }} style={{ width: width - 2, height: (width - 2) * 0.5, backgroundColor: palette.mint }} /> : null}
    <View style={s.linkBody}>
      <Text style={[ui.caption, s.kicker]}>STORY</Text>
      <Text style={[ui.bold, s.linkTitle]} numberOfLines={2}>{story.title || 'Kindness story'}</Text>
      {story.excerpt ? <Text style={ui.caption} numberOfLines={3}>{story.excerpt}</Text> : null}
      <Text style={[ui.link, { fontSize: 13 }]}>Read story</Text>
    </View>
  </Pressable>;
}

function EventCard({ event }: { event: FeedEventRef }) {
  const width = useMediaWidth();
  const start = event.start_date ? new Date(event.start_date) : null;
  return <Pressable style={s.linkCard} accessibilityRole="link" onPress={() => openUrl(siteUrl(`/events/${event.id}`))}>
    {event.featured_image_url ? <Image source={{ uri: event.featured_image_url }} style={{ width: width - 2, height: (width - 2) * 0.5, backgroundColor: palette.mint }} /> : null}
    <View style={[s.linkBody, s.row, { alignItems: 'flex-start', gap: 12 }]}>
      {start && <View style={s.dateBadge}>
        <Text style={s.dateMonth}>{start.toLocaleDateString(undefined, { month: 'short' }).toUpperCase()}</Text>
        <Text style={s.dateDay}>{start.getDate()}</Text>
      </View>}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[ui.bold, s.linkTitle]} numberOfLines={2}>{event.title || 'Event'}</Text>
        {start && <Text style={ui.caption}>{start.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</Text>}
        {event.location ? <Text style={ui.caption} numberOfLines={1}>{event.location}</Text> : null}
        {event.attendee_count ? <Text style={ui.caption}>{event.attendee_count} going</Text> : null}
      </View>
    </View>
  </Pressable>;
}

function SharedPost({ post, currentUserId, interactions }: { post: FeedSharedPost; currentUserId: string; interactions: MediaInteractions }) {
  return <View style={s.shared}>
    <View style={[s.row, { gap: 8 }]}>
      <Avatar uri={post.author.avatar_url} name={displayName(post.author)} size={28} />
      <View style={{ flex: 1 }}>
        <Text style={[ui.bold, { fontSize: 13 }]} numberOfLines={1}>{displayName(post.author)}</Text>
        {post.created_at ? <Text style={ui.caption}>{timeAgo(post.created_at)}</Text> : null}
      </View>
    </View>
    <MediaAndBody
      postId={post.id}
      currentUserId={currentUserId}
      content={post.content}
      mediaUrls={post.media_urls}
      linkPreview={post.link_preview ?? null}
      poll={post.poll_data ?? null}
      quote={post.quote_text ? { text: post.quote_text, author: post.quote_author, source: post.quote_source } : null}
      checkIn={post.check_in_location ?? null}
      story={post.story ?? null}
      event={post.event ?? null}
      interactions={interactions}
      nested
    />
  </View>;
}

function CommunityHelp({ item }: { item: FeedItem }) {
  const completed = item.help_listing_status === 'completed';
  return <View style={s.help}>
    <View style={[s.row, { flexWrap: 'wrap', gap: 6 }]}>
      <View style={[s.chip, completed && { backgroundColor: '#E5E7EB' }]}><Text style={s.chipText}>{completed ? 'Completed' : 'Community Help'}</Text></View>
      {item.help_urgency ? <View style={[s.chip, { backgroundColor: '#FEF3C7' }]}><Text style={[s.chipText, { color: feedColors.amber }]}>{item.help_urgency}</Text></View> : null}
    </View>
    {item.help_title ? <Text style={[ui.bold, { fontSize: 16 }]}>{item.help_title}</Text> : null}
    {item.help_category ? <Text style={ui.caption}>{item.help_category.replace(/[_-]/g, ' ')}</Text> : null}
    {item.help_location ? <CheckIn location={item.help_location} /> : null}
    {item.help_expires_at ? <Text style={ui.caption}>Expires {new Date(item.help_expires_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</Text> : null}
    <Pressable onPress={() => openUrl(siteUrl(`/post/${item.id}`))} accessibilityRole="link"><Text style={[ui.link, { fontSize: 13 }]}>View listing details</Text></Pressable>
  </View>;
}

interface BodyProps {
  postId: string;
  currentUserId: string;
  content: string | null;
  mediaUrls: string[] | null;
  linkPreview: LinkPreview | null;
  poll: PollData | null;
  quote: { text: string; author?: string | null; source?: string | null } | null;
  checkIn: string | null;
  story: FeedStoryRef | null;
  event: FeedEventRef | null;
  videosOnly?: boolean;
  interactions: MediaInteractions;
  /** Inside a shared-post frame: media stays inside the frame instead of reaching the card edge. */
  nested?: boolean;
}

export interface MediaInteractions {
  /** Post whose playback slot the videos use (the outer post for shared posts). */
  playbackKey: string;
  onDoubleTapLike: () => void;
  onOpenVideos: () => void;
}

function MediaAndBody({ postId, currentUserId, content, mediaUrls, linkPreview, poll, quote, checkIn, story, event, videosOnly, interactions, nested }: BodyProps) {
  const { cardWidth } = useFeedLayout();
  const media = mediaUrls ?? [];
  const videos = media.filter(isVideoUrl);
  const photos = videosOnly ? [] : media.filter(url => !isVideoUrl(url));
  const embeddable = isEmbeddableVideoPreview(linkPreview);
  // Same as web: drop the video URL from the caption when the player or fallback shows it.
  const caption = (embeddable || linkPreview?.embed_error) && linkPreview?.url
    ? (content || '').replace(linkPreview.url, '').trim()
    : (content || '').trim();
  const previewImageInMedia = !!linkPreview?.image && media.some(url => url.split('?')[0] === linkPreview.image?.split('?')[0]);
  return <View style={{ gap: 10 }}>
    {quote ? <Quote {...quote} /> : null}
    {caption ? <RichText text={caption} /> : null}
    {checkIn ? <CheckIn location={checkIn} /> : null}
    {videos.length ? <Bleed on={!nested}>
      <VideoCarousel urls={videos} postId={interactions.playbackKey} width={nested ? cardWidth - 54 : cardWidth} onDoubleTap={interactions.onDoubleTapLike} onExpand={interactions.onOpenVideos} />
    </Bleed> : null}
    {photos.length ? <Bleed on={!nested}><PhotoCarousel urls={photos} width={nested ? cardWidth - 54 : cardWidth} onDoubleTap={interactions.onDoubleTapLike} /></Bleed> : null}
    {poll?.options?.length ? <PollView postId={postId} initial={poll} currentUserId={currentUserId} /> : null}
    {linkPreview?.url ? (embeddable ? <EmbeddedVideoCard preview={linkPreview} /> : <LinkPreviewCard preview={linkPreview} hideImage={previewImageInMedia} />) : null}
    {story ? <StoryCard story={story} /> : null}
    {event ? <EventCard event={event} /> : null}
  </View>;
}

function Bleed({ on, children }: { on: boolean; children: ReactNode }) {
  return on ? <MediaSlot>{children}</MediaSlot> : <>{children}</>;
}

export function PostBody({ item, currentUserId, videosOnly, interactions }: { item: FeedItem; currentUserId: string; videosOnly?: boolean; interactions: MediaInteractions }) {
  const isHelp = item.listing_surface === 'community_help';
  const meta = item.featured_meta ?? {};
  const featured = videosOnly ? null : activeFeaturedConfig(item);
  const featuredImage = featured ? meta.image?.trim() || item.media_urls?.find(url => !isVideoUrl(url)) || null : null;
  // Featured but without a card (category turned it off, or it expired): keep just the link.
  const plainLink = !featured && item.is_page_featured ? featuredLink(meta.link) ?? featuredLink(item.link_preview?.url) : null;
  return <View style={{ gap: 10 }}>
    {isHelp ? <CommunityHelp item={item} /> : null}
    <MediaAndBody
      postId={item.id}
      currentUserId={currentUserId}
      content={isHelp ? (item.help_description || item.content) : item.content}
      mediaUrls={featuredImage ? (item.media_urls ?? []).filter(url => url !== featuredImage) : item.media_urls}
      linkPreview={item.link_preview}
      poll={item.poll_data}
      quote={item.quote_text ? { text: item.quote_text, author: item.quote_author, source: item.quote_source } : null}
      checkIn={item.check_in_location}
      story={item.story}
      event={item.event}
      videosOnly={videosOnly}
      interactions={interactions}
    />
    {featured ? <FeaturedPostCard config={featured} meta={meta} image={featuredImage} /> : plainLink ? <FeaturedLink url={plainLink} /> : null}
    {item.shared_post ? <SharedPost post={item.shared_post} currentUserId={currentUserId} interactions={interactions} /> : null}
  </View>;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  seeMore: { fontSize: 14, marginTop: 4 },
  videoFrame: { borderRadius: 12, overflow: 'hidden', backgroundColor: 'black', alignSelf: 'center' },
  playOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: '#00000033' },
  playButton: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#000000AA', alignItems: 'center', justifyContent: 'center', paddingLeft: 4 },
  videoTitle: { position: 'absolute', left: 12, right: 12, bottom: 10, fontFamily: fonts.bold, color: 'white', fontSize: 13, textShadowColor: '#000', textShadowRadius: 4 },
  notice: { backgroundColor: palette.background, borderRadius: 12, padding: 12, gap: 6 },
  linkCard: { borderWidth: 1, borderColor: palette.border, borderRadius: 12, overflow: 'hidden', backgroundColor: 'white' },
  linkBody: { padding: 12, gap: 4 },
  linkTitle: { fontSize: 14, lineHeight: 20 },
  favicon: { width: 14, height: 14, borderRadius: 3 },
  kicker: { fontFamily: fonts.bold, color: palette.teal, letterSpacing: 0.6 },
  poll: { gap: 8, padding: 12, borderRadius: 12, backgroundColor: palette.background },
  pollOption: { minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: palette.border, backgroundColor: 'white', paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 8, overflow: 'hidden' },
  pollChosen: { borderColor: palette.teal },
  pollFill: { position: 'absolute', top: 0, left: 0, bottom: 0, backgroundColor: palette.mint },
  quote: { borderLeftWidth: 4, borderLeftColor: feedColors.secondary, backgroundColor: '#FFF8E8', borderRadius: 8, padding: 12, gap: 4 },
  shared: { borderWidth: 1, borderColor: palette.border, borderRadius: 12, padding: 12, gap: 10 },
  help: { gap: 6, padding: 12, borderRadius: 12, backgroundColor: '#F4FBFA', borderWidth: 1, borderColor: palette.mint },
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, backgroundColor: palette.mint },
  chipText: { fontFamily: fonts.bold, fontSize: 11, color: palette.teal, textTransform: 'capitalize' },
  dateBadge: { width: 48, borderRadius: 10, backgroundColor: palette.mint, alignItems: 'center', paddingVertical: 6 },
  dateMonth: { fontFamily: fonts.bold, fontSize: 11, color: palette.teal },
  dateDay: { fontFamily: fonts.bold, fontSize: 20, color: palette.ink },
});

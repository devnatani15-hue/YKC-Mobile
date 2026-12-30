/**
 * Activity Feed post composer rules, ported from the web's
 * components/feed/UnifiedPostComposer.tsx (context "feed", activityFeedLayout).
 */
import { isEmbeddableVideoPreview, type LinkPreview } from '@/features/feed/domain/activity-feed';

export type PostMode = 'regular' | 'quote' | 'check_in';

export interface ComposerTopic {
  id: string;
  name: string;
  slug: string;
  color?: string | null;
  description?: string | null;
  requires_location?: boolean;
}

/** web: components/common/VisibilitySelector.tsx (feed context, all four options). */
export type Visibility = 'public' | 'members' | 'connections' | 'only_me';
export const VISIBILITY_OPTIONS: { value: Visibility; label: string; description: string; icon: 'globe-outline' | 'people-outline' | 'people-circle-outline' | 'lock-closed-outline' }[] = [
  { value: 'public', label: 'Public', description: 'Anyone can see this post', icon: 'globe-outline' },
  { value: 'members', label: 'Members', description: 'Only logged-in members', icon: 'people-outline' },
  { value: 'connections', label: 'Connections', description: 'Only your connections', icon: 'people-circle-outline' },
  { value: 'only_me', label: 'Only Me', description: 'Only you can see this', icon: 'lock-closed-outline' },
];

export interface ComposerPollOption { id: string; text: string }
export const DEFAULT_POLL_OPTIONS: ComposerPollOption[] = [{ id: '1', text: '' }, { id: '2', text: '' }];
export const MAX_POLL_OPTIONS = 6;

export interface PollDraft {
  show: boolean;
  question: string;
  options: ComposerPollOption[];
  closingDate: Date | null;
  allowAddOptions: boolean;
  hideResults: boolean;
  followUp: string;
}

export const emptyPoll = (): PollDraft => ({
  show: false, question: '', options: DEFAULT_POLL_OPTIONS, closingDate: null,
  allowAddOptions: false, hideResults: false, followUp: '',
});

/** Same payload as the web's buildPollData; null unless there is a question and two options. */
export function buildPollData(poll: PollDraft) {
  if (!poll.show || !poll.question.trim()) return null;
  const valid = poll.options.filter(o => o.text.trim());
  if (valid.length < 2) return null;
  return {
    question: poll.question.trim(),
    options: valid.map(o => ({ id: o.id, text: o.text.trim(), votes: 0 })),
    multiple_choice: false,
    closing_date: poll.closingDate ? poll.closingDate.toISOString() : null,
    allow_add_options: poll.allowAddOptions,
    hide_results_until_vote: poll.hideResults,
    follow_up_message: poll.followUp.trim() || null,
  };
}

/** A photo or video picked from the phone, waiting to be uploaded. */
export interface PickedMedia {
  uri: string;
  name: string;
  mimeType: string;
  size: number | null;
  kind: 'image' | 'video';
  /** Set when the video was made in the reel maker. `cover` is a JPEG on this phone. */
  reel?: { projectId: string; cover: string };
}

/** A city chosen from the Google suggestions (web: FeedCityField / StoryLocationField). */
export interface CityChoice { placeId: string; label: string }
export interface CityField { text: string; location: CityChoice | null }
export const emptyCity: CityField = { text: '', location: null };
/** The field holds text that wasn't chosen from the suggestions. */
export const cityNeedsSelection = (city: CityField) => !city.location && city.text.trim() !== '';

export interface CheckInPlace {
  location: string;
  coordinates: { lat: number; lng: number } | null;
  placeId: string;
}

export const VIDEO_LINK_PLATFORMS_LABEL = 'YouTube, Vimeo, TikTok, Instagram or Facebook';

export function isInstagramPostUrl(url: string): boolean {
  return /instagram\.com\/(?:[^/]+\/)?(?:p|reel|reels|tv)\/[A-Za-z0-9_-]+/i.test(url) || /instagram\.com\/share\//i.test(url);
}

/** Video hosts get no domain-only fallback card: they keep their own validation (web: basicLinkPreview). */
export function isVideoHost(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '').toLowerCase();
    return /(^|\.)(youtube\.com|youtu\.be|vimeo\.com|tiktok\.com|instagram\.com|facebook\.com|fb\.watch|fb\.com)$/.test(host);
  } catch {
    return false;
  }
}

/** Whether Post is enabled: same conditions as the web composer's canSubmit. */
export function canSubmitPost(input: {
  mode: PostMode;
  content: string;
  mediaCount: number;
  pollShown: boolean;
  linkPreview: LinkPreview | null;
  quoteText: string;
  checkInLocation: string;
  hasTopic: boolean;
  cityInvalid: boolean;
  videoPending: boolean;
  contentLinkError: boolean;
}) {
  if (input.cityInvalid || !input.hasTopic || input.videoPending || input.contentLinkError) return false;
  if (input.mode === 'quote') return !!input.quoteText.trim();
  if (input.mode === 'check_in') return !!input.checkInLocation.trim();
  return !!(input.content.trim() || input.mediaCount > 0 || input.pollShown || isEmbeddableVideoPreview(input.linkPreview));
}

const ascii = (bytes: Uint8Array, start: number, end: number) => String.fromCharCode(...bytes.slice(start, end));

/** web: lib/security/file-validation.ts detectMediaType — the real type from the leading bytes. */
function detectMediaType(b: Uint8Array): 'image' | 'video' | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image';
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return 'image';
  if (ascii(b, 0, 4) === 'GIF8') return 'image';
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP') return 'image';
  if (ascii(b, 4, 8) === 'ftyp') return /^(heic|heix|mif1|msf1|avif)/.test(ascii(b, 8, 12)) ? null : 'video';
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'video';
  if (ascii(b, 0, 4) === 'OggS') return 'video';
  return null;
}

const SNIFFABLE = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'video/mp4', 'video/quicktime', 'video/x-m4v', 'video/webm', 'video/ogg']);

/** web: findDisguisedMediaError — only rejects files whose bytes don't match a sniffable declared type. */
export function disguisedMediaError(name: string, mimeType: string, bytes: Uint8Array): string | null {
  if (!SNIFFABLE.has(mimeType)) return null;
  if (bytes.length === 0) return `“${name}” is empty.`;
  if (detectMediaType(bytes.slice(0, 32))) return null;
  return `“${name}” is not a valid image or video. Please upload a JPEG, PNG, GIF, WebP, MP4, WebM or MOV file.`;
}

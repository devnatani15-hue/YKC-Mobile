import { NO_LOOK, lookMatrix, type ReelLook } from './reel-look';
import type { ReelSpec } from '../../../../modules/reel-editor';

/** Reel maker rules (web: lib/create-video/types.ts), for a phone: always a 9:16 frame. Times are in seconds. */
export const REEL_WIDTH = 720;
export const REEL_HEIGHT = 1280;
export const REEL_RATIO = REEL_WIDTH / REEL_HEIGHT;
export const MAX_REEL_SECONDS = 60;
export const MIN_CLIP_SECONDS = 0.5;
/** Rounding slack, so a reel trimmed to exactly 1:00 is never refused. */
const LIMIT_SLACK = 0.1;

export interface ReelClipDraft {
  id: string;
  uri: string;
  duration: number;
  start: number;
  end: number;
  speed: number;
  sound: boolean;
  fit: 'fill' | 'fit';
  thumbs: string[];
}
export interface ReelText {
  id: string;
  kind: 'text' | 'sticker';
  text: string;
  /** Centre, as a fraction of the frame. */
  cx: number;
  cy: number;
  /** Font size as a fraction of the frame width. */
  size: number;
  /** Degrees, clockwise. */
  angle: number;
  color: string;
  background: string | null;
  /** 1 = solid box, less = see-through. */
  boxOpacity: number;
  font: ReelFont;
  align: 'left' | 'center' | 'right';
  /** When it shows, in seconds of the finished reel. No end = until the reel ends. */
  start: number;
  end: number | null;
}
export interface ReelMusic { uri: string; name: string; duration: number; offset: number; volume: number }
export interface ReelProject {
  id: string; clips: ReelClipDraft[]; texts: ReelText[]; music: ReelMusic | null;
  /** Sound of the clips themselves, 0–1. */
  volume: number;
  look: ReelLook;
}

let sequence = 0;
export const newId = () => `${Date.now().toString(36)}-${(sequence++).toString(36)}`;
export const emptyReel = (): ReelProject => ({ id: newId(), clips: [], texts: [], music: null, volume: 1, look: NO_LOOK });

export const SPEEDS = [0.3, 0.5, 1, 1.5, 2, 3] as const;
/** Smallest and largest font size, as a fraction of the frame width. */
export const SIZE_LIMITS = { text: [0.035, 0.32], sticker: [0.07, 0.9] } as const;
/** Same names in ReelExporter.kt and ReelComposer.swift. */
export const REEL_FONTS = [{ id: 'classic', label: 'Classic' }, { id: 'clean', label: 'Clean' }, { id: 'elegant', label: 'Elegant' }, { id: 'typewriter', label: 'Typewriter' }, { id: 'script', label: 'Script' }] as const;
export type ReelFont = (typeof REEL_FONTS)[number]['id'];
export const TEXT_COLORS = [
  { name: 'White', value: '#FFFFFF' }, { name: 'Black', value: '#111111' }, { name: 'Gold', value: '#F2B84B' }, { name: 'Orange', value: '#F97316' },
  { name: 'Red', value: '#E5484D' }, { name: 'Pink', value: '#F472B6' }, { name: 'Purple', value: '#8B5CF6' }, { name: 'Blue', value: '#3B82F6' },
  { name: 'Teal', value: '#0F8A86' }, { name: 'Green', value: '#22C55E' }, { name: 'Cream', value: '#FDF3D7' }, { name: 'Brown', value: '#7C4A2D' },
] as const;
export const STICKERS = [
  '💛', '❤️', '🧡', '💚', '💙', '💜', '🤍', '💖', '🙏', '🤝', '👏', '🙌', '💪', '🫶', '👍', '✌️',
  '😊', '😂', '🥰', '😍', '🥹', '😎', '🤗', '😇', '🎉', '🎈', '🎁', '🏆', '🌟', '✨', '🔥', '💯',
  '🌱', '🌸', '🌻', '🌈', '☀️', '🌍', '🕊️', '🦋', '🎵', '📣', '📍', '⏰', '☕', '🍲', '📚', '🐶',
];
export const PHRASES = ['Be kind', 'Thank you', 'Spread love', 'Kindness matters', 'You’ve got this', 'Better together', 'Pay it forward', 'Good deed done'];
/** A readable box behind the text: dark behind light colours, light behind dark ones. */
export const boxFor = (color: string) => (['#111111', '#0F8A86', '#7C4A2D', '#8B5CF6', '#3B82F6'].includes(color) ? '#FFFFFF' : '#111111');

export const clipSeconds = (clip: ReelClipDraft) => (clip.end - clip.start) / clip.speed;
export const reelSeconds = (project: ReelProject) => project.clips.reduce((sum, clip) => sum + clipSeconds(clip), 0);
export const isTooLong = (project: ReelProject) => reelSeconds(project) > MAX_REEL_SECONDS + LIMIT_SLACK;

/** Which clip is on screen at a moment of the reel, and where in that clip's own video. */
export function locate(project: ReelProject, seconds: number) {
  let before = 0;
  for (let index = 0; index < project.clips.length; index++) {
    const clip = project.clips[index];
    const length = clipSeconds(clip);
    if (seconds < before + length || index === project.clips.length - 1) {
      return { index, at: Math.min(clip.end, Math.max(clip.start, clip.start + (seconds - before) * clip.speed)) };
    }
    before += length;
  }
  return { index: 0, at: 0 };
}

/** Cuts a clip in two at a moment of its own video. Null when a part would be too short. */
export function splitClip(project: ReelProject, id: string, at: number): ReelProject | null {
  const clip = project.clips.find(c => c.id === id);
  if (!clip || at - clip.start < MIN_CLIP_SECONDS || clip.end - at < MIN_CLIP_SECONDS) return null;
  return { ...project, clips: project.clips.flatMap(c => (c.id === id ? [{ ...c, end: at }, { ...c, id: newId(), start: at }] : [c])) };
}

export const isShown = (item: ReelText, seconds: number) => seconds >= item.start - 0.02 && (item.end === null || seconds < item.end);

export function formatSeconds(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds + 0.05));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** Evenly spread moments, away from the very first and last frame. */
export const spread = (from: number, to: number, count: number) =>
  Array.from({ length: count }, (_, i) => from + ((to - from) * (i + 0.5)) / count);

export function toSpec(project: ReelProject): ReelSpec {
  return {
    width: REEL_WIDTH,
    height: REEL_HEIGHT,
    clips: project.clips.map(({ uri, start, end, speed, sound, fit }) => ({ uri, start, end, speed, fit, volume: sound ? project.volume : 0 })),
    overlays: project.texts.map(({ id: _id, kind: _kind, ...item }) => item),
    music: project.music && { uri: project.music.uri, offset: project.music.offset, volume: project.music.volume },
    colors: lookMatrix(project.look),
  };
}

/**
 * Storage names for a reel (web: lib/create-video/poster.ts). Posts keep only the video's address, so the
 * cover is found by name: `<name>.r9x16.cv.mp4` has its cover beside it as `<name>.r9x16.cv.jpg`.
 */
export const reelPaths = (base: string) => ({ video: `${base}.r9x16.cv.mp4`, cover: `${base}.r9x16.cv.jpg` });

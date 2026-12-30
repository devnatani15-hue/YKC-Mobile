import { requireOptionalNativeModule, type NativeModule } from 'expo';

export interface ReelClip {
  uri: string;
  /** Part of the source that plays, in seconds. */
  start: number;
  end: number;
  speed: number;
  /** 0–1. */
  volume: number;
  /** fill = crop to the frame, fit = whole picture with black bars. */
  fit: 'fill' | 'fit';
}

/** Text or an emoji. Sizes and positions are fractions of the frame, so they match any preview size. */
export interface ReelOverlay {
  text: string;
  /** Centre: cx of the width, cy of the height. */
  cx: number;
  cy: number;
  /** Font size as a fraction of the frame width. */
  size: number;
  /** Degrees, clockwise. */
  angle: number;
  color: string;
  background: string | null;
  boxOpacity: number;
  font: string;
  align: 'left' | 'center' | 'right';
  /** Seconds of the finished reel; no end = until it ends. */
  start: number;
  end: number | null;
}

export interface ReelSpec {
  width: number;
  height: number;
  clips: ReelClip[];
  overlays: ReelOverlay[];
  /** Repeats until the reel ends. `offset` skips the start of the song. */
  music: { uri: string; offset: number; volume: number } | null;
  /** Colour filter for the whole reel: red, green and blue rows of [r, g, b, offset], colours 0–1. */
  colors: number[] | null;
}

export interface MediaInfo { duration: number; width: number; height: number; hasVideo: boolean }

declare class ReelEditorModule extends NativeModule<{ onProgress: (event: { progress: number }) => void }> {
  /** Goes up when the app needs newer native code. Missing in the first builds. */
  version?: number;
  /** Length in seconds and upright size. */
  probe(uri: string): Promise<MediaInfo>;
  /** JPEG stills at the given seconds, in the same order. */
  frames(uri: string, times: number[], maxSide: number): Promise<string[]>;
  /** Renders the MP4 and returns its file URI. Rejects with code ERR_REEL_CANCELLED after cancel(). */
  exportReel(spec: ReelSpec): Promise<string>;
  cancel(): Promise<void>;
}

const VERSION = 2;
const installed = requireOptionalNativeModule<ReelEditorModule>('ReelEditor');
/** Null on web and in app builds whose native half is missing or too old for this code. */
export const ReelEditor = installed && (installed.version ?? 1) >= VERSION ? installed : null;

/**
 * Colour filters for a reel. One list of steps drives both the live preview (React Native's `filter` style) and
 * the finished video (a colour matrix), so they match. Presets are the website's (lib/create-video/effects.ts).
 */
type Step = { brightness: number } | { contrast: number } | { saturate: number } | { sepia: number } | { grayscale: number } | { hueRotate: number };

export const FILTERS = [
  { id: 'none', label: 'Normal', steps: [] },
  { id: 'warm', label: 'Warm', steps: [{ sepia: 0.25 }, { saturate: 1.3 }, { hueRotate: -10 }] },
  { id: 'cool', label: 'Cool', steps: [{ saturate: 1.1 }, { hueRotate: 15 }, { brightness: 1.03 }] },
  { id: 'vivid', label: 'Vivid', steps: [{ saturate: 1.6 }, { contrast: 1.1 }] },
  { id: 'sunny', label: 'Sunny', steps: [{ brightness: 1.08 }, { saturate: 1.25 }, { sepia: 0.12 }] },
  { id: 'mono', label: 'Mono', steps: [{ grayscale: 1 }] },
  { id: 'fade', label: 'Fade', steps: [{ contrast: 0.85 }, { brightness: 1.1 }, { saturate: 0.8 }] },
  { id: 'film', label: 'Film', steps: [{ sepia: 0.35 }, { contrast: 1.1 }] },
  { id: 'punch', label: 'Punch', steps: [{ contrast: 1.25 }, { saturate: 1.25 }] },
  { id: 'dusk', label: 'Dusk', steps: [{ hueRotate: -18 }, { contrast: 1.08 }, { brightness: 0.9 }] },
] as const satisfies readonly { id: string; label: string; steps: readonly Step[] }[];
export type FilterId = (typeof FILTERS)[number]['id'];

export interface ReelLook {
  filter: FilterId;
  /** 0–1: how much of the filter is applied. */
  strength: number;
  /** 1 = unchanged. */
  brightness: number;
  contrast: number;
  saturate: number;
}
export const NO_LOOK: ReelLook = { filter: 'none', strength: 1, brightness: 1, contrast: 1, saturate: 1 };

const NEUTRAL: Record<string, number> = { brightness: 1, contrast: 1, saturate: 1, sepia: 0, grayscale: 0, hueRotate: 0 };

export function lookSteps(look: ReelLook): [name: string, amount: number][] {
  const preset = (FILTERS.find(f => f.id === look.filter)?.steps ?? []).flatMap(step => Object.entries(step) as [string, number][]);
  return [
    ...preset.map(([name, amount]): [string, number] => [name, NEUTRAL[name] + (amount - NEUTRAL[name]) * look.strength]),
    ['brightness', look.brightness] as [string, number], ['contrast', look.contrast] as [string, number], ['saturate', look.saturate] as [string, number],
  ].filter(([name, amount]) => Math.abs(amount - NEUTRAL[name]) > 0.001);
}

/** For a View's `filter` style. */
export const lookStyle = (look: ReelLook) => lookSteps(look).map(([name, amount]) => ({ [name]: name === 'hueRotate' ? `${amount}deg` : amount })) as unknown as { brightness: number }[];

/** Rows of [r, g, b, offset] (https://www.w3.org/TR/filter-effects-1/#ShorthandEquivalents). */
function stepMatrix(name: string, n: number): number[] {
  switch (name) {
    case 'brightness': return [n, 0, 0, 0, 0, n, 0, 0, 0, 0, n, 0];
    case 'contrast': { const o = (1 - n) / 2; return [n, 0, 0, o, 0, n, 0, o, 0, 0, n, o]; }
    case 'grayscale': return stepMatrix('saturate', 1 - n);
    case 'sepia': {
      const k = 1 - n;
      return [
        0.393 + 0.607 * k, 0.769 - 0.769 * k, 0.189 - 0.189 * k, 0,
        0.349 - 0.349 * k, 0.686 + 0.314 * k, 0.168 - 0.168 * k, 0,
        0.272 - 0.272 * k, 0.534 - 0.534 * k, 0.131 + 0.869 * k, 0,
      ];
    }
    case 'hueRotate': {
      const c = Math.cos((n * Math.PI) / 180), s = Math.sin((n * Math.PI) / 180);
      return [
        0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928, 0,
        0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283, 0,
        0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072, 0,
      ];
    }
    default: return [ // saturate
      0.213 + 0.787 * n, 0.715 - 0.715 * n, 0.072 - 0.072 * n, 0,
      0.213 - 0.213 * n, 0.715 + 0.285 * n, 0.072 - 0.072 * n, 0,
      0.213 - 0.213 * n, 0.715 - 0.715 * n, 0.072 + 0.928 * n, 0,
    ];
  }
}

/** `next` applied after `first`. */
const combine = (next: number[], first: number[]) => [0, 1, 2].flatMap(row => [0, 1, 2, 3].map(col =>
  [0, 1, 2].reduce((sum, k) => sum + next[row * 4 + k] * first[k * 4 + col], col === 3 ? next[row * 4 + 3] : 0)));

/** All steps as one matrix for the exporter, or null when nothing changes. */
export function lookMatrix(look: ReelLook): number[] | null {
  const steps = lookSteps(look);
  return steps.length ? steps.map(([name, amount]) => stepMatrix(name, amount)).reduce((all, step) => combine(step, all)) : null;
}

import { useCallback, useState } from 'react';

const STEPS = 60;
const MERGE_MS = 1200;

/** State with undo and redo. Quick changes with the same `group` (a slider being dragged) count as one step. */
export function useHistory<T>(initial: () => T) {
  const [history, setHistory] = useState(() => ({ past: [] as T[], now: initial(), future: [] as T[], group: '', at: 0 }));
  const change = useCallback((update: (value: T) => T, group = '') => {
    const at = Date.now();
    setHistory(h => {
      const now = update(h.now);
      if (now === h.now) return h;
      const merge = !!group && group === h.group && at - h.at < MERGE_MS;
      return { past: merge ? h.past : [...h.past, h.now].slice(-STEPS), now, future: [], group, at };
    });
  }, []);
  const undo = useCallback(() => setHistory(h => (h.past.length ? { past: h.past.slice(0, -1), now: h.past[h.past.length - 1], future: [h.now, ...h.future], group: '', at: 0 } : h)), []);
  const redo = useCallback(() => setHistory(h => (h.future.length ? { past: [...h.past, h.now], now: h.future[0], future: h.future.slice(1), group: '', at: 0 } : h)), []);
  return { value: history.now, previous: history.past[history.past.length - 1], change, undo, redo, canUndo: history.past.length > 0, canRedo: history.future.length > 0 };
}

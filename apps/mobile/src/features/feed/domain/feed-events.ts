/**
 * App-wide "the feed changed" signal (web: lib/feed/refresh-events.ts notifyFeedRefresh).
 * The post composer fires it after publishing; the Activity Feed reloads and shows the message.
 */
type Listener = (message?: string) => void;
const listeners = new Set<Listener>();

export function notifyFeedRefresh(message?: string) {
  listeners.forEach(listener => listener(message));
}

export function onFeedRefresh(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

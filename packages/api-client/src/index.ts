import type { CursorPage, FeedPost } from '@ykc/types';
export interface ApiClientOptions { baseUrl: string; getAccessToken: () => Promise<string | null>; }
export function createApiClient({ baseUrl, getAccessToken }: ApiClientOptions) {
  const url = new URL(baseUrl);
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) {
    throw new Error('Remote APIs must use HTTPS');
  }
  async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
    const token = await getAccessToken();
    const response = await fetch(`${baseUrl.replace(/\/$/, '')}/api/v1${path}`, {
      signal, headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    if (!response.ok) throw new Error(`Request failed (${response.status})`);
    return response.json() as Promise<T>;
  }
  return { getFeed: (signal?: AbortSignal) => get<CursorPage<FeedPost>>('/feed', signal) };
}
// Proposed contract only. Generate and validate against approved OpenAPI before integration.

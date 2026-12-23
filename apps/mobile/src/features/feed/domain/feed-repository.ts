import type { CursorPage, FeedPost } from '@ykc/types';
export interface FeedRepository { list(signal?: AbortSignal): Promise<CursorPage<FeedPost>>; }

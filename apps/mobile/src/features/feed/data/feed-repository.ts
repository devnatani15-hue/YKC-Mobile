import type { createApiClient } from '@ykc/api-client';
import type { FeedRepository } from '../domain/feed-repository';
export const createFeedRepository = (client: ReturnType<typeof createApiClient>): FeedRepository => ({ list: client.getFeed });

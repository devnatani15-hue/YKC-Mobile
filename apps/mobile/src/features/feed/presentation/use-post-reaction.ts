import { applyReaction, type FeedItem } from '../domain/activity-feed';
import { reactToPost } from '../data/activity-feed-repository';
import { errorMessage, useToast } from './feed-ui';
import { haptic } from './media';

/**
 * Reacting to a post, shared by feed cards and full-screen Videos: optimistic update,
 * then the web /api/posts/:id/react route (points + notifications), rolled back on failure.
 */
export function usePostReaction(post: FeedItem, currentUserId: string, update: (changes: Partial<FeedItem>) => void) {
  const toast = useToast();
  const react = async (type: string) => {
    const current = post;
    haptic.like();
    const before = { reaction_summary: current.reaction_summary, user_reaction: current.user_reaction };
    update(applyReaction(current, type));
    try {
      const { reactions } = await reactToPost(current.id, type);
      const summary: Record<string, number> = {};
      for (const r of reactions) summary[r.reaction_type] = (summary[r.reaction_type] ?? 0) + 1;
      update({ reaction_summary: summary, user_reaction: reactions.find(r => r.user_id === currentUserId)?.reaction_type ?? null });
    } catch (error) {
      update(before);
      toast.show(errorMessage(error, 'Unable to react. Please try again.'), 'error');
    }
  };

  /** Double tap: Instagram never removes a like this way, so only react when there is none yet. */
  const doubleTapLove = () => {
    if (!post.user_reaction) void react('love');
  };

  return { react, doubleTapLove };
}

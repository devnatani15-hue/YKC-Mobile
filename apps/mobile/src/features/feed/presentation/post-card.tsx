import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fonts, palette } from '@/design-system/theme';
import {
  REACTIONS,
  REPORT_REASONS,
  SNOOZE_DAYS,
  displayName,
  reactionFor,
  timeAgo,
  totalReactions,
  type FeedItem,
  type PostViewerState,
} from '../domain/activity-feed';
import {
  checkShareStatus,
  deletePost,
  fetchPostViewerState,
  hidePost,
  reportPost,
  repostToFeed,
  savePost,
  setCommentsEnabled,
  snoozeMember,
  togglePin,
  unfollowMember,
  unfollowPage,
  unhidePost,
  unsavePost,
  unsnoozeMember,
} from '../data/activity-feed-repository';
import { siteUrl } from '../data/web-api';
import { CommentsSheet } from './comments-sheet';
import { EditPostSheet } from './edit-post-sheet';
import { ReactionsSheet } from './reactions-sheet';
import { Avatar, Sheet, SheetItem, confirmAction, errorMessage, feedColors, ui, useToast } from './feed-ui';
import { PostBody } from './post-content';
import { haptic } from './media';
import { usePostReaction } from './use-post-reaction';

export interface FeedCardControls {
  /** Hide every post from this member on screen (snooze), or bring them back (undo). */
  setMemberSnoozed: (memberId: string, snoozed: boolean) => void;
  setMemberUnfollowed: (memberId: string) => void;
  setPageUnfollowed: (pageId: string) => void;
  onPostChanged: (postId: string, changes: Partial<FeedItem>) => void;
  onPostRemoved: (postId: string) => void;
  /** Open full-screen Videos at this post. */
  onOpenVideos: (postId: string) => void;
}

interface Props {
  item: FeedItem;
  currentUserId: string;
  isAdmin: boolean;
  videosOnly: boolean;
  controls: FeedCardControls;
  /** Author snoozed, or unfollowed on My Network (web FeedCardShell rules). The card that did it keeps its Undo. */
  hideWhenControlled?: boolean;
}

const openUrl = (url: string) => { void Linking.openURL(url).catch(() => {}); };
const VISIBILITY = [
  { value: 'public', label: 'Public', description: 'Anyone can see this post', icon: 'earth' },
  { value: 'members', label: 'Members', description: 'Only logged-in members', icon: 'people' },
  { value: 'connections', label: 'Connections', description: 'Only your connections', icon: 'person-add' },
  { value: 'only_me', label: 'Only Me', description: 'Only you can see this', icon: 'lock-closed' },
] as const;

/** One Activity Feed post: same header, menu, reactions, comments and share actions as the web card. */
export const PostCard = memo(function PostCard({ item, currentUserId, isAdmin, videosOnly, controls, hideWhenControlled }: Props) {
  const toast = useToast();
  const [post, setPost] = useState(item);
  const [dismissal, setDismissal] = useState<'hidden' | 'snoozed' | null>(null);
  const [sheet, setSheet] = useState<null | 'menu' | 'report' | 'report-member' | 'edit' | 'share' | 'comments' | 'reactions'>(null);
  // Comments mount on first open (not for every card in the feed), then stay to keep a half-written draft.
  const [commentsMounted, setCommentsMounted] = useState(false);
  const [picker, setPicker] = useState(false);
  const [sourceItem, setSourceItem] = useState(item);
  if (sourceItem !== item) { setSourceItem(item); setPost(item); }

  const isOwn = post.author.id === currentUserId;
  const isPagePost = !!(post.page_id || post.page);
  const isGroupPost = !!(post.group_id || post.group);
  const postedAsPage = isPagePost && post.posted_as === 'page' && !!post.page;
  const authorName = postedAsPage ? post.page!.name || 'Page' : displayName(post.author);
  const authorAvatar = postedAsPage ? post.page!.logo_url : post.author.avatar_url;
  const authorHref = postedAsPage ? `/pages/${post.page!.slug || post.page!.id}` : `/dashboard/profile/${encodeURIComponent(post.author.nickname || post.author.id)}`;
  const firstName = postedAsPage ? authorName : (post.author.full_name || '').trim().split(/\s+/)[0] || post.author.nickname || 'this member';
  const isHelp = post.listing_surface === 'community_help';
  const canEdit = (isOwn || (isAdmin && (isPagePost || isGroupPost))) && post.post_type !== 'feeling' && !post.is_auto_generated && !isHelp;
  const canPin = isOwn && !post.group;
  const canDelete = isOwn || isAdmin;
  const mine = reactionFor(post.user_reaction);
  const reactionCount = totalReactions(post.reaction_summary);
  const topReactions = Object.entries(post.reaction_summary ?? {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const commentsEnabled = post.comments_enabled !== false;

  const update = useCallback((changes: Partial<FeedItem>) => {
    setPost(p => ({ ...p, ...changes }));
    controls.onPostChanged(item.id, changes);
  }, [controls, item.id]);
  const setCommentCount = useCallback((count: number) => update({ comment_count: count }), [update]);

  const reaction = usePostReaction(post, currentUserId, update);
  const react = async (type: string) => {
    setPicker(false);
    await reaction.react(type);
  };
  const interactions = useMemo(() => ({
    playbackKey: item.id,
    onDoubleTapLike: reaction.doubleTapLove,
    onOpenVideos: () => controls.onOpenVideos(item.id),
  }), [item.id, reaction.doubleTapLove, controls]);

  const openComments = () => { setCommentsMounted(true); setSheet('comments'); };
  const toggleComments = async () => {
    setSheet(null);
    const next = !commentsEnabled;
    try {
      await setCommentsEnabled(post.id, next);
      update({ comments_enabled: next });
      toast.show(next ? 'Comments turned on' : 'Comments turned off');
    } catch (error) {
      toast.show(errorMessage(error, 'Failed to update comments'), 'error');
    }
  };
  const hide = async () => {
    setSheet(null);
    setDismissal('hidden');
    try { await hidePost(post.id); } catch {
      setDismissal(null);
      toast.show('Unable to hide this post. Please try again.', 'error');
    }
  };
  const snooze = async () => {
    setSheet(null);
    setDismissal('snoozed');
    controls.setMemberSnoozed(post.author.id, true);
    try { await snoozeMember(post.author.id); } catch {
      setDismissal(null);
      controls.setMemberSnoozed(post.author.id, false);
      toast.show('Unable to snooze this member. Please try again.', 'error');
    }
  };
  const undo = async () => {
    const previous = dismissal;
    setDismissal(null);
    try {
      if (previous === 'hidden') await unhidePost(post.id);
      if (previous === 'snoozed') { controls.setMemberSnoozed(post.author.id, false); await unsnoozeMember(post.author.id); }
    } catch {
      setDismissal(previous);
      if (previous === 'snoozed') controls.setMemberSnoozed(post.author.id, true);
      toast.show('Unable to undo. Please try again.', 'error');
    }
  };
  const remove = async () => {
    setSheet(null);
    if (!(await confirmAction('Delete post?', 'Are you sure you want to delete this post?'))) return;
    try {
      await deletePost(post);
      controls.onPostRemoved(post.id);
      toast.show('Post deleted');
    } catch (error) {
      toast.show(errorMessage(error, 'Failed to delete post'), 'error');
    }
  };
  const pin = async () => {
    setSheet(null);
    try {
      const { is_pinned } = await togglePin(post.id);
      update({ is_pinned });
      toast.show(is_pinned ? 'Post pinned' : 'Post unpinned');
    } catch {
      toast.show('Failed to update pin', 'error');
    }
  };
  const openShare = async () => {
    try {
      const { isFlagged } = await checkShareStatus(post.id);
      if (isFlagged) { toast.show('This post has been hidden due to reports and can’t be shared right now.', 'error'); return; }
    } catch { /* fail open, like the web */ }
    setSheet('share');
  };

  if (hideWhenControlled && !dismissal) return null;

  if (dismissal) return <View style={[ui.card, s.dismissed]} accessibilityRole="summary" accessibilityLiveRegion="polite">
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={[ui.bold, { fontSize: 14 }]}>{dismissal === 'hidden' ? 'Post hidden' : `${firstName} snoozed for ${SNOOZE_DAYS} days`}</Text>
      <Text style={ui.caption}>{dismissal === 'hidden' ? 'You won’t see this post in your Activity Feed.' : `You won’t see posts from ${firstName} in your Activity Feed for ${SNOOZE_DAYS} days.`}</Text>
    </View>
    <Pressable onPress={() => void undo()} style={ui.secondaryButton} accessibilityRole="button"><Text style={ui.secondaryButtonText}>Undo</Text></Pressable>
  </View>;

  return <View style={[ui.card, s.card]}>
    {/* Header */}
    <View style={s.header}>
      <Pressable onPress={() => openUrl(siteUrl(authorHref))} accessibilityRole="link" accessibilityLabel={`${authorName} profile`}>
        <Avatar uri={authorAvatar} name={authorName} size={44} />
      </Pressable>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.headerLine} numberOfLines={3}>
          <Text style={s.author} onPress={() => openUrl(siteUrl(authorHref))}>{authorName}</Text>
          {!postedAsPage && post.author.nickname && post.author.nickname !== authorName ? <Text style={ui.caption}>  @{post.author.nickname}</Text> : null}
          {post.feeling ? <Text style={ui.caption}>  is feeling {post.feeling}</Text> : null}
          {!postedAsPage && post.group ? <Text style={ui.caption}>  ▸ <Text style={s.context} onPress={() => openUrl(siteUrl(`/dashboard/groups/${post.group!.id}`))}>{post.group.name}</Text></Text> : null}
          {!postedAsPage && !post.group && post.page ? <Text style={ui.caption}>  ▸ <Text style={s.context} onPress={() => openUrl(siteUrl(`/pages/${post.page!.slug || post.page!.id}`))}>{post.page.name}</Text></Text> : null}
          {!postedAsPage && !post.group && !post.page && post.target_user ? <Text style={ui.caption}>  ▸ <Text style={s.context}>{displayName(post.target_user)}</Text></Text> : null}
        </Text>
        <View style={s.metaRow}>
          <Text style={ui.caption}>{timeAgo(post.created_at)}</Text>
          {post.visibility ? <Ionicons name={VISIBILITY.find(v => v.value === post.visibility)?.icon ?? 'earth'} size={12} color={palette.muted} accessibilityLabel={`Audience: ${post.visibility}`} /> : null}
          {post.is_pinned ? <View style={[s.badge, { backgroundColor: palette.mint }]}><Text style={[s.badgeText, { color: palette.teal }]}>📌 Pinned</Text></View> : null}
          {post.community_featured ? <View style={[s.badge, { backgroundColor: '#FFF4DB' }]}><Ionicons name="star" size={11} color={feedColors.secondaryDark} /><Text style={[s.badgeText, { color: feedColors.secondaryDark }]}>Featured</Text></View> : null}
          {post.target_approval_status === 'pending' ? <View style={[s.badge, { backgroundColor: '#FEF3C7' }]}><Text style={[s.badgeText, { color: feedColors.amber }]}>Awaiting review</Text></View> : null}
        </View>
      </View>
      <Pressable onPress={() => setSheet('menu')} hitSlop={10} style={s.menuButton} accessibilityRole="button" accessibilityLabel="Post options">
        <Ionicons name="ellipsis-horizontal" size={20} color={palette.muted} />
      </Pressable>
    </View>

    {post.feed_city?.city ? <View style={s.cityChip}><Ionicons name="location-outline" size={12} color={palette.teal} /><Text style={s.cityText}>{post.feed_city.city}</Text></View> : null}

    <PostBody item={post} currentUserId={currentUserId} videosOnly={videosOnly} interactions={interactions} />

    {/* Counts */}
    {(reactionCount > 0 || post.comment_count > 0) && <View style={s.counts}>
      {reactionCount > 0 ? <Pressable onPress={() => setSheet('reactions')} style={s.countLeft} accessibilityRole="button" accessibilityLabel={`${reactionCount} reactions`}>
        <Text style={{ fontSize: 14 }}>{topReactions.map(([type]) => reactionFor(type)?.emoji).join('')}</Text>
        <Text style={ui.caption}>{reactionCount}</Text>
      </Pressable> : <View />}
      {post.comment_count > 0 ? <Pressable onPress={openComments} accessibilityRole="button"><Text style={ui.caption}>{post.comment_count} {post.comment_count === 1 ? 'comment' : 'comments'}</Text></Pressable> : null}
    </View>}

    {/* Reaction picker (long press React) */}
    {picker && <View style={s.picker} accessibilityRole="menu">
      {REACTIONS.map(r => <Pressable key={r.type} onPress={() => void react(r.type)} accessibilityRole="button" accessibilityLabel={r.label} style={[s.pickerItem, post.user_reaction === r.type && s.pickerChosen]}>
        <Text style={s.pickerEmoji}>{r.emoji}</Text>
        <Text style={s.pickerLabel} numberOfLines={1}>{r.label}</Text>
      </Pressable>)}
    </View>}

    {/* Actions */}
    <View style={s.actions}>
      <Pressable onPress={() => void react(mine?.type ?? 'like')} onLongPress={() => { haptic.hold(); setPicker(v => !v); }} delayLongPress={250} style={({ pressed }) => [s.action, pressed && ui.pressed]} accessibilityRole="button" accessibilityLabel={mine ? `${mine.label}, tap to remove` : 'Like'} accessibilityHint="Long press to choose a reaction">
        {mine ? <Text style={{ fontSize: 17 }}>{mine.emoji}</Text> : <Ionicons name="thumbs-up-outline" size={19} color={palette.muted} />}
        <Text style={[s.actionText, mine && { color: mine.color }]}>{mine ? mine.label : 'React'}</Text>
      </Pressable>
      <Pressable onPress={openComments} style={({ pressed }) => [s.action, pressed && ui.pressed]} accessibilityRole="button">
        <Ionicons name="chatbubble-outline" size={19} color={palette.muted} />
        <Text style={s.actionText}>Comment</Text>
      </Pressable>
      <Pressable onPress={() => void openShare()} style={({ pressed }) => [s.action, pressed && ui.pressed]} accessibilityRole="button">
        <Ionicons name="arrow-redo-outline" size={19} color={palette.muted} />
        <Text style={s.actionText}>Share</Text>
      </Pressable>
    </View>

    {sheet === 'menu' && <OptionsSheet
      post={post} isOwn={isOwn} postedAsPage={postedAsPage} firstName={firstName}
      canEdit={canEdit} canPin={canPin} canDelete={canDelete}
      onClose={() => setSheet(null)}
      onHide={() => void hide()} onSnooze={() => void snooze()}
      canToggleComments={isOwn || isAdmin} commentsEnabled={commentsEnabled} onToggleComments={() => void toggleComments()}
      onReport={() => setSheet('report')} onReportMember={() => setSheet('report-member')} onEdit={() => setSheet('edit')} onPin={() => void pin()} onDelete={() => void remove()}
      onUnfollowedMember={controls.setMemberUnfollowed} onUnfollowedPage={controls.setPageUnfollowed}
    />}
    {(sheet === 'report' || sheet === 'report-member') && <ReportSheet post={post} target={sheet === 'report' ? 'post' : 'member'} memberName={firstName} onClose={() => setSheet(null)} />}
    {sheet === 'edit' && <EditPostSheet post={post} currentUserId={currentUserId} onClose={() => setSheet(null)} onSaved={changes => { update(changes); setSheet(null); }} />}
    {sheet === 'share' && <ShareSheet post={post} authorName={authorName} onClose={() => setSheet(null)} />}
    {sheet === 'reactions' && <ReactionsSheet postId={post.id} onClose={() => setSheet(null)} />}
    {commentsMounted && <CommentsSheet
      postId={post.id}
      visible={sheet === 'comments'}
      onClose={() => setSheet(null)}
      currentUserId={currentUserId}
      isAdmin={isAdmin}
      commentsEnabled={commentsEnabled}
      onCountChange={setCommentCount}
    />}
  </View>;
});

function OptionsSheet({ post, isOwn, postedAsPage, firstName, canEdit, canPin, canDelete, canToggleComments, commentsEnabled, onClose, onHide, onSnooze, onReport, onReportMember, onToggleComments, onEdit, onPin, onDelete, onUnfollowedMember, onUnfollowedPage }: {
  post: FeedItem; isOwn: boolean; postedAsPage: boolean; firstName: string; canEdit: boolean; canPin: boolean; canDelete: boolean; canToggleComments: boolean; commentsEnabled: boolean;
  onClose: () => void; onHide: () => void; onSnooze: () => void; onReport: () => void; onReportMember: () => void; onToggleComments: () => void; onEdit: () => void; onPin: () => void; onDelete: () => void;
  onUnfollowedMember: (id: string) => void; onUnfollowedPage: (id: string) => void;
}) {
  const toast = useToast();
  const [state, setState] = useState<PostViewerState | null>(null);
  const [busy, setBusy] = useState(false);
  const pageId = post.page?.id ?? post.page_id;
  useEffect(() => {
    let active = true;
    fetchPostViewerState(post.id, post.author.id, pageId)
      .then(next => { if (active) setState(next); })
      .catch(() => { if (active) setState({ saved: false, followsAuthor: false, followsPage: false }); });
    return () => { active = false; };
  }, [post.id, post.author.id, pageId]);

  const toggleSave = async () => {
    if (!state) return;
    setBusy(true);
    try {
      if (state.saved) { await unsavePost(post.id); toast.show('Removed from Saved'); }
      else { await savePost(post.id); toast.show('Saved. Find it under Saved on your profile.'); }
      onClose();
    } catch {
      toast.show('Unable to update Saved. Please try again.', 'error');
    } finally { setBusy(false); }
  };
  const unfollow = async () => {
    setBusy(true);
    try {
      if (postedAsPage && post.page?.slug && pageId) {
        await unfollowPage(post.page.slug);
        onUnfollowedPage(pageId);
        toast.show(`You unfollowed ${post.page.name || firstName}`);
      } else {
        await unfollowMember(post.author.id);
        onUnfollowedMember(post.author.id);
        toast.show(`You unfollowed ${firstName}. Your connection is unchanged.`);
      }
      onClose();
    } catch (error) {
      toast.show(errorMessage(error, 'Unable to unfollow. Please try again.'), 'error');
    } finally { setBusy(false); }
  };
  const canUnfollow = !isOwn && (postedAsPage ? !!(post.page?.slug && pageId && state?.followsPage) : !!state?.followsAuthor);

  return <Sheet visible onClose={onClose} title="Post options">
    {!state ? <ActivityIndicator color={palette.teal} style={{ marginVertical: 12 }} /> : <SheetItem icon={state.saved ? 'bookmark' : 'bookmark-outline'} label={state.saved ? 'Remove from Saved' : 'Save post'} hint={state.saved ? undefined : 'Find it later under Saved on your profile'} onPress={() => void toggleSave()} disabled={busy} />}
    {!isOwn && <>
      <SheetItem icon="eye-off-outline" label="Hide post" hint="See fewer posts like this" onPress={onHide} />
      {!postedAsPage && <SheetItem icon="time-outline" label={`Snooze ${firstName} for ${SNOOZE_DAYS} days`} hint="Temporarily stop seeing their posts" onPress={onSnooze} />}
      {canUnfollow && <SheetItem icon="person-remove-outline" label={`Unfollow ${postedAsPage ? post.page?.name || firstName : firstName}`} hint="Stop seeing their posts in My Network" onPress={() => void unfollow()} disabled={busy} />}
      <SheetItem icon="flag-outline" label="Report post" hint="Our team reviews every report" onPress={onReport} />
      {!postedAsPage && <SheetItem icon="person-circle-outline" label={`Report ${firstName}`} hint="Report this member’s profile" onPress={onReportMember} />}
    </>}
    {(canEdit || canPin || canDelete || canToggleComments) && <View style={s.divider} />}
    {canEdit && <SheetItem icon="create-outline" label="Edit post" onPress={onEdit} />}
    {canPin && <SheetItem icon="pin-outline" label={post.is_pinned ? 'Unpin post' : 'Pin post'} onPress={onPin} />}
    {canToggleComments && <SheetItem icon={commentsEnabled ? 'lock-closed-outline' : 'lock-open-outline'} label={commentsEnabled ? 'Turn off comments' : 'Turn on comments'} onPress={onToggleComments} />}
    {canDelete && <SheetItem icon="trash-outline" label="Delete post" onPress={onDelete} danger />}
  </Sheet>;
}

function ReportSheet({ post, target, memberName, onClose }: { post: FeedItem; target: 'post' | 'member'; memberName: string; onClose: () => void }) {
  const toast = useToast();
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);
  const submit = async () => {
    if (!reason) { toast.show('Please select a reason for reporting', 'error'); return; }
    setSending(true);
    try {
      await reportPost(post, target, reason, details);
      toast.show('Thanks. Our team will review your report.');
      onClose();
    } catch (error) {
      toast.show(errorMessage(error, 'Unable to submit report. Please try again.'), 'error');
    } finally { setSending(false); }
  };
  return <Sheet visible onClose={onClose} title={target === 'post' ? 'Report post' : `Report ${memberName}`}>
    <Text style={[ui.caption, { marginBottom: 6 }]}>Why are you reporting this {target}? Your report is anonymous.</Text>
    {REPORT_REASONS.map(r => <Pressable key={r.value} onPress={() => setReason(r.value)} style={s.radioRow} accessibilityRole="radio" accessibilityState={{ checked: reason === r.value }}>
      <Ionicons name={reason === r.value ? 'radio-button-on' : 'radio-button-off'} size={20} color={reason === r.value ? palette.teal : palette.muted} />
      <Text style={[ui.body, { flex: 1, fontSize: 14 }]}>{r.label}</Text>
    </Pressable>)}
    <TextInput value={details} onChangeText={setDetails} placeholder="Add details (optional)" placeholderTextColor={palette.muted} multiline maxLength={1000} style={[ui.input, { minHeight: 80, textAlignVertical: 'top', marginTop: 8 }]} accessibilityLabel="Report details" />
    <Pressable onPress={() => void submit()} disabled={sending} style={[ui.primaryButton, { marginTop: 12, backgroundColor: feedColors.danger }, sending && { opacity: 0.6 }]} accessibilityRole="button">
      {sending ? <ActivityIndicator color="white" /> : <Text style={ui.primaryButtonText}>Submit report</Text>}
    </Pressable>
  </Sheet>;
}

export function ShareSheet({ post, authorName, onClose }: { post: FeedItem; authorName: string; onClose: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const url = siteUrl(`/post/${post.id}`);
  const canRepost = post.visibility !== 'only_me';
  const repost = async () => {
    setBusy(true);
    try {
      await repostToFeed(post.id);
      toast.show('Shared to your feed');
      onClose();
    } catch (error) {
      toast.show(errorMessage(error, 'Unable to share this post.'), 'error');
    } finally { setBusy(false); }
  };
  const shareOut = async () => {
    onClose();
    const excerpt = (post.content || post.story?.title || '').trim().slice(0, 140);
    await Share.share({ message: excerpt ? `${excerpt}\n\n${url}` : url, url, title: `Post by ${authorName}` }).catch(() => {});
  };
  return <Sheet visible onClose={onClose} title="Share post">
    {canRepost && <SheetItem icon="repeat" label="Share to your feed" hint="Repost it to your Activity Feed" onPress={() => void repost()} disabled={busy} />}
    <SheetItem icon="share-social-outline" label="Share via…" hint="Messages, WhatsApp, email and more" onPress={() => void shareOut()} />
  </Sheet>;
}

const s = StyleSheet.create({
  card: { padding: 14, gap: 10 },
  dismissed: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  headerLine: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: palette.ink },
  author: { fontFamily: fonts.bold, fontSize: 15, color: palette.ink },
  context: { fontFamily: fonts.bold, color: palette.ink },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 2 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontFamily: fonts.bold, fontSize: 11 },
  menuButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, marginTop: -4, marginRight: -6 },
  cityChip: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 4, backgroundColor: palette.mint, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  cityText: { fontFamily: fonts.bold, fontSize: 12, color: palette.teal },
  counts: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 2 },
  countLeft: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 28 },
  actions: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: feedColors.divider, paddingTop: 4, marginHorizontal: -4 },
  action: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 10 },
  actionText: { fontFamily: fonts.bold, fontSize: 13, color: palette.muted },
  picker: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', backgroundColor: 'white', borderRadius: 16, borderWidth: 1, borderColor: palette.border, padding: 6, shadowColor: '#123D40', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  pickerItem: { width: '14%', minWidth: 40, alignItems: 'center', paddingVertical: 4, borderRadius: 10 },
  pickerChosen: { backgroundColor: palette.mint },
  pickerEmoji: { fontSize: 24 },
  pickerLabel: { fontFamily: fonts.regular, fontSize: 9, color: palette.muted },
  divider: { height: 1, backgroundColor: palette.border, marginVertical: 6 },
  radioRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 6 },
});

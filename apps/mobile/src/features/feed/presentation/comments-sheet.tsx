import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fonts, palette } from '@/design-system/theme';
import { uploadMedia } from '@/features/create/data/composer-repository';
import { pickMedia } from '@/features/create/data/pick-media';
import type { PickedMedia } from '@/features/create/domain/composer';
import { MentionInput } from '@/features/create/presentation/mention-input';
import { MAX_COMMENT_DEPTH, REACTIONS, displayName, reactionFor, timeAgo, type FeedComment } from '../domain/activity-feed';
import { addComment, deleteComment, editComment, fetchComments, reactToComment } from '../data/activity-feed-repository';
import { Avatar, Sheet, confirmAction, errorMessage, ui, useToast } from './feed-ui';
import { PhotoViewer } from './media';
import { RichText } from './post-content';

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];

interface Props {
  postId: string;
  visible: boolean;
  onClose: () => void;
  currentUserId: string;
  isAdmin: boolean;
  commentsEnabled: boolean;
  onCountChange: (count: number) => void;
}

/** Comments for one post: threaded like the web (5 levels), with photos, @mentions, reactions, edit and delete. */
export function CommentsSheet({ postId, visible, onClose, currentUserId, isAdmin, commentsEnabled, onCountChange }: Props) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const queryKey = ['post-comments', postId];
  const query = useQuery({
    queryKey,
    enabled: visible,
    staleTime: 0,
    queryFn: async () => {
      const result = await fetchComments(postId);
      onCountChange(result.comments.length);
      return result;
    },
  });
  const comments = useMemo(() => query.data?.comments ?? [], [query.data]);
  const canModerate = query.data?.canModerate ?? false;
  const loading = query.isPending && visible;
  const error = query.error ? errorMessage(query.error, 'Unable to load comments.') : null;
  /** Local edit of the cached list; keeps the post's comment count in step. */
  const setComments = (change: (list: FeedComment[]) => FeedComment[]) => {
    queryClient.setQueryData<{ comments: FeedComment[]; canModerate: boolean }>(queryKey, current => {
      const next = change(current?.comments ?? []);
      if (next.length !== (current?.comments.length ?? 0)) onCountChange(next.length);
      return { comments: next, canModerate: current?.canModerate ?? false };
    });
  };
  const load = () => void query.refetch();
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<FeedComment | null>(null);
  const [editing, setEditing] = useState<FeedComment | null>(null);
  /** Photo on the comment being written: a new file, or the saved one while editing. */
  const [photo, setPhoto] = useState<PickedMedia | string | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const resetComposer = () => { setDraft(''); setPhoto(null); setReplyTo(null); setEditing(null); };
  const addPhoto = async () => {
    try {
      const [file] = await pickMedia('photo', { multiple: false, quality: 0.8 });
      if (!file) return;
      if (!PHOTO_TYPES.includes(file.mimeType)) throw new Error('Please choose a JPEG, PNG, GIF or WebP photo.');
      if ((file.size ?? 0) > MAX_PHOTO_BYTES) throw new Error('Image must be less than 5MB');
      setPhoto(file);
    } catch (e) { toast.show(errorMessage(e), 'error'); }
  };

  const children = useMemo(() => {
    const map = new Map<string | null, FeedComment[]>();
    for (const comment of comments) {
      const key = comment.parent_comment_id ?? null;
      const siblings = map.get(key);
      if (siblings) siblings.push(comment); else map.set(key, [comment]);
    }
    // Newest conversations first; replies stay in reading order (the server sends oldest first).
    map.get(null)?.reverse();
    return map;
  }, [comments]);

  const submit = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      const uploaded = photo && typeof photo !== 'string' ? (await uploadMedia('comments', [photo]))[0] : null;
      if (editing) {
        const { comment } = await editComment(postId, editing.id, text, uploaded ?? (editing.media_url && !photo ? '' : undefined));
        setComments(list => list.map(c => (c.id === editing.id ? { ...c, ...comment, author: c.author, reactions: c.reactions } : c)));
      } else {
        const { comment } = await addComment(postId, text, replyTo?.id ?? null, uploaded);
        setComments(list => [...list, { ...comment, reactions: [] }]);
      }
      resetComposer();
    } catch (e) {
      toast.show(errorMessage(e, 'Unable to post your comment.'), 'error');
    } finally {
      setSending(false);
    }
  };

  const remove = async (comment: FeedComment) => {
    if (!(await confirmAction('Delete comment?', 'This comment and its replies will be removed.'))) return;
    try {
      await deleteComment(postId, comment.id);
      const doomed = new Set<string>([comment.id]);
      let grew = true;
      while (grew) {
        grew = false;
        for (const c of comments) if (c.parent_comment_id && doomed.has(c.parent_comment_id) && !doomed.has(c.id)) { doomed.add(c.id); grew = true; }
      }
      setComments(list => list.filter(c => !doomed.has(c.id)));
      toast.show('Comment deleted');
    } catch (e) {
      toast.show(errorMessage(e, 'Unable to delete comment.'), 'error');
    }
  };

  const react = async (comment: FeedComment, type: string) => {
    const previous = comment.reactions ?? [];
    const mine = previous.find(r => r.user_id === currentUserId);
    const optimistic = previous.filter(r => r.user_id !== currentUserId);
    if (mine?.reaction_type !== type) optimistic.push({ id: 'pending', user_id: currentUserId, reaction_type: type });
    setComments(list => list.map(c => (c.id === comment.id ? { ...c, reactions: optimistic } : c)));
    try {
      const { reactions } = await reactToComment(comment.id, type);
      setComments(list => list.map(c => (c.id === comment.id ? { ...c, reactions } : c)));
    } catch (e) {
      setComments(list => list.map(c => (c.id === comment.id ? { ...c, reactions: previous } : c)));
      toast.show(errorMessage(e, 'Unable to react.'), 'error');
    }
  };

  const renderThread = (parentId: string | null, depth: number): React.ReactNode =>
    (children.get(parentId) ?? []).map(comment => <View key={comment.id}>
      <CommentRow
        comment={comment}
        depth={depth}
        currentUserId={currentUserId}
        canModerate={isAdmin || canModerate}
        onReply={() => { if (editing) resetComposer(); setReplyTo(comment); }}
        onEdit={() => { setReplyTo(null); setEditing(comment); setDraft(comment.content); setPhoto(comment.media_url ?? null); }}
        onViewPhoto={setViewing}
        onDelete={() => void remove(comment)}
        onReact={type => void react(comment, type)}
      />
      {renderThread(comment.id, depth + 1)}
    </View>);

  const composer = commentsEnabled ? <View style={s.composerWrap}>
    {(replyTo || editing) && <View style={s.replyBar}>
      <Text style={[ui.caption, { flex: 1 }]} numberOfLines={1}>{editing ? 'Editing your comment' : `Replying to ${displayName(replyTo?.author)}`}</Text>
      <Pressable onPress={resetComposer} hitSlop={10} accessibilityRole="button" accessibilityLabel="Cancel"><Ionicons name="close-circle" size={18} color={palette.muted} /></Pressable>
    </View>}
    {photo ? <View style={s.photoRow}>
      <Image source={{ uri: typeof photo === 'string' ? photo : photo.uri }} style={s.photoPreview} />
      <Text style={[ui.caption, { flex: 1 }]}>{draft.trim() ? 'Photo attached' : 'Add a few words to post your photo'}</Text>
      <Pressable onPress={() => setPhoto(null)} disabled={sending} hitSlop={10} accessibilityRole="button" accessibilityLabel="Remove photo"><Ionicons name="close-circle" size={22} color={palette.muted} /></Pressable>
    </View> : null}
    <View style={s.composer}>
      <Pressable onPress={() => void addPhoto()} disabled={sending} style={({ pressed }) => [s.photoButton, pressed && ui.pressed]} accessibilityRole="button" accessibilityLabel="Add a photo"><Ionicons name="image-outline" size={22} color={palette.teal} /></Pressable>
      <View style={{ flex: 1 }}><MentionInput
        value={draft}
        onChange={setDraft}
        currentUserId={currentUserId}
        compact
        minHeight={44}
        editable={!sending}
        placeholder={replyTo ? 'Write a reply...' : 'Write a comment...'}
        style={s.input}
        maxLength={5000}
      /></View>
      <Pressable onPress={() => void submit()} disabled={!draft.trim() || sending} accessibilityRole="button" accessibilityLabel={editing ? 'Save comment' : 'Post comment'} style={[s.send, (!draft.trim() || sending) && { opacity: 0.4 }]}>
        {sending ? <ActivityIndicator color="white" size="small" /> : <Ionicons name={editing ? 'checkmark' : 'send'} size={18} color="white" />}
      </Pressable>
    </View>
  </View> : <Text style={[ui.caption, s.disabled]}>Comments are turned off for this post.</Text>;

  return <Sheet visible={visible} onClose={onClose} title={`Comments${comments.length ? ` (${comments.length})` : ''}`} footer={composer}>
    {loading && !comments.length ? <ActivityIndicator color={palette.teal} style={{ marginVertical: 24 }} />
      : error ? <View style={s.empty}><Text style={ui.caption}>{error}</Text><Pressable onPress={load}><Text style={ui.link}>Try again</Text></Pressable></View>
      : comments.length === 0 ? <View style={s.empty}><Ionicons name="chatbubbles-outline" size={32} color={palette.border} /><Text style={ui.caption}>No comments yet. Start the conversation.</Text></View>
      : <View style={{ gap: 4, paddingBottom: 8 }}>{renderThread(null, 0)}</View>}
    {viewing ? <PhotoViewer urls={[viewing]} index={0} onClose={() => setViewing(null)} /> : null}
  </Sheet>;
}

function CommentRow({ comment, depth, currentUserId, canModerate, onReply, onEdit, onDelete, onReact, onViewPhoto }: {
  comment: FeedComment; depth: number; currentUserId: string; canModerate: boolean;
  onReply: () => void; onEdit: () => void; onDelete: () => void; onReact: (type: string) => void; onViewPhoto: (url: string) => void;
}) {
  const [picker, setPicker] = useState(false);
  const reactions = comment.reactions ?? [];
  const mine = reactionFor(reactions.find(r => r.user_id === currentUserId)?.reaction_type);
  const counts = reactions.reduce<Record<string, number>>((acc, r) => ({ ...acc, [r.reaction_type]: (acc[r.reaction_type] ?? 0) + 1 }), {});
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const own = comment.author?.id === currentUserId || comment.author_id === currentUserId;
  const indent = Math.min(depth, 3) * 20;
  return <View style={[s.row, { marginLeft: indent }]}>
    <Avatar uri={comment.author?.avatar_url} name={displayName(comment.author)} size={depth ? 28 : 34} />
    <View style={{ flex: 1, gap: 4 }}>
      <View style={s.bubble}>
        <Text style={[ui.bold, { fontSize: 13 }]}>{displayName(comment.author)}</Text>
        <RichText text={comment.content} maxLines={8} style={{ fontSize: 14, lineHeight: 20 }} />
        {comment.media_url ? <Pressable onPress={() => onViewPhoto(comment.media_url!)} accessibilityRole="imagebutton" accessibilityLabel="Open photo"><Image source={{ uri: comment.media_url }} style={s.photo} resizeMode="cover" /></Pressable> : null}
        {reactions.length > 0 && <View style={s.countPill}>
          <Text style={{ fontSize: 11 }}>{top.map(([type]) => reactionFor(type)?.emoji).join('')}</Text>
          <Text style={[ui.caption, { fontSize: 11 }]}>{reactions.length}</Text>
        </View>}
      </View>
      <View style={s.actions}>
        <Text style={ui.caption}>{timeAgo(comment.created_at)}</Text>
        <Pressable onPress={() => onReact(mine?.type ?? 'like')} onLongPress={() => setPicker(v => !v)} hitSlop={8} accessibilityRole="button" accessibilityHint="Long press for more reactions">
          <Text style={[s.action, mine && { color: mine.color }]}>{mine ? mine.label : 'React'}</Text>
        </Pressable>
        {depth < MAX_COMMENT_DEPTH - 1 && <Pressable onPress={onReply} hitSlop={8} accessibilityRole="button"><Text style={s.action}>Reply</Text></Pressable>}
        {own && <Pressable onPress={onEdit} hitSlop={8} accessibilityRole="button"><Text style={s.action}>Edit</Text></Pressable>}
        {(own || canModerate) && <Pressable onPress={onDelete} hitSlop={8} accessibilityRole="button"><Text style={[s.action, { color: '#B33636' }]}>{own ? 'Delete' : '🛡️ Delete'}</Text></Pressable>}
      </View>
      {picker && <View style={s.picker} accessibilityRole="menu">
        {REACTIONS.map(r => <Pressable key={r.type} onPress={() => { setPicker(false); onReact(r.type); }} accessibilityRole="button" accessibilityLabel={r.label} hitSlop={4} style={s.pickerItem}><Text style={{ fontSize: 22 }}>{r.emoji}</Text></Pressable>)}
      </View>}
    </View>
  </View>;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, paddingVertical: 6 },
  bubble: { alignSelf: 'flex-start', maxWidth: '100%', backgroundColor: palette.background, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, gap: 2 },
  countPill: { position: 'absolute', right: -6, bottom: -10, flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: 'white', borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1, borderWidth: 1, borderColor: palette.border },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingLeft: 6, flexWrap: 'wrap' },
  action: { fontFamily: fonts.bold, fontSize: 12, color: palette.muted, minHeight: 20 },
  picker: { flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'flex-start', backgroundColor: 'white', borderRadius: 999, borderWidth: 1, borderColor: palette.border, paddingHorizontal: 6, paddingVertical: 2 },
  pickerItem: { padding: 4 },
  empty: { alignItems: 'center', gap: 8, paddingVertical: 28 },
  composerWrap: { borderTopWidth: 1, borderTopColor: palette.border, paddingHorizontal: 12, paddingTop: 8, gap: 6 },
  replyBar: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: palette.mint, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  input: { maxHeight: 120, paddingTop: 10 },
  photo: { width: 180, maxWidth: '100%', aspectRatio: 4 / 3, borderRadius: 10, marginTop: 6, marginBottom: 4, backgroundColor: palette.mint },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  photoPreview: { width: 48, height: 48, borderRadius: 10, backgroundColor: palette.mint },
  photoButton: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: palette.teal, alignItems: 'center', justifyContent: 'center' },
  disabled: { textAlign: 'center', padding: 14, borderTopWidth: 1, borderTopColor: palette.border },
});

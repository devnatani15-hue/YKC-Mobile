import { useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { fonts, palette } from '@/design-system/theme';
import { Avatar, errorMessage, feedColors, ui, useToast } from '@/features/feed/presentation/feed-ui';
import { tone } from './network-ui';
import { siteUrl } from '@/features/feed/data/web-api';
import {
  canSeeLocation,
  isRecentlyOnline,
  memberName,
  relativeTime,
  roleLabel,
  stripHtml,
  type ConnectionStatus,
  type DirectoryMember,
  type PresenceStatus,
} from '../domain/members';
import { connectionRequest, followMember, openConversation } from '../data/network-repository';

const openUrl = (url: string) => { void Linking.openURL(url).catch(() => {}); };
export const profileUrl = (person: { id: string; nickname?: string | null }) =>
  siteUrl(`/dashboard/profile/${encodeURIComponent(person.nickname || person.id)}`);

const LIVE_PRESENCE: Record<PresenceStatus, { dot: string; label: string; color?: string }> = {
  online: { dot: '#22C55E', label: 'Online', color: '#15803D' },
  idle: { dot: '#FBBF24', label: 'Idle', color: '#B45309' },
  offline: { dot: '#9CA3AF', label: 'Offline' },
};

/**
 * Member card (web: components/members/MemberCard.tsx): cover, avatar with presence dot,
 * role, bio, city (if visible), connection/follower counts, joined/active, KCI score,
 * and Connect / Cancel request / Respond / Follow / Message actions.
 * `presence` is passed only on My Connections: undefined keeps the legacy "active" indicator.
 */
export function MemberCard({ member, currentUserId, isAdmin, initialStatus, initialFollowing, presence, width }: {
  member: DirectoryMember;
  currentUserId: string;
  isAdmin: boolean;
  initialStatus: ConnectionStatus;
  initialFollowing: boolean;
  presence?: PresenceStatus | null;
  width: number;
}) {
  const router = useRouter();
  const toast = useToast();
  const [status, setStatus] = useState<ConnectionStatus>(initialStatus);
  const [following, setFollowing] = useState(initialFollowing);
  const [loading, setLoading] = useState(false);
  const [messageLoading, setMessageLoading] = useState(false);
  const isSelf = member.id === currentUserId;
  const usesLivePresence = presence !== undefined;
  const live = presence ? LIVE_PRESENCE[presence] : null;
  const online = isRecentlyOnline(member.updated_at);
  const name = memberName(member);
  const kci = member.kci_scores?.[0];

  const connect = async () => {
    setLoading(true);
    try {
      const data = await connectionRequest(member.id, 'send');
      if (data.status === 'connected') { setStatus('connected'); toast.show(data.message || 'Already connected'); }
      else { setStatus('pending_sent'); toast.show(data.status === 'pending' && data.message && data.message !== 'Connection request sent' ? data.message : 'Connection request sent!'); }
    } catch (e) {
      toast.show(errorMessage(e, 'Failed to send connection request'), 'error');
    } finally { setLoading(false); }
  };

  const withdraw = async () => {
    setLoading(true);
    try {
      await connectionRequest(member.id, 'cancel');
      setStatus('none');
      toast.show('Connection request withdrawn');
    } catch (e) {
      toast.show(errorMessage(e, 'Failed to cancel request'), 'error');
    } finally { setLoading(false); }
  };

  const toggleFollow = async () => {
    setLoading(true);
    try {
      const data = await followMember(member.id, !following);
      setFollowing(!following);
      if (following) toast.show('Unfollowed');
      else toast.show(data.pointsAwarded ? 'Following! 🎁 +3 points for following!' : 'Following!');
    } catch (e) {
      toast.show(errorMessage(e), 'error');
    } finally { setLoading(false); }
  };

  const message = async () => {
    if (status !== 'connected' && !isAdmin) { toast.show('You must be connected to message this person', 'error'); return; }
    setMessageLoading(true);
    try {
      const conversationId = await openConversation(currentUserId, member.id);
      openUrl(siteUrl(`/dashboard/messages?conversation=${conversationId}`));
    } catch {
      toast.show('Failed to start conversation', 'error');
    } finally { setMessageLoading(false); }
  };

  const canMessage = status === 'connected' || isAdmin;

  const presenceDot = usesLivePresence ? live?.dot ?? null : online ? '#22C55E' : '#A3AEB0';
  const presenceLabel = usesLivePresence ? live?.label : online ? 'Online now' : 'Offline';
  const location = member.location && canSeeLocation(member, currentUserId, status) ? member.location : null;

  return <View style={[s.card, { width }]}>
    <Pressable onPress={() => openUrl(profileUrl(member))} accessibilityRole="link" accessibilityLabel={`${name} profile`} style={({ pressed }) => pressed && { opacity: 0.92 }}>
      <View style={s.cover}>
        {member.cover_image_url
          ? <Image source={{ uri: member.cover_image_url }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          : <><View style={[s.orb, { width: 160, height: 160, right: -40, top: -70, backgroundColor: '#FFFFFF33' }]} /><View style={[s.orb, { width: 90, height: 90, left: 70, bottom: -50, backgroundColor: '#08787722' }]} /></>}
        {!isSelf && status === 'connected' ? <View style={s.coverBadge}><Ionicons name="checkmark-circle" size={13} color={tone.success} /><Text style={s.coverBadgeText}>Connected</Text></View> : null}
        {kci ? <View style={[s.coverBadge, { left: 12, right: undefined }]}><Ionicons name="sparkles" size={12} color={feedColors.secondaryDark} /><Text style={s.coverBadgeText}>KCI {kci.total_score}</Text></View> : null}
      </View>
      <View style={s.avatarWrap}>
        <View style={s.avatarRing}><Avatar uri={member.avatar_url} name={name} size={72} /></View>
        {presenceDot ? <View style={[s.dot, { backgroundColor: presenceDot }]} accessibilityLabel={presenceLabel} /> : null}
      </View>
    </Pressable>

    <View style={s.body}>
      <View style={{ gap: 4 }}>
        <Pressable onPress={() => openUrl(profileUrl(member))} accessibilityRole="link">
          <Text style={s.name} numberOfLines={1}>{member.full_name || member.nickname}</Text>
        </Pressable>
        <View style={s.handleRow}>
          <Text style={s.handle} numberOfLines={1}>@{member.nickname}</Text>
          {member.role ? <View style={s.role}><Text style={s.roleText}>{roleLabel(member.role)}</Text></View> : null}
        </View>
      </View>

      {member.bio ? <Text style={s.bio} numberOfLines={2}>{stripHtml(member.bio)}</Text> : null}
      {location ? <View style={s.inline}>
        <Ionicons name="location-outline" size={14} color={palette.teal} />
        <Text style={s.meta} numberOfLines={1}>{location}{member.distance != null ? ` · ${Math.round(member.distance)} km` : ''}</Text>
      </View> : null}

      <View style={s.stats}>
        <Stat value={member.connection_count || 0} label="Connections" />
        <View style={s.statDivider} />
        <Stat value={member.follower_count || 0} label="Followers" />
        {kci ? <><View style={s.statDivider} /><Stat value={kci.rank} label="KCI rank" /></> : null}
      </View>

      <View style={s.metaRow}>
        {member.created_at ? <Text style={s.meta}>Joined {relativeTime(member.created_at)}</Text> : null}
        {usesLivePresence
          ? live ? <View style={s.inline}><View style={[s.smallDot, { backgroundColor: live.dot }]} /><Text style={[s.meta, live.color ? { color: live.color, fontFamily: fonts.bold } : null]}>{live.label}</Text></View> : null
          : member.updated_at ? <Text style={s.meta}>Active {relativeTime(member.updated_at)}</Text> : null}
      </View>

      {!isSelf ? <View style={s.actions}>
        {status === 'none' ? <ActionButton icon="person-add" label="Connect" variant="primary" onPress={() => void connect()} disabled={loading} /> : null}
        {status === 'pending_sent' ? <View style={s.pending}>
          <View style={[s.inline, { flex: 1 }]}><Ionicons name="time-outline" size={15} color={feedColors.secondaryDark} /><Text style={[s.meta, { color: feedColors.secondaryDark, flex: 1 }]} numberOfLines={2}>Request sent · waiting for a response</Text></View>
          <Pressable onPress={() => void withdraw()} disabled={loading} accessibilityRole="button" hitSlop={6} style={({ pressed }) => [s.pendingCancel, pressed && ui.pressed, loading && { opacity: 0.5 }]}><Text style={s.pendingCancelText}>Cancel request</Text></Pressable>
        </View> : null}
        {status === 'pending_response' ? <ActionButton icon="mail-unread-outline" label="Respond to request" variant="accent" onPress={() => router.push('/connections?tab=requests')} /> : null}
        <View style={s.actionRow}>
          <ActionButton flex icon={following ? 'checkmark' : 'add'} label={following ? 'Following' : 'Follow'} variant={following ? 'quiet' : 'accent'} onPress={() => void toggleFollow()} disabled={loading} />
          <ActionButton flex icon="chatbubble-ellipses-outline" label="Message" variant={canMessage ? 'outline' : 'locked'} onPress={canMessage ? () => void message() : () => toast.show('Connect to send messages', 'error')} disabled={messageLoading} />
        </View>
      </View> : null}
    </View>
  </View>;
}

function Stat({ value, label }: { value: number | string; label: string }) {
  return <View style={s.stat}>
    <Text style={s.statValue} numberOfLines={1}>{value}</Text>
    <Text style={s.statLabel} numberOfLines={1}>{label}</Text>
  </View>;
}

type Variant = 'primary' | 'accent' | 'outline' | 'quiet' | 'locked';
const VARIANTS: Record<Variant, { box: object; fg: string }> = {
  primary: { box: { backgroundColor: palette.teal }, fg: 'white' },
  accent: { box: { backgroundColor: palette.gold }, fg: palette.ink },
  outline: { box: { backgroundColor: 'white', borderWidth: 1, borderColor: '#CFE0E0' }, fg: palette.ink },
  quiet: { box: { backgroundColor: tone.canvas, borderWidth: 1, borderColor: tone.line }, fg: palette.ink },
  locked: { box: { backgroundColor: tone.canvas }, fg: '#8A9A9C' },
};

function ActionButton({ icon, label, variant, onPress, disabled, flex }: { icon?: keyof typeof Ionicons.glyphMap; label: string; variant: Variant; onPress: () => void; disabled?: boolean; flex?: boolean }) {
  const v = VARIANTS[variant];
  return <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={variant === 'locked' ? `${label} (connect to send messages)` : label} accessibilityState={{ disabled: disabled || variant === 'locked' }} style={({ pressed }) => [s.btn, v.box, flex && { flex: 1 }, pressed && { opacity: 0.75, transform: [{ scale: 0.98 }] }, disabled && { opacity: 0.5 }]}>
    {icon ? <Ionicons name={variant === 'locked' ? 'lock-closed-outline' : icon} size={16} color={v.fg} /> : null}
    <Text style={[s.btnText, { color: v.fg }]} numberOfLines={1}>{label}</Text>
  </Pressable>;
}

const s = StyleSheet.create({
  card: { flexGrow: 1, backgroundColor: 'white', borderRadius: 22, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: tone.line, ...tone.shadow },
  cover: { height: 92, backgroundColor: palette.gold, overflow: 'hidden' },
  orb: { position: 'absolute', borderRadius: 999 },
  coverBadge: { position: 'absolute', right: 12, top: 12, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: '#FFFFFFE6' },
  coverBadgeText: { fontFamily: fonts.bold, fontSize: 11, color: palette.ink },
  avatarWrap: { position: 'absolute', left: 16, top: 50, width: 80, height: 80 },
  avatarRing: { borderWidth: 4, borderColor: 'white', borderRadius: 44, backgroundColor: 'white' },
  dot: { position: 'absolute', right: 3, bottom: 3, width: 18, height: 18, borderRadius: 9, borderWidth: 3, borderColor: 'white' },
  smallDot: { width: 8, height: 8, borderRadius: 4 },
  body: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 44, paddingBottom: 16, gap: 12 },
  name: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, color: palette.ink, letterSpacing: -0.2 },
  handleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  handle: { fontFamily: fonts.regular, fontSize: 13, color: palette.muted, flexShrink: 1 },
  role: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999, backgroundColor: tone.tealSoft },
  roleText: { fontFamily: fonts.bold, fontSize: 11, color: palette.teal },
  bio: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: '#3E5558' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 },
  meta: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: palette.muted },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 14, rowGap: 4 },
  stats: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 6, borderRadius: 16, backgroundColor: tone.canvas },
  stat: { flex: 1, alignItems: 'center', gap: 1 },
  statValue: { fontFamily: fonts.bold, fontSize: 16, color: palette.ink },
  statLabel: { fontFamily: fonts.regular, fontSize: 11, color: palette.muted },
  statDivider: { width: 1, alignSelf: 'stretch', backgroundColor: tone.line },
  actions: { gap: 8, marginTop: 'auto' },
  actionRow: { flexDirection: 'row', gap: 8 },
  pending: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, paddingLeft: 12, borderRadius: 14, backgroundColor: '#FFF7E6' },
  pendingCancel: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: 'white', borderWidth: 1, borderColor: '#F3D9A4' },
  pendingCancelText: { fontFamily: fonts.bold, fontSize: 12, color: feedColors.danger },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, borderRadius: 14, paddingHorizontal: 12 },
  btnText: { fontFamily: fonts.bold, fontSize: 14 },
});

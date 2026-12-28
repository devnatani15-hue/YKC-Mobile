import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { fonts, palette } from '@/design-system/theme';
import { siteUrl } from '@/features/feed/data/web-api';
import { Avatar, confirmAction, errorMessage, ui, useToast } from '@/features/feed/presentation/feed-ui';
import { SearchBox, tone } from '@/features/network/presentation/network-ui';
import { profileUrl } from '@/features/network/presentation/member-card';
import { PRIVACY_EMAIL } from '../domain/settings';
import {
  fetchBlockedMembers,
  fetchExportRequests,
  fetchFollowedHashtags,
  followHashtag,
  requestExport,
  searchHashtags,
  unblockMember,
  type Hashtag,
} from '../data/settings-repository';
import type { SectionProps } from './account-sections';
import { Card, Notice, PrimaryButton, settingsStyles as t } from './settings-ui';

const open = (url: string) => { void Linking.openURL(url).catch(() => {}); };
const mailto = (subject: string) => `mailto:${PRIVACY_EMAIL}?subject=${encodeURIComponent(subject)}`;

function LinkRow({ icon, title, description, onPress, extra }: { icon: keyof typeof Ionicons.glyphMap; title: string; description: string; onPress: () => void; extra?: string }) {
  return <Pressable onPress={onPress} accessibilityRole="link" style={({ pressed }) => [s.linkRow, pressed && ui.pressed]}>
    <View style={s.linkIcon}><Ionicons name={icon} size={22} color={palette.ink} /></View>
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={s.linkTitle}>{title}</Text>
      <Text style={t.muted}>{description}</Text>
      {extra ? <Text style={[t.muted, { color: palette.teal, fontWeight: '700' }]}>{extra}</Text> : null}
    </View>
    <Ionicons name="chevron-forward" size={18} color={palette.muted} />
  </Pressable>;
}

// ---- Privacy (web: AccountPrivacyTab) ----
export function PrivacySection({ onOpen }: SectionProps & { onOpen: (tab: 'delete-account') => void }) {
  return <View style={{ gap: 12 }}>
    <LinkRow icon="document-text-outline" title="Privacy Policy" description="Read the full Your Kindness Corner privacy policy." onPress={() => open(siteUrl('/privacy'))} />
    <LinkRow icon="person-remove-outline" title="Delete Account" description="Permanently delete your YKC account and associated profile data." onPress={() => onOpen('delete-account')} />
    <LinkRow icon="mail-outline" title="Privacy Request" description="Contact us for access, correction, data questions, or complaints regarding your personal information." extra={PRIVACY_EMAIL} onPress={() => open(mailto('Privacy Request'))} />
  </View>;
}

// ---- Delete Account (web: /dashboard/settings/delete-account) ----
export function DeleteAccountSection() {
  return <Card title="Delete Account" icon="person-remove-outline">
    <Text style={t.body}>You can request permanent deletion of your YKC account. When a valid deletion request is completed, we will disable account access, remove your active profile, and take other reasonable steps described in our Privacy Policy.</Text>
    <Notice tone="warning">
      <View style={{ gap: 8 }}>
        <Text style={t.body}>Account deletion may not remove every historical record immediately. Verified community contributions, transaction records, and other information may be retained where reasonably necessary, as explained in our Privacy Policy.</Text>
        <Text style={t.body}>To begin account deletion, contact our Privacy Officer. Include the email address associated with your account so we can verify your request.</Text>
      </View>
    </Notice>
    <View style={{ gap: 10 }}>
      <PrimaryButton icon="mail-outline" label="Request Account Deletion" onPress={() => open(mailto('Account Deletion Request'))} full />
      <PrimaryButton variant="secondary" label="Read Privacy Policy" onPress={() => open(siteUrl('/privacy'))} full />
    </View>
  </Card>;
}

// ---- Blocked Members (web: BlockedMembersSettings) ----
export function BlockedSection() {
  const toast = useToast();
  const blocked = useQuery({ queryKey: ['settings', 'blocked'], queryFn: fetchBlockedMembers });
  const [busy, setBusy] = useState<string | null>(null);

  const unblock = async (connectionId: string, name: string) => {
    if (!(await confirmAction('Unblock member', `Are you sure you want to unblock ${name}?`, 'Unblock'))) return;
    setBusy(connectionId);
    try {
      await unblockMember(connectionId);
      toast.show(`Unblocked ${name}`);
      await blocked.refetch();
    } catch (e) {
      toast.show(errorMessage(e, 'Failed to unblock user'), 'error');
    } finally {
      setBusy(null);
    }
  };

  return <Card title="Blocked Members" icon="person-remove-outline">
    {blocked.isPending ? <ActivityIndicator color={palette.teal} style={{ paddingVertical: 24 }} />
      : blocked.error ? <Notice tone="warning">{errorMessage(blocked.error, 'Could not load blocked members.')}</Notice>
      : (blocked.data ?? []).length === 0 ? <Notice tone="warning">No blocked members found.</Notice>
      : <View style={{ gap: 8 }}>
        {(blocked.data ?? []).map(item => {
          const user = item.blocked_user;
          const name = user?.full_name || user?.nickname || 'Member';
          return <View key={item.id} style={s.memberRow}>
            <Pressable style={s.memberWho} onPress={() => user && open(profileUrl(user))} accessibilityRole="link">
              <Avatar uri={user?.avatar_url} name={name} size={42} />
              <View style={{ flex: 1 }}>
                <Text style={s.linkTitle} numberOfLines={1}>{name}</Text>
                {user?.nickname ? <Text style={t.muted} numberOfLines={1}>@{user.nickname}</Text> : null}
              </View>
            </Pressable>
            <Pressable onPress={() => void unblock(item.id, name)} disabled={busy === item.id} accessibilityRole="button" accessibilityLabel={`Unblock ${name}`} style={({ pressed }) => [s.unblock, pressed && ui.pressed]}>
              {busy === item.id ? <ActivityIndicator size="small" color="white" /> : <Ionicons name="close" size={16} color="white" />}
              <Text style={s.unblockText}>Unblock</Text>
            </Pressable>
          </View>;
        })}
      </View>}
  </Card>;
}

// ---- Export Data (web: ExportDataSettings) ----
const STATUS_COLORS: Record<string, { bg: string; fg: string }> = {
  pending: { bg: '#FEF9C3', fg: '#854D0E' },
  approved: { bg: '#DBEAFE', fg: '#1E40AF' },
  processing: { bg: '#DBEAFE', fg: '#1E40AF' },
  completed: { bg: '#DCFCE7', fg: '#166534' },
  rejected: { bg: '#FEE2E2', fg: '#991B1B' },
};
const date = (iso: string) => new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });

export function ExportSection({ wide }: SectionProps) {
  const toast = useToast();
  const requests = useQuery({ queryKey: ['settings', 'exports'], queryFn: fetchExportRequests });
  const [submitting, setSubmitting] = useState(false);
  const submit = async () => {
    setSubmitting(true);
    try {
      await requestExport();
      toast.show('Export request submitted successfully! An email will be sent to verify the request. The admin will review and process your request.');
      await requests.refetch();
    } catch (e) {
      toast.show(errorMessage(e, 'Failed to submit export request'), 'error');
    } finally {
      setSubmitting(false);
    }
  };
  return <>
    <Card title="Request an export of your data" icon="download-outline">
      <Notice tone="warning">You may download a copy of all data you have created on this platform. Click the button below to start a new request. An email will be sent to you to verify the request. Then the site admin will review your request and if approved, a zip file will be generated and emailed to you.</Notice>
      <PrimaryButton label="Request Data Export" busyLabel="Submitting..." busy={submitting} onPress={() => void submit()} full={!wide} />
    </Card>
    {(requests.data ?? []).length > 0 ? <Card title="Previous Requests" icon="time-outline">
      {(requests.data ?? []).map(r => {
        const colors = STATUS_COLORS[r.status] ?? { bg: '#F3F4F6', fg: '#1F2937' };
        return <View key={r.id} style={s.exportRow}>
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Text style={[s.status, { backgroundColor: colors.bg, color: colors.fg }]}>{r.status.charAt(0).toUpperCase() + r.status.slice(1)}</Text>
              <Text style={t.muted}>Requested: {date(r.requested_at)}</Text>
            </View>
            {r.processed_at ? <Text style={t.muted}>Processed: {date(r.processed_at)}</Text> : null}
          </View>
          {r.status === 'completed' && r.file_url ? <PrimaryButton icon="download-outline" label="Download" onPress={() => open(r.file_url!)} /> : null}
        </View>;
      })}
    </Card> : null}
  </>;
}

// ---- Follow Hashtags (web: FollowHashtagsSettings) ----
export function HashtagsSection() {
  const toast = useToast();
  const [query, setQuery] = useState('');
  /** Latest list, tagged with the search it answers ('' = followed + popular). */
  const [result, setResult] = useState<{ query: string; items: Hashtag[] } | null>(null);
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const q = query.trim();
  const loading = result?.query !== q;

  const load = useCallback((text: string) => (text ? searchHashtags(text) : fetchFollowedHashtags()), []);
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      load(q).then(items => { if (!cancelled) setResult({ query: q, items }); })
        .catch(() => { if (!cancelled) setResult({ query: q, items: [] }); });
    }, q ? 250 : 0);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [q, load]);

  const items = (result?.items ?? []).map(h => (h.id in overrides ? { ...h, is_following: overrides[h.id] } : h));
  const followed = items.filter(h => h.is_following);
  const available = items.filter(h => !h.is_following);

  const toggle = async (tag: Hashtag, follow: boolean) => {
    setOverrides(prev => ({ ...prev, [tag.id]: follow }));
    try {
      await followHashtag(tag.id, follow);
      toast.show(follow ? `Following #${tag.name}` : `Unfollowed #${tag.name}`);
    } catch (e) {
      setOverrides(prev => ({ ...prev, [tag.id]: !follow }));
      toast.show(errorMessage(e, follow ? 'Failed to follow hashtag' : 'Failed to unfollow hashtag'), 'error');
    }
  };

  return <Card title="Manage Your Hashtags" icon="pricetag-outline" subtitle="Add or remove hashtags to follow topics and stay updated with the content you care about.">
    <SearchBox value={query} onChange={setQuery} placeholder="Search hashtags..." />
    {loading ? <ActivityIndicator color={palette.teal} style={{ paddingVertical: 12 }} /> : null}
    {followed.length > 0 ? <View style={{ gap: 8 }}>
      <Text style={t.sectionTitle}>Following ({followed.length})</Text>
      <View style={s.tags}>
        {followed.map(tag => <Pressable key={tag.id} onPress={() => void toggle(tag, false)} accessibilityRole="button" accessibilityLabel={`Unfollow #${tag.name}`} style={({ pressed }) => [s.tag, pressed && ui.pressed]}>
          <Text style={s.tagText}>#{tag.name}</Text>
          <Ionicons name="close" size={14} color={palette.ink} />
        </Pressable>)}
      </View>
    </View> : null}
    {available.length > 0 ? <View style={{ gap: 8 }}>
      <Text style={t.sectionTitle}>{q ? 'Search Results' : 'Popular Hashtags'}</Text>
      {available.map(tag => <View key={tag.id} style={s.tagRow}>
        <Ionicons name="pricetag-outline" size={18} color={palette.teal} />
        <View style={{ flex: 1 }}>
          <Text style={s.linkTitle}>#{tag.name}</Text>
          <Text style={t.muted}>{tag.post_count} {tag.post_count === 1 ? 'post' : 'posts'}</Text>
        </View>
        <Pressable onPress={() => void toggle(tag, true)} accessibilityRole="button" accessibilityLabel={`Follow #${tag.name}`} style={({ pressed }) => [s.follow, pressed && ui.pressed]}>
          <Ionicons name="add" size={16} color={palette.ink} /><Text style={s.followText}>Follow</Text>
        </Pressable>
      </View>)}
    </View> : null}
    {!loading && items.length === 0 ? <View style={{ alignItems: 'center', gap: 8, paddingVertical: 20 }}>
      <Ionicons name="pricetag-outline" size={40} color={palette.border} />
      <Text style={[t.muted, { textAlign: 'center' }]}>No hashtags found. Try searching for topics you&apos;re interested in!</Text>
    </View> : null}
  </Card>;
}

// ---- Billing & Payouts: Stripe checkout and Connect run on the website ----
export function WebsiteSection({ tab }: SectionProps & { tab: 'billing' | 'payouts' }) {
  const billing = tab === 'billing';
  return <Card title={billing ? 'Billing & Subscription' : 'Payouts'} icon={billing ? 'card-outline' : 'cash-outline'}>
    <Text style={t.body}>{billing
      ? 'Your subscription, payment methods and invoices are managed securely through Stripe on the YKC website.'
      : 'Your Stripe payout account and transfer history are managed securely on the YKC website.'}</Text>
    <PrimaryButton icon="open-outline" label={billing ? 'Manage billing on the website' : 'Manage payouts on the website'} onPress={() => open(siteUrl(`/dashboard/settings?tab=${tab}`))} full />
  </Card>;
}

const s = StyleSheet.create({
  linkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, padding: 16, borderRadius: 18, backgroundColor: tone.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: tone.line, ...tone.shadow },
  linkIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: tone.canvas },
  linkTitle: { fontFamily: fonts.bold, fontSize: 15, color: palette.ink },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 14, backgroundColor: tone.canvas },
  memberWho: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  unblock: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38, paddingHorizontal: 12, borderRadius: 10, backgroundColor: '#EF4444' },
  unblockText: { fontFamily: fonts.bold, fontSize: 13, color: 'white' },
  exportRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: tone.canvas, flexWrap: 'wrap' },
  status: { overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, fontFamily: fonts.bold, fontSize: 12 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 36, borderRadius: 999, backgroundColor: palette.gold },
  tagText: { fontFamily: fonts.bold, fontSize: 13, color: palette.ink },
  tagRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, backgroundColor: tone.canvas },
  follow: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, paddingHorizontal: 12, borderRadius: 10, backgroundColor: palette.gold },
  followText: { fontFamily: fonts.bold, fontSize: 13, color: palette.ink },
});

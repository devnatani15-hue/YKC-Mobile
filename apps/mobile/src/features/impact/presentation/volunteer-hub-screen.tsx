import { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Sheet, ToastProvider, confirmAction, errorMessage, useToast } from '@/features/feed/presentation/feed-ui';
import { setOpportunitySaved } from '@/features/explore/data/discover-repository';
import { dayLabel } from '@/features/explore/domain/discover';
import { stripHtml } from '@/features/network/domain/members';
import { ChipRow } from '@/features/network/presentation/network-ui';
import { CardButton } from '@/features/organizations/presentation/page-card';
import { PrimaryButton, ToggleRow } from '@/features/settings/presentation/settings-ui';
import {
  canWithdraw, changeApplication, fetchHourGroups, fetchHoursToReview, fetchMyApplications, fetchSaved, resubmitHours, reviewHours,
  type HourEntry, type HoursPayload, type HoursToReview, type MyApplication, type SavedItem,
} from '../data/impact-repository';
import { HoursForm } from './hours-form';
import { Heading, ImpactPage, Loadable, StatusTag, hoursLabel, i } from './impact-ui';

export const HUB_TABS = ['hours', 'review', 'applications', 'saved'] as const;
export type HubTab = (typeof HUB_TABS)[number];

const entryHours = (e: HourEntry) => e.hours ?? (e.start_time && e.end_time ? (Date.parse(e.end_time) - Date.parse(e.start_time)) / 3_600_000 : 0);
const dateOf = (iso: string) => dayLabel(iso.length > 10 ? new Date(iso).toLocaleDateString('en-CA') : iso);

/** web: Volunteer Hub (components/profile/VolunteerHoursTab). */
export function VolunteerHubScreen({ initialTab }: { initialTab: HubTab }) {
  return <ToastProvider><Hub initialTab={initialTab} /></ToastProvider>;
}

function Hub({ initialTab }: { initialTab: HubTab }) {
  const router = useRouter();
  const client = useQueryClient();
  const toast = useToast();
  const [tab, setTab] = useState<HubTab>(initialTab);
  const [busy, setBusy] = useState<string | null>(null);
  const review = useQuery({ queryKey: ['impact', 'review'], queryFn: fetchHoursToReview });
  /** Runs one change, says how it went, and reloads the lists it touches. */
  const act = async (key: string, action: () => Promise<unknown>, done: string) => {
    setBusy(key);
    try {
      await action();
      toast.show(done);
      await Promise.all([client.invalidateQueries({ queryKey: ['impact'] }), client.invalidateQueries({ queryKey: ['discover', 'volunteer-marks'] })]);
    } catch (e) {
      toast.show(errorMessage(e), 'error');
    } finally { setBusy(null); }
  };

  return <ImpactPage title="Volunteer Hub" onRefresh={() => client.invalidateQueries({ queryKey: ['impact'] })}>
    <ChipRow<HubTab> wrap value={tab} onChange={setTab} options={[
      { value: 'hours', label: 'Hours', icon: 'time-outline' },
      { value: 'review', label: 'To approve', icon: 'checkmark-done-outline', badge: review.data?.length },
      { value: 'applications', label: 'Applications', icon: 'document-text-outline' },
      { value: 'saved', label: 'Saved', icon: 'bookmark-outline' },
    ]} />
    {tab === 'hours' ? <>
      <PrimaryButton full label="Log volunteer hours" icon="add" onPress={() => router.push('/log-hours')} />
      <Hours />
    </> : tab === 'review' ? <Loadable query={review} empty={review.data?.length === 0 && 'Nothing to approve. When an organization adds past hours for you, they appear here.'}>
      {review.data?.map(entry => <ReviewCard key={entry.id} entry={entry} busy={busy === entry.id} onReview={action => void act(entry.id, () => reviewHours(entry.id, action), action === 'accept' ? 'Hours accepted' : 'Hours declined')} />)}
    </Loadable>
      : tab === 'applications' ? <Applications busy={busy} act={act} /> : <Saved busy={busy} act={act} />}
  </ImpactPage>;
}
type Act = (key: string, action: () => Promise<unknown>, done: string) => Promise<void>;

function Hours() {
  const client = useQueryClient();
  const toast = useToast();
  const query = useQuery({ queryKey: ['impact', 'hours'], queryFn: fetchHourGroups });
  const [editing, setEditing] = useState<HourEntry | null>(null);
  const groups = (query.data ?? []).filter(g => g.entries.length);
  const resubmit = async (payload: HoursPayload) => {
    if (!editing) return;
    await resubmitHours(editing.id, payload);
    setEditing(null);
    toast.show('Sent again for approval');
    void client.invalidateQueries({ queryKey: ['impact'] });
  };
  return <Loadable query={query} empty={groups.length === 0 && 'No hours logged yet.'}>
    {groups.map(group => <View key={group.engagementId} style={{ gap: 10 }}>
      <View>
        <Heading>{group.pageName}</Heading>
        <Text style={i.small}>{hoursLabel(group.entries.filter(e => e.status === 'approved').reduce((sum, e) => sum + entryHours(e), 0))} approved</Text>
      </View>
      {group.entries.map(entry => <View key={entry.id} style={i.card}>
        <View style={i.spread}>
          <View style={{ flex: 1 }}>
            <Text style={i.title}>{hoursLabel(entryHours(entry))} · {dateOf(entry.entry_date)}</Text>
            {entry.activity_role || entry.program_event_tag ? <Text style={i.small}>{[entry.activity_role, entry.program_event_tag].filter(Boolean).join(' · ')}</Text> : null}
          </View>
          <StatusTag status={entry.status} label={entry.status === 'pending' ? 'Pending approval' : undefined} />
        </View>
        <Text style={i.text}>{stripHtml(entry.description)}</Text>
        {entry.reviewer_note ? <Text style={i.text}>Note from {group.pageName}: {entry.reviewer_note}</Text> : null}
        {entry.status === 'needs_changes' ? <CardButton label="Fix and send again" icon="create-outline" onPress={() => setEditing(entry)} /> : null}
      </View>)}
    </View>)}
    <Sheet visible={!!editing} onClose={() => setEditing(null)} title="Fix your hours">
      {editing ? <View style={{ paddingBottom: 12 }}><HoursForm key={editing.id} initial={editing} submitLabel="Send again" onSubmit={resubmit} /></View> : null}
    </Sheet>
  </Loadable>;
}

function ReviewCard({ entry, busy, onReview }: { entry: HoursToReview; busy: boolean; onReview: (action: 'accept' | 'reject') => void }) {
  const decline = async () => {
    if (await confirmAction('Decline these hours?', 'They will not be added to your record.', 'Decline')) onReview('reject');
  };
  return <View style={i.card}>
    <Text style={i.title}>{hoursLabel(Number(entry.hours))} · {dateOf(entry.entryDate)}</Text>
    <Text style={i.small}>{[entry.org?.name, entry.programEventTag].filter(Boolean).join(' · ')}</Text>
    {entry.description ? <Text style={i.text}>{stripHtml(entry.description)}</Text> : null}
    <View style={i.row}>
      <CardButton flex label="Decline" variant="ghost" disabled={busy} onPress={() => void decline()} />
      <CardButton flex label="Accept" variant="solid" disabled={busy} onPress={() => onReview('accept')} />
    </View>
  </View>;
}

function Applications({ busy, act }: { busy: string | null; act: Act }) {
  const query = useQuery({ queryKey: ['impact', 'applications'], queryFn: fetchMyApplications });
  const [showArchived, setShowArchived] = useState(false);
  const all = query.data ?? [];
  const shown = all.filter(a => a.archived === showArchived);
  const withdraw = async (a: MyApplication) => {
    if (await confirmAction('Withdraw this application?', a.title, 'Withdraw')) await act(a.key, () => changeApplication(a, 'withdraw'), 'Application withdrawn');
  };
  return <>
    {all.some(a => a.archived) || showArchived ? <ToggleRow label="Show archived" value={showArchived} onChange={setShowArchived} /> : null}
    <Loadable query={query} empty={shown.length === 0 && (showArchived ? 'No archived applications.' : 'No applications yet. Find opportunities in Discover.')}>
      {shown.map(a => <View key={a.key} style={i.card}>
        <View style={i.spread}>
          <View style={{ flex: 1 }}>
            <Text style={i.title}>{a.title}</Text>
            <Text style={i.small}>{[a.org, a.kind === 'event' ? 'Event' : null, a.date ? dateOf(a.date) : null].filter(Boolean).join(' · ')}</Text>
          </View>
          <StatusTag status={a.status} />
        </View>
        <View style={i.row}>
          {canWithdraw(a) ? <CardButton flex label="Withdraw" variant="ghost" disabled={busy === a.key} onPress={() => void withdraw(a)} /> : null}
          <CardButton flex label={a.archived ? 'Move back' : 'Archive'} variant="ghost" disabled={busy === a.key} onPress={() => void act(a.key, () => changeApplication(a, a.archived ? 'unarchive' : 'archive'), a.archived ? 'Moved back' : 'Archived')} />
        </View>
      </View>)}
    </Loadable>
  </>;
}

function Saved({ busy, act }: { busy: string | null; act: Act }) {
  const router = useRouter();
  const query = useQuery({ queryKey: ['impact', 'saved'], queryFn: fetchSaved });
  const open = (item: SavedItem) => router.push(`/browse/${item.eventId ? 'events' : 'volunteer'}?search=${encodeURIComponent(item.title)}`);
  return <Loadable query={query} empty={query.data?.length === 0 && 'Nothing saved yet. Tap the bookmark on an opportunity to keep it here.'}>
    {query.data?.map(item => <View key={item.id} style={i.card}>
      <View style={i.spread}>
        <View style={{ flex: 1 }}>
          <Text style={i.title}>{item.title}</Text>
          <Text style={i.small}>{[item.org, item.date ? dateOf(item.date) : null].filter(Boolean).join(' · ')}</Text>
        </View>
        {item.applied ? <StatusTag status="approved" label="Applied" /> : null}
      </View>
      <View style={i.row}>
        <CardButton flex label="Remove" variant="ghost" disabled={busy === item.id} onPress={() => void act(item.id, () => setOpportunitySaved(item.targetId, item.eventId, false), 'Removed from saved')} />
        <CardButton flex label="View" onPress={() => open(item)} />
      </View>
    </View>)}
  </Loadable>;
}

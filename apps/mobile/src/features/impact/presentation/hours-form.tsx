import { useState } from 'react';
import { Text, View } from 'react-native';
import { errorMessage } from '@/features/feed/presentation/feed-ui';
import { SegmentedTabs, SelectField } from '@/features/network/presentation/network-ui';
import { Field, Input, PrimaryButton } from '@/features/settings/presentation/settings-ui';
import { ACTIVITY_ROLES, type HourEntry, type HoursPayload } from '../data/impact-repository';
import { DateTimeField, i, toDay } from './impact-ui';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Hours entry, for a new log or for sending back one that needs changes. */
export function HoursForm({ initial, events = [], submitLabel, onSubmit }: { initial?: HourEntry; events?: { id: string; title: string }[]; submitLabel: string; onSubmit: (payload: HoursPayload) => Promise<void> }) {
  const [day, setDay] = useState(initial?.entry_date.slice(0, 10) ?? toDay(new Date()));
  const [mode, setMode] = useState<'hours' | 'times'>(initial?.start_time && initial.hours == null ? 'times' : 'hours');
  const [hours, setHours] = useState(initial?.hours != null ? String(initial.hours) : '');
  const [start, setStart] = useState(initial?.start_time?.slice(11, 16) ?? '');
  const [end, setEnd] = useState(initial?.end_time?.slice(11, 16) ?? '');
  const [role, setRole] = useState(initial?.activity_role ?? '');
  const [event, setEvent] = useState(initial?.program_event_tag ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const problem = () => {
    if (!DAY.test(day) || Number.isNaN(Date.parse(day))) return 'Please choose the date you volunteered.';
    if (day > toDay(new Date())) return 'The date can’t be in the future.';
    if (mode === 'hours' && !(Number(hours) > 0 && Number(hours) <= 24)) return 'Please enter between 0 and 24 hours.';
    if (mode === 'times' && !(TIME.test(start) && TIME.test(end))) return 'Please enter a start and end time.';
    if (mode === 'times' && end <= start) return 'The end time must be after the start time.';
    if (!initial && !role) return 'Please choose what you did.';
    if (!description.trim()) return 'Please describe what you did.';
    if (link.trim() && !/^https?:\/\//i.test(link.trim())) return 'Links must start with http:// or https://';
    return null;
  };
  const submit = async () => {
    const message = problem();
    setError(message);
    if (message) return;
    setBusy(true);
    try {
      await onSubmit({
        entry_date: day, description: description.trim(),
        ...(initial ? {} : { activity_role: role }),
        ...(mode === 'hours' ? { hours: Number(hours) } : { start_time: `${day}T${start}:00`, end_time: `${day}T${end}:00` }),
        ...(initial || event.trim() ? { program_event_tag: event.trim() } : {}),
        ...(link.trim() ? { link_url: link.trim() } : {}),
      });
    } catch (e) {
      setError(errorMessage(e));
    } finally { setBusy(false); }
  };

  return <View style={{ gap: 16 }}>
    <Field label="Date"><DateTimeField mode="date" value={day} onChange={setDay} label="Date" /></Field>
    <SegmentedTabs stretch value={mode} onChange={setMode} tabs={[{ value: 'hours', label: 'Total hours', icon: 'hourglass-outline' }, { value: 'times', label: 'Start and end', icon: 'time-outline' }]} />
    {mode === 'hours' ? <Field label="Hours"><Input value={hours} onChangeText={setHours} keyboardType="decimal-pad" placeholder="For example 2.5" accessibilityLabel="Hours" /></Field>
      : <View style={i.row}>
        <View style={{ flex: 1 }}><Field label="Start"><DateTimeField mode="time" value={start} onChange={setStart} label="Start time" /></Field></View>
        <View style={{ flex: 1 }}><Field label="End"><DateTimeField mode="time" value={end} onChange={setEnd} label="End time" /></Field></View>
      </View>}
    {!initial ? <SelectField label="What you did" icon="hand-left-outline" value={role} onChange={setRole} options={[{ value: '', label: 'Choose' }, ...ACTIVITY_ROLES.map(value => ({ value, label: value }))]} /> : null}
    <Field label="Description"><Input multiline value={description} onChangeText={setDescription} accessibilityLabel="Description" /></Field>
    {events.length ? <SelectField label="Event (optional)" icon="calendar-outline" value={event} onChange={setEvent} options={[{ value: '', label: 'None' }, ...events.map(e => ({ value: e.title, label: e.title }))]} />
      : <Field label="Program or event (optional)"><Input value={event} onChangeText={setEvent} accessibilityLabel="Program or event" /></Field>}
    <Field label="Link (optional)" hint="A photo or page that shows the work"><Input value={link} onChangeText={setLink} autoCapitalize="none" keyboardType="url" accessibilityLabel="Link" /></Field>
    {error ? <Text style={i.error} accessibilityLiveRegion="polite">{error}</Text> : null}
    <PrimaryButton full label={submitLabel} busyLabel="Sending…" busy={busy} onPress={() => void submit()} />
  </View>;
}

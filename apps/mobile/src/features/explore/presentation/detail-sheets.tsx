import { useState } from 'react';
import { Image, Linking, StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fonts, palette } from '@/design-system/theme';
import { Avatar, OptionRow, Sheet, confirmAction, errorMessage, feedColors } from '@/features/feed/presentation/feed-ui';
import { useAuth } from '@/features/identity/presentation/auth-provider';
import { relativeTime, stripHtml } from '@/features/network/domain/members';
import { CardButton, openOnWebsite } from '@/features/organizations/presentation/page-card';
import { Field, Input, PrimaryButton, ToggleRow } from '@/features/settings/presentation/settings-ui';
import { applyToEvent, applyToOpportunity, fetchEventRoles, joinGroup, leaveGroup, setRsvp, type ApplicationForm } from '../data/discover-repository';
import {
  dayLabel, eventEnded, eventIdOf, eventTypeLabel, eventWhen, formatIcon, formatLabel, rsvpMode, titleCase,
  type DiscoverEvent, type Group, type Opportunity, type RsvpStatus, type Story,
} from '../domain/discover';
import { MetaLine, Tag, d, placeOf } from './discover-ui';
import { useMemberships, useMyRsvps, useVolunteerMarks } from './use-discover';

export type DetailItem =
  | { type: 'event'; event: DiscoverEvent }
  | { type: 'opportunity'; opportunity: Opportunity }
  | { type: 'group'; group: Group; forum?: boolean }
  | { type: 'story'; story: Story };

const TITLES: Record<DetailItem['type'], string> = { event: 'Event', opportunity: 'Volunteer opportunity', group: 'Group', story: 'Story' };

/** Details of whatever was tapped on Discover, with the member's actions. */
export function DetailSheet({ item, onClose }: { item: DetailItem | null; onClose: () => void }) {
  if (!item) return null;
  return <Sheet visible onClose={onClose} title={TITLES[item.type]}>
    {item.type === 'event' ? <EventDetail event={item.event} />
      : item.type === 'opportunity' ? <OpportunityDetail item={item.opportunity} />
        : item.type === 'group' ? <GroupDetail group={item.group} forum={item.forum} />
          : <StoryDetail story={item.story} />}
  </Sheet>;
}

const openLink = (url: string) => { void Linking.openURL(url).catch(() => {}); };

function EventDetail({ event }: { event: DiscoverEvent }) {
  const { session } = useAuth();
  const client = useQueryClient();
  const { rsvps, set } = useMyRsvps();
  const { isApplied } = useVolunteerMarks();
  const [now] = useState(() => Date.now());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const mine = rsvps[event.id];
  const own = event.organizer_id === session?.user.id;
  const ended = eventEnded(event, now);
  const mode = rsvpMode(event);
  const applied = isApplied(`event-${event.id}`);

  const choose = async (status: RsvpStatus) => {
    const next = mine === status ? null : status;
    setBusy(status);
    setError(null);
    try {
      await setRsvp(event.id, next ?? 'leave');
      set(event.id, next);
      void client.invalidateQueries({ queryKey: ['discover', 'events'] });
      void client.invalidateQueries({ queryKey: ['impact', 'summary'] });
    } catch (e) {
      setError(errorMessage(e));
    } finally { setBusy(null); }
  };

  return <View style={s.stack}>
    {event.featured_image_url ? <Image source={{ uri: event.featured_image_url }} style={s.image} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
    <View style={d.tags}><Tag label={eventTypeLabel(event.event_type)} />{ended ? <Tag label="Ended" color={palette.muted} background="#E6EFEF" /> : null}</View>
    <Text style={s.heading}>{event.title}</Text>
    {event.page ? <Text style={d.by}>by {event.page.name}</Text> : null}
    <MetaLine icon="time-outline" lines={3}>{eventWhen(event)}</MetaLine>
    <MetaLine icon={formatIcon(event.location_type)} lines={3}>{formatLabel(event.location_type)} · {placeOf(event)}</MetaLine>
    <MetaLine icon="people-outline">{event.attendee_count ?? 0} going{event.max_attendees ? ` · ${event.max_attendees} places` : ''}</MetaLine>
    <Body html={event.description} />
    {error ? <ErrorText>{error}</ErrorText> : null}
    {own ? <Text style={d.by}>This is your event.</Text> : ended ? null
      : mode === 'none' ? <Text style={d.by}>No RSVP needed. Just show up!</Text>
        : mode === 'external' ? <PrimaryButton full label="Register on their website" icon="open-outline" onPress={() => openLink(event.external_registration_url!)} />
          : <View style={s.row}>
            <CardButton flex label={mine === 'going' ? 'Going ✓' : 'Going'} variant={mine === 'going' ? 'solid' : 'outline'} disabled={!!busy} onPress={() => void choose('going')} />
            <CardButton flex label={mine === 'interested' ? 'Interested ✓' : 'Interested'} variant={mine === 'interested' ? 'solid' : 'outline'} disabled={!!busy} onPress={() => void choose('interested')} />
          </View>}
    {mine && event.virtual_link && !ended ? <CardButton label="Join online" icon="videocam-outline" onPress={() => openLink(event.virtual_link!)} /> : null}
    {event.has_volunteer_opportunity && !own && !ended
      ? applied ? <Text style={s.success}>You’ve applied to volunteer at this event.</Text>
        : applying ? <ApplyForm id={`event-${event.id}`} eventId={event.id} skills={[]} onDone={() => setApplying(false)} />
          : <CardButton label="Volunteer at this event" icon="hand-left-outline" onPress={() => setApplying(true)} />
      : null}
    <CardButton label="Open full page" variant="ghost" icon="open-outline" onPress={() => openOnWebsite(`/events/${event.id}`)} />
  </View>;
}

function OpportunityDetail({ item }: { item: Opportunity }) {
  const { session } = useAuth();
  const { isApplied, isSaved, toggleSaved } = useVolunteerMarks();
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const eventId = eventIdOf(item);
  const own = !!session && (item.page?.owner_id === session.user.id || item.event_organizer_id === session.user.id);
  const saved = isSaved(item.id);
  const activities = [...(item.activities ?? []), item.other_activity].filter(Boolean).join(', ');
  const save = async () => { setError(null); try { await toggleSaved(item); } catch (e) { setError(errorMessage(e)); } };

  return <View style={s.stack}>
    <View style={d.tags}>
      {item.commitment ? <Tag label={titleCase(item.commitment)} /> : null}
      {item.opportunity_type ? <Tag label={titleCase(item.opportunity_type)} /> : null}
    </View>
    <Text style={s.heading}>{item.title}</Text>
    {item.page ? <Text style={d.by}>{item.page.name}</Text> : null}
    <MetaLine icon={formatIcon(item.location_type)} lines={3}>{[formatLabel(item.location_type), item.address || item.page?.city].filter(Boolean).join(' · ')}</MetaLine>
    {item.opportunity_date ? <MetaLine icon="calendar-outline">{dayLabel(item.opportunity_date)}</MetaLine> : null}
    {item.min_age ? <MetaLine icon="person-outline">Minimum age {item.min_age}</MetaLine> : null}
    <Body html={item.description} />
    {activities ? <Labelled label="Activities">{activities}</Labelled> : null}
    {item.helpful_skills?.length ? <Labelled label="Helpful skills">{item.helpful_skills.join(', ')}</Labelled> : null}
    {item.additional_info ? <Labelled label="Good to know">{stripHtml(item.additional_info)}</Labelled> : null}
    {error ? <ErrorText>{error}</ErrorText> : null}
    {applying ? <ApplyForm id={item.id} eventId={eventId} skills={item.helpful_skills ?? []} onDone={() => setApplying(false)} /> : <>
      {own ? <Text style={d.by}>This is your own listing.</Text>
        : isApplied(item.id) ? <Text style={s.success}>You’ve applied. Follow it in Volunteer Hub.</Text>
          : <PrimaryButton full label="Apply to volunteer" icon="hand-left-outline" onPress={() => setApplying(true)} />}
      <CardButton label={saved ? 'Saved' : 'Save for later'} icon={saved ? 'bookmark' : 'bookmark-outline'} onPress={() => void save()} />
    </>}
  </View>;
}

/** web: the opportunity and event volunteer application forms. */
function ApplyForm({ id, eventId, skills, onDone }: { id: string; eventId: string | null; skills: string[]; onDone: () => void }) {
  const { markApplied } = useVolunteerMarks();
  const roles = useQuery({ queryKey: ['discover', 'event-roles', eventId], queryFn: () => fetchEventRoles(eventId!), enabled: !!eventId });
  const [form, setForm] = useState<ApplicationForm>({ why: '', experience: '', notes: '', skills: [], phone: '', roleId: null, availability: '' });
  const [attend, setAttend] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const put = (patch: Partial<ApplicationForm>) => setForm(prev => ({ ...prev, ...patch }));

  const submit = async () => {
    if (!form.why.trim()) { setError('Please tell them why you would like to volunteer.'); return; }
    if (eventId && !(attend && agree)) { setError('Please accept both statements to apply.'); return; }
    setBusy(true);
    setError(null);
    try {
      await (eventId ? applyToEvent(eventId, form) : applyToOpportunity(id, form));
      markApplied(id);
      onDone();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return <View style={s.form}>
    <Text style={s.formTitle}>Your application</Text>
    {roles.data?.length ? <Field label="Role">
      {roles.data.map(role => <OptionRow key={role.id} label={role.role_name} hint={role.role_description ?? undefined} selected={form.roleId === role.id} onPress={() => put({ roleId: form.roleId === role.id ? null : role.id })} />)}
    </Field> : null}
    <Field label="Why would you like to volunteer? *"><Input multiline value={form.why} onChangeText={why => put({ why })} accessibilityLabel="Why would you like to volunteer" /></Field>
    <Field label="Relevant experience"><Input multiline value={form.experience} onChangeText={experience => put({ experience })} accessibilityLabel="Relevant experience" /></Field>
    {skills.length ? <Field label="Skills you have">
      {skills.map(skill => <ToggleRow key={skill} label={skill} value={form.skills.includes(skill)} onChange={on => put({ skills: on ? [...form.skills, skill] : form.skills.filter(x => x !== skill) })} />)}
    </Field> : null}
    {eventId ? <>
      <Field label="Phone"><Input value={form.phone} onChangeText={phone => put({ phone })} keyboardType="phone-pad" accessibilityLabel="Phone" /></Field>
      <Field label="Availability or preferred shift"><Input value={form.availability} onChangeText={availability => put({ availability })} accessibilityLabel="Availability" /></Field>
    </> : null}
    <Field label="Questions or comments"><Input multiline value={form.notes} onChangeText={notes => put({ notes })} accessibilityLabel="Questions or comments" /></Field>
    {eventId ? <>
      <ToggleRow label="I will attend and volunteer at this event." value={attend} onChange={setAttend} />
      <ToggleRow label="I agree to volunteer responsibly and follow organizer guidance." value={agree} onChange={setAgree} />
    </> : null}
    {error ? <ErrorText>{error}</ErrorText> : null}
    <PrimaryButton full label="Send application" busyLabel="Sending…" busy={busy} onPress={() => void submit()} />
    <CardButton label="Cancel" variant="ghost" disabled={busy} onPress={onDone} />
  </View>;
}

function GroupDetail({ group, forum }: { group: Group; forum?: boolean }) {
  const client = useQueryClient();
  const { membershipOf, set } = useMemberships();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const membership = membershipOf(group.id);
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try { await action(); void client.invalidateQueries({ queryKey: ['discover', 'groups'] }); }
    catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  };
  const join = () => run(async () => set(group.id, await joinGroup(group.id)));
  const leave = async () => {
    if (!(await confirmAction('Leave this group?', `You will no longer be a member of ${group.name}.`, 'Leave'))) return;
    await run(async () => { await leaveGroup(group.id); set(group.id, 'none'); });
  };

  return <View style={s.stack}>
    <View style={[s.row, { alignItems: 'center' }]}>
      <Avatar uri={group.icon_url || group.cover_image_url} name={group.name} size={64} />
      <Text style={[s.heading, { flex: 1 }]}>{group.name}</Text>
    </View>
    <MetaLine icon={group.privacy === 'private' ? 'lock-closed-outline' : 'earth-outline'}>{group.privacy === 'private' ? 'Private group' : 'Public group'}</MetaLine>
    <MetaLine icon="people-outline">{group.members} {group.members === 1 ? 'member' : 'members'}</MetaLine>
    {group.location_address ? <MetaLine icon="location-outline" lines={2}>{group.location_address}</MetaLine> : null}
    <Body html={group.description} />
    {error ? <ErrorText>{error}</ErrorText> : null}
    {membership === 'none' ? <PrimaryButton full label={group.privacy === 'private' ? 'Ask to join' : 'Join group'} busyLabel="Joining…" busy={busy} icon="add" onPress={() => void join()} />
      : membership === 'requested' ? <Text style={s.success}>Request sent. The group’s admins will answer it.</Text>
        : <PrimaryButton full label={forum ? 'Open the forum' : 'Open the group'} icon="open-outline" onPress={() => openOnWebsite(`/dashboard/groups/${group.id}`)} />}
    {membership === 'member' ? <CardButton label="Leave group" variant="ghost" disabled={busy} onPress={() => void leave()} /> : null}
  </View>;
}

function StoryDetail({ story }: { story: Story }) {
  return <View style={s.stack}>
    {story.featured_image_url ? <Image source={{ uri: story.featured_image_url }} style={s.image} resizeMode="cover" accessibilityIgnoresInvertColors /> : null}
    <Text style={s.heading}>{story.title}</Text>
    <View style={d.author}>
      <Avatar uri={story.author?.avatar_url} name={story.author?.name} size={32} />
      <Text style={d.by}>{[story.author?.name, relativeTime(story.published_at)].filter(Boolean).join(' · ')}</Text>
    </View>
    <Body html={story.content || story.excerpt} />
    <CardButton label="React or comment on the website" variant="ghost" icon="open-outline" onPress={() => openOnWebsite(`/dashboard/stories/${story.slug}`)} />
  </View>;
}

function Body({ html }: { html: string | null }) {
  const text = stripHtml(html);
  return text ? <Text style={s.body} selectable>{text}</Text> : null;
}
function Labelled({ label, children }: { label: string; children: string }) {
  return <View style={{ gap: 2 }}><Text style={s.label}>{label}</Text><Text style={s.body}>{children}</Text></View>;
}
function ErrorText({ children }: { children: string }) {
  return <Text style={s.error} accessibilityLiveRegion="polite">{children}</Text>;
}

const s = StyleSheet.create({
  stack: { gap: 12, paddingBottom: 12 },
  row: { flexDirection: 'row', gap: 10 },
  image: { width: '100%', aspectRatio: 16 / 9, borderRadius: 16, backgroundColor: '#E0F5F3' },
  heading: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 29, color: palette.ink },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 23, color: palette.ink },
  label: { fontFamily: fonts.bold, fontSize: 13, color: palette.ink },
  form: { gap: 14, padding: 14, borderRadius: 16, backgroundColor: '#F4F8F8' },
  formTitle: { fontFamily: fonts.bold, fontSize: 17, color: palette.ink },
  success: { fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: '#15803D' },
  error: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: feedColors.danger },
});

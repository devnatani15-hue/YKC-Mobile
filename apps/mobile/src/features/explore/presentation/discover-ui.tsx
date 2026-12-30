import type { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fonts, palette } from '@/design-system/theme';
import { Avatar, errorMessage, feedColors, ui } from '@/features/feed/presentation/feed-ui';
import { relativeTime, stripHtml } from '@/features/network/domain/members';
import { EmptyState, tone } from '@/features/network/presentation/network-ui';
import { CardButton } from '@/features/organizations/presentation/page-card';
import { eventIdOf, eventTypeLabel, eventWhen, formatIcon, formatLabel, titleCase, type DiscoverEvent, type Group, type Membership, type Opportunity, type RsvpStatus, type Story } from '../domain/discover';

type Icon = keyof typeof Ionicons.glyphMap;

export function MetaLine({ icon, children, lines = 1 }: { icon: Icon; children: ReactNode; lines?: number }) {
  return <View style={d.meta}>
    <Ionicons name={icon} size={15} color={palette.teal} style={{ marginTop: 2 }} />
    <Text style={d.metaText} numberOfLines={lines}>{children}</Text>
  </View>;
}

export function Tag({ label, color = palette.teal, background = tone.tealSoft }: { label: string; color?: string; background?: string }) {
  return <View style={[d.tag, { backgroundColor: background }]}><Text style={[d.tagText, { color }]} numberOfLines={1}>{label}</Text></View>;
}

function Card({ width, onPress, label, children }: { width: number | '100%'; onPress: () => void; label: string; children: ReactNode }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [d.card, { width }, pressed && { opacity: 0.9 }]}>{children}</Pressable>;
}

function Cover({ uri, icon, children }: { uri: string | null; icon: Icon; children?: ReactNode }) {
  return <View style={d.cover}>
    {uri ? <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors /> : <Ionicons name={icon} size={38} color="#7DBDB8" />}
    {children}
  </View>;
}

/** Tear-off calendar date over an event photo. */
function DateBlock({ iso }: { iso: string }) {
  const date = new Date(iso);
  return <View style={d.date}>
    <Text style={d.dateMonth}>{date.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()}</Text>
    <Text style={d.dateDay}>{date.getDate()}</Text>
  </View>;
}

export const placeOf = (event: Pick<DiscoverEvent, 'location' | 'location_type' | 'venue_name' | 'venue_city'>) =>
  event.location_type === 'virtual' ? 'Online' : event.location || [event.venue_name, event.venue_city].filter(Boolean).join(', ') || 'Location to be announced';

export function EventCard({ event, width, rsvp, onPress }: { event: DiscoverEvent; width: number; rsvp?: RsvpStatus; onPress: () => void }) {
  return <Card width={width} onPress={onPress} label={`Event: ${event.title}`}>
    <Cover uri={event.featured_image_url} icon="calendar-outline">
      <DateBlock iso={event.start_date} />
      {rsvp ? <View style={d.corner}><Tag label={rsvp === 'going' ? 'Going' : 'Interested'} color="white" background={palette.teal} /></View> : null}
    </Cover>
    <View style={d.body}>
      <Text style={d.kicker} numberOfLines={1}>{eventTypeLabel(event.event_type)}</Text>
      <Text style={d.title} numberOfLines={2}>{event.title}</Text>
      {event.page ? <Text style={d.by} numberOfLines={1}>by {event.page.name}</Text> : null}
      <MetaLine icon="time-outline">{eventWhen(event)}</MetaLine>
      <MetaLine icon={formatIcon(event.location_type)}>{placeOf(event)}</MetaLine>
      <MetaLine icon="people-outline">{formatLabel(event.location_type)} · {event.attendee_count ?? 0} going</MetaLine>
    </View>
  </Card>;
}

export function OpportunityCard({ item, width, saved, applied, onPress, onSave }: { item: Opportunity; width: number; saved: boolean; applied: boolean; onPress: () => void; onSave: () => void }) {
  const description = stripHtml(item.description);
  return <View style={[d.card, { width }]}>
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Opportunity: ${item.title}`} style={({ pressed }) => [d.body, pressed && { opacity: 0.8 }]}>
      <View style={[d.tags, { paddingRight: 44 }]}>
        {eventIdOf(item) ? <Tag label="At an event" color={feedColors.secondaryDark} background="#FFF3D6" /> : null}
        {item.commitment ? <Tag label={titleCase(item.commitment)} /> : null}
        {applied ? <Tag label="Applied" color={tone.success} background={tone.successSoft} /> : null}
      </View>
      <Text style={d.title} numberOfLines={2}>{item.title}</Text>
      {item.page ? <Text style={d.by} numberOfLines={1}>{item.page.name}</Text> : null}
      {description ? <Text style={d.text} numberOfLines={2}>{description}</Text> : null}
      <MetaLine icon={formatIcon(item.location_type)}>{[formatLabel(item.location_type), item.page?.city].filter(Boolean).join(' · ')}</MetaLine>
    </Pressable>
    <Pressable onPress={onSave} hitSlop={6} accessibilityRole="button" accessibilityState={{ selected: saved }} accessibilityLabel={`${saved ? 'Remove from saved' : 'Save'}: ${item.title}`} style={({ pressed }) => [d.save, pressed && ui.pressed]}>
      <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={20} color={palette.teal} />
    </Pressable>
  </View>;
}

export function GroupCard({ group, width, membership, onPress }: { group: Group; width: number; membership: Membership; onPress: () => void }) {
  return <Card width={width} onPress={onPress} label={`Group: ${group.name}`}>
    <View style={[d.body, { flexDirection: 'row', gap: 14 }]}>
      <Avatar uri={group.icon_url || group.cover_image_url} name={group.name} size={56} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={d.title} numberOfLines={2}>{group.name}</Text>
        <Text style={d.by} numberOfLines={1}>{[group.privacy === 'private' ? 'Private' : 'Public', `${group.members} ${group.members === 1 ? 'member' : 'members'}`, group.category].filter(Boolean).join(' · ')}</Text>
        {group.description ? <Text style={d.text} numberOfLines={2}>{stripHtml(group.description)}</Text> : null}
        {membership !== 'none' ? <Tag label={membership === 'member' ? 'Joined' : 'Request sent'} /> : null}
      </View>
    </View>
  </Card>;
}

export function StoryCard({ story, width, onPress }: { story: Story; width: number | '100%'; onPress: () => void }) {
  const excerpt = stripHtml(story.excerpt || story.content);
  return <Card width={width} onPress={onPress} label={`Story: ${story.title}`}>
    <Cover uri={story.featured_image_url} icon="book-outline" />
    <View style={d.body}>
      <Text style={d.title} numberOfLines={2}>{story.title}</Text>
      {excerpt ? <Text style={d.text} numberOfLines={2}>{excerpt}</Text> : null}
      <View style={d.author}>
        <Avatar uri={story.author?.avatar_url} name={story.author?.name} size={26} />
        <Text style={[d.by, { flex: 1 }]} numberOfLines={1}>{[story.author?.name, relativeTime(story.published_at)].filter(Boolean).join(' · ')}</Text>
      </View>
    </View>
  </Card>;
}

/** Load failure with a retry, or a plain "nothing here" message. */
export function ListMessage({ error, onRetry, icon, title, text }: { error?: unknown; onRetry?: () => void; icon: Icon; title: string; text: string }) {
  if (!error) return <EmptyState icon={icon} title={title}><Text style={d.centered}>{text}</Text></EmptyState>;
  return <EmptyState icon="cloud-offline-outline" title="Couldn't load this">
    <Text style={d.centered}>{errorMessage(error)}</Text>
    {onRetry ? <CardButton label="Try again" variant="solid" onPress={onRetry} /> : null}
  </EmptyState>;
}

export const d = StyleSheet.create({
  card: { backgroundColor: tone.surface, borderRadius: 20, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: tone.line, ...tone.shadow },
  cover: { width: '100%', aspectRatio: 16 / 9, backgroundColor: tone.tealSoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  corner: { position: 'absolute', top: 12, right: 12 },
  date: { position: 'absolute', left: 12, top: 12, minWidth: 50, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 12, alignItems: 'center', backgroundColor: 'white' },
  dateMonth: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 15, color: feedColors.danger },
  dateDay: { fontFamily: fonts.bold, fontSize: 20, lineHeight: 26, color: palette.ink },
  body: { padding: 16, gap: 7 },
  kicker: { fontFamily: fonts.bold, fontSize: 12, color: palette.teal },
  title: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 23, color: palette.ink },
  by: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: palette.muted },
  text: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: '#3E5558' },
  centered: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: palette.muted, textAlign: 'center', maxWidth: 420 },
  meta: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  metaText: { flex: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: palette.muted },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, maxWidth: '100%' },
  tagText: { fontFamily: fonts.bold, fontSize: 11 },
  save: { position: 'absolute', right: 10, top: 10, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: tone.canvas },
  author: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
});

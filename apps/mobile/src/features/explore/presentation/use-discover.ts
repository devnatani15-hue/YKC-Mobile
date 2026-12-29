import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchMyMemberships, fetchMyRsvps, fetchMyVolunteerMarks, setOpportunitySaved } from '../data/discover-repository';
import { eventIdOf, type Membership, type Opportunity, type RsvpStatus } from '../domain/discover';

/** The member's own RSVPs, saved / applied opportunities and group memberships, shared by every Discover screen. */
export function useMyRsvps() {
  const client = useQueryClient();
  const { data } = useQuery({ queryKey: ['discover', 'rsvps'], queryFn: fetchMyRsvps });
  const set = (eventId: string, status: RsvpStatus | null) => client.setQueryData<Record<string, RsvpStatus>>(['discover', 'rsvps'], prev => {
    const next = { ...prev };
    if (status) next[eventId] = status; else delete next[eventId];
    return next;
  });
  return { rsvps: data ?? {}, set };
}

type Marks = { saved: string[]; applied: string[] };
export function useVolunteerMarks() {
  const client = useQueryClient();
  const key = ['discover', 'volunteer-marks'];
  const { data } = useQuery({ queryKey: key, queryFn: fetchMyVolunteerMarks });
  const marks: Marks = data ?? { saved: [], applied: [] };
  const patch = (field: keyof Marks, id: string, on: boolean) => client.setQueryData<Marks>(key, prev => {
    const current = prev ?? { saved: [], applied: [] };
    return { ...current, [field]: on ? [...new Set([...current[field], id])] : current[field].filter(x => x !== id) };
  });
  return {
    isSaved: (id: string) => marks.saved.includes(id),
    isApplied: (id: string) => marks.applied.includes(id),
    markApplied: (id: string) => { patch('applied', id, true); void client.invalidateQueries({ queryKey: ['impact'] }); },
    /** Shown at once; put back if the server refuses. */
    toggleSaved: async (item: Opportunity) => {
      const next = !marks.saved.includes(item.id);
      patch('saved', item.id, next);
      try {
        await setOpportunitySaved(item.id, eventIdOf(item), next);
        void client.invalidateQueries({ queryKey: ['impact', 'saved'] });
      } catch (error) {
        patch('saved', item.id, !next);
        throw error;
      }
      return next;
    },
  };
}

export function useMemberships() {
  const client = useQueryClient();
  const { data } = useQuery({ queryKey: ['discover', 'memberships'], queryFn: fetchMyMemberships });
  return {
    membershipOf: (id: string): Membership => data?.[id] ?? 'none',
    set: (id: string, value: Membership) => client.setQueryData<Record<string, Membership>>(['discover', 'memberships'], prev => ({ ...prev, [id]: value })),
  };
}

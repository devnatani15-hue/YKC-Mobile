import { useState } from 'react';
import { Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchDirectoryPages } from '@/features/organizations/data/pages-repository';
import { CardButton, SearchPickerField } from '@/features/organizations/presentation/page-card';
import { PrimaryButton } from '@/features/settings/presentation/settings-ui';
import { ensureEngagement, fetchPageEvents, submitHours, type HoursPayload } from '../data/impact-repository';
import { HoursForm } from './hours-form';
import { ImpactPage, Loadable, i } from './impact-ui';

/** Log volunteer hours with an organization, which then approves them (web: /dashboard/volunteer-hours). */
export function LogHoursScreen() {
  const router = useRouter();
  const client = useQueryClient();
  const [pageId, setPageId] = useState('');
  const [sent, setSent] = useState(false);
  const pages = useQuery({ queryKey: ['pages', 'directory', 'non_profit'], queryFn: () => fetchDirectoryPages('non_profit') });
  const page = pages.data?.find(p => p.id === pageId);
  const events = useQuery({ queryKey: ['impact', 'page-events', page?.slug], queryFn: () => fetchPageEvents(page!.slug), enabled: !!page });

  const submit = async (payload: HoursPayload) => {
    if (!page) return;
    await submitHours(await ensureEngagement(page), payload);
    void client.invalidateQueries({ queryKey: ['impact'] });
    setSent(true);
  };

  if (sent) return <ImpactPage title="Log hours">
    <View style={i.card}>
      <Text style={i.heading}>Hours sent</Text>
      <Text style={i.text}>{page?.name} will review them. You can follow the status in Volunteer Hub.</Text>
      <PrimaryButton full label="Go to Volunteer Hub" onPress={() => router.replace('/volunteer-hub')} />
      <CardButton label="Log more hours" onPress={() => setSent(false)} />
    </View>
  </ImpactPage>;

  return <ImpactPage title="Log hours" subtitle="The organization you helped will confirm them.">
    <Loadable query={pages}>
      <View style={[i.card, { gap: 16 }]}>
        <SearchPickerField label="Organization" placeholder="Choose an organization" icon="heart-outline" value={pageId} onChange={setPageId} emptyMessage="No organizations found"
          options={[...(pages.data ?? [])].sort((a, b) => a.name.localeCompare(b.name)).map(p => ({ value: p.id, label: p.name }))} />
        {page ? <HoursForm key={page.id} events={events.data} submitLabel="Send for approval" onSubmit={submit} /> : null}
      </View>
    </Loadable>
  </ImpactPage>;
}

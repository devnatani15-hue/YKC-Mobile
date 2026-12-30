import { router, type Href } from 'expo-router';

/**
 * Handoff screens that are now real features open the feature instead of the design preview:
 * the post composer (96 regular, 97 quote, 98 check-in, 99 poll), Members (19),
 * Connections (6), Connection requests (130), Following (7), Settings (17 and its pages),
 * My Pages (12), Create Page (55, 95), the page directory (20 Organizations, 21 Businesses)
 * Page invitations (153), and the Discover and My Impact screens below.
 */
const DISCOVER_AND_IMPACT: Record<string, Href> = {
  '22': '/browse/events', '23': '/browse/volunteer', '24': '/browse/shops', '26': '/browse/groups', '27': '/browse/forums', '28': '/browse/stories',
  '31': '/volunteer-hub', '34': '/volunteer-hub', '35': '/volunteer-hub?tab=applications', '32': '/passport', '39': '/log-hours',
  '48': '/community-impact', '49': '/monthly-impact',
};
const SETTINGS_TABS: Record<string, string> = {
  '58': 'account-privacy', '59': 'login', '60': 'login', '61': 'login', '62': 'personal', '63': 'billing',
  '64': 'notifications', '65': 'sms', '66': 'privacy', '67': 'delete-account', '68': 'blocked', '69': 'group-invites',
  '70': 'export', '71': 'hashtags', '72': 'payouts',
};

function featureRoute(id: string, label = ''): Href | null {
  const text = label.toLowerCase();
  if (id === '96') {
    if (/^photo/.test(text)) return '/compose?attach=photo';
    if (/^video link/.test(text)) return '/compose?link=1';
    if (/^video/.test(text)) return '/compose?attach=video';
    if (/^poll/.test(text)) return '/compose?poll=1';
    if (/^check-?in/.test(text)) return '/compose?mode=check_in';
    return '/compose';
  }
  if (id === '97') return '/compose?mode=quote';
  if (id === '98') return '/compose?mode=check_in';
  if (id === '99') return '/compose?poll=1';
  if (id === '19') return '/members';
  if (id === '6') return '/connections';
  if (id === '130') return '/connections?tab=requests';
  if (id === '7') return '/following';
  if (id === '17') return '/settings';
  if (id === '12') return '/my-pages';
  if (id === '55') return '/create-page';
  if (id === '95') return '/create-page?type=business';
  if (id === '20') return '/directory?type=non_profit';
  if (id === '21') return '/directory?type=business';
  if (id === '153') return '/page-invites';
  if (DISCOVER_AND_IMPACT[id]) return DISCOVER_AND_IMPACT[id];
  if (SETTINGS_TABS[id]) return `/settings?tab=${SETTINGS_TABS[id]}` as Href;
  return null;
}

export function openScreen(id: string, label?: string) {
  const tab = ({ '4': '/', '109': '/feed', '0': '/explore', '1': '/create', '2': '/impact' } as const)[id as '4' | '109' | '0' | '1' | '2'];
  if (tab) { router.navigate(tab); return; }
  const feature = featureRoute(id, label);
  if (feature) router.push(feature);
  else router.push({ pathname: '/screen/[id]', params: { id } });
}

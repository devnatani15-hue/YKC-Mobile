import identity from '@/features/identity/data/handoff-screens.json';
import feed from '@/features/feed/data/handoff-screens.json';
import stories from '@/features/stories/data/handoff-screens.json';
import community from '@/features/community/data/handoff-screens.json';
import volunteering from '@/features/volunteering/data/handoff-screens.json';
import impact from '@/features/impact/data/handoff-screens.json';
import shops from '@/features/shops/data/handoff-screens.json';
import communication from '@/features/communication/data/handoff-screens.json';
import settings from '@/features/settings/data/handoff-screens.json';
import create from '@/features/create/data/handoff-screens.json';
import organizations from '@/features/organizations/data/handoff-screens.json';
import catalog from './generated/catalog.json';
import type { NativeScreen } from './native-screen';

const screens = [identity, feed, stories, community, volunteering, impact, shops, communication, settings, create, organizations].flat() as NativeScreen[];
const byId = new Map(screens.map(screen => [screen.id, screen]));
export const screenRepository = {
  find: (id: string) => byId.get(id),
  catalog,
};

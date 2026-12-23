import { router } from 'expo-router';
export function openScreen(id: string) {
  const tab = ({ '4': '/', '109': '/feed', '0': '/explore', '1': '/create', '2': '/impact' } as const)[id as '4' | '109' | '0' | '1' | '2'];
  if (tab) router.navigate(tab);
  else router.push({ pathname: '/screen/[id]', params: { id } });
}

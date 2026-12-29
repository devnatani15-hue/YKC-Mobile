import { Platform } from 'react-native';

export function getSupabaseConfig() {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';
  return { url, key, configured: Boolean(url && key) };
}

export function getYkcApiBaseUrl() {
  const raw = process.env.EXPO_PUBLIC_API_BASE_URL?.trim().replace(/\/$/, '')
    || process.env.EXPO_PUBLIC_SITE_URL?.trim().replace(/\/$/, '')
    || 'https://your-kindness-corner-git-development-your-kindness-corner.vercel.app';
  if (Platform.OS === 'android') return raw.replace(/\/\/(localhost|127\.0\.0\.1)(?=[:/]|$)/, '//10.0.2.2');
  return raw;
}

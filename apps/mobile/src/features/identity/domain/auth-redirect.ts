import { Platform } from 'react-native';
import * as Linking from 'expo-linking';

export function authRedirectUrl(path: '/confirm-email' | '/reset-password') {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.origin}${path}`;
  }
  return Linking.createURL(path);
}

export function isPasswordRecoveryUrl(url: string) {
  return /(?:type=recovery|reset-password|\/auth\/reset-password)/i.test(url);
}

export const INVALID_RESET_LINK_MESSAGE =
  'This reset link has expired or is no longer valid. Request a new one to choose a password.';

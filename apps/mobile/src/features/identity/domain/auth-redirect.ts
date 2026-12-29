import { Platform } from 'react-native';
import * as Linking from 'expo-linking';

export function authRedirectUrl(path: '/confirm-email' | '/reset-password') {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.origin}${path}`;
  }
  return Linking.createURL(path);
}

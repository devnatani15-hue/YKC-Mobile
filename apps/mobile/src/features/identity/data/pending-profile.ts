import type { RegisterInput } from '@ykc/validation';
import { authStorage } from '@/infrastructure/auth/storage';

const KEY = 'ykc.pending-profile';

export type PendingProfile = Pick<RegisterInput, 'email' | 'fullName' | 'nickname' | 'role' | 'mobile' | 'address' | 'ageRange'>;

export async function savePendingProfile(input: PendingProfile) {
  await authStorage.setItem(KEY, JSON.stringify(input));
}

export async function readPendingProfile(): Promise<PendingProfile | null> {
  const raw = await authStorage.getItem(KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PendingProfile;
  } catch {
    return null;
  }
}

export async function clearPendingProfile() {
  await authStorage.removeItem(KEY);
}

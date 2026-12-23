import type { VerificationStatus } from '@ykc/types';
export const verificationLabels: Record<VerificationStatus, string> = {
  'self-declared': 'Self declared',
  'peer-confirmed': 'Peer confirmed',
  'organization-verified': 'Organization verified',
};
// Only pure shared presentation rules belong here. Scoring and permissions are server owned.

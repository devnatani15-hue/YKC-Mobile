import type { RegisterInput, SignupRole } from '@ykc/validation';

export type { RegisterInput, SignupRole };

export interface AuthUser {
  id: string;
  email: string;
  fullName: string | null;
}

export interface AuthSession {
  user: AuthUser;
}

export interface AuthRepository {
  getSession(): Promise<AuthSession | null>;
  onAuthStateChange(listener: (session: AuthSession | null, event: string) => void): () => void;
  signIn(email: string, password: string): Promise<AuthSession>;
  signUp(input: RegisterInput): Promise<{ session: AuthSession | null; needsEmailConfirmation: boolean }>;
  signOut(): Promise<void>;
  requestPasswordReset(email: string, redirectTo: string): Promise<void>;
  resendConfirmation(email: string, redirectTo: string): Promise<void>;
  createSessionFromUrl(url: string): Promise<AuthSession | null>;
  updatePassword(password: string): Promise<void>;
}

export class AuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthError';
  }
}

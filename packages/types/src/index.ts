export type Persona = 'individual' | 'student' | 'nonprofit' | 'business' | 'admin';
export interface CursorPage<T> { data: T[]; meta: { nextCursor: string | null }; }
export interface ApiErrorBody { error: { code: string; message: string; requestId: string }; }
export interface FeedPost { id: string; authorName: string; body: string; createdAt: string; }
export type VerificationStatus = 'self-declared' | 'peer-confirmed' | 'organization-verified';

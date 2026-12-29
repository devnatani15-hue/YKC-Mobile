export interface OwnProfile {
  id: string;
  email: string;
  fullName: string | null;
  nickname: string | null;
  avatarUrl: string | null;
  coverImageUrl: string | null;
  bio: string | null;
  location: string | null;
}

export interface OwnPost {
  id: string;
  content: string | null;
  createdAt: string;
  mediaUrls: string[];
}

export function profileDisplayName(profile: Pick<OwnProfile, 'fullName' | 'nickname' | 'email'> | null | undefined, fallback = 'Member') {
  return profile?.fullName?.trim() || profile?.nickname?.trim() || profile?.email?.trim() || fallback;
}

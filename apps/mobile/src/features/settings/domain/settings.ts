import type { Ionicons } from '@expo/vector-icons';

type Icon = keyof typeof Ionicons.glyphMap;

/** Settings menu (web: components/settings/SettingsClient.tsx). Payouts only for page owners. */
export type SettingsTab =
  | 'login' | 'personal' | 'billing' | 'notifications' | 'sms' | 'account-privacy' | 'privacy'
  | 'delete-account' | 'blocked' | 'group-invites' | 'export' | 'hashtags' | 'professional' | 'payouts';

export const SETTINGS_MENU: { id: SettingsTab; label: string; icon: Icon; description: string }[] = [
  { id: 'login', label: 'Login Information', icon: 'key-outline', description: 'Manage your account email and password' },
  { id: 'personal', label: 'Personal Information', icon: 'location-outline', description: 'Update your personal details and location' },
  { id: 'billing', label: 'Billing & Subscription', icon: 'card-outline', description: 'Manage your subscription, payment methods, and invoices' },
  { id: 'notifications', label: 'Notification Settings', icon: 'notifications-outline', description: 'Control how and when you receive notifications' },
  { id: 'sms', label: 'SMS Preferences', icon: 'phone-portrait-outline', description: 'Manage your SMS reminders and opt-in preferences' },
  { id: 'account-privacy', label: 'Account Privacy Settings', icon: 'eye-outline', description: 'Manage your profile visibility and privacy preferences' },
  { id: 'privacy', label: 'Privacy', icon: 'lock-closed-outline', description: 'Privacy policy, account deletion, and privacy requests' },
  { id: 'blocked', label: 'Blocked Members', icon: 'person-remove-outline', description: 'View and manage blocked members' },
  { id: 'group-invites', label: 'Group Invites', icon: 'people-outline', description: 'Control who can invite you to groups' },
  { id: 'export', label: 'Export Data', icon: 'download-outline', description: 'Request a copy of your data' },
  { id: 'hashtags', label: 'Follow Hashtags', icon: 'pricetag-outline', description: 'Manage hashtags you follow' },
  { id: 'professional', label: 'Professional & Education', icon: 'school-outline', description: 'Add your education and work experience' },
];
export const PAYOUTS_ITEM = { id: 'payouts' as const, label: 'Payouts', icon: 'cash-outline' as Icon, description: 'Manage your Stripe payout account and view transfer history' };
export const DELETE_ACCOUNT_ITEM = { id: 'delete-account' as const, label: 'Delete Account', icon: 'person-remove-outline' as Icon, description: 'Request permanent deletion of your YKC account' };

export const isSettingsTab = (value: unknown): value is SettingsTab =>
  typeof value === 'string' && [...SETTINGS_MENU.map(m => m.id), 'payouts', 'delete-account'].includes(value as SettingsTab);

/** Every column of the granular notification form; missing / null counts as on (web: !== false). */
export const NOTIFICATION_KEYS = [
  'email_notifications',
  'push_notifications',
  'notify_activity_comment_email',
  'notify_activity_comment_web',
  'notify_connection_accepted_email',
  'notify_connection_accepted_web',
  'notify_connection_request_email',
  'notify_connection_request_web',
  'notify_endorsement_email',
  'notify_endorsement_web',
  'notify_event_invite_email',
  'notify_event_invite_web',
  'notify_event_reminder_email',
  'notify_event_reminder_web',
  'notify_following_post_email',
  'notify_following_post_web',
  'notify_forum_discussion_email',
  'notify_forum_discussion_web',
  'notify_forum_reply_email',
  'notify_forum_reply_web',
  'notify_group_discussion_email',
  'notify_group_discussion_web',
  'notify_group_invite_email',
  'notify_group_invite_web',
  'notify_group_join_request_email',
  'notify_group_join_request_web',
  'notify_group_message_email',
  'notify_group_message_web',
  'notify_group_post_email',
  'notify_group_post_web',
  'notify_group_promoted_email',
  'notify_group_promoted_web',
  'notify_group_request_accepted_email',
  'notify_group_request_accepted_web',
  'notify_group_request_rejected_email',
  'notify_group_request_rejected_web',
  'notify_group_update_email',
  'notify_group_update_web',
  'notify_mentions_email',
  'notify_mentions_web',
  'notify_new_follower_email',
  'notify_new_follower_web',
  'notify_new_message_email',
  'notify_new_message_web',
  'notify_page_follow_email',
  'notify_page_follow_web',
  'notify_page_post_email',
  'notify_page_post_web',
  'notify_password_change_email',
  'notify_password_change_web',
  'notify_post_comment_email',
  'notify_post_comment_web',
  'notify_post_reply_email',
  'notify_post_reply_web',
  'notify_story_approved_email',
  'notify_story_approved_web',
  'notify_story_rejected_email',
  'notify_story_rejected_web',
  'notify_weekly_digest_email',
] as const;
export type NotificationKey = (typeof NOTIFICATION_KEYS)[number];
export type NotificationPrefs = Record<NotificationKey, boolean>;

export const NOTIFICATION_CATEGORIES: { title: string; items: { label: string; emailKey: NotificationKey; webKey: NotificationKey }[] }[] = [
  { title: 'MENTIONS', items: [
    { label: 'A member mentions you using \'@your-username\'', emailKey: 'notify_mentions_email', webKey: 'notify_mentions_web' },
  ] },
  { title: 'POSTS', items: [
    { label: 'A member replies to your post comment', emailKey: 'notify_post_reply_email', webKey: 'notify_post_reply_web' },
    { label: 'A member comments on your post', emailKey: 'notify_post_comment_email', webKey: 'notify_post_comment_web' },
  ] },
  { title: 'ACCOUNT SETTINGS', items: [
    { label: 'Your password is changed', emailKey: 'notify_password_change_email', webKey: 'notify_password_change_web' },
  ] },
  { title: 'ACTIVITY FEEDS', items: [
    { label: 'A member replies to your post or comment', emailKey: 'notify_activity_comment_email', webKey: 'notify_activity_comment_web' },
    { label: "New post by a member you're following", emailKey: 'notify_following_post_email', webKey: 'notify_following_post_web' },
    { label: 'A member starts following you', emailKey: 'notify_new_follower_email', webKey: 'notify_new_follower_web' },
  ] },
  { title: 'SOCIAL GROUPS', items: [
    { label: 'The details of a group you manage are updated', emailKey: 'notify_group_update_email', webKey: 'notify_group_update_web' },
    { label: "You're promoted in a group", emailKey: 'notify_group_promoted_email', webKey: 'notify_group_promoted_web' },
    { label: 'You receive a new invite to join a group', emailKey: 'notify_group_invite_email', webKey: 'notify_group_invite_web' },
    { label: 'A member requests to join a group you manage', emailKey: 'notify_group_join_request_email', webKey: 'notify_group_join_request_web' },
    { label: 'Your request to join a group is accepted', emailKey: 'notify_group_request_accepted_email', webKey: 'notify_group_request_accepted_web' },
    { label: 'Your request to join a group is rejected', emailKey: 'notify_group_request_rejected_email', webKey: 'notify_group_request_rejected_web' },
    { label: 'You receive a new group message', emailKey: 'notify_group_message_email', webKey: 'notify_group_message_web' },
    { label: "New post in a group you're subscribed to", emailKey: 'notify_group_post_email', webKey: 'notify_group_post_web' },
    { label: "New discussion in a group you're subscribed to", emailKey: 'notify_group_discussion_email', webKey: 'notify_group_discussion_web' },
  ] },
  { title: 'DISCUSSION FORUMS', items: [
    { label: "New discussion in a forum you're subscribed to", emailKey: 'notify_forum_discussion_email', webKey: 'notify_forum_discussion_web' },
    { label: "New reply in a discussion you're subscribed to", emailKey: 'notify_forum_reply_email', webKey: 'notify_forum_reply_web' },
  ] },
  { title: 'PRIVATE MESSAGES', items: [
    { label: 'You receive a new private message', emailKey: 'notify_new_message_email', webKey: 'notify_new_message_web' },
  ] },
  { title: 'MEMBER CONNECTIONS', items: [
    { label: 'You receive a new connection request', emailKey: 'notify_connection_request_email', webKey: 'notify_connection_request_web' },
    { label: 'Your connection request is accepted', emailKey: 'notify_connection_accepted_email', webKey: 'notify_connection_accepted_web' },
  ] },
  { title: 'STORIES', items: [
    { label: 'Your story is approved', emailKey: 'notify_story_approved_email', webKey: 'notify_story_approved_web' },
    { label: 'Your story is rejected', emailKey: 'notify_story_rejected_email', webKey: 'notify_story_rejected_web' },
  ] },
  { title: 'EVENTS', items: [
    { label: 'Reminders of upcoming events you signed up for', emailKey: 'notify_event_reminder_email', webKey: 'notify_event_reminder_web' },
    { label: 'Confirmation attending an event', emailKey: 'notify_event_invite_email', webKey: 'notify_event_invite_web' },
    { label: 'Confirmation creating an event', emailKey: 'notify_event_invite_email', webKey: 'notify_event_invite_web' },
    { label: 'Notifications when someone signs up to attend', emailKey: 'notify_event_invite_email', webKey: 'notify_event_invite_web' },
  ] },
  { title: 'ENDORSEMENTS', items: [
    { label: 'You receive a new endorsement', emailKey: 'notify_endorsement_email', webKey: 'notify_endorsement_web' },
  ] },
  { title: 'PAGES', items: [
    { label: 'Someone follows your page', emailKey: 'notify_page_follow_email', webKey: 'notify_page_follow_web' },
    { label: 'New post on a page you follow', emailKey: 'notify_page_post_email', webKey: 'notify_page_post_web' },
  ] },
  { title: 'ORGANIZATION ADMIN NOTIFICATIONS', items: [
    { label: 'A new volunteer application is submitted for your event', emailKey: 'notify_event_invite_email', webKey: 'notify_event_invite_web' },
    { label: 'A volunteer withdraws their application', emailKey: 'notify_event_invite_email', webKey: 'notify_event_invite_web' },
    { label: 'Your event reaches volunteer capacity', emailKey: 'notify_event_invite_email', webKey: 'notify_event_invite_web' },
    { label: 'Volunteer application deadline is reached for your event', emailKey: 'notify_event_invite_email', webKey: 'notify_event_invite_web' },
    { label: 'Reminder 24 hours before your event starts (as organizer)', emailKey: 'notify_event_reminder_email', webKey: 'notify_event_reminder_web' },
    { label: 'Reminder to confirm volunteer attendance after your event ends', emailKey: 'notify_event_reminder_email', webKey: 'notify_event_reminder_web' },
    { label: 'Pending volunteer hours submissions are awaiting your review (paid feature)', emailKey: 'notify_event_invite_email', webKey: 'notify_event_invite_web' },
  ] },
];

export function notificationPrefsFrom(profile: Record<string, unknown>): NotificationPrefs {
  return Object.fromEntries(NOTIFICATION_KEYS.map(key => [key, profile[key] !== false])) as NotificationPrefs;
}

export const AGE_RANGES = [
  { value: '', label: 'Select your age demographic' },
  { value: 'under_18', label: 'Under 18' },
  { value: '19_30', label: '19-30' },
  { value: '31_50', label: '31-50' },
  { value: 'over_50', label: 'Over 50' },
];

export type ProfileVisibility = 'public' | 'connections' | 'private';
export const PROFILE_VISIBILITY_OPTIONS: { value: ProfileVisibility; label: string; hint: string; icon: Icon }[] = [
  { value: 'public', label: 'Public', hint: 'Anyone can view your profile', icon: 'globe-outline' },
  { value: 'connections', label: 'Connections Only', hint: 'Only people you follow can see your profile', icon: 'people-outline' },
  { value: 'private', label: 'Private', hint: 'Only you can see your profile', icon: 'lock-closed-outline' },
];

// ---- Field-level visibility (web: ProfileVisibilitySettings.tsx) ----
export type FieldVisibility = 'public' | 'connections' | 'only_me';
export const FIELD_VISIBILITY_OPTIONS: { value: FieldVisibility; label: string }[] = [
  { value: 'public', label: 'Public' },
  { value: 'connections', label: 'My Connections' },
  { value: 'only_me', label: 'Only Me' },
];
export type VisibilitySection = 'basic_info' | 'about' | 'education_global' | 'professional_global' | 'volunteer_global';
export type VisibilitySettings = Record<VisibilitySection, Record<string, FieldVisibility>>;

export const VISIBILITY_SECTIONS: { key: VisibilitySection; label: string; fields: { key: string; label: string }[] }[] = [
  { key: 'basic_info', label: 'Basic Info', fields: [
    { key: 'full_name', label: 'Full Name' }, { key: 'nickname', label: 'Nickname' }, { key: 'email', label: 'Email' },
    { key: 'address', label: 'Address' }, { key: 'city', label: 'City / Province/State' }, { key: 'mobile', label: 'Mobile' },
    { key: 'age_range', label: 'Age Demographic' },
  ] },
  { key: 'about', label: 'About', fields: [{ key: 'bio', label: 'About Me' }] },
  { key: 'education_global', label: 'Education', fields: [
    { key: 'institute', label: 'Institute' }, { key: 'place', label: 'Location' }, { key: 'degree_program', label: 'Degree/Program' }, { key: 'years', label: 'Years' },
  ] },
  { key: 'professional_global', label: 'Professional Experience', fields: [
    { key: 'employer', label: 'Employer' }, { key: 'place', label: 'Place' }, { key: 'work_description', label: 'Description' },
    { key: 'position', label: 'Position' }, { key: 'years', label: 'Years' },
  ] },
  { key: 'volunteer_global', label: 'Volunteer Experience', fields: [
    { key: 'organization', label: 'Organization Name' }, { key: 'location', label: 'Location' }, { key: 'role', label: 'Role' },
    { key: 'description', label: 'Description' }, { key: 'years', label: 'Years' },
  ] },
];

/** Always private, never shown on a profile (phone, age, email, full address). */
const LOCKED_FIELDS: Partial<Record<VisibilitySection, string[]>> = { basic_info: ['address', 'mobile', 'age_range', 'email'] };
export const isFieldLocked = (section: VisibilitySection, field: string) => LOCKED_FIELDS[section]?.includes(field) ?? false;

export function enforceLockedFields(settings: VisibilitySettings): VisibilitySettings {
  const next = { ...settings };
  for (const [section, fields] of Object.entries(LOCKED_FIELDS) as [VisibilitySection, string[]][]) {
    next[section] = { ...next[section] };
    for (const field of fields) next[section][field] = 'only_me';
  }
  return next;
}

export function visibilityFrom(existing: Partial<VisibilitySettings> | null | undefined): VisibilitySettings {
  const defaults = Object.fromEntries(VISIBILITY_SECTIONS.map(section => [section.key,
    Object.fromEntries(section.fields.map(f => [f.key, isFieldLocked(section.key, f.key) ? 'only_me' : 'public']))])) as VisibilitySettings;
  if (!existing) return enforceLockedFields(defaults);
  return enforceLockedFields(Object.fromEntries(VISIBILITY_SECTIONS.map(section =>
    [section.key, { ...defaults[section.key], ...(existing[section.key] ?? {}) }])) as VisibilitySettings);
}

// ---- Professional & Education (web: EducationManager / ExperienceManager) ----
export type SchoolType = 'highschool' | 'college' | 'university' | 'other';
export const SCHOOL_TYPES: { value: SchoolType; label: string }[] = [
  { value: 'highschool', label: 'High School' },
  { value: 'college', label: 'College' },
  { value: 'university', label: 'University' },
  { value: 'other', label: 'Other' },
];
/** Picked when the school is not in the directory list. */
export const SCHOOL_OTHER_VALUE = '__other__';
export const SCHOOL_OTHER_LABEL = 'Other (not listed)';
export const isDirectorySchoolType = (type: string | null | undefined): type is Exclude<SchoolType, 'other'> =>
  type === 'highschool' || type === 'college' || type === 'university';
/** Degree/program and field of study apply to post-secondary and other, not high school. */
export const supportsDegreeAndFieldOfStudy = (type: string | null | undefined) => Boolean(type && type !== 'highschool');

export const FIELD_OF_STUDY_OPTIONS = [
  { id: 'business', label: 'Business' },
  { id: 'healthcare', label: 'Healthcare' },
  { id: 'education', label: 'Education' },
  { id: 'technology_computer_science', label: 'Technology / Computer Science' },
  { id: 'engineering', label: 'Engineering' },
  { id: 'trades', label: 'Trades' },
  { id: 'arts_design', label: 'Arts & Design' },
  { id: 'media_communications', label: 'Media / Communications' },
  { id: 'social_work_human_services', label: 'Social Work / Human Services' },
  { id: 'psychology', label: 'Psychology' },
  { id: 'science', label: 'Science' },
  { id: 'law_justice', label: 'Law / Justice' },
  { id: 'environment', label: 'Environment' },
  { id: 'sports_recreation', label: 'Sports / Recreation' },
  { id: 'hospitality_tourism', label: 'Hospitality / Tourism' },
  { id: 'general_studies', label: 'General Studies' },
  { id: 'other', label: 'Other' },
];
export const fieldOfStudyLabel = (id: string | null | undefined) => FIELD_OF_STUDY_OPTIONS.find(o => o.id === id)?.label ?? null;

export interface SchoolFields { school_type: SchoolType | ''; school_name: string; school_other: string }
export const emptySchoolFields = (): SchoolFields => ({ school_type: '', school_name: '', school_other: '' });

/** Same rules and messages as the web validateSchoolFields. */
export function validateSchoolFields(values: SchoolFields): { error: string | null; field?: keyof SchoolFields; name: string | null } {
  if (!values.school_type) return { error: 'School type is required', field: 'school_type', name: null };
  if (values.school_type === 'other') {
    const name = values.school_other.trim();
    return name ? { error: null, name } : { error: 'School name is required', field: 'school_other', name: null };
  }
  if (!values.school_name) return { error: 'School is required', field: 'school_name', name: null };
  if (values.school_name === SCHOOL_OTHER_VALUE) {
    const name = values.school_other.trim();
    return name ? { error: null, name } : { error: 'Please enter your school name', field: 'school_other', name: null };
  }
  return { error: null, name: values.school_name };
}

/** "Name — City, Province" (older entries stored the directory label). */
export function parseSchoolLabel(raw: string): { name: string; city: string | null; province_state: string | null } {
  const trimmed = raw.trim();
  const idx = trimmed.indexOf(' — ');
  if (idx === -1) return { name: trimmed, city: null, province_state: null };
  const name = trimmed.slice(0, idx).trim();
  const location = trimmed.slice(idx + 3).trim();
  const comma = location.lastIndexOf(',');
  if (comma === -1) return { name, city: location || null, province_state: null };
  return { name, city: location.slice(0, comma).trim() || null, province_state: location.slice(comma + 1).trim() || null };
}

export const formatEducationLocation = (f: { city?: string | null; province_state?: string | null; country?: string | null; place?: string | null }) =>
  [f.city, f.province_state, f.country].map(p => p?.trim()).filter(Boolean).join(', ') || f.place?.trim() || '';

export const PRIVACY_EMAIL = 'privacy@yourkindnesscorner.com';

import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { getSupabaseClient } from '@/infrastructure/auth/supabase-client';
import { errorMessage, useToast } from '@/features/feed/presentation/feed-ui';
import { SuggestInput } from '@/features/create/presentation/suggest-input';
import { SelectField } from '@/features/network/presentation/network-ui';
import {
  AGE_RANGES,
  FIELD_VISIBILITY_OPTIONS,
  NOTIFICATION_CATEGORIES,
  PROFILE_VISIBILITY_OPTIONS,
  VISIBILITY_SECTIONS,
  enforceLockedFields,
  isFieldLocked,
  notificationPrefsFrom,
  visibilityFrom,
  type FieldVisibility,
  type NotificationKey,
  type ProfileVisibility,
  type VisibilitySection,
  type VisibilitySettings,
} from '../domain/settings';
import {
  searchFullAddresses,
  updateEmail,
  updateGroupInvites,
  updateNotificationPrefs,
  updatePassword,
  updatePersonalInfo,
  updatePrivacy,
  updateSmsPreferences,
  updateVisibility,
  type FullAddress,
  type PersonalInfo,
  type SettingsData,
} from '../data/settings-repository';
import { Card, ChoiceRow, Divider, Field, Input, Notice, PrimaryButton, ToggleRow, settingsStyles as t } from './settings-ui';

export interface SectionProps { data: SettingsData; onSaved: () => void; wide: boolean }

const str = (value: unknown) => (typeof value === 'string' ? value : '');
const num = (value: unknown) => (typeof value === 'number' ? value : null);

/**
 * The web PhoneInput stores E.164 ("+14165551234") and the API checks it with libphonenumber.
 * Typed numbers become E.164 here: 10 digits are taken as +1 (Canada / US, the web default);
 * anything else needs its "+" country code. The server still has the final say.
 */
export function normalizePhone(value: string): { value: string; error: string | null } {
  const trimmed = value.trim();
  if (!trimmed) return { value: '', error: null };
  const digits = trimmed.replace(/\D/g, '');
  const e164 = trimmed.startsWith('+') ? `+${digits}`
    : digits.length === 10 ? `+1${digits}`
    : digits.length === 11 && digits.startsWith('1') ? `+${digits}`
    : null;
  if (!e164) return { value: trimmed, error: 'Please include your country code, e.g. +44 20 7946 0958.' };
  const ok = e164.startsWith('+1') ? e164.length === 12 : e164.length >= 9 && e164.length <= 16;
  return ok ? { value: e164, error: null } : { value: e164, error: 'Please enter a valid mobile number for the selected country.' };
}
export const PHONE_HINT = '10-digit numbers are saved as +1 (Canada / US). Other countries: start with + and the country code.';

// ---- Login Information (web: AccountSettings) ----
export function LoginSection({ data }: SectionProps) {
  const toast = useToast();
  const [email, setEmail] = useState(data.email);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const saveEmail = async () => {
    const value = email.trim();
    if (!value || value === data.email) { toast.show('Please enter a new email address', 'error'); return; }
    setSavingEmail(true);
    try {
      await updateEmail(value);
      toast.show('Verification email sent! Please check your inbox.');
      setEmail(data.email);
    } catch (e) {
      toast.show(errorMessage(e, 'Unable to update your email.'), 'error');
    } finally {
      setSavingEmail(false);
    }
  };

  const savePassword = async () => {
    if (!current || !next || !confirm) { toast.show('Please fill in all password fields', 'error'); return; }
    if (next !== confirm) { toast.show('New passwords do not match', 'error'); return; }
    if (next.length < 8) { toast.show('Password must be at least 8 characters long', 'error'); return; }
    setSavingPassword(true);
    try {
      // Check the current password first, so a phone left unlocked can't change it.
      const check = await getSupabaseClient().auth.signInWithPassword({ email: data.email, password: current });
      if (check.error) { toast.show('Your current password is incorrect', 'error'); return; }
      await updatePassword(current, next);
      toast.show('Password updated successfully!');
      setCurrent(''); setNext(''); setConfirm('');
    } catch (e) {
      toast.show(errorMessage(e, 'Unable to update your password.'), 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  return <>
    <Card title="Email Address" icon="mail-outline">
      <Field label="Current Email"><Input value={data.email} editable={false} /></Field>
      <Field label="New Email" hint="You'll receive a verification email to confirm the change">
        <Input value={email} onChangeText={setEmail} placeholder="Enter new email address" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" />
      </Field>
      <PrimaryButton label="Update Email" busyLabel="Updating..." busy={savingEmail} disabled={email.trim() === data.email} onPress={() => void saveEmail()} />
    </Card>
    <Card title="Password" icon="key-outline">
      <Field label="Current Password"><Input value={current} onChangeText={setCurrent} placeholder="Enter current password" secureTextEntry autoComplete="current-password" autoCapitalize="none" /></Field>
      <Field label="New Password"><Input value={next} onChangeText={setNext} placeholder="Enter new password (min. 8 characters)" secureTextEntry autoComplete="new-password" autoCapitalize="none" /></Field>
      <Field label="Confirm New Password" error={confirm && next !== confirm ? 'Passwords do not match' : null}>
        <Input value={confirm} onChangeText={setConfirm} placeholder="Confirm new password" secureTextEntry autoComplete="new-password" autoCapitalize="none" invalid={Boolean(confirm && next !== confirm)} />
      </Field>
      <PrimaryButton label="Update Password" busyLabel="Updating..." busy={savingPassword} onPress={() => void savePassword()} />
    </Card>
  </>;
}

// ---- Personal Information (web: PersonalInfoSettings) ----
export function PersonalSection({ data, onSaved, wide }: SectionProps) {
  const toast = useToast();
  const p = data.profile;
  const [form, setForm] = useState<PersonalInfo>(() => ({
    full_name: str(p.full_name), mobile: str(p.mobile), age_range: str(p.age_range), address: str(p.address), location: str(p.location),
    city: str(p.city), country: str(p.country), state: str(p.state), postal_code: str(p.postal_code), latitude: num(p.latitude), longitude: num(p.longitude),
  }));
  const [addressText, setAddressText] = useState(() => str(p.address) || str(p.location));
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<PersonalInfo>) => setForm(prev => ({ ...prev, ...patch }));

  const pickAddress = (item: FullAddress | null) => {
    if (!item) {
      set({ address: '', latitude: null, longitude: null, city: '', location: '', country: '', state: '', postal_code: '' });
      return;
    }
    setAddressText(item.formatted);
    set({
      address: item.formatted, latitude: item.lat, longitude: item.lng, city: item.city ?? '',
      location: item.city ? `${item.city}${item.country ? `, ${item.country}` : ''}` : item.formatted,
      country: item.country ?? '', state: item.stateCode || item.state || '', postal_code: item.postcode ?? '',
    });
  };
  const search = useCallback((q: string) => searchFullAddresses(q), []);

  const save = async () => {
    let mobile = form.mobile.trim();
    if (mobile && mobile !== str(p.mobile)) {
      const phone = normalizePhone(mobile);
      if (phone.error) { toast.show(phone.error, 'error'); return; }
      mobile = phone.value;
    }
    setSaving(true);
    try {
      await updatePersonalInfo({ ...form, mobile });
      set({ mobile });
      toast.show('Personal information updated successfully!');
      onSaved();
    } catch (e) {
      toast.show(errorMessage(e, 'Unable to save your information.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return <Card title="Personal Information" icon="person-outline">
    <Field label="Full Name" icon="person-outline"><Input value={form.full_name} onChangeText={full_name => set({ full_name })} placeholder="Your full name" autoComplete="name" /></Field>
    <View style={[{ gap: 16 }, wide && t.row]}>
      <View style={{ flex: 1 }}>
        <Field label="Mobile Number" icon="call-outline" hint={`🔒 Private - only visible to you. ${PHONE_HINT}`}>
          <Input value={form.mobile} onChangeText={mobile => set({ mobile })} placeholder="+1 (555) 123-4567" keyboardType="phone-pad" autoComplete="tel" />
        </Field>
      </View>
      <View style={{ flex: 1 }}>
        <Field label="Age Demographic" hint="🔒 Private - used for analytics only">
          <SelectField label="Age demographic" value={form.age_range} options={AGE_RANGES} onChange={age_range => set({ age_range })} />
        </Field>
      </View>
    </View>
    <Field label="Address" icon="location-outline" hint="📍 Your address enables 'Near Me' search. Privacy is controlled in Privacy Settings.">
      <SuggestInput<FullAddress>
        text={addressText}
        onTextChange={setAddressText}
        selected={form.latitude !== null && addressText === (form.address || form.location)}
        onSelect={item => pickAddress(item)}
        search={search}
        keyOf={a => a.placeId}
        labelOf={a => a.formatted}
        placeholder="Start typing your street address..."
        accessibilityLabel="Address"
      />
    </Field>
    {form.location ? <Notice tone="success" icon="location">
      <Text style={t.body}><Text style={{ fontWeight: '700' }}>Location saved: </Text>{form.location}</Text>
      {form.latitude !== null && form.longitude !== null ? <Text style={[t.muted, { color: '#15803D' }]}>✓ Coordinates saved for &quot;Near Me&quot; search</Text> : null}
    </Notice> : null}
    <PrimaryButton label="Save Personal Information" busyLabel="Saving..." busy={saving} onPress={() => void save()} full={!wide} />
  </Card>;
}

// ---- Notification Settings (web: GranularNotificationSettings) ----
export function NotificationsSection({ data, onSaved, wide }: SectionProps) {
  const toast = useToast();
  const [prefs, setPrefs] = useState(() => notificationPrefsFrom(data.profile));
  const [saving, setSaving] = useState(false);
  const toggle = (key: NotificationKey) => setPrefs(prev => ({ ...prev, [key]: !prev[key] }));

  const save = async () => {
    setSaving(true);
    try {
      await updateNotificationPrefs(prefs);
      toast.show('Notification settings updated successfully!');
      onSaved();
    } catch (e) {
      toast.show(errorMessage(e, 'Unable to save notification settings.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const row = (label: string, emailKey: NotificationKey, webKey: NotificationKey | null, key: string) =>
    <View key={key} style={{ gap: 8, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#EEF3F3' }}>
      <Text style={t.body}>{label}</Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Pill label="Email" on={prefs[emailKey]} disabled={!prefs.email_notifications} onPress={() => toggle(emailKey)} />
        {webKey ? <Pill label="Web" on={prefs[webKey]} disabled={!prefs.push_notifications} onPress={() => toggle(webKey)} /> : null}
      </View>
    </View>;

  return <>
    <Card title="Enable Notifications" icon="notifications-outline" subtitle="Choose which notifications to receive across all your devices">
      <View style={[{ gap: 10 }, wide && t.row]}>
        <View style={{ flex: 1 }}><ToggleRow icon="mail-outline" label="Email" value={prefs.email_notifications} onChange={() => toggle('email_notifications')} /></View>
        <View style={{ flex: 1 }}><ToggleRow icon="desktop-outline" label="Web" value={prefs.push_notifications} onChange={() => toggle('push_notifications')} /></View>
      </View>
    </Card>
    {NOTIFICATION_CATEGORIES.map(category => <Card key={category.title}>
      <Text style={t.sectionTitle}>{category.title}</Text>
      <View style={{ marginTop: -8 }}>{category.items.map((item, i) => row(item.label, item.emailKey, item.webKey, `${category.title}-${i}`))}</View>
    </Card>)}
    <Card>
      <Text style={t.sectionTitle}>WEEKLY SUMMARY</Text>
      <View style={{ marginTop: -8 }}>{row('Weekly activity summary email', 'notify_weekly_digest_email', null, 'weekly')}</View>
    </Card>
    <PrimaryButton label="Save Changes" busyLabel="Saving..." busy={saving} onPress={() => void save()} full={!wide} />
  </>;
}

function Pill({ label, on, disabled, onPress }: { label: string; on: boolean; disabled: boolean; onPress: () => void }) {
  return <View style={{ opacity: disabled ? 0.45 : 1 }}>
    <Text
      onPress={disabled ? undefined : onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on, disabled }}
      accessibilityLabel={label}
      style={{ overflow: 'hidden', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: on ? '#087877' : '#D4E4E4', backgroundColor: on ? '#E0F5F3' : 'white', color: on ? '#087877' : '#5D7175', fontSize: 13, fontWeight: '700' }}
    >{on ? '✓ ' : ''}{label}</Text>
  </View>;
}

// ---- SMS Preferences (web: SMSNotificationSettings) ----
export function SmsSection({ data, onSaved, wide }: SectionProps) {
  const toast = useToast();
  const p = data.profile;
  const active = p.sms_consent === true && p.sms_opted_out !== true;
  const [mobile, setMobile] = useState(str(p.mobile));
  const [onboarding, setOnboarding] = useState(p.sms_onboarding_consent !== false && active);
  const [reengagement, setReengagement] = useState(p.sms_reengagement_consent !== false && active);
  const [saving, setSaving] = useState(false);
  const consent = onboarding || reengagement;
  const consentDate = str(p.sms_consent_date);

  const save = async () => {
    if (consent && !mobile.trim()) { toast.show('Please enter a phone number to enable SMS reminders.', 'error'); return; }
    let phone = mobile.trim();
    if (phone && phone !== str(p.mobile)) {
      const normalized = normalizePhone(phone);
      if (normalized.error) { toast.show(normalized.error, 'error'); return; }
      phone = normalized.value;
    }
    setSaving(true);
    try {
      await updateSmsPreferences({ sms_consent: consent, sms_onboarding_consent: onboarding, sms_reengagement_consent: reengagement, mobile: phone });
      setMobile(phone);
      toast.show('SMS preferences saved.');
      onSaved();
    } catch (e) {
      toast.show(errorMessage(e, 'Unable to save SMS preferences.'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return <Card title="SMS Notifications" icon="phone-portrait-outline">
    <Text style={t.muted}>Get helpful reminders via text message to complete your profile, create your page, and stay active on YKC. Max 6 messages in your first 30 days. Reply <Text style={{ fontWeight: '700' }}>STOP</Text> anytime to unsubscribe.</Text>
    <Field label="Mobile Number" hint={PHONE_HINT}><Input value={mobile} onChangeText={setMobile} placeholder="+1 (555) 123-4567" keyboardType="phone-pad" autoComplete="tel" editable={!saving} /></Field>
    <Text style={t.sectionTitle}>SMS Preferences</Text>
    <ToggleRow label="Onboarding reminders" hint="Welcome, finish profile, create page, invite people, first post" value={onboarding} onChange={setOnboarding} disabled={saving} />
    <ToggleRow label="Re-engagement reminders" hint="Sent after 14 days of inactivity to bring you back" value={reengagement} onChange={setReengagement} disabled={saving} />
    <ToggleRow label="Marketing & promotions" hint="Off by default" value={false} onChange={() => {}} disabled />
    {consentDate ? <Text style={t.muted}>SMS opt-in recorded on {new Date(consentDate).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}</Text> : null}
    <PrimaryButton label="Save SMS Preferences" busyLabel="Saving…" busy={saving} onPress={() => void save()} full={!wide} />
  </Card>;
}

// ---- Account Privacy Settings (web: PrivacySettings + ProfileVisibilitySettings) ----
export function AccountPrivacySection({ data, onSaved, wide }: SectionProps) {
  const toast = useToast();
  const p = data.profile;
  const [privacy, setPrivacy] = useState(() => ({
    profile_visibility: (str(p.profile_visibility) || 'public') as ProfileVisibility,
    allow_messages: p.allow_messages !== false,
    show_activity: p.show_activity !== false,
  }));
  const [visibility, setVisibility] = useState<VisibilitySettings>(() => visibilityFrom(p.visibility_settings as Partial<VisibilitySettings> | null));
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [savingVisibility, setSavingVisibility] = useState(false);

  const savePrivacy = async () => {
    setSavingPrivacy(true);
    try {
      await updatePrivacy(privacy);
      toast.show('Privacy settings updated successfully!');
      onSaved();
    } catch (e) {
      toast.show(errorMessage(e, 'Unable to save privacy settings.'), 'error');
    } finally {
      setSavingPrivacy(false);
    }
  };

  const saveVisibility = async () => {
    setSavingVisibility(true);
    try {
      await updateVisibility(enforceLockedFields(visibility));
      toast.show('Visibility settings updated successfully!');
      onSaved();
    } catch (e) {
      toast.show(errorMessage(e, 'Unable to save visibility settings.'), 'error');
    } finally {
      setSavingVisibility(false);
    }
  };

  const setField = (section: VisibilitySection, field: string, value: FieldVisibility) => {
    if (isFieldLocked(section, field)) return;
    setVisibility(prev => ({ ...prev, [section]: { ...prev[section], [field]: value } }));
  };

  return <>
    <Card title="Privacy Settings" icon="shield-checkmark-outline">
      <View style={{ gap: 4 }}>
        <Text style={[t.body, { fontWeight: '700' }]}>Profile Visibility</Text>
        <Text style={t.muted}>Control who can see your profile</Text>
      </View>
      <View style={{ gap: 8 }}>
        {PROFILE_VISIBILITY_OPTIONS.map(o => <ChoiceRow key={o.value} icon={o.icon} label={o.label} hint={o.hint} selected={privacy.profile_visibility === o.value} onPress={() => setPrivacy(prev => ({ ...prev, profile_visibility: o.value }))} />)}
      </View>
      <Divider />
      <Text style={[t.body, { fontWeight: '700' }]}>Interaction Settings</Text>
      <ToggleRow label="Allow Direct Messages" hint="Let other members send you messages" value={privacy.allow_messages} onChange={allow_messages => setPrivacy(prev => ({ ...prev, allow_messages }))} />
      <ToggleRow label="Show Activity Status" hint="Let others see when you're active" value={privacy.show_activity} onChange={show_activity => setPrivacy(prev => ({ ...prev, show_activity }))} />
      <PrimaryButton label="Save Privacy Settings" busyLabel="Saving..." busy={savingPrivacy} onPress={() => void savePrivacy()} full={!wide} />
    </Card>

    <Card title="Profile Visibility Settings" icon="eye-outline">
      <Text style={t.muted}>Control who can see specific information on your profile. Set each field to &quot;Public&quot; (visible to everyone) or &quot;Only Me&quot; (visible only to you). For your safety, your email, mobile number, full address and age demographic are always kept private and cannot be shared. You can still choose who sees your city / state.</Text>
      {VISIBILITY_SECTIONS.map(section => <View key={section.key} style={{ gap: 8 }}>
        <Text style={t.sectionTitle}>{section.label}</Text>
        <View style={[{ gap: 8 }, wide && { flexDirection: 'row', flexWrap: 'wrap' }]}>
          {section.fields.map(field => {
            const locked = isFieldLocked(section.key, field.key);
            return <View key={field.key} style={wide ? { width: '48.5%' } : undefined}>
              {locked
                ? <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 14, borderRadius: 14, backgroundColor: '#EDF2F2', gap: 8 }}>
                  <Text style={[t.body, { flex: 1 }]}>{field.label}</Text>
                  <Text style={t.muted}>🔒 Private</Text>
                </View>
                : <SelectField label={field.label} value={visibility[section.key][field.key] ?? 'public'} options={FIELD_VISIBILITY_OPTIONS} onChange={value => setField(section.key, field.key, value)} />}
            </View>;
          })}
        </View>
      </View>)}
      <PrimaryButton label="Save Visibility Settings" busyLabel="Saving..." busy={savingVisibility} onPress={() => void saveVisibility()} full={!wide} />
    </Card>
  </>;
}

// ---- Group Invites (web: GroupInvitesSettings) ----
export function GroupInvitesSection({ data, onSaved, wide }: SectionProps) {
  const toast = useToast();
  const [restrict, setRestrict] = useState(data.profile.restrict_group_invites_to_connections === true);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      await updateGroupInvites(restrict);
      toast.show('Group invite settings updated');
      onSaved();
    } catch (e) {
      toast.show(errorMessage(e, 'Failed to update settings'), 'error');
    } finally {
      setSaving(false);
    }
  };
  return <Card title="Group Invites" icon="people-outline">
    <Notice tone="warning">Currently every member of the community can invite you to join their groups. Optionally, you may restrict group invites to your connections only.</Notice>
    <ToggleRow label="Restrict Group invites to members who are connected." value={restrict} onChange={setRestrict} />
    <PrimaryButton label="Save" busyLabel="Saving..." busy={saving} onPress={() => void save()} full={!wide} />
  </Card>;
}

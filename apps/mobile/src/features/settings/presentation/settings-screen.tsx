import { useMemo, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fonts, palette } from '@/design-system/theme';
import { Avatar, ToastProvider, errorMessage, ui } from '@/features/feed/presentation/feed-ui';
import { EmptyState, ScreenHeader, tone } from '@/features/network/presentation/network-ui';
import { DELETE_ACCOUNT_ITEM, PAYOUTS_ITEM, SETTINGS_MENU, type SettingsTab } from '../domain/settings';
import { fetchSettings, type SettingsData } from '../data/settings-repository';
import { AccountPrivacySection, GroupInvitesSection, LoginSection, NotificationsSection, PersonalSection, SmsSection, type SectionProps } from './account-sections';
import { BlockedSection, DeleteAccountSection, ExportSection, HashtagsSection, PrivacySection, WebsiteSection } from './data-sections';
import { ProfessionalSection } from './professional-section';

/** Account Settings (web: /dashboard/settings?tab=…). */
export function SettingsScreen({ tab }: { tab: SettingsTab | null }) {
  return <ToastProvider><Settings tab={tab} /></ToastProvider>;
}

function useSettingsLayout() {
  const { width } = useWindowDimensions();
  const split = width >= 900;
  return { split, wide: width >= 600, gutter: width < 360 ? 12 : width < 700 ? 16 : 24, maxWidth: split ? 1180 : 720 };
}

function Settings({ tab }: { tab: SettingsTab | null }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const layout = useSettingsLayout();
  const settings = useQuery({ queryKey: ['settings', 'data'], queryFn: fetchSettings });
  const menu = useMemo(() => (settings.data?.hasPayouts ? [...SETTINGS_MENU, PAYOUTS_ITEM] : SETTINGS_MENU), [settings.data?.hasPayouts]);
  const active = tab ?? (layout.split ? 'login' : null);
  const item = active === 'delete-account' ? DELETE_ACCOUNT_ITEM : menu.find(m => m.id === active);

  const openTab = (next: SettingsTab) => {
    if (layout.split) router.setParams({ tab: next });
    else router.push({ pathname: '/settings', params: { tab: next } });
  };
  const onSaved = () => void queryClient.invalidateQueries({ queryKey: ['settings', 'data'] });

  const body = (content: ReactNode) => <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
    <KeyboardAvoidingView style={{ flex: 1, alignSelf: 'stretch' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={[s.content, { paddingHorizontal: layout.gutter, maxWidth: layout.maxWidth }]}>
        {content}
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;

  if (settings.isPending) return body(<>
    <ScreenHeader title="Account Settings" fallback="/" />
    <ActivityIndicator color={palette.teal} style={{ marginTop: 40 }} />
  </>);
  if (settings.error || !settings.data) return body(<>
    <ScreenHeader title="Account Settings" fallback="/" />
    <EmptyState icon="cloud-offline-outline" title="Couldn't load your settings">
      <Text style={s.muted}>{errorMessage(settings.error)}</Text>
      <Pressable onPress={() => void settings.refetch()} accessibilityRole="button" style={({ pressed }) => [s.retry, pressed && ui.pressed]}><Text style={s.retryText}>Try again</Text></Pressable>
    </EmptyState>
  </>);

  const data = settings.data;
  const props: SectionProps = { data, onSaved, wide: layout.wide };
  const section = active ? <Section key={active} tab={active} props={props} onOpen={openTab} /> : null;
  const unknown = active && !item;

  // Phone, no section picked: the menu.
  if (!active) return body(<>
    <ScreenHeader title="Account Settings" fallback="/" />
    <ProfileStrip data={data} />
    <Menu items={menu} active={null} onPick={openTab} />
  </>);

  // Phone, a section: its title and form, with back to the menu.
  if (!layout.split) return body(<>
    <ScreenHeader title={item?.label ?? 'Account Settings'} subtitle={item?.description} fallback="/settings" />
    {unknown ? <EmptyState icon="help-circle-outline" title="This setting isn't available" /> : <View style={s.stack}>{section}</View>}
  </>);

  // Tablet / desktop: sidebar + section, like the website.
  return body(<>
    <ScreenHeader title="Account Settings" fallback="/" />
    <View style={s.split}>
      <View style={s.sidebar}>
        <ProfileStrip data={data} compact />
        <Menu items={menu} active={active === 'delete-account' ? 'privacy' : active} onPick={openTab} compact />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 16 }}>
        <View>
          <Text style={s.sectionTitle} accessibilityRole="header">{item?.label ?? 'Account Settings'}</Text>
          {item?.description ? <Text style={s.muted}>{item.description}</Text> : null}
        </View>
        {unknown ? <EmptyState icon="help-circle-outline" title="This setting isn't available" /> : <View style={s.stack}>{section}</View>}
      </View>
    </View>
  </>);
}

function Section({ tab, props, onOpen }: { tab: SettingsTab; props: SectionProps; onOpen: (tab: SettingsTab) => void }) {
  switch (tab) {
    case 'login': return <LoginSection {...props} />;
    case 'personal': return <PersonalSection {...props} />;
    case 'billing': return <WebsiteSection {...props} tab="billing" />;
    case 'payouts': return props.data.hasPayouts ? <WebsiteSection {...props} tab="payouts" /> : <LoginSection {...props} />;
    case 'notifications': return <NotificationsSection {...props} />;
    case 'sms': return <SmsSection {...props} />;
    case 'account-privacy': return <AccountPrivacySection {...props} />;
    case 'privacy': return <PrivacySection {...props} onOpen={onOpen} />;
    case 'delete-account': return <DeleteAccountSection />;
    case 'blocked': return <BlockedSection />;
    case 'group-invites': return <GroupInvitesSection {...props} />;
    case 'export': return <ExportSection {...props} />;
    case 'hashtags': return <HashtagsSection />;
    case 'professional': return <ProfessionalSection {...props} />;
  }
}

function ProfileStrip({ data, compact }: { data: SettingsData; compact?: boolean }) {
  const name = (data.profile.full_name as string | null) || (data.profile.nickname as string | null) || 'Member';
  return <View style={[s.profile, compact && { padding: 12 }]}>
    <Avatar uri={data.profile.avatar_url as string | null} name={name} size={compact ? 40 : 52} />
    <View style={{ flex: 1 }}>
      <Text style={s.profileName} numberOfLines={1}>{name}</Text>
      <Text style={s.muted} numberOfLines={1}>{data.email}</Text>
    </View>
  </View>;
}

function Menu({ items, active, onPick, compact }: { items: typeof SETTINGS_MENU; active: SettingsTab | null; onPick: (tab: SettingsTab) => void; compact?: boolean }) {
  return <View style={s.menu}>
    {items.map((m, i) => {
      const on = m.id === active;
      return <Pressable key={m.id} onPress={() => onPick(m.id)} accessibilityRole="button" accessibilityState={{ selected: on }}
        style={({ pressed }) => [s.menuRow, i > 0 && s.menuDivider, on && s.menuRowOn, pressed && ui.pressed]}>
        <View style={[s.menuIcon, on && { backgroundColor: palette.gold }]}><Ionicons name={m.icon} size={18} color={palette.ink} /></View>
        <View style={{ flex: 1 }}>
          <Text style={s.menuLabel} numberOfLines={1}>{m.label}</Text>
          {!compact ? <Text style={s.menuHint} numberOfLines={1}>{m.description}</Text> : null}
        </View>
        {!compact ? <Ionicons name="chevron-forward" size={18} color={palette.muted} /> : null}
      </Pressable>;
    })}
  </View>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tone.canvas },
  content: { width: '100%', alignSelf: 'center', paddingTop: 12, paddingBottom: 48, gap: 18 },
  stack: { gap: 16 },
  split: { flexDirection: 'row', alignItems: 'flex-start', gap: 24 },
  sidebar: { width: 280, gap: 12 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 24, color: palette.ink },
  muted: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: palette.muted },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 20, backgroundColor: tone.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: tone.line, ...tone.shadow },
  profileName: { fontFamily: fonts.bold, fontSize: 16, color: palette.ink },
  menu: { borderRadius: 20, backgroundColor: tone.surface, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: tone.line, ...tone.shadow },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: 14, paddingVertical: 10 },
  menuDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: tone.line },
  menuRowOn: { backgroundColor: '#FFF6E0' },
  menuIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: tone.canvas },
  menuLabel: { fontFamily: fonts.bold, fontSize: 15, color: palette.ink },
  menuHint: { fontFamily: fonts.regular, fontSize: 12, color: palette.muted, marginTop: 1 },
  retry: { marginTop: 8, minHeight: 46, paddingHorizontal: 22, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: palette.teal },
  retryText: { fontFamily: fonts.bold, fontSize: 14, color: 'white' },
});

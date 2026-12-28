import { useCallback, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fonts, palette } from '@/design-system/theme';
import { ToastProvider, errorMessage, ui, useToast } from '@/features/feed/presentation/feed-ui';
import { SuggestInput } from '@/features/create/presentation/suggest-input';
import { ScreenHeader, SelectField, tone, useGrid } from '@/features/network/presentation/network-ui';
import { Card, Field, Input, Notice, PrimaryButton } from '@/features/settings/presentation/settings-ui';
import { PHONE_HINT, normalizePhone } from '@/features/settings/presentation/account-sections';
import { searchFullAddresses, type FullAddress } from '@/features/settings/data/settings-repository';
import {
  BUSINESS_SIZE_OPTIONS,
  EMPTY_CREATE_PAGE_FORM,
  NONPROFIT_SIZE_OPTIONS,
  NON_PROFIT_CATEGORY_OPTIONS,
  detailsComplete,
  isValidPageSlug,
  normalizePageSlug,
  textToHtml,
  yearError,
  type CreatePageForm,
  type OrgPage,
  type PageType,
} from '../domain/pages';
import { checkSlug, createPage, fetchCategories, fetchPageAccess, imageFileError, uploadPageImage, type PickedImage } from '../data/pages-repository';
import { openOnWebsite } from './page-card';

type SlugState = { status: 'idle' | 'checking' | 'available' | 'taken' | 'invalid'; message: string };
const STEPS = ['Details', 'Photo', 'Cover Image'] as const;

/** Create a Page (web: app/pages/create/page.tsx), in three steps. */
export function CreatePageScreen({ initialType }: { initialType?: PageType }) {
  return <ToastProvider><CreatePage initialType={initialType} /></ToastProvider>;
}

function CreatePage({ initialType }: { initialType?: PageType }) {
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { wide } = useGrid();
  const access = useQuery({ queryKey: ['pages', 'access'], queryFn: fetchPageAccess });
  const categories = useQuery({ queryKey: ['pages', 'categories'], queryFn: fetchCategories, staleTime: 10 * 60_000 });

  const [step, setStep] = useState(1);
  const [form, setForm] = useState<CreatePageForm>(EMPTY_CREATE_PAGE_FORM);
  const [slug, setSlug] = useState<SlugState>({ status: 'idle', message: '' });
  const [logo, setLogo] = useState<PickedImage | null>(null);
  const [cover, setCover] = useState<PickedImage | null>(null);
  const [addressText, setAddressText] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<'uploading' | 'creating' | null>(null);
  const [created, setCreated] = useState<OrgPage | null>(null);

  const canBusiness = !!access.data?.canCreateBusiness;
  const canNonProfit = !!access.data?.canCreateNonProfit;
  const allowed = (type: PageType | '' | undefined): type is PageType => (type === 'business' && canBusiness) || (type === 'non_profit' && canNonProfit);
  // Only one type allowed: it is chosen for you (web: auto-select page type).
  const autoType: PageType | '' = canBusiness && !canNonProfit ? 'business' : canNonProfit && !canBusiness ? 'non_profit' : allowed(initialType) ? initialType : '';
  const pageType: PageType | '' = allowed(form.page_type) ? form.page_type : autoType;
  const current: CreatePageForm = { ...form, page_type: pageType };

  const set = <K extends keyof CreatePageForm>(key: K, value: CreatePageForm[K]) => setForm(prev => ({ ...prev, [key]: value }));
  const thisYear = new Date().getFullYear();
  const yearKey = pageType === 'business' ? 'year_established' : 'year_founded';
  const yearProblem = pageType ? yearError(current[yearKey], thisYear) : null;
  const sortByName = (list: { id: string; name: string }[]) => [...list].sort((a, b) => a.name.localeCompare(b.name));

  const verifySlug = async (value: string) => {
    const normalized = normalizePageSlug(value);
    set('slug', normalized);
    if (!normalized) { setSlug({ status: 'idle', message: '' }); return; }
    if (!isValidPageSlug(normalized)) { setSlug({ status: 'invalid', message: 'Use 2–64 characters: letters, numbers, and hyphens only.' }); return; }
    setSlug({ status: 'checking', message: 'Checking availability…' });
    try {
      const result = await checkSlug(normalized);
      setSlug(result === 'available' ? { status: 'available', message: 'This URL is available.' }
        : result === 'taken' ? { status: 'taken', message: 'This URL is already taken. Please choose another.' }
          : { status: 'invalid', message: 'Unable to check slug right now. Please try again.' });
    } catch {
      setSlug({ status: 'invalid', message: 'Unable to check slug right now. Please try again.' });
    }
  };

  const pickImage = useCallback(async (kind: 'logo' | 'cover') => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { toast.show('Allow photo library access in Settings to add a photo.', 'error'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      // Logo is square; cover uses the page banner's 1200 × 630 framing.
      aspect: kind === 'logo' ? [1, 1] : [40, 21],
      quality: 0.9,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    const image: PickedImage = { uri: asset.uri, name: asset.fileName || `${kind}-${Date.now()}.jpg`, mimeType: asset.mimeType || 'image/jpeg', size: asset.fileSize ?? null };
    const problem = imageFileError(image);
    if (problem) { toast.show(problem, 'error'); return; }
    if (kind === 'logo') setLogo(image); else setCover(image);
  }, [toast]);

  const pickAddress = (item: FullAddress | null, label: string) => {
    if (!item) {
      setForm(prev => ({ ...prev, address: label, city: '', state: '', country: '', zip_code: '' }));
      return;
    }
    const address = item.addressLine1 || item.formatted;
    setAddressText(address);
    setForm(prev => ({ ...prev, address, city: item.city ?? '', state: item.stateCode || item.state || '', country: item.country ?? '', zip_code: item.postcode ?? '' }));
  };

  const submit = async () => {
    if (!current.city.trim()) { toast.show('Please select your full street address from the suggestions.', 'error'); return; }
    const phone = normalizePhone(current.phone);
    setPhoneError(phone.error);
    if (phone.error) { toast.show(phone.error, 'error'); return; }
    if (yearProblem) { toast.show(yearProblem, 'error'); return; }
    setSubmitting('uploading');
    try {
      const logoUrl = logo ? await uploadPageImage(logo, 'logos') : '';
      const coverUrl = cover ? await uploadPageImage(cover, 'covers') : '';
      setSubmitting('creating');
      const { page } = await createPage({
        ...current,
        name: current.name.trim(),
        phone: phone.value,
        description: textToHtml(current.description),
        mission: textToHtml(current.mission),
        logo_url: logoUrl,
        cover_image_url: coverUrl,
      });
      void queryClient.invalidateQueries({ queryKey: ['pages'] });
      setCreated(page);
    } catch (e) {
      toast.show(errorMessage(e), 'error');
    } finally {
      setSubmitting(null);
    }
  };

  if (created) {
    return <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
      <View style={[s.done, { maxWidth: 520 }]}>
        <View style={s.doneIcon}><Ionicons name="checkmark" size={40} color="white" /></View>
        <Text style={s.doneTitle}>Page created successfully! 🎉</Text>
        <Text style={s.doneText}>{created.name} is live. Add posts, events and your team from the page.</Text>
        <PrimaryButton label="View Page" icon="open-outline" full onPress={() => openOnWebsite(`/pages/${created.slug}`)} />
        <PrimaryButton label="Go to My Pages" variant="secondary" full onPress={() => router.replace('/my-pages')} />
      </View>
    </SafeAreaView>;
  }

  const noPermission = access.isSuccess && !canBusiness && !canNonProfit;
  const busy = submitting !== null;

  return <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
    <KeyboardAvoidingView style={{ flex: 1, alignSelf: 'stretch' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[s.content, wide && { paddingHorizontal: 24 }]} keyboardShouldPersistTaps="handled">
        <ScreenHeader title="Create a Page" subtitle="Create a page for your business or non-profit organization" fallback="/my-pages" />
        <Stepper step={step} />

        {access.isPending ? <ActivityIndicator color={palette.teal} style={{ marginTop: 40 }} />
          : access.error ? <Notice tone="warning">{errorMessage(access.error)}</Notice>
            : step === 1 ? <Card title="Enter Page Name & Description" icon="create-outline">
              <Field label="Page Type *">
                {noPermission ? <View style={s.denied}>
                  <Text style={s.deniedTitle}>⚠️ Cannot Create Pages</Text>
                  <Text style={s.deniedText}>
                    Your current role ({access.data?.role || 'unknown'}) does not have permission to create pages. Only <Text style={{ fontFamily: fonts.bold }}>Non-Profit</Text> and <Text style={{ fontFamily: fonts.bold }}>Business Member</Text> roles can create pages.
                  </Text>
                </View> : <View style={[s.types, !(canBusiness && canNonProfit) && { flexDirection: 'column' }]}>
                  {canBusiness ? <TypeCard icon="business-outline" title="Business" text="For businesses and companies" selected={pageType === 'business'} onPress={() => set('page_type', 'business')} /> : null}
                  {canNonProfit ? <TypeCard icon="heart-outline" title="Non-Profit" text="For non-profit organizations" selected={pageType === 'non_profit'} onPress={() => set('page_type', 'non_profit')} /> : null}
                </View>}
              </Field>

              <Field label="Page Name (required)">
                <Input value={form.name} placeholder="Your organization name" accessibilityLabel="Page Name"
                  onChangeText={name => { setForm(prev => ({ ...prev, name, slug: normalizePageSlug(name) })); setSlug({ status: 'idle', message: '' }); }} />
              </Field>

              <View style={{ gap: 6 }}>
                <Field label="Custom URL slug (optional)">
                  <Input value={form.slug} placeholder="your-page-slug" autoCapitalize="none" autoCorrect={false} accessibilityLabel="Custom URL slug"
                    onChangeText={value => set('slug', value)} onBlur={() => void verifySlug(form.slug)} invalid={slug.status === 'taken' || slug.status === 'invalid'} />
                </Field>
                {slug.message ? <Text style={[s.slugMessage, { color: slug.status === 'available' ? tone.success : slug.status === 'checking' ? palette.muted : '#DC2626' }]}>{slug.message}</Text> : null}
                <Text style={s.hint}>Your public page URL will be like: /p/{form.slug || 'your-page-slug'}</Text>
              </View>

              <Field label="Page Description (required)">
                <Input multiline value={form.description} onChangeText={value => set('description', value)} placeholder="Give people a brief description of your work." style={{ minHeight: 140 }} accessibilityLabel="Page Description" />
              </Field>

              {pageType === 'non_profit' ? <>
                <SelectField<string> label="Cause (required)" icon="heart-outline" value={form.page_category} onChange={value => set('page_category', value)}
                  options={[{ value: '', label: 'Select cause' }, ...sortByName(categories.data?.page ?? []).map(c => ({ value: c.id, label: c.name }))]} />
                <SelectField<string> label="Category (required)" icon="pricetags-outline" value={form.nonprofit_category} onChange={value => set('nonprofit_category', value)}
                  options={[{ value: '', label: 'Select category' }, ...NON_PROFIT_CATEGORY_OPTIONS.map(c => ({ value: c.id, label: c.name }))]} />
                <Field label="Mission Statement">
                  <Input multiline value={form.mission} onChangeText={value => set('mission', value)} placeholder="What is your organization's mission?" accessibilityLabel="Mission Statement" />
                </Field>
              </> : null}
              {pageType === 'business' ? <SelectField<string> label="Business Category (required)" icon="pricetags-outline" value={form.business_category} onChange={value => set('business_category', value)}
                options={[{ value: '', label: 'Select page category' }, ...sortByName(categories.data?.business ?? []).map(c => ({ value: c.id, label: c.name }))]} /> : null}

              {pageType ? <View style={[s.pair, !wide && { flexDirection: 'column' }]}>
                <View style={{ flex: 1 }}>
                  <Field label={pageType === 'business' ? 'Year Established' : 'Year Founded'} error={yearProblem}>
                    <Input value={current[yearKey]} onChangeText={value => set(yearKey, value.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad"
                      placeholder={pageType === 'business' ? 'e.g. 2010' : 'e.g. 1998'} invalid={!!yearProblem} accessibilityLabel={pageType === 'business' ? 'Year Established' : 'Year Founded'} />
                  </Field>
                </View>
                <View style={{ flex: 1 }}>
                  {pageType === 'business'
                    ? <SelectField<string> label="Team Size" icon="people-outline" value={form.team_size} onChange={value => set('team_size', value)} options={[{ value: '', label: 'Select size' }, ...BUSINESS_SIZE_OPTIONS]} />
                    : <SelectField<string> label="Organization Size" icon="people-outline" value={form.organization_size} onChange={value => set('organization_size', value)} options={[{ value: '', label: 'Select size' }, ...NONPROFIT_SIZE_OPTIONS]} />}
                </View>
              </View> : null}

              <View style={s.footer}>
                <PrimaryButton label="Create Page and Continue" icon="arrow-forward" disabled={noPermission || !detailsComplete(current) || !!yearProblem} onPress={() => setStep(2)} full={!wide} />
              </View>
            </Card>

              : step === 2 ? <Card title="Upload Logo" icon="image-outline" subtitle="Add a logo to help people recognize your page">
                <View style={{ alignItems: 'center', paddingVertical: 8 }}>
                  {logo ? <View>
                    <Image source={{ uri: logo.uri }} style={s.logo} accessibilityLabel="Logo preview" />
                    <RemoveButton onPress={() => setLogo(null)} label="Remove logo" />
                  </View> : <Pressable onPress={() => void pickImage('logo')} accessibilityRole="button" style={({ pressed }) => [s.logo, s.dropzone, pressed && ui.pressed]}>
                    <Ionicons name="image-outline" size={34} color={palette.muted} />
                    <Text style={s.dropText}>Upload Logo</Text>
                  </Pressable>}
                  {logo ? <Pressable onPress={() => void pickImage('logo')} accessibilityRole="button" style={s.change}><Text style={s.changeText}>Change Logo</Text></Pressable> : null}
                </View>
                <View style={s.footer}>
                  <PrimaryButton label="Back" variant="secondary" onPress={() => setStep(1)} />
                  <PrimaryButton label="Continue" icon="arrow-forward" onPress={() => setStep(3)} />
                </View>
              </Card>

                : <Card title="Cover Image & Additional Details" icon="albums-outline">
                  <Field label="Cover Image">
                    {cover ? <View>
                      <Image source={{ uri: cover.uri }} style={s.cover} accessibilityLabel="Cover preview" />
                      <RemoveButton onPress={() => setCover(null)} label="Remove cover" />
                      <Pressable onPress={() => void pickImage('cover')} accessibilityRole="button" style={s.changeCover}><Text style={s.changeCoverText}>Change Cover</Text></Pressable>
                    </View> : <Pressable onPress={() => void pickImage('cover')} accessibilityRole="button" style={({ pressed }) => [s.cover, s.dropzone, pressed && ui.pressed]}>
                      <Ionicons name="image-outline" size={34} color={palette.muted} />
                      <Text style={s.dropText}>Upload Cover Image</Text>
                      <Text style={s.hint}>Best: 1200 × 630</Text>
                    </Pressable>}
                  </Field>

                  <View style={[s.pair, !wide && { flexDirection: 'column' }]}>
                    <View style={{ flex: 1 }}>
                      <Field label="Email"><Input value={form.email} onChangeText={value => set('email', value)} placeholder="contact@example.com" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} accessibilityLabel="Email" /></Field>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Field label="Phone" error={phoneError} hint={PHONE_HINT}>
                        <Input value={form.phone} onChangeText={value => { set('phone', value); setPhoneError(null); }} placeholder="(555) 123-4567" keyboardType="phone-pad" invalid={!!phoneError} accessibilityLabel="Phone" />
                      </Field>
                    </View>
                  </View>
                  <Field label="Website"><Input value={form.website} onChangeText={value => set('website', value)} placeholder="https://example.com" keyboardType="url" autoCapitalize="none" autoCorrect={false} accessibilityLabel="Website" /></Field>

                  <Field label="Address *" hint="Type your street address and select it from the list. City, region, country, and postal code are filled automatically.">
                    <SuggestInput<FullAddress>
                      text={addressText}
                      onTextChange={text => { setAddressText(text); setForm(prev => ({ ...prev, address: text, city: '', state: '', country: '', zip_code: '' })); }}
                      selected={!!form.city && addressText === form.address}
                      onSelect={pickAddress}
                      search={searchFullAddresses}
                      keyOf={a => a.placeId}
                      labelOf={a => a.formatted}
                      placeholder="Start typing your address..."
                      accessibilityLabel="Address"
                    />
                  </Field>
                  {form.city ? <View style={s.grid2}>
                    {([['City', form.city], ['State / Province', form.state], ['Country', form.country], ['Zip / Postal Code', form.zip_code]] as const).map(([label, value]) =>
                      <View key={label} style={[s.cell, { width: wide ? '48%' : '100%' }]}>
                        <Field label={label}><Input value={value} editable={false} accessibilityLabel={label} /></Field>
                      </View>)}
                  </View> : null}

                  <Text style={s.subhead}>Social Links</Text>
                  <View style={s.grid2}>
                    {([['facebook_url', 'Facebook', 'https://facebook.com/yourpage', 'logo-facebook'], ['twitter_url', 'X (Twitter)', 'https://x.com/yourpage', 'logo-twitter'],
                      ['instagram_url', 'Instagram', 'https://instagram.com/yourpage', 'logo-instagram'], ['linkedin_url', 'LinkedIn', 'https://linkedin.com/company/yourpage', 'logo-linkedin']] as const).map(([key, label, placeholder, icon]) =>
                      <View key={key} style={[s.cell, { width: wide ? '48%' : '100%' }]}>
                        <Field label={label} icon={icon}>
                          <Input value={form[key]} onChangeText={value => set(key, value)} placeholder={placeholder} keyboardType="url" autoCapitalize="none" autoCorrect={false} accessibilityLabel={label} />
                        </Field>
                      </View>)}
                  </View>

                  <View style={s.footer}>
                    <PrimaryButton label="Back" variant="secondary" disabled={busy} onPress={() => setStep(2)} />
                    <PrimaryButton label="Create Page" icon="checkmark" busy={busy} busyLabel={submitting === 'uploading' ? 'Uploading Images...' : 'Creating Page...'} onPress={() => void submit()} />
                  </View>
                </Card>}
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

function Stepper({ step }: { step: number }) {
  return <View style={s.stepper} accessibilityLabel={`Step ${step} of 3: ${STEPS[step - 1]}`}>
    {STEPS.map((label, i) => {
      const n = i + 1;
      const on = step >= n;
      return <View key={label} style={[s.stepItem, n < 3 && { flex: 1 }]}>
        <View style={[s.stepDot, on && s.stepDotOn]}>
          {step > n ? <Ionicons name="checkmark" size={16} color="white" /> : <Text style={[s.stepNum, on && { color: 'white' }]}>{n}</Text>}
        </View>
        <Text style={[s.stepLabel, on && { color: palette.teal }]} numberOfLines={1}>{label}</Text>
        {n < 3 ? <View style={[s.stepLine, step > n && { backgroundColor: palette.teal }]} /> : null}
      </View>;
    })}
  </View>;
}

function TypeCard({ icon, title, text, selected, onPress }: { icon: keyof typeof Ionicons.glyphMap; title: string; text: string; selected: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: selected }} style={({ pressed }) => [s.typeCard, selected && s.typeCardOn, pressed && ui.pressed]}>
    <Ionicons name={icon} size={30} color={selected ? palette.ink : palette.teal} />
    <Text style={s.typeTitle}>{title}</Text>
    <Text style={s.typeText}>{text}</Text>
    {selected ? <Ionicons name="checkmark-circle" size={22} color={palette.ink} style={{ position: 'absolute', top: 12, right: 12 }} /> : null}
  </Pressable>;
}

function RemoveButton({ onPress, label }: { onPress: () => void; label: string }) {
  return <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel={label} style={s.remove}>
    <Ionicons name="close" size={18} color="white" />
  </Pressable>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: tone.canvas, alignItems: 'center' },
  content: { width: '100%', maxWidth: 820, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 48, gap: 18 },
  stepper: { flexDirection: 'row', alignItems: 'center', backgroundColor: tone.surface, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: tone.line, ...tone.shadow },
  stepItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepDot: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: tone.canvas },
  stepDotOn: { backgroundColor: palette.teal },
  stepNum: { fontFamily: fonts.bold, fontSize: 14, color: palette.muted },
  stepLabel: { fontFamily: fonts.bold, fontSize: 12, color: palette.muted, flexShrink: 1 },
  stepLine: { flex: 1, height: 2, minWidth: 12, marginHorizontal: 6, backgroundColor: palette.border },
  types: { flexDirection: 'row', gap: 12 },
  typeCard: { flex: 1, padding: 16, borderRadius: 16, borderWidth: 2, borderColor: tone.line, gap: 4 },
  typeCardOn: { borderColor: palette.teal, backgroundColor: palette.mint },
  typeTitle: { fontFamily: fonts.bold, fontSize: 16, color: palette.ink, marginTop: 6 },
  typeText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: palette.muted },
  denied: { padding: 14, borderRadius: 14, backgroundColor: '#FEFCE8', borderWidth: 1, borderColor: '#FEF08A', gap: 6 },
  deniedTitle: { fontFamily: fonts.bold, fontSize: 14, color: '#854D0E' },
  deniedText: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: '#854D0E' },
  slugMessage: { fontFamily: fonts.regular, fontSize: 12 },
  hint: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: palette.muted },
  pair: { flexDirection: 'row', gap: 12 },
  grid2: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  cell: {},
  subhead: { fontFamily: fonts.bold, fontSize: 15, color: palette.ink, marginTop: 4 },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap', marginTop: 4 },
  logo: { width: 160, height: 160, borderRadius: 80, backgroundColor: palette.mint },
  cover: { width: '100%', aspectRatio: 1200 / 630, borderRadius: 16, backgroundColor: palette.mint },
  dropzone: { alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: tone.canvas, borderWidth: 2, borderStyle: 'dashed', borderColor: palette.border },
  dropText: { fontFamily: fonts.bold, fontSize: 14, color: palette.muted },
  remove: { position: 'absolute', top: 8, right: 8, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#DC2626' },
  change: { marginTop: 12, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, backgroundColor: tone.canvas },
  changeText: { fontFamily: fonts.bold, fontSize: 13, color: palette.teal },
  changeCover: { position: 'absolute', bottom: 10, right: 10, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.95)' },
  changeCoverText: { fontFamily: fonts.bold, fontSize: 13, color: palette.ink },
  done: { flex: 1, width: '100%', alignSelf: 'center', justifyContent: 'center', alignItems: 'center', gap: 14, padding: 24 },
  doneIcon: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: tone.success },
  doneTitle: { fontFamily: fonts.bold, fontSize: 22, color: palette.ink, textAlign: 'center' },
  doneText: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: palette.muted, textAlign: 'center', marginBottom: 8 },
});

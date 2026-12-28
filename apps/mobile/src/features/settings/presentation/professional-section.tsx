import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { fonts, palette } from '@/design-system/theme';
import { OptionRow, Sheet, confirmAction, errorMessage, ui, useToast } from '@/features/feed/presentation/feed-ui';
import { SuggestInput } from '@/features/create/presentation/suggest-input';
import { searchPlaces } from '@/features/create/data/composer-repository';
import { SearchBox, SelectField, tone } from '@/features/network/presentation/network-ui';
import {
  FIELD_OF_STUDY_OPTIONS,
  SCHOOL_OTHER_LABEL,
  SCHOOL_OTHER_VALUE,
  SCHOOL_TYPES,
  emptySchoolFields,
  fieldOfStudyLabel,
  formatEducationLocation,
  isDirectorySchoolType,
  parseSchoolLabel,
  supportsDegreeAndFieldOfStudy,
  validateSchoolFields,
  type SchoolFields,
  type SchoolType,
} from '../domain/settings';
import {
  deleteEducation,
  deleteExperience,
  fetchEducation,
  fetchExperience,
  saveEducation,
  saveExperience,
  searchSchools,
  type Education,
  type Experience,
  type School,
} from '../data/settings-repository';
import type { SectionProps } from './account-sections';
import { Card, Field, Input, PrimaryButton, ToggleRow, settingsStyles as t } from './settings-ui';

const thisYear = () => new Date().getFullYear();
const yearOptions = () => Array.from({ length: 60 }, (_, i) => ({ value: thisYear() - i, label: String(thisYear() - i) }));

export function ProfessionalSection(props: SectionProps) {
  return <>
    <EducationManager {...props} />
    <ExperienceManager {...props} />
  </>;
}

function EntryRow({ icon, title, lines, onEdit, onDelete, deleteLabel }: { icon: keyof typeof Ionicons.glyphMap; title: string; lines: string[]; onEdit: () => void; onDelete: () => void; deleteLabel: string }) {
  return <View style={s.entry}>
    <View style={s.entryIcon}><Ionicons name={icon} size={18} color={palette.teal} /></View>
    <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel={`Edit ${title}`} style={{ flex: 1, gap: 2 }}>
      <Text style={s.entryTitle}>{title}</Text>
      {lines.filter(Boolean).map((line, i) => <Text key={i} style={t.muted}>{line}</Text>)}
    </Pressable>
    <Pressable onPress={onEdit} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Edit ${title}`} style={({ pressed }) => [s.iconButton, pressed && ui.pressed]}>
      <Ionicons name="create-outline" size={18} color={palette.ink} />
    </Pressable>
    <Pressable onPress={onDelete} hitSlop={6} accessibilityRole="button" accessibilityLabel={deleteLabel} style={({ pressed }) => [s.iconButton, pressed && ui.pressed]}>
      <Ionicons name="trash-outline" size={18} color="#DC2626" />
    </Pressable>
  </View>;
}

// ---- Education (web: components/profile/EducationManager.tsx) ----
interface EducationForm { city: string; province_state: string; country: string; field_of_study: string; degree_program: string; from_year: number; to_year: number; currently_attending: boolean }
const emptyEducationForm = (): EducationForm => ({ city: '', province_state: '', country: '', field_of_study: '', degree_program: '', from_year: thisYear(), to_year: thisYear(), currently_attending: false });

function schoolFieldsFrom(edu: Education): SchoolFields {
  const legacy = edu.institute.includes(' — ') ? parseSchoolLabel(edu.institute) : null;
  const name = legacy?.name ?? edu.institute;
  if (!edu.school_type) return { ...emptySchoolFields(), school_other: name };
  if (edu.school_type === 'other') return { school_type: 'other', school_name: '', school_other: name };
  return { school_type: edu.school_type as SchoolType, school_name: name, school_other: '' };
}

function locationFrom(edu: Education) {
  const legacy = edu.institute.includes(' — ') ? parseSchoolLabel(edu.institute) : null;
  const city = edu.city || legacy?.city || '';
  const province_state = edu.province_state || legacy?.province_state || '';
  const structured = Boolean(city || province_state || edu.country);
  return { city: city || (!structured && edu.place && !legacy ? edu.place : ''), province_state, country: edu.country || (legacy?.province_state ? 'Canada' : '') };
}

function EducationManager({ wide }: SectionProps) {
  const toast = useToast();
  const list = useQuery({ queryKey: ['settings', 'education'], queryFn: fetchEducation });
  const [editing, setEditing] = useState<string | null | undefined>(undefined); // undefined = closed, null = new
  const [school, setSchool] = useState<SchoolFields>(emptySchoolFields);
  const [schoolError, setSchoolError] = useState<{ field?: keyof SchoolFields; message: string } | null>(null);
  const [form, setForm] = useState<EducationForm>(emptyEducationForm);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<EducationForm>) => setForm(prev => ({ ...prev, ...patch }));

  const openNew = () => { setEditing(null); setSchool(emptySchoolFields()); setSchoolError(null); setForm(emptyEducationForm()); };
  const openEdit = (edu: Education) => {
    setEditing(edu.id);
    setSchool(schoolFieldsFrom(edu));
    setSchoolError(null);
    setForm({ ...locationFrom(edu), field_of_study: edu.field_of_study || '', degree_program: edu.degree_program || '', from_year: edu.from_year, to_year: edu.to_year || thisYear(), currently_attending: edu.currently_attending });
  };
  const close = () => setEditing(undefined);

  const changeSchoolType = (type: SchoolType | '') => {
    setSchool({ school_type: type, school_name: '', school_other: '' });
    if (!supportsDegreeAndFieldOfStudy(type)) set({ field_of_study: '', degree_program: '' });
  };

  const submit = async () => {
    const check = validateSchoolFields(school);
    if (check.error) { setSchoolError({ field: check.field, message: check.error }); toast.show('Please complete school information', 'error'); return; }
    setSchoolError(null);
    const degree = supportsDegreeAndFieldOfStudy(school.school_type);
    setSaving(true);
    try {
      await saveEducation({
        institute: check.name!, school_type: school.school_type, ...form,
        field_of_study: degree ? form.field_of_study || null : null,
        degree_program: degree ? form.degree_program || null : null,
      }, editing ?? undefined);
      toast.show(editing ? 'Education updated!' : 'Education added!');
      close();
      await list.refetch();
    } catch (e) {
      toast.show(errorMessage(e, 'Failed to save education'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    if (!(await confirmAction('Delete education', 'Are you sure you want to delete this education entry?'))) return;
    try {
      await deleteEducation(id);
      toast.show('Education deleted!');
      await list.refetch();
    } catch (e) {
      toast.show(errorMessage(e, 'Failed to delete education'), 'error');
    }
  };

  const entries = list.data ?? [];
  const degree = supportsDegreeAndFieldOfStudy(school.school_type);
  return <Card title="Education" icon="school-outline" subtitle={entries.length ? `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}` : undefined}
    right={<PrimaryButton icon="add" label="Add" variant="secondary" onPress={openNew} />}>
    {list.isPending ? <ActivityIndicator color={palette.teal} /> : entries.length === 0
      ? <Text style={t.muted}>No education added yet.</Text>
      : entries.map(edu => <EntryRow key={edu.id} icon="school-outline" title={edu.institute} deleteLabel="Delete education" onEdit={() => openEdit(edu)} onDelete={() => void remove(edu.id)}
        lines={[
          [edu.degree_program, fieldOfStudyLabel(edu.field_of_study)].filter(Boolean).join(' · '),
          formatEducationLocation(edu),
          `${edu.from_year} - ${edu.currently_attending ? 'Present' : edu.to_year ?? ''}`,
        ]} />)}

    <Sheet visible={editing !== undefined} onClose={close} title={editing ? 'Edit Education' : 'Add Education'}
      footer={<View style={s.sheetFooter}>
        <PrimaryButton variant="secondary" label="Cancel" onPress={close} />
        <View style={{ flex: 1 }}><PrimaryButton label={editing ? 'Update' : 'Add'} busyLabel="Saving..." busy={saving} onPress={() => void submit()} full /></View>
      </View>}>
      <View style={{ gap: 14, paddingVertical: 6 }}>
        <Field label="School type *" error={schoolError?.field === 'school_type' ? schoolError.message : null}>
          <SelectField<SchoolType | ''> label="School type" value={school.school_type} onChange={changeSchoolType}
            options={[{ value: '' as const, label: 'Select school type' }, ...SCHOOL_TYPES] as { value: SchoolType | ''; label: string }[]} />
        </Field>
        {isDirectorySchoolType(school.school_type)
          ? <Field label="School *" error={schoolError?.field === 'school_name' ? schoolError.message : null}>
            <SchoolPicker type={school.school_type} value={school.school_name}
              onPick={picked => {
                setSchool(prev => ({ ...prev, school_name: picked ? picked.name : SCHOOL_OTHER_VALUE, school_other: '' }));
                if (picked && (picked.city || picked.province)) set({ city: picked.city?.trim() || form.city, province_state: picked.province?.trim() || form.province_state, country: 'Canada' });
              }} />
          </Field> : null}
        {school.school_type === 'other' || school.school_name === SCHOOL_OTHER_VALUE
          ? <Field label={school.school_type === 'other' ? 'School name *' : 'School name (not listed) *'} error={schoolError?.field === 'school_other' ? schoolError.message : null}>
            <Input value={school.school_other} onChangeText={school_other => setSchool(prev => ({ ...prev, school_other }))} placeholder="Enter your school name" invalid={schoolError?.field === 'school_other'} />
          </Field> : null}

        <Text style={t.sectionTitle}>Location</Text>
        <View style={[{ gap: 10 }, wide && t.row]}>
          <View style={{ flex: 1 }}><Field label="City"><Input value={form.city} onChangeText={city => set({ city })} placeholder="City" /></Field></View>
          <View style={{ flex: 1 }}><Field label="Province / State"><Input value={form.province_state} onChangeText={province_state => set({ province_state })} placeholder="Province / State" /></Field></View>
          <View style={{ flex: 1 }}><Field label="Country"><Input value={form.country} onChangeText={country => set({ country })} placeholder="Country" /></Field></View>
        </View>

        {degree ? <>
          <Field label="Field of study (recommended)">
            <SelectField label="Field of study" value={form.field_of_study} onChange={field_of_study => set({ field_of_study })}
              options={[{ value: '', label: 'Select field of study' }, ...FIELD_OF_STUDY_OPTIONS.map(o => ({ value: o.id, label: o.label }))]} />
          </Field>
          <Field label="Degree / Program">
            <Input value={form.degree_program} onChangeText={degree_program => set({ degree_program })} multiline placeholder="Bachelor of Science in Computer Science, Business Administration, General Studies, Personal Support Worker Certificate" />
          </Field>
        </> : null}

        <View style={[t.row]}>
          <View style={{ flex: 1 }}><SelectField label="From Year" value={form.from_year} options={yearOptions()} onChange={from_year => set({ from_year })} /></View>
          {!form.currently_attending ? <View style={{ flex: 1 }}><SelectField label="To Year" value={form.to_year} options={yearOptions()} onChange={to_year => set({ to_year })} /></View> : null}
        </View>
        <ToggleRow label="I currently attend this school" value={form.currently_attending} onChange={currently_attending => set({ currently_attending })} />
      </View>
    </Sheet>
  </Card>;
}

/** School directory search for High School / College / University (web: SchoolSearchSelect). */
function SchoolPicker({ type, value, onPick }: { type: string; value: string; onPick: (school: School | null) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<{ key: string; schools: School[]; error: string | null } | null>(null);
  const key = `${type}:${query.trim()}`;
  const loading = open && result?.key !== key;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      searchSchools(type, query)
        .then(schools => { if (!cancelled) setResult({ key, schools, error: null }); })
        .catch(e => { if (!cancelled) setResult({ key, schools: [], error: errorMessage(e, 'Could not load schools. Please try again.') }); });
    }, 200);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [open, query, type, key]);

  const label = value === SCHOOL_OTHER_VALUE ? SCHOOL_OTHER_LABEL : value.includes(' — ') ? parseSchoolLabel(value).name : value;
  const typeLabel = SCHOOL_TYPES.find(x => x.value === type)?.label.toLowerCase() ?? 'school';
  const pick = (school: School | null) => { onPick(school); setOpen(false); setQuery(''); };

  return <>
    <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`School: ${label || 'not selected'}`} style={({ pressed }) => [s.picker, pressed && ui.pressed]}>
      <Ionicons name="search" size={16} color={palette.muted} />
      <Text style={[s.pickerText, !label && { color: palette.muted }]} numberOfLines={1}>{label || `Search ${typeLabel}...`}</Text>
      <Ionicons name="chevron-down" size={16} color={palette.muted} />
    </Pressable>
    <Sheet visible={open} onClose={() => setOpen(false)} title="Find your school">
      <View style={{ gap: 10, paddingVertical: 4 }}>
        <SearchBox value={query} onChange={setQuery} placeholder={`Search ${typeLabel}...`} />
        {loading ? <ActivityIndicator color={palette.teal} style={{ paddingVertical: 10 }} /> : null}
        {result?.key === key && result.error ? <Text style={[t.muted, { color: '#DC2626' }]}>{result.error}</Text> : null}
        {result?.key === key && !result.error && result.schools.length === 0 ? <Text style={t.muted}>No schools found.</Text> : null}
        {(result?.key === key ? result.schools : []).map(school => <OptionRow key={school.label} label={school.name} hint={[school.city, school.province].filter(Boolean).join(', ') || undefined} selected={school.name === value} onPress={() => pick(school)} />)}
        <OptionRow icon="create-outline" label={SCHOOL_OTHER_LABEL} hint="Type the name yourself" selected={value === SCHOOL_OTHER_VALUE} onPress={() => pick(null)} />
      </View>
    </Sheet>
  </>;
}

// ---- Professional Experience (web: components/profile/ExperienceManager.tsx) ----
interface ExperienceForm { employer: string; place: string; position: string; work_description: string; from_year: number; to_year: number; currently_working: boolean }
const emptyExperienceForm = (): ExperienceForm => ({ employer: '', place: '', position: '', work_description: '', from_year: thisYear(), to_year: thisYear(), currently_working: false });

function ExperienceManager(_: SectionProps) {
  const toast = useToast();
  const list = useQuery({ queryKey: ['settings', 'experience'], queryFn: fetchExperience });
  const [editing, setEditing] = useState<string | null | undefined>(undefined);
  const [form, setForm] = useState<ExperienceForm>(emptyExperienceForm);
  const [placePicked, setPlacePicked] = useState(false);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<ExperienceForm>) => setForm(prev => ({ ...prev, ...patch }));
  const placeSearch = useCallback((q: string) => searchPlaces(q), []);

  const openNew = () => { setEditing(null); setForm(emptyExperienceForm()); setPlacePicked(false); };
  const openEdit = (exp: Experience) => {
    setEditing(exp.id);
    setForm({ employer: exp.employer, place: exp.place || '', position: exp.position || '', work_description: exp.work_description || '', from_year: exp.from_year, to_year: exp.to_year || thisYear(), currently_working: exp.currently_working });
    setPlacePicked(Boolean(exp.place));
  };
  const close = () => setEditing(undefined);

  const submit = async () => {
    if (!form.employer.trim()) { toast.show('Please enter the employer', 'error'); return; }
    setSaving(true);
    try {
      await saveExperience({ ...form, employer: form.employer.trim() }, editing ?? undefined);
      toast.show(editing ? 'Experience updated!' : 'Experience added!');
      close();
      await list.refetch();
    } catch (e) {
      toast.show(errorMessage(e, 'Failed to save experience'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    if (!(await confirmAction('Delete experience', 'Are you sure you want to delete this experience entry?'))) return;
    try {
      await deleteExperience(id);
      toast.show('Experience deleted!');
      await list.refetch();
    } catch (e) {
      toast.show(errorMessage(e, 'Failed to delete experience'), 'error');
    }
  };

  const entries = list.data ?? [];
  return <Card title="Professional Experience" icon="briefcase-outline" subtitle={entries.length ? `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}` : undefined}
    right={<PrimaryButton icon="add" label="Add" variant="secondary" onPress={openNew} />}>
    {list.isPending ? <ActivityIndicator color={palette.teal} /> : entries.length === 0
      ? <Text style={t.muted}>No experience added yet.</Text>
      : entries.map(exp => <EntryRow key={exp.id} icon="briefcase-outline" title={exp.employer} deleteLabel="Delete experience" onEdit={() => openEdit(exp)} onDelete={() => void remove(exp.id)}
        lines={[exp.position ?? '', exp.place ?? '', exp.work_description ?? '', `${exp.from_year} - ${exp.currently_working ? 'Present' : exp.to_year ?? ''}`]} />)}

    <Sheet visible={editing !== undefined} onClose={close} title={editing ? 'Edit Experience' : 'Add Experience'}
      footer={<View style={s.sheetFooter}>
        <PrimaryButton variant="secondary" label="Cancel" onPress={close} />
        <View style={{ flex: 1 }}><PrimaryButton label={editing ? 'Update' : 'Add'} busyLabel="Saving..." busy={saving} onPress={() => void submit()} full /></View>
      </View>}>
      <View style={{ gap: 14, paddingVertical: 6 }}>
        <Field label="Employer *"><Input value={form.employer} onChangeText={employer => set({ employer })} placeholder="Company name" /></Field>
        <Field label="Place">
          <SuggestInput<{ name: string; location: string; placeId?: string }>
            text={form.place}
            onTextChange={place => set({ place })}
            selected={placePicked}
            onSelect={(item, label) => { setPlacePicked(Boolean(item)); set({ place: item ? item.location : label }); }}
            search={placeSearch}
            keyOf={p => p.placeId ?? p.location}
            labelOf={p => p.location}
            sublabelOf={p => (p.name !== p.location ? p.name : null)}
            placeholder="City, Country"
            accessibilityLabel="Place"
          />
        </Field>
        <Field label="Position"><Input value={form.position} onChangeText={position => set({ position })} placeholder="Senior Software Engineer" /></Field>
        <Field label="Description"><Input value={form.work_description} onChangeText={work_description => set({ work_description })} placeholder="Brief description of your role and responsibilities" multiline /></Field>
        <View style={t.row}>
          <View style={{ flex: 1 }}><SelectField label="From Year" value={form.from_year} options={yearOptions()} onChange={from_year => set({ from_year })} /></View>
          {!form.currently_working ? <View style={{ flex: 1 }}><SelectField label="To Year" value={form.to_year} options={yearOptions()} onChange={to_year => set({ to_year })} /></View> : null}
        </View>
        <ToggleRow label="I currently work here." value={form.currently_working} onChange={currently_working => set({ currently_working })} />
      </View>
    </Sheet>
  </Card>;
}

const s = StyleSheet.create({
  entry: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: 12, borderRadius: 14, backgroundColor: tone.canvas },
  entryIcon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: tone.tealSoft },
  entryTitle: { fontFamily: fonts.bold, fontSize: 15, color: palette.ink },
  iconButton: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'white' },
  picker: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingHorizontal: 14, borderRadius: 14, backgroundColor: tone.canvas },
  pickerText: { flex: 1, fontFamily: fonts.regular, fontSize: 15, color: palette.ink },
  sheetFooter: { flexDirection: 'row', gap: 10, paddingHorizontal: 18, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.border },
});

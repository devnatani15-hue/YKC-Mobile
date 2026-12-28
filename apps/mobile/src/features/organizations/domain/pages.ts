import { NA_CITIES_BY_STATE } from './na-cities';
import { NA_STATE_OPTIONS, cityMatchesFilter, stateMatchesFilter } from './na-states';

/**
 * Business and non-profit Pages, as the web app has them (lib/types/pages.ts,
 * lib/page-management/tiers.ts, lib/utils/pageSlug.ts, lib/utils/directory-location-filters.ts).
 */
export type PageType = 'business' | 'non_profit';

export interface OrgPage {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  page_type: PageType;
  description: string | null;
  logo_url: string | null;
  cover_image_url: string | null;
  page_category: string | null;
  business_category: string | null;
  nonprofit_category: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  website: string | null;
  is_active: boolean;
  is_verified: boolean;
  followers_count: number | null;
  reviews_count: number | null;
  average_rating: number | null;
  created_at: string;
}

export interface CategoryOption { id: string; name: string }

export const NON_PROFIT_CATEGORY_LABELS: Record<string, string> = {
  nonprofit_organization: 'Nonprofit Organization',
  registered_charity: 'Registered Charity',
  religious_organization: 'Religious Organization',
  service_club_fraternal_organization: 'Service Club / Fraternal Organization',
  foundation: 'Foundation',
  community_group_initiative: 'Community Group / Initiative',
};

export const NON_PROFIT_CATEGORY_OPTIONS = Object.entries(NON_PROFIT_CATEGORY_LABELS).map(([id, name]) => ({ id, name }));

export const NONPROFIT_SIZE_OPTIONS = [
  { value: 'up_to_50', label: 'Up to 50 team/volunteers' },
  { value: '51_to_100', label: '51–100 team/volunteers' },
  { value: '101_plus', label: '101+ team/volunteers' },
];

export const BUSINESS_SIZE_OPTIONS = [
  { value: 'up_to_25', label: 'Up to 25 employees/team members' },
  { value: '26_to_100', label: '26–100 employees/team members' },
  { value: '101_plus', label: '101+ employees/team members' },
];

/** Badge on a page card: "Business", or the non-profit's organization category. */
export const pageTypeBadge = (page: Pick<OrgPage, 'page_type' | 'nonprofit_category'>) =>
  page.page_type === 'business' ? 'Business' : (page.nonprofit_category && NON_PROFIT_CATEGORY_LABELS[page.nonprofit_category]) || 'Non-Profit';

/** Cause (non-profit) or business category name; directory falls back to a title-cased id. */
export function pageCategoryName(page: OrgPage, categories: { page: CategoryOption[]; business: CategoryOption[] }, fallback = false): string | null {
  const id = page.page_type === 'business' ? page.business_category : page.page_category;
  if (!id) return null;
  const list = page.page_type === 'business' ? categories.business : categories.page;
  const found = list.find(c => c.id === id)?.name;
  if (found || !fallback) return found ?? null;
  return id.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ') || 'Other';
}

// ---- Slugs (web: lib/utils/pageSlug.ts) ----
export const normalizePageSlug = (value: string) =>
  value.toLowerCase().trim().replace(/\s+/g, '-').replace(/[^a-z0-9.-]/g, '');

export const isValidPageSlug = (value: string) =>
  !!value && value.length >= 2 && value.length <= 64 && /^[a-z0-9.-]+$/.test(value);

// ---- Create Page form ----
export interface CreatePageForm {
  page_type: PageType | '';
  name: string;
  slug: string;
  description: string;
  page_category: string;
  business_category: string;
  nonprofit_category: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  city: string;
  state: string;
  country: string;
  zip_code: string;
  mission: string;
  year_founded: string;
  organization_size: string;
  year_established: string;
  team_size: string;
  facebook_url: string;
  twitter_url: string;
  instagram_url: string;
  linkedin_url: string;
}

export const EMPTY_CREATE_PAGE_FORM: CreatePageForm = {
  page_type: '', name: '', slug: '', description: '', page_category: '', business_category: '', nonprofit_category: '',
  email: '', phone: '', website: '', address: '', city: '', state: '', country: '', zip_code: '', mission: '',
  year_founded: '', organization_size: '', year_established: '', team_size: '',
  facebook_url: '', twitter_url: '', instagram_url: '', linkedin_url: '',
};

/** Step 1 is complete (web: canProceedStep1). */
export const detailsComplete = (form: CreatePageForm) =>
  !!form.name.trim() && !!form.description.trim() && !!form.page_type &&
  (form.page_type === 'business' ? !!form.business_category : !!form.page_category && !!form.nonprofit_category);

/** Year Founded / Established: optional, a year between 1800 and this year (web: min/max on the input). */
export function yearError(value: string, thisYear: number): string | null {
  if (!value.trim()) return null;
  const year = Number(value);
  return Number.isInteger(year) && year >= 1800 && year <= thisYear ? null : `Enter a year between 1800 and ${thisYear}.`;
}

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Plain text from the phone becomes the paragraphs the web editor stores. */
export const textToHtml = (text: string) =>
  text.trim() ? text.trim().split(/\n{2,}/).map(p => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`).join('') : '';

// ---- Directory location filters (web: lib/utils/directory-location-filters.ts) ----
export const STATE_SELECT_OPTIONS = NA_STATE_OPTIONS.map(s => ({
  value: s.value,
  label: `${s.label}${s.country === 'CA' ? ' (Canada)' : s.country === 'MX' ? ' (Mexico)' : ''}`,
}));

export function citySelectOptions(stateCode: string, pages: OrgPage[]) {
  const fromStatic = stateCode ? NA_CITIES_BY_STATE[stateCode] ?? [] : [];
  const fromPages = pages.filter(p => stateMatchesFilter(p.state, stateCode)).map(p => p.city?.trim()).filter((c): c is string => !!c);
  return Array.from(new Set([...fromStatic, ...fromPages])).sort((a, b) => a.localeCompare(b)).map(city => ({ value: city, label: city }));
}

export function pageMatchesLocation(page: OrgPage, stateCode: string, city: string, locationSearch: string): boolean {
  const q = locationSearch.trim().toLowerCase();
  if (q && ![page.address, page.city, page.state, page.country].some(v => v?.toLowerCase().includes(q))) return false;
  if (stateCode && !stateMatchesFilter(page.state, stateCode)) return false;
  if (city && !cityMatchesFilter(page.city, city)) return false;
  return true;
}

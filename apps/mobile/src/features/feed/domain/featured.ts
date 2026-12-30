/** Featured Page posts, ported from the web lib/pages/featured-page-posts.ts (read side only). */
export type FeaturedFieldType = 'image' | 'date' | 'start_time' | 'end_time' | 'location' | 'price' | 'link' | 'expiry_date';
export type FeaturedMeta = Partial<Record<FeaturedFieldType, string>>;
export interface FeaturedConfig {
  enabled: boolean;
  tab_label: string;
  cta_label: string;
  auto_expiry: boolean;
  fields: { type: FeaturedFieldType; label: string }[];
}
/** What GET /api/feed/featured-fields adds to a Page post. */
export interface FeaturedFields {
  posted_as?: 'member' | 'page' | null;
  is_page_featured?: boolean;
  featured_meta?: FeaturedMeta | null;
  featured_expires_at?: string | null;
  featured_config?: FeaturedConfig | null;
}

export function featuredLink(raw: string | null | undefined): string | null {
  const value = raw?.trim();
  if (!value) return null;
  const url = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  return /^https?:\/\/[^\s/]+\S*$/i.test(url) ? url : null;
}

/** The full card shows only while the category has it on and the post has not expired. */
export function activeFeaturedConfig(item: FeaturedFields, now = Date.now()): FeaturedConfig | null {
  const config = item.featured_config;
  if (!item.is_page_featured || !config?.enabled) return null;
  const expires = config.auto_expiry && item.featured_expires_at ? Date.parse(item.featured_expires_at) : NaN;
  return Number.isNaN(expires) || expires >= now ? config : null;
}

/** Detail rows, with start and end time merged into one. */
export function featuredRows(config: FeaturedConfig, meta: FeaturedMeta) {
  const rows = config.fields.flatMap(({ type, label }) => {
    const value = meta[type]?.trim();
    if (!value || type === 'link' || type === 'expiry_date' || type === 'image') return [];
    return [{ type, label, value: type === 'price' && !value.startsWith('$') ? `$${value}` : value }];
  });
  const start = rows.find(r => r.type === 'start_time');
  const end = rows.find(r => r.type === 'end_time');
  if (!start || !end) return rows;
  return rows.filter(r => r !== end).map(r => (r === start ? { ...r, label: 'Time', value: `${start.value} – ${end.value}` } : r));
}

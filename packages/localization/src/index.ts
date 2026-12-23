export const en = { home: 'Home', explore: 'Explore', create: 'Create', impact: 'Impact', community: 'Community' } as const;
export type TranslationKey = keyof typeof en;
export const t = (key: TranslationKey): string => en[key];

import { create } from 'zustand';
// Transient UI state only; server data belongs in TanStack Query.
export const usePreferences = create<{ locale: string; setLocale: (locale: string) => void }>((set) => ({ locale: 'en', setLocale: (locale) => set({ locale }) }));

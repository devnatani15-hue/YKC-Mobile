import { create } from 'zustand';
import type { PreviewMessage, PreviewPost } from '../domain/preview-state';
interface PreviewState {
  fields: Record<string, Record<string, string>>;
  toggles: Record<string, boolean>;
  posts: PreviewPost[];
  messages: Record<string, PreviewMessage[]>;
  cartQuantity: number;
  ordered: boolean;
  setField: (screen: string, key: string, value: string) => void;
  toggle: (key: string) => void;
  addPost: (post: PreviewPost) => void;
  addMessage: (thread: string, message: PreviewMessage) => void;
  addToCart: () => void;
  setQuantity: (quantity: number) => void;
  checkout: () => void;
  reset: () => void;
}
const initial = { fields: {}, toggles: {}, posts: [], messages: {}, cartQuantity: 0, ordered: false };
export const usePreviewStore = create<PreviewState>((set) => ({
  ...initial,
  setField: (screen, key, value) => set(state => ({ fields: { ...state.fields, [screen]: { ...state.fields[screen], [key]: value } } })),
  toggle: (key) => set(state => ({ toggles: { ...state.toggles, [key]: !state.toggles[key] } })),
  addPost: (post) => set(state => ({ posts: [post, ...state.posts] })),
  addMessage: (thread, message) => set(state => ({ messages: { ...state.messages, [thread]: [...(state.messages[thread] || []), message] } })),
  addToCart: () => set(state => ({ cartQuantity: state.cartQuantity + 1 })),
  setQuantity: (quantity) => set({ cartQuantity: Math.max(0, Math.trunc(quantity)) }),
  checkout: () => set({ cartQuantity: 0, ordered: true }),
  reset: () => set(initial),
}));

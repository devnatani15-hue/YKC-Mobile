import type { TextStyle, ViewStyle } from 'react-native';

export type ScreenAction =
  | { kind: 'navigate'; target: string }
  | { kind: 'variant'; target: string }
  | { kind: 'back' }
  | { kind: 'toggle' | 'submit' | 'feedback' | 'export'; label: string }
  | { kind: 'cart'; target: string; label: string };
export interface NativeNode {
  type: 'container' | 'text' | 'textBlock' | 'button' | 'image' | 'svg' | 'media' | 'input' | 'select' | 'toggle' | 'upload' | 'accordion';
  key: string;
  text?: string;
  style?: ViewStyle;
  typography?: TextStyle;
  children?: NativeNode[];
  action?: ScreenAction;
  label?: string;
  heading?: boolean;
  inline?: boolean;
  selected?: boolean;
  disabled?: boolean;
  asset?: string;
  background?: { asset: string; size: string; position: string };
  layout?: 'grid' | 'rail';
  field?: string;
  value?: string;
  placeholder?: string;
  inputType?: string;
  multiline?: boolean;
  required?: boolean;
  checked?: boolean;
  readOnly?: boolean;
  options?: { label: string; value: string }[];
}
export interface NativeScreen {
  id: string;
  catalogId: number;
  title: string;
  section: string;
  feature: string;
  target: string;
  entry: boolean;
  content: NativeNode[];
  variantLabel?: string;
}

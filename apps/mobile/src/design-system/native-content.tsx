import { useState, type ReactNode } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, type TextStyle, type ViewStyle, type ImageStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import type { NativeNode, ScreenAction } from './native-screen';
import { handoffAssets, handoffSvg, imageDimensions } from './generated/assets';
import { PasswordInput } from './password-input';
import { fonts, palette } from './theme';

interface RenderContext {
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  onAction: (action: ScreenAction, key: string, label?: string) => void;
  toggles: Record<string, boolean>;
  screenId: string;
  errors: string[];
  inherited?: TextStyle;
}
function Sprite({ background, style }: { background: NonNullable<NativeNode['background']>; style?: ViewStyle }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const source = handoffAssets[background.asset];
  if (!source) return null;
  const intrinsic = imageDimensions[background.asset] || { width: 1, height: 1 };
  const parts = (background.size || 'cover').split(' ');
  let width = size.width, height = size.height;
  const cover = parts[0] === 'cover';
  if (cover) {
    const scale = Math.max(size.width / intrinsic.width, size.height / intrinsic.height);
    width = intrinsic.width * scale; height = intrinsic.height * scale;
  } else {
    width = parts[0]?.endsWith('%') ? size.width * parseFloat(parts[0]) / 100 : parseFloat(parts[0]) || size.width;
    height = parts[1]?.endsWith('%') ? size.height * parseFloat(parts[1]) / 100 : width * intrinsic.height / intrinsic.width;
  }
  const pos = (background.position || '50% 50%').split(' ');
  const offset = (value: string | undefined) => value?.endsWith('%') ? parseFloat(value) / 100 : 0.5;
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden', borderRadius: style?.borderRadius }]} onLayout={event => setSize(event.nativeEvent.layout)}>
    {!!size.width && <Image source={source} accessibilityIgnoresInvertColors style={{ position: 'absolute', width, height, left: (size.width - width) * offset(pos[0]), top: (size.height - height) * offset(pos[1]) }} />}
  </View>;
}
// react-native-svg camelCases XML attributes (aria-hidden -> ariaHidden) and forwards them to the DOM on web,
// where React rejects them. Accessibility belongs on the wrapping View, so strip ARIA/role from the markup.
const svgLabels = new Map<string, { xml: string; label?: string }>();
export function accessibleSvg(xml: string) {
  let entry = svgLabels.get(xml);
  if (!entry) {
    const label = xml.match(/^<svg[^>]*\saria-label="([^"]*)"/)?.[1];
    entry = { xml: xml.replace(/\s(?:aria-[a-z]+|role)="[^"]*"/g, ''), label };
    svgLabels.set(xml, entry);
  }
  return entry;
}
function flattenText(node: NativeNode): string { return node.text || (node.children || []).map(flattenText).join(''); }
function isInline(node: NativeNode): boolean { return node.type === 'text' || (node.type === 'textBlock' && node.inline !== false && !node.background && (node.children || []).every(isInline)); }
function Inline({ node, inherited }: { node: NativeNode; inherited?: TextStyle }) {
  return <Text style={[inherited, node.typography]}>{node.text || node.children?.map(child => <Inline key={child.key} node={child} inherited={node.typography || inherited} />)}</Text>;
}
function SelectField({ node, value, onChange }: { node: NativeNode; value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const label = node.options?.find(option => option.value === value)?.label || 'Choose an option';
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={node.label} accessibilityState={{ expanded: open }} onPress={() => setOpen(true)} style={[styles.input, styles.select, node.style]}>
      <Text style={[styles.body, { flex: 1 }, node.typography]}>{label}</Text><Ionicons name="chevron-down" size={18} color={palette.teal} />
    </Pressable>
    <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
      <View style={styles.modalBackdrop}><View accessibilityViewIsModal style={styles.sheet}>
        <View style={styles.sheetHeader}><Text style={styles.heading}>{(node.label || 'Choose an option').slice(0,60)}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close options" onPress={() => setOpen(false)}><Ionicons name="close" size={24} color={palette.ink} /></Pressable></View>
        <ScrollView>{node.options?.map((option, index) => <Pressable key={option.value + index} accessibilityRole="radio" accessibilityState={{ checked: value === option.value }} style={styles.option} onPress={() => { onChange(option.value); setOpen(false); }}>
          <Text style={[styles.body, { flex: 1 }]}>{option.label}</Text>{value === option.value && <Ionicons name="checkmark-circle" color={palette.teal} size={22} />}
        </Pressable>)}</ScrollView>
      </View></View>
    </Modal>
  </>;
}
export function NativeContent({ node, context }: { node: NativeNode; context: RenderContext }): ReactNode {
  const [expanded, setExpanded] = useState(false);
  const inherited = { ...context.inherited, ...node.typography };
  const nextContext = { ...context, inherited };
  const field = node.field || node.key;
  const value = context.values[field] ?? node.value ?? '';
  const changed = !!context.toggles[`${context.screenId}:${node.key}`];
  const children = node.children?.map(child => <NativeContent key={child.key} node={child} context={nextContext} />);
  if (node.type === 'text') return <Text style={[styles.body, inherited]}>{node.text}</Text>;
  if (node.type === 'textBlock' && (node.children || []).every(isInline)) return <Text accessibilityRole={node.heading ? 'header' : undefined} style={[styles.body, node.style as TextStyle, inherited]}>{node.children?.map(child => <Inline key={child.key} node={child} inherited={inherited} />)}</Text>;
  if (node.type === 'image') return handoffAssets[node.asset || ''] ? <Image source={handoffAssets[node.asset!]} accessibilityLabel={node.label} style={node.style as ImageStyle} resizeMode="cover" /> : null;
  if (node.type === 'svg') {
    const source = handoffSvg[node.asset || ''];
    if (!source) return null;
    const svg = accessibleSvg(source);
    return <View style={node.style} accessible={!!svg.label} accessibilityRole={svg.label ? 'image' : undefined} accessibilityLabel={svg.label}><SvgXml xml={svg.xml} width="100%" height="100%" color={inherited.color || palette.teal} /></View>;
  }
  if (node.type === 'input' && node.inputType === 'password') return <PasswordInput accessibilityLabel={node.label} value={value} onChangeText={text => context.onChange(field, text)} placeholder={node.placeholder} placeholderTextColor={palette.muted} style={[styles.input, node.style, inherited, context.errors.includes(field) && styles.invalid]} />;
  if (node.type === 'input') return <TextInput accessibilityLabel={node.label} value={value} onChangeText={text => context.onChange(field, text)} placeholder={node.placeholder} placeholderTextColor={palette.muted} multiline={node.multiline} keyboardType={node.inputType === 'email' ? 'email-address' : node.inputType === 'number' ? 'decimal-pad' : 'default'} autoCapitalize={node.inputType === 'email' ? 'none' : 'sentences'} style={[styles.input, node.style, inherited, node.multiline && styles.multiline, context.errors.includes(field) && styles.invalid]} />;
  if (node.type === 'select') return <SelectField node={node} value={value} onChange={text => context.onChange(field, text)} />;
  if (node.type === 'toggle') return <Switch accessibilityLabel={node.label} value={context.values[field] === undefined ? node.checked : value === 'true'} onValueChange={selected => context.onChange(field, String(selected))} trackColor={{ false: '#9AAEB0', true: palette.teal }} />;
  if (node.type === 'upload') return <View style={styles.upload}><Ionicons name="cloud-upload-outline" size={26} color={palette.teal} /><Text style={styles.body}>Sample {node.label?.toLowerCase().includes('video') ? 'video' : 'image'} attachment</Text><Pressable accessibilityRole="button" style={styles.softButton} onPress={() => context.onChange(field, value ? '' : 'Sample attachment selected')}><Text style={styles.link}>{value ? 'Remove sample' : 'Use sample attachment'}</Text></Pressable>{!!value && <Text style={styles.caption}>{value}</Text>}</View>;
  if (node.type === 'media') return <View style={styles.upload}><Ionicons name="play-circle-outline" size={44} color={palette.teal} /><Text style={styles.caption}>Video playback is unavailable in this offline preview.</Text></View>;
  if (node.type === 'accordion') return <View style={node.style}><Pressable accessibilityRole="button" accessibilityState={{ expanded }} style={styles.accordion} onPress={() => setExpanded(!expanded)}><Text style={[styles.body, { flex: 1 }, { fontFamily: fonts.bold }]}>{node.children?.[0] ? flattenText(node.children[0]) : 'More details'}</Text><Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={palette.teal} /></Pressable>{expanded && children?.slice(1)}</View>;
  if (node.type === 'button') return <Pressable accessibilityRole="button" accessibilityLabel={node.label || undefined} accessibilityState={{ selected: !!node.selected || changed, disabled: node.disabled }} disabled={node.disabled} onPress={() => node.action && context.onAction(node.action, node.key, node.label || undefined)} style={({ pressed }) => [styles.button, node.style, changed && styles.selected, pressed && styles.pressed, node.disabled && { opacity: 0.45 }]}>
    {node.background && <Sprite background={node.background} style={node.style} />}{children}{changed && <Ionicons name="checkmark-circle" color={palette.teal} size={18} />}
  </Pressable>;
  if (node.layout === 'rail') return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={[node.style, { flexDirection: 'row', paddingBottom: 4 }]}>{children}</ScrollView>;
  return <View style={[node.style, node.background && { position: 'relative', overflow: 'hidden' }]}>{node.background && <Sprite background={node.background} style={node.style} />}{children}</View>;
}
export const styles = StyleSheet.create({
  body: { fontFamily: fonts.regular, fontSize: 14, color: palette.ink, flexShrink: 1, lineHeight: 22 },
  heading: { fontFamily: fonts.bold, fontSize: 18, color: palette.ink, flex: 1 },
  caption: { fontFamily: fonts.regular, fontSize: 11, color: palette.muted, lineHeight: 17 },
  link: { fontFamily: fonts.bold, color: palette.teal, fontSize: 13 },
  input: { borderWidth: 1, borderColor: palette.border, borderRadius: 12, padding: 12, minHeight: 48, marginVertical: 6, color: palette.ink, backgroundColor: '#F4F8F8', fontFamily: fonts.regular, fontSize: 16 },
  multiline: { minHeight: 110, textAlignVertical: 'top' }, invalid: { borderColor: '#B33636', borderWidth: 2 },
  button: { minHeight: 44, borderRadius: 14, padding: 10, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', justifyContent: 'center', gap: 7, backgroundColor: palette.white },
  selected: { borderWidth: 1, borderColor: palette.teal, backgroundColor: palette.mint }, pressed: { opacity: 0.72 },
  select: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  upload: { padding: 16, marginVertical: 8, borderWidth: 1, borderStyle: 'dashed', borderColor: '#98BEBB', borderRadius: 14, alignItems: 'center', gap: 8 },
  softButton: { padding: 12, backgroundColor: palette.mint, borderRadius: 12 },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#123D4070' },
  sheet: { backgroundColor: palette.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 36, maxHeight: '75%' },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  option: { paddingVertical: 14, borderBottomWidth: 1, borderColor: palette.border, flexDirection: 'row', gap: 12, alignItems: 'center' },
  accordion: { minHeight: 48, flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 10 },
});

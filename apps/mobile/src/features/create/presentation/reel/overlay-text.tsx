import { Platform, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fonts, palette } from '@/design-system/theme';
import type { ReelFont, ReelText } from '../../domain/reel';

/** Size of the round buttons on the corners of a selected item. */
export const CORNER = 28;

const device = (android: string, ios: string): TextStyle => (Platform.OS === 'ios' ? { fontFamily: ios } : { fontFamily: android, fontWeight: 'bold' });
export const FONT_STYLES: Record<ReelFont, TextStyle> = {
  classic: { fontFamily: fonts.bold },
  clean: { fontFamily: fonts.regular },
  elegant: device('serif', 'Georgia-Bold'),
  typewriter: device('monospace', 'Courier-Bold'),
  script: device('cursive', 'SnellRoundhand-Bold'),
};

/** Text look shared by the preview and the text editor. */
export function textStyle(item: Pick<ReelText, 'font' | 'color' | 'align' | 'background'>, size: number): TextStyle {
  return {
    ...FONT_STYLES[item.font], fontSize: size, lineHeight: size * 1.3, color: item.color, textAlign: item.align, includeFontPadding: false,
    ...(item.background ? null : { textShadowColor: '#00000099', textShadowRadius: size * 0.12, textShadowOffset: { width: 0, height: size * 0.03 } }),
  };
}
export const boxColor = (item: Pick<ReelText, 'background' | 'boxOpacity'>) =>
  (item.background ? `${item.background}${Math.round(item.boxOpacity * 255).toString(16).padStart(2, '0')}` : 'transparent');

/**
 * One text or sticker on the preview. Touches are handled by the stage underneath. The exported video draws the
 * same thing in native code (ReelExporter.kt and ReelComposer.swift), so sizes here must match theirs.
 */
export function OverlayText({ item, frame, selected, faded, onBox, onEdit, onRemove, onNudge }: {
  item: ReelText; frame: { width: number; height: number }; selected: boolean; faded: boolean;
  onBox: (width: number, height: number) => void; onEdit: () => void; onRemove: () => void; onNudge: (dx: number, dy: number) => void;
}) {
  const size = item.size * frame.width;
  const padding = size * 0.35;
  return <View pointerEvents="none" style={[s.place, { width: frame.width, height: frame.height, left: (item.cx - 0.5) * frame.width, top: (item.cy - 0.5) * frame.height }]}>
    <View
      onLayout={({ nativeEvent: { layout } }) => onBox(layout.width, layout.height)}
      accessible
      accessibilityRole="button"
      accessibilityLabel={`${item.kind === 'sticker' ? 'Sticker' : 'Text'} ${item.text}`}
      accessibilityActions={[{ name: 'activate', label: 'Edit' }, { name: 'delete', label: 'Delete' }, { name: 'up', label: 'Move up' }, { name: 'down', label: 'Move down' }, { name: 'left', label: 'Move left' }, { name: 'right', label: 'Move right' }]}
      onAccessibilityAction={({ nativeEvent: { actionName } }) => {
        if (actionName === 'activate') onEdit();
        else if (actionName === 'delete') onRemove();
        else onNudge(actionName === 'left' ? -0.05 : actionName === 'right' ? 0.05 : 0, actionName === 'up' ? -0.05 : actionName === 'down' ? 0.05 : 0);
      }}
      style={{ maxWidth: frame.width * 0.86, paddingHorizontal: padding, paddingVertical: padding * 0.5, borderRadius: size * 0.3, backgroundColor: boxColor(item), opacity: faded ? 0.45 : 1, transform: [{ rotate: `${item.angle}deg` }] }}
    >
      <Text allowFontScaling={false} style={textStyle(item, size)}>{item.text}</Text>
      {selected ? <>
        <View style={[StyleSheet.absoluteFill, s.selected]} />
        <View style={[s.corner, { top: -CORNER / 2, left: -CORNER / 2 }]}><Ionicons name="close" size={17} color={palette.ink} /></View>
        <View style={[s.corner, { bottom: -CORNER / 2, right: -CORNER / 2 }]}><Ionicons name="resize" size={15} color={palette.ink} style={{ transform: [{ rotate: '90deg' }] }} /></View>
      </> : null}
    </View>
  </View>;
}

const s = StyleSheet.create({
  place: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  selected: { borderWidth: 1.5, borderColor: 'white', borderRadius: 6 },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderRadius: CORNER / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: 'white' },
});

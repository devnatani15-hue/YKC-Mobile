import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren, type ReactNode } from 'react';
import { Alert, Animated, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { fonts, palette } from '@/design-system/theme';

export const feedColors = {
  ...palette,
  secondary: '#E8A317',
  secondaryDark: '#9A6400',
  danger: '#B33636',
  amber: '#B45309',
  divider: '#E7EFEF',
};

/** Phone-first sizing: one column, wider gutters on tablets and web, capped reading width. */
export function useFeedLayout() {
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const wide = width >= 768;
  const contentWidth = Math.min(width, 680);
  const gutter = compact ? 10 : wide ? 20 : 12;
  return { width, compact, wide, contentWidth, gutter, cardWidth: contentWidth - gutter * 2 };
}

export function Avatar({ uri, name, size = 40 }: { uri?: string | null; name?: string | null; size?: number }) {
  const [failed, setFailed] = useState(false);
  const initials = (name || '?').trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase()).join('') || '?';
  const style = { width: size, height: size, borderRadius: size / 2 };
  if (uri && !failed) return <Image source={{ uri }} style={[style, ui.avatar]} onError={() => setFailed(true)} accessibilityIgnoresInvertColors />;
  return <View style={[style, ui.avatar, ui.avatarFallback]}><Text style={[ui.initials, { fontSize: size * 0.38 }]}>{initials}</Text></View>;
}

/** Bottom sheet: slides up, respects the keyboard and safe area, closes on backdrop tap. */
export function Sheet({ visible, onClose, title, children, scroll = true, footer }: PropsWithChildren<{ visible: boolean; onClose: () => void; title?: string; scroll?: boolean; footer?: ReactNode }>) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { contentWidth } = useFeedLayout();
  return <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
    <KeyboardAvoidingView style={ui.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
      <View accessibilityViewIsModal style={[ui.sheet, { maxHeight: height * 0.88, paddingBottom: Math.max(insets.bottom, 12), width: '100%', maxWidth: contentWidth }]}>
        <View style={ui.grabber} />
        {title ? <View style={ui.sheetHeader}>
          <Text style={ui.sheetTitle} accessibilityRole="header" numberOfLines={1}>{title}</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close"><Ionicons name="close" size={24} color={palette.ink} /></Pressable>
        </View> : null}
        {scroll ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ui.sheetBody}>{children}</ScrollView> : <View style={[ui.sheetBody, { flexShrink: 1 }]}>{children}</View>}
        {footer}
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

export function SheetItem({ icon, label, hint, onPress, danger, disabled }: { icon: keyof typeof Ionicons.glyphMap; label: string; hint?: string; onPress: () => void; danger?: boolean; disabled?: boolean }) {
  return <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={({ pressed }) => [ui.sheetItem, pressed && ui.pressed, disabled && { opacity: 0.45 }]}>
    <Ionicons name={icon} size={22} color={danger ? feedColors.danger : palette.ink} />
    <View style={{ flex: 1 }}>
      <Text style={[ui.sheetItemLabel, danger && { color: feedColors.danger }]}>{label}</Text>
      {hint ? <Text style={ui.caption}>{hint}</Text> : null}
    </View>
  </Pressable>;
}

/** One choice in a bottom-sheet list (a <select> on the web), with a check on the selected one. */
export function OptionRow({ label, hint, selected, onPress, icon }: { label: string; hint?: string; selected: boolean; onPress: () => void; icon?: keyof typeof Ionicons.glyphMap }) {
  return <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: selected }} style={({ pressed }) => [ui.sheetItem, pressed && ui.pressed]}>
    {icon ? <Ionicons name={icon} size={20} color={palette.ink} /> : null}
    <View style={{ flex: 1 }}>
      <Text style={ui.sheetItemLabel}>{label}</Text>
      {hint ? <Text style={ui.caption}>{hint}</Text> : null}
    </View>
    {selected ? <Ionicons name="checkmark" size={20} color={palette.teal} /> : null}
  </Pressable>;
}

/** Yes/no question that also works on web, where React Native's Alert does nothing. */
export function confirmAction(title: string, message: string, confirmLabel = 'Delete'): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(typeof window !== 'undefined' && window.confirm(`${title}\n\n${message}`));
  return new Promise(resolve => Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
    { text: confirmLabel, style: 'destructive', onPress: () => resolve(true) },
  ], { cancelable: true, onDismiss: () => resolve(false) }));
}

// ---- Toast (the web uses react-hot-toast) ----
type Toast = { id: number; message: string; tone: 'success' | 'error' };
const ToastContext = createContext<{ show: (message: string, tone?: Toast['tone']) => void }>({ show: () => {} });
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: PropsWithChildren) {
  const [toast, setToast] = useState<Toast | null>(null);
  const [opacity] = useState(() => new Animated.Value(0));
  const insets = useSafeAreaInsets();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const show = useCallback((message: string, tone: Toast['tone'] = 'success') => {
    clearTimeout(timer.current);
    setToast({ id: Date.now(), message, tone });
    Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: Platform.OS !== 'web' }).start();
    timer.current = setTimeout(() => Animated.timing(opacity, { toValue: 0, duration: 200, useNativeDriver: Platform.OS !== 'web' }).start(() => setToast(null)), 3200);
  }, [opacity]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const value = useMemo(() => ({ show }), [show]);
  return <ToastContext.Provider value={value}>
    {children}
    {toast && <Animated.View pointerEvents="none" accessibilityLiveRegion="polite" style={[ui.toast, { opacity, bottom: insets.bottom + 16 }, toast.tone === 'error' && { backgroundColor: feedColors.danger }]}>
      <Ionicons name={toast.tone === 'error' ? 'alert-circle' : 'checkmark-circle'} size={18} color="white" />
      <Text style={ui.toastText}>{toast.message}</Text>
    </Animated.View>}
  </ToastContext.Provider>;
}

export const errorMessage = (error: unknown, fallback = 'Something went wrong. Please try again.') =>
  error instanceof Error && error.message ? error.message : fallback;

export const ui = StyleSheet.create({
  avatar: { backgroundColor: palette.mint },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  initials: { fontFamily: fonts.bold, color: palette.teal },
  backdrop: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: '#123D4080' },
  sheet: { backgroundColor: 'white', borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden' },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: palette.border, marginTop: 8 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 6 },
  sheetTitle: { flex: 1, fontFamily: fonts.bold, fontSize: 17, color: palette.ink },
  sheetBody: { paddingHorizontal: 18, paddingVertical: 8, gap: 2 },
  sheetItem: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, paddingVertical: 10, borderRadius: 12, paddingHorizontal: 4 },
  sheetItemLabel: { fontFamily: fonts.bold, fontSize: 15, color: palette.ink },
  pressed: { opacity: 0.6 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: palette.ink },
  bold: { fontFamily: fonts.bold, color: palette.ink },
  caption: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17, color: palette.muted },
  link: { fontFamily: fonts.bold, color: palette.teal },
  card: { backgroundColor: 'white', borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: palette.border, shadowColor: '#123D40', shadowOpacity: 0.06, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  primaryButton: { minHeight: 44, borderRadius: 12, backgroundColor: palette.teal, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  primaryButtonText: { fontFamily: fonts.bold, color: 'white', fontSize: 15 },
  secondaryButton: { minHeight: 44, borderRadius: 12, backgroundColor: palette.background, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  secondaryButtonText: { fontFamily: fonts.bold, color: palette.ink, fontSize: 15 },
  input: { borderWidth: 1, borderColor: palette.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, minHeight: 44, fontFamily: fonts.regular, fontSize: 15, color: palette.ink, backgroundColor: '#F8FBFB' },
  toast: { position: 'absolute', left: 16, right: 16, alignSelf: 'center', maxWidth: 520, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: palette.ink, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12 },
  toastText: { flex: 1, fontFamily: fonts.regular, fontSize: 14, color: 'white' },
});

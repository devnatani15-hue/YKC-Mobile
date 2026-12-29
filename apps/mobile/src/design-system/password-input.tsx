import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { palette } from './theme';

/** Password text input with an eye button that shows or hides what is typed. */
export function PasswordInput({ style, ...props }: Omit<TextInputProps, 'secureTextEntry' | 'multiline'>) {
  const [visible, setVisible] = useState(false);
  // Vertical margins go on the wrapper so the eye stays centred on the field.
  const { marginVertical, marginTop, marginBottom } = StyleSheet.flatten(style) ?? {};
  return <View style={[s.wrap, { marginTop: marginTop ?? marginVertical, marginBottom: marginBottom ?? marginVertical }]}>
    <TextInput autoCapitalize="none" autoCorrect={false} {...props} secureTextEntry={!visible} style={[style, s.input]} />
    <Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Hide password' : 'Show password'} onPress={() => setVisible(current => !current)} style={s.toggle}>
      <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={20} color={palette.muted} />
    </Pressable>
  </View>;
}

const s = StyleSheet.create({
  wrap: { justifyContent: 'center' },
  input: { paddingRight: 48, marginVertical: 0, marginTop: 0, marginBottom: 0 },
  toggle: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 48, alignItems: 'center', justifyContent: 'center' },
});

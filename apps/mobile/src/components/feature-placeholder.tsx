import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { tokens } from '@ykc/design-tokens';
export function FeaturePlaceholder({ title, description, items }: { title: string; description: string; items: string[] }) {
  return <ScrollView contentContainerStyle={styles.container}>
    <Text style={styles.eyebrow}>YKC · A little kindness goes a long way</Text>
    <Text accessibilityRole="header" style={styles.title}>{title}</Text>
    <Text style={styles.description}>{description}</Text>
    {items.map(item => <View key={item} style={styles.card}><Text style={styles.item}>{item}</Text></View>)}
    <Text style={styles.note}>Project foundation · Features are coming soon.</Text>
  </ScrollView>;
}
const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: tokens.colors.background, padding: tokens.spacing.lg, gap: 16 },
  eyebrow: { color: tokens.colors.primary, fontSize: 13 },
  title: { color: tokens.colors.text, fontSize: 32, fontWeight: '700' },
  description: { color: tokens.colors.muted, fontSize: 17, lineHeight: 26 },
  card: { padding: 20, borderWidth: 1, borderColor: tokens.colors.border, borderRadius: 16, backgroundColor: tokens.colors.surface },
  item: { color: tokens.colors.text, fontSize: 17 },
  note: { color: tokens.colors.muted, fontSize: 13, marginTop: 16 },
});

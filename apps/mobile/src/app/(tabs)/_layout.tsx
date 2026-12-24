import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, palette } from '@/design-system/theme';

/**
 * Bottom tab bar sized from the screen instead of React Navigation's fixed 49px,
 * so icons, labels and the raised Create button always fit above the phone's
 * home indicator / gesture bar on every width.
 */
function useTabBarMetrics() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const compact = width < 360;
  const wide = width >= 768;
  const icon = compact ? 20 : 22;
  const create = wide ? 32 : compact ? 36 : 40;
  const bottomPad = Math.max(insets.bottom, compact ? 6 : 8);
  // Wide screens put labels beside icons, so the bar can be shorter.
  const content = wide ? 48 : 56;
  return { compact, wide, icon, create, height: content + bottomPad + 6, bottomPad };
}

export default function TabLayout() {
  const m = useTabBarMetrics();
  const iconColor = (color: unknown) => typeof color === 'string' ? color : palette.teal;
  return <Tabs screenOptions={{
    headerShown: false,
    tabBarActiveTintColor: palette.teal,
    tabBarInactiveTintColor: '#637678',
    tabBarAllowFontScaling: false,
    tabBarLabelStyle: { fontFamily: fonts.regular, fontSize: m.compact ? 9 : 10, lineHeight: m.compact ? 12 : 14, marginTop: m.wide ? 0 : 2 },
    tabBarStyle: { borderTopColor: '#DDE7E7', backgroundColor: 'white', height: m.height, paddingTop: 6, paddingBottom: m.bottomPad, overflow: 'visible' },
    tabBarItemStyle: { paddingVertical: 0, minWidth: 0 },
  }}>
    <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: ({ color }) => <Ionicons name="home-outline" size={m.icon} color={iconColor(color)}/> }}/>
    <Tabs.Screen name="feed" options={{ title: 'Feed', tabBarIcon: ({ color }) => <Ionicons name="newspaper-outline" size={m.icon} color={iconColor(color)}/> }}/>
    <Tabs.Screen name="create" options={{ title: 'Create', tabBarIcon: () => <View style={[s.create, { width: m.create, height: m.create, borderRadius: m.create * 0.33, marginTop: m.wide ? 0 : -(m.create - m.icon) / 2 - 4, marginRight: m.wide ? 6 : 0 }]}><Ionicons name="add" size={m.wide ? 20 : m.compact ? 22 : 24} color={palette.ink}/></View> }}/>
    <Tabs.Screen name="explore" options={{ title: 'Discover', tabBarIcon: ({ color }) => <Ionicons name="search-outline" size={m.icon} color={iconColor(color)}/> }}/>
    <Tabs.Screen name="impact" options={{ title: 'My Impact', tabBarIcon: ({ color }) => <Ionicons name="heart-outline" size={m.icon} color={iconColor(color)}/> }}/>
    <Tabs.Screen name="community" options={{ href: null }}/>
  </Tabs>;
}

const s = StyleSheet.create({ create: { backgroundColor: palette.gold, alignItems: 'center', justifyContent: 'center' } });

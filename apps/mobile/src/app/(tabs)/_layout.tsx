import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { fonts, palette } from '@/design-system/theme';
export default function TabLayout() {
  return <Tabs screenOptions={{ headerShown:false,tabBarActiveTintColor:palette.teal,tabBarInactiveTintColor:'#637678',tabBarLabelStyle:{fontFamily:fonts.regular,fontSize:10},tabBarStyle:{borderTopColor:'#DDE7E7',backgroundColor:'white'},tabBarItemStyle:{paddingTop:4} }}>
    <Tabs.Screen name="index" options={{title:'Home',tabBarIcon:({color})=><Ionicons name="home-outline" size={22} color={typeof color === 'string' ? color : palette.teal}/>}}/>
    <Tabs.Screen name="feed" options={{title:'Feed',tabBarIcon:({color})=><Ionicons name="newspaper-outline" size={22} color={typeof color === 'string' ? color : palette.teal}/>}}/>
    <Tabs.Screen name="create" options={{title:'Create',tabBarIcon:()=> <View style={s.create}><Ionicons name="add" size={26} color={palette.ink}/></View>}}/>
    <Tabs.Screen name="explore" options={{title:'Discover',tabBarIcon:({color})=><Ionicons name="search-outline" size={22} color={typeof color === 'string' ? color : palette.teal}/>}}/>
    <Tabs.Screen name="impact" options={{title:'My Impact',tabBarIcon:({color})=><Ionicons name="heart-outline" size={22} color={typeof color === 'string' ? color : palette.teal}/>}}/>
    <Tabs.Screen name="community" options={{href:null}}/>
  </Tabs>;
}
const s=StyleSheet.create({create:{backgroundColor:palette.gold,borderRadius:14,width:42,height:42,alignItems:'center',justifyContent:'center',marginTop:-12}});

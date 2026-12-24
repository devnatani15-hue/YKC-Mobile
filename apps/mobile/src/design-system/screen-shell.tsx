import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { PropsWithChildren } from 'react';
import { openScreen } from './navigation';
import { fonts, palette } from './theme';
import { handoffSvg } from './generated/assets';
import { accessibleSvg } from './native-content';

const brandSource = Object.values(handoffSvg).find(svg => svg.includes('kc80'));
const brand = brandSource && accessibleSvg(brandSource).xml;
export function ScreenShell({ children, entry = false, back = false }: PropsWithChildren<{ entry?: boolean; back?: boolean }>) {
  const router = useRouter();
  return <SafeAreaView edges={['top', 'left', 'right']} style={s.safe}>
    <View style={s.frame}>
      <View style={s.header}>
        {entry ? <View style={s.entryBrand}><Image source={require('../../assets/handoff/brand.png')} style={s.brandImage} /><View><Text style={s.brandName}>Your Kindness Corner</Text><Text style={s.caption}>Community Trust Network</Text></View></View> : <>
          <Pressable accessibilityRole="button" accessibilityLabel={back ? 'Back' : 'My Corner'} style={s.headerButton} onPress={() => back && router.canGoBack() ? router.back() : openScreen('3')}><Ionicons name={back ? 'chevron-back' : 'menu-outline'} size={22} color={palette.teal} /><Text style={s.tiny}>{back ? 'Back' : 'My Corner'}</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Home" onPress={() => openScreen('4')} style={s.brandMark}>{brand ? <SvgXml xml={brand} width={44} height={44} /> : <Image source={require('../../assets/handoff/brand.png')} style={s.brandImage} />}</Pressable>
          <View style={s.headerActions}><Pressable accessibilityRole="button" accessibilityLabel="Messages" style={s.icon} onPress={() => openScreen('8')}><Ionicons name="chatbubble-ellipses-outline" size={21} color={palette.ink} /></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Notifications" style={s.icon} onPress={() => openScreen('9')}><Ionicons name="notifications-outline" size={21} color={palette.ink} /><View style={s.dot} /></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Profile" onPress={() => router.push('/account')} style={s.avatar}><Text style={s.avatarText}>MC</Text></Pressable></View>
        </>}
      </View>
      {children}
    </View>
  </SafeAreaView>;
}
export function CatalogueButton() {
  const router = useRouter();
  return <Pressable accessibilityRole="button" accessibilityLabel="Browse all 170 handoff screens" style={s.catalogue} onPress={() => router.push('/screens')}><Ionicons name="grid-outline" size={19} color={palette.teal} /><Text style={s.catalogueLabel}>Browse all screens</Text><Text style={s.caption}>170</Text><Ionicons name="chevron-forward" size={18} color={palette.teal} /></Pressable>;
}
const s=StyleSheet.create({
  safe:{ flex:1,backgroundColor:palette.background },frame:{ flex:1,width:'100%',maxWidth:480,alignSelf:'center',backgroundColor:palette.background },
  header:{ minHeight:64,paddingHorizontal:10,paddingVertical:7,backgroundColor:'white',flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderBottomWidth:1,borderBottomColor:'#E6EEEE',gap:5 },
  headerButton:{ minWidth:46,minHeight:44,alignItems:'center',justifyContent:'center' },tiny:{fontFamily:fonts.regular,fontSize:10,color:palette.teal},
  brandMark:{position:'absolute',left:'44%',width:44,height:44},brandImage:{width:42,height:42,resizeMode:'contain'},
  headerActions:{flexDirection:'row',gap:3,alignItems:'center'},icon:{width:36,height:44,alignItems:'center',justifyContent:'center'},dot:{width:6,height:6,borderRadius:3,backgroundColor:palette.gold,position:'absolute',top:8,right:7},
  avatar:{width:34,height:34,borderRadius:17,backgroundColor:palette.mint,alignItems:'center',justifyContent:'center',marginLeft:3},avatarText:{fontFamily:fonts.bold,fontSize:11,color:palette.teal},
  entryBrand:{flexDirection:'row',alignItems:'center',gap:10,padding:5},brandName:{fontFamily:fonts.bold,fontSize:14,color:palette.ink},caption:{fontFamily:fonts.regular,fontSize:11,color:palette.muted},
  catalogue:{flexDirection:'row',gap:10,alignItems:'center',backgroundColor:'white',padding:16,borderRadius:16,marginBottom:16,borderWidth:1,borderColor:palette.border},catalogueLabel:{flex:1,fontFamily:fonts.bold,color:palette.teal,fontSize:13},
});

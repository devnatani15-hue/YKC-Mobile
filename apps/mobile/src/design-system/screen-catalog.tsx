import { useMemo, useState } from 'react';
import { Pressable, SectionList, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { screenRepository } from './screen-repository';
import { ScreenShell } from './screen-shell';
import { openScreen } from './navigation';
import { fonts, palette } from './theme';
export function ScreenCatalog() {
  const [query,setQuery]=useState('');
  const sections=useMemo(()=>{
    const groups=new Map<string,typeof screenRepository.catalog>();
    for(const screen of screenRepository.catalog) {
      if(!`${screen.title} ${screen.section} ${screen.catalogId}`.toLowerCase().includes(query.toLowerCase()))continue;
      const items=groups.get(screen.section)||[];items.push(screen);groups.set(screen.section,items);
    }
    return Array.from(groups,([title,data])=>({title,data}));
  },[query]);
  return <ScreenShell back><View style={s.intro}><Text accessibilityRole="header" style={s.title}>Explore the app</Text><Text style={s.caption}>170 screens from the V81 handoff</Text><View style={s.search}><Ionicons name="search-outline" color={palette.teal} size={20}/><TextInput accessibilityLabel="Find a screen" placeholder="Find a screen or feature" placeholderTextColor={palette.muted} value={query} onChangeText={setQuery} style={s.input}/>{!!query&&<Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={()=>setQuery('')}><Ionicons name="close-circle" size={20} color={palette.muted}/></Pressable>}</View></View>
    <SectionList sections={sections} keyExtractor={item=>item.id} keyboardShouldPersistTaps="handled" stickySectionHeadersEnabled renderSectionHeader={({section})=><Text style={s.section}>{section.title}</Text>} renderItem={({item})=><Pressable accessibilityRole="button" style={s.row} onPress={()=>openScreen(item.id)}><Text style={s.number}>{String(item.catalogId).padStart(3,'0')}</Text><Text style={s.label}>{item.title}</Text><Ionicons name="chevron-forward" size={17} color={palette.teal}/></Pressable>} ListEmptyComponent={<Text style={s.empty}>No screens found. Try a different name.</Text>} contentContainerStyle={{paddingHorizontal:16,paddingBottom:30}} />
  </ScreenShell>;
}
const s=StyleSheet.create({intro:{padding:18,paddingBottom:8},title:{fontFamily:fonts.bold,fontSize:25,color:palette.ink},caption:{fontFamily:fonts.regular,fontSize:12,color:palette.muted},search:{flexDirection:'row',alignItems:'center',gap:8,backgroundColor:'white',borderWidth:1,borderColor:palette.border,borderRadius:14,paddingHorizontal:12,marginTop:16},input:{flex:1,paddingVertical:13,fontFamily:fonts.regular,fontSize:14,color:palette.ink},section:{fontFamily:fonts.bold,fontSize:12,color:palette.teal,backgroundColor:palette.background,paddingVertical:14},row:{backgroundColor:'white',minHeight:54,flexDirection:'row',alignItems:'center',gap:10,padding:13,borderRadius:12,marginBottom:5},number:{fontFamily:fonts.regular,fontSize:11,color:palette.muted,width:30},label:{fontFamily:fonts.regular,fontSize:14,color:palette.ink,flex:1},empty:{fontFamily:fonts.regular,color:palette.muted,padding:20}});

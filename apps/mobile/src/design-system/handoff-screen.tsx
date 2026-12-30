import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { screenRepository } from './screen-repository';
import { NativeContent } from './native-content';
import type { NativeNode, ScreenAction } from './native-screen';
import { CatalogueButton, ScreenShell } from './screen-shell';
import { openScreen } from './navigation';
import { fonts, palette } from './theme';
import { MemberCard } from '@/features/identity/presentation/member-card';
import { useMemberName } from '@/features/identity/presentation/use-member-name';
import { usePreviewStore } from '@/features/preview/presentation/preview-store';
import { cartTotal, validateRequired } from '@/features/preview/domain/preview-state';
function fields(nodes: NativeNode[]): NativeNode[] { return nodes.flatMap(node => [node, ...fields(node.children || [])]).filter(node => ['input', 'select'].includes(node.type)); }
/** Home's design greets a sample member; greet the signed-in one instead. */
function withGreeting(node: NativeNode, firstName: string): NativeNode {
  if (node.text === 'Welcome back, Maya.') return { ...node, text: firstName ? `Welcome back, ${firstName}.` : 'Welcome back.' };
  return node.children ? { ...node, children: node.children.map(child => withGreeting(child, firstName)) } : node;
}
export function HandoffScreen(props: { id: string; nested?: boolean }) {
  return <HandoffScreenContent key={props.id} {...props} />;
}
function HandoffScreenContent({ id, nested = false }: { id: string; nested?: boolean }) {
  const router = useRouter();
  const [variant, setVariant] = useState(id);
  const [feedback, setFeedback] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const state = usePreviewStore();
  const { firstName } = useMemberName();
  const current = screenRepository.find(variant);
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [variant]);
  if (!current) return <ScreenShell back><View style={s.empty}><Ionicons name="search-outline" size={36} color={palette.teal} /><Text style={s.title}>Screen not found</Text><CatalogueButton /></View></ScreenShell>;
  const screen = current;
  const base = String(screen.catalogId);
  const values = state.fields[base] || {};
  const controls = fields(screen.content);
  const resolved = Object.fromEntries(controls.map(field => [field.field || field.key, values[field.field || field.key] ?? field.value ?? '']));
  const setField = (key: string, value: string) => { state.setField(base, key, value); setErrors(previous => previous.filter(item => item !== key)); };
  const bodyText = () => controls.filter(field => field.multiline).map(field => resolved[field.field || field.key]).find(value => value?.trim()) || Object.values(values).find(value => value?.trim()) || '';
  function onAction(action: ScreenAction, key: string, label?: string) {
    if (action.kind === 'navigate') { openScreen(action.target, label); return; }
    if (action.kind === 'variant') { setVariant(action.target); setFeedback(''); return; }
    if (action.kind === 'back') { if (router.canGoBack()) router.back(); else openScreen('4'); return; }
    if (action.kind === 'toggle') { state.toggle(`${variant}:${key}`); setFeedback(`${action.label.replace(/[✓✔]/g, '').trim()}: updated in this preview.`); return; }
    if (action.kind === 'cart') { state.addToCart(); if(/buy now/i.test(action.label))openScreen('124'); else setFeedback('Pantry tote added to your sample bag.'); return; }
    if (action.kind === 'export') { setFeedback(`${action.label}: sample export prepared. A real download requires the backend export service.`); return; }
    if (action.kind === 'feedback' && ['+','−'].includes(action.label)) { if(action.label==='+')state.addToCart();else state.setQuantity(state.cartQuantity-1);setFeedback(`Sample quantity updated.`);return; }
    if (action.kind === 'feedback') { setFeedback(`${action.label}: selected for this local preview.`); return; }
    const missing = validateRequired(resolved, controls.filter(field => field.required).map(field => field.field || field.key));
    if (missing.length) { setErrors(missing); setFeedback('Complete the highlighted fields to continue.'); scroll.current?.scrollTo({y:0,animated:true}); return; }
    if (['96', '97', '98', '99', '143'].includes(base) && /^(post|publish|share to)/i.test(action.label)) {
      if (!bodyText().trim()) { setFeedback('Add a few words before posting.'); return; }
      state.addPost({ id: `preview-${state.posts.length + 1}`, body: bodyText().trim(), author: base === '143' ? 'Maple Street Pantry' : 'Maya Chen', kind: base === '97' ? 'Quote' : base === '98' ? 'Check-in' : base === '99' ? 'Poll' : 'Post' });
      openScreen('109'); return;
    }
    if (['126','127','128','129'].includes(base) && /send/i.test(action.label)) {
      if (!bodyText().trim()) { setFeedback('Write a message first.'); return; }
      state.addMessage(base, { id:String((state.messages[base]?.length || 0) + 1), body:bodyText().trim() });
      controls.forEach(field => { if(field.multiline || /msg|message/i.test(field.field || '')) setField(field.field || field.key, ''); });
      setFeedback('Message added to this sample conversation.'); return;
    }
    if (base === '124' && /order|pay|complete|confirm/i.test(action.label)) { state.checkout(); setFeedback('Sample order complete. No payment was taken.'); return; }
    const next: Record<string,string> = { '105':'106','106':'107','107':'108','108':'4','101':'4','102':'103','103':'104','104':'101' };
    if(next[base]) { openScreen(next[base]); return; }
    if(base==='54') {setFeedback('Profile changes saved for this preview.');return;}
    state.toggle(`${variant}:${key}`);
    setFeedback(`${action.label}: complete in this demo. No live account, verification or payment was changed.`);
  }
  const posts = ['109','131','144'].includes(base) ? state.posts.filter(post => base !== '144' || state.toggles[`saved:${post.id}`]) : [];
  return <ScreenShell entry={screen.entry} back={nested}>
    <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={[s.content, screen.entry && s.entry]}>
        {base === '3' && <CatalogueButton />}
        {!!feedback && <View accessibilityLiveRegion="polite" style={s.notice}><Ionicons name={errors.length ? 'alert-circle-outline':'checkmark-circle-outline'} size={20} color={palette.teal} /><Text style={s.noticeText}>{feedback}</Text><Pressable accessibilityRole="button" accessibilityLabel="Dismiss notice" onPress={() => setFeedback('')}><Ionicons name="close" size={18} color={palette.ink} /></Pressable></View>}
        {['16','124'].includes(base) && state.cartQuantity > 0 && <View style={s.demoCard}><Text style={s.title}>Your sample bag</Text><Text style={s.body}>Pantry tote · $15.00</Text><View style={s.quantity}><Pressable accessibilityRole="button" accessibilityLabel="Decrease quantity" style={s.quantityButton} onPress={() => state.setQuantity(state.cartQuantity - 1)}><Ionicons name="remove" size={20} color={palette.teal} /></Pressable><Text style={s.body}>{state.cartQuantity}</Text><Pressable accessibilityRole="button" accessibilityLabel="Increase quantity" style={s.quantityButton} onPress={() => state.addToCart()}><Ionicons name="add" size={20} color={palette.teal} /></Pressable><Text style={s.total}>${(cartTotal(state.cartQuantity)/100).toFixed(2)}</Text></View>{base === '16' && <Pressable accessibilityRole="button" style={s.primary} onPress={() => openScreen('124')}><Text style={s.primaryText}>Sample checkout</Text></Pressable>}</View>}
        {base === '52' && state.ordered && <View style={s.demoCard}><Text style={s.title}>Your sample order</Text><Text style={s.body}>Pantry tote · Order received</Text><Text style={s.caption}>No payment was taken.</Text></View>}
        {posts.map(post => <View key={post.id} style={s.demoCard}><Text style={s.title}>{post.author}</Text><Text style={s.caption}>Just now · {post.kind} · Local preview</Text><Text style={[s.body,{marginVertical:12}]}>{post.body}</Text><View style={s.quantity}><Pressable accessibilityRole="button" style={s.quantityButton} onPress={() => state.toggle(`liked:${post.id}`)}><Ionicons name={state.toggles[`liked:${post.id}`]?'heart':'heart-outline'} color={palette.teal} size={20}/></Pressable><Pressable accessibilityRole="button" style={s.quantityButton} onPress={() => state.toggle(`saved:${post.id}`)}><Ionicons name={state.toggles[`saved:${post.id}`]?'bookmark':'bookmark-outline'} color={palette.teal} size={20}/></Pressable></View></View>)}
        {screen.content.map(node => base === '3' && node.key === '1' ? <MemberCard key="member" /> : <NativeContent key={`${variant}:${node.key}`} node={base === '4' ? withGreeting(node, firstName) : node} context={{ values, onChange:setField, onAction, toggles:state.toggles, screenId:variant, errors, inherited:{fontFamily:fonts.regular,fontSize:14,color:palette.ink,lineHeight:22} }} />)}
        {state.messages[base]?.map(message => <View key={message.id} style={s.message}><Text style={s.body}>{message.body}</Text><Text style={s.caption}>You · Just now · Sample</Text></View>)}
        {screen.entry && <View style={{marginTop:18}}><Text style={[s.caption,{textAlign:'center'}]}>Interactive preview · Sample details only.{ '\n' }No emails, payments or account changes.</Text><Pressable accessibilityRole="button" onPress={() => router.push('/screens')} style={{padding:14}}><Text style={[s.caption,{textAlign:'center',color:palette.teal}]}>Browse all screens</Text></Pressable></View>}
      </ScrollView>
    </KeyboardAvoidingView>
  </ScreenShell>;
}
const s=StyleSheet.create({
  content:{padding:15,paddingBottom:32,flexGrow:1},entry:{paddingHorizontal:22,backgroundColor:'#F6FBFA'},empty:{padding:24,gap:16},
  title:{fontFamily:fonts.bold,fontSize:17,color:palette.ink},body:{fontFamily:fonts.regular,fontSize:14,color:palette.ink,lineHeight:23},caption:{fontFamily:fonts.regular,fontSize:11,color:palette.muted,lineHeight:18},
  notice:{flexDirection:'row',alignItems:'center',gap:10,padding:13,backgroundColor:palette.mint,borderRadius:13,marginBottom:12},noticeText:{fontFamily:fonts.regular,color:palette.ink,fontSize:12,lineHeight:19,flex:1},
  demoCard:{backgroundColor:'white',borderRadius:20,padding:16,marginBottom:14,borderWidth:1,borderColor:palette.border},quantity:{flexDirection:'row',alignItems:'center',gap:12,marginTop:12},quantityButton:{padding:10,minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center',backgroundColor:palette.mint,borderRadius:12},total:{marginLeft:'auto',fontFamily:fonts.bold,fontSize:18,color:palette.teal},
  primary:{backgroundColor:palette.teal,padding:14,borderRadius:14,alignItems:'center',marginTop:16},primaryText:{fontFamily:fonts.bold,color:'white',fontSize:14},message:{alignSelf:'flex-end',maxWidth:'88%',backgroundColor:'#CCEEEA',padding:14,borderRadius:18,marginVertical:7},
});

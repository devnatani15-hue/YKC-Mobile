/** Build-time importer: produces native view models, never ships HTML or source JavaScript. */
import { JSDOM, VirtualConsole } from 'jsdom';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { imageSize } from 'image-size';
const source = process.argv[2];
if (!source) throw new Error('Usage: node scripts/import-v81.mjs /path/to/YKC-Mobile-V81-Visual-Review.html');
const html = fs.readFileSync(source, 'utf8');
const docs = JSON.parse(html.match(/const docs=(\[.*?\]),frames38/s)[1]);
const catalog = JSON.parse(html.match(/const catalog41=(\[.*?\]\]),el41/s)[1]);
const root = path.resolve('apps/mobile');
const assetDir = path.join(root, 'assets/handoff');
fs.mkdirSync(assetDir, { recursive: true });
const assets = {}, errors = [], dimensions = {};
const hash = s => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);
function asset(uri) {
  if (!uri?.startsWith('data:')) return undefined;
  const id = hash(uri);
  if (assets[id]) return id;
  const match = uri.match(/^data:([^;,]+)(;base64)?,([\s\S]*)$/);
  if (!match) return undefined;
  const [, mime, encoding, data] = match;
  const ext = ({ 'image/png':'png', 'image/jpeg':'jpg', 'image/webp':'webp', 'image/svg+xml':'svg', 'font/ttf':'ttf' })[mime];
  if (!ext) return undefined;
  const bytes = encoding ? Buffer.from(data, 'base64') : Buffer.from(decodeURIComponent(data));
  fs.writeFileSync(path.join(assetDir, `${id}.${ext}`), bytes);
  assets[id] = { file: `${id}.${ext}`, mime };
  if(['png','jpg','webp'].includes(ext)){const {width,height}=imageSize(bytes);dimensions[id]={width,height};}
  return id;
}
function createDOM(h, parent) {
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(e.message));
  return new JSDOM(h, { url:'https://ykc.local', runScripts:'dangerously', virtualConsole:vc, beforeParse(w) {
    if (parent) Object.defineProperty(w, 'parent', { value: parent });
    Object.defineProperty(w.HTMLElement.prototype, 'innerText', { get() { return this.textContent; }, set(v) { this.textContent = v; }, configurable:true });
    w.scrollTo = () => {}; w.HTMLElement.prototype.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {};
    w.matchMedia = () => ({ matches:false, addEventListener(){}, removeEventListener(){} });
    w.structuredClone = structuredClone; w.URL.createObjectURL = () => ''; w.HTMLMediaElement.prototype.pause = () => {};
    w.HTMLDialogElement.prototype.close=function(){this.open=false;};w.print = () => {}; w.confirm = () => false; w.alert = () => {}; w.prompt = () => null;
    Object.defineProperty(w.HTMLIFrameElement.prototype, 'srcdoc', { set(v) {
      const child = createDOM(v, w);
      Object.defineProperty(this, 'contentWindow', { value:child.window, configurable:true });
      Object.defineProperty(this, 'contentDocument', { value:child.window.document, configurable:true });
      this.dispatchEvent(new w.Event('load'));
    }, get() { return ''; }, configurable:true });
  }});
}
const existing = createDOM(docs[0]), fresh = createDOM(docs[1]);
// Entry screens are outside the embedded app. Retain only their original entry functions.
const entryHTML = html.replace(/<script>const docs=[\s\S]*?<\/script>/, '<script></script>').replace(/<script>\s*const catalog41=[\s\S]*?<\/script>/, '');
const entry = createDOM(entryHTML);
const entryFunctions = html.slice(html.indexOf('const nav39='), html.indexOf('</script>', html.indexOf('const nav39=')));
entry.window.eval('const frames38=[]; function choose(){};'+entryFunctions);
const mapping = {}, records = [], variants = {}, supplemental = new Map();
let importingLinkedDetails=false;
const features = {
  'Join & profile':'identity', 'Feed & Discover':'feed', 'Resources & Stories':'stories', 'Pages & Groups':'community',
  'Events & volunteering':'volunteering', 'Passport & impact':'impact', Shops:'shops', 'Messages & network':'communication',
  'Settings & support':'settings', 'V42 • Additional screens':'create', 'Nonprofit • Volunteer Management':'organizations', 'Business • Team Management':'organizations',
};
const aliases = new Map(catalog.map(c => [c[3], String(c[1])]));
for (const c of catalog) if (!aliases.has(c[2])) aliases.set(c[2], String(c[1]));
for (const [a,b] of Object.entries({Home:4,Feed:109,'Create options':1,Menu:3,Create:1,Back:-1,'Activity Feed':109,'My Corner':3,'New member':131})) aliases.set(a,String(b));
function state(w) { return [w.eval('page'), w.eval('tab')].join('|'); }
function prepare(c) {
  if (c[3].startsWith('Entry · ')) { entry.window.go39(c[3].split(' · ')[1]); return { w:entry.window, el:entry.window.document.querySelector('#panel'), entry:true }; }
  const w = c[1]===131 ? fresh.window : existing.window;
  // Reset common screen-local values without modifying the source or remote systems.
  w.eval('page="Home";tab="";step20=0;draft20={b:false};choice67=0;');
  const stream=w.document.querySelector('#stream').contentWindow;stream.changeFeed?.(0);stream.changeFormat?.(0);stream.foldPost?.();
  w.review41(c[1], c[1]===131?'Feed':c[3]);
  const m = w.document.querySelector('main');
  const el = m.hidden ? w.document.querySelector('#stream').contentDocument.querySelector('#composer').parentElement : m;
  return { w, el };
}
for (const c of catalog) {
  const {w,entry:ent} = prepare(c);
  if (!ent) mapping[state(w)] = String(c[1]);
}
const numeric = s => { if (/^-?\d+(\.\d+)?(px)?$/.test(s)) return parseFloat(s); };
const white = s => !s || s === 'rgba(0, 0, 0, 0)' || s === 'transparent';
function nativeStyle(el, cs) {
  const out = {};
  const prop = (css,key) => { const v=numeric(cs.getPropertyValue(css)); if(v!==undefined)out[key]=v; };
  for(const [css,key] of Object.entries({'padding-top':'paddingTop','padding-right':'paddingRight','padding-bottom':'paddingBottom','padding-left':'paddingLeft','margin-top':'marginTop','margin-right':'marginRight','margin-bottom':'marginBottom','margin-left':'marginLeft','border-top-left-radius':'borderTopLeftRadius','border-top-right-radius':'borderTopRightRadius','border-bottom-left-radius':'borderBottomLeftRadius','border-bottom-right-radius':'borderBottomRightRadius','border-top-width':'borderTopWidth','border-right-width':'borderRightWidth','border-bottom-width':'borderBottomWidth','border-left-width':'borderLeftWidth','min-height':'minHeight','max-height':'maxHeight','gap':'gap','row-gap':'rowGap','column-gap':'columnGap'})) prop(css,key);
  for(const side of ['Top','Right','Bottom','Left']) {
    const color = cs.getPropertyValue(`border-${side.toLowerCase()}-color`);
    if(color&&!color.includes('var(')&&!color.includes('currentcolor'))out[`border${side}Color`]=color;
  }
  if(!white(cs.backgroundColor))out.backgroundColor=cs.backgroundColor;
  if(cs.display==='flex'||cs.display==='inline-flex') {
    out.flexDirection=cs.flexDirection||'row';
    if(out.flexDirection==='row')out.flexWrap=cs.flexWrap||'nowrap';
    if(['center','flex-start','flex-end','stretch','baseline'].includes(cs.alignItems))out.alignItems=cs.alignItems;
    if(['center','space-between','space-around','space-evenly','flex-start','flex-end'].includes(cs.justifyContent))out.justifyContent=cs.justifyContent;
  }
  if(cs.display==='grid') {out.flexDirection='row';out.flexWrap='wrap';out.gap ||= 9;}
  const grid=el.parentElement&&el.ownerDocument.defaultView.getComputedStyle(el.parentElement).display==='grid';
  if(grid) {out.width = cs.gridColumn?.includes('span 2')||cs.gridColumn?.includes('1 / -1')?'100%':'48%';out.flexGrow=1;}
  if(cs.flexGrow==='1') {out.flexGrow=1;out.flexShrink=1;out.flexBasis=0;}
  if(cs.width.endsWith('%')&&/^\d/.test(cs.width))out.width=cs.width;
  else if(numeric(cs.width)>0)out.width=numeric(cs.width);
  if(numeric(cs.height)>0)out.height=numeric(cs.height);
  if(cs.overflow==='hidden')out.overflow='hidden';
  if(cs.opacity && +cs.opacity<1)out.opacity=+cs.opacity;
  if(out.marginLeft<0)delete out.marginLeft;
  if(out.marginRight<0)delete out.marginRight;
  // Native content flows inside a responsive screen; don't preserve desktop positioning.
  if(['fixed','sticky','absolute'].includes(cs.position)) {delete out.height;delete out.width;delete out.flexBasis;}
  if(out.maxHeight>1000)delete out.maxHeight;
  return out;
}
function textStyle(cs) {
  const s={};
  if(cs.color&&!cs.color.includes('var('))s.color=cs.color;
  const size=numeric(cs.fontSize);if(size)s.fontSize=Math.max(size,10);
  s.fontFamily=(+cs.fontWeight>=600||cs.fontWeight==='bold')?'PoppinsBold':'Poppins';
  const line=numeric(cs.lineHeight);if(line&&line>10)s.lineHeight=line;
  const spacing=numeric(cs.letterSpacing);if(spacing)s.letterSpacing=spacing;
  if(['center','right','left'].includes(cs.textAlign))s.textAlign=cs.textAlign;
  if(cs.textTransform==='uppercase')s.textTransform='uppercase';
  if(cs.textDecorationLine?.includes('underline'))s.textDecorationLine='underline';
  return s;
}
function lookup(label) {
  return aliases.get(label.trim()) || aliases.get(label.replace(/^[‹›←→]+\s*|\s*[‹›←→]+$/g,'').trim());
}
function actionFor(el, ctx) {
  const code=el.getAttribute('onclick')||'', label=(el.getAttribute('aria-label')||el.textContent).trim().replace(/\s+/g,' '), id=ctx.id;
  let target;
  if(code.includes('back()')||code.includes('prev39'))return {kind:'back'};
  if(/go39\(['"]([^'"]+)/.test(code))target=aliases.get('Entry · '+code.match(/go39\(['"]([^'"]+)/)[1]);
  if(/login39|finish39/.test(code))target='4';
  if(/startPost|compose35/.test(code)) {
    const m=code.match(/startPost\((\d)/); target=m?({0:'96',1:'96',2:'96',3:'99'})[m[1]]:'96';
  }
  const dynamic=code.match(/(?:parent\.)?openPage\(([^)]+)\)/);
  if(dynamic)try{const destination=el.ownerDocument.defaultView.eval(dynamic[1]);if(typeof destination==='string'){target=lookup(destination)||mapping[destination+'|'];if(!target){const linked='extra-'+hash(destination).slice(0,8);if(importingLinkedDetails&&!supplemental.has(linked))return {kind:'feedback',label};target=linked;supplemental.set(target,destination);}}}catch{}
  if(/viewItem\(/.test(code))target='109';
  if(/openPost\(/.test(code))target='96';
  if(/^setMode\(/.test(code))target=code.includes('(1)')?'97':code.includes('(2)')?'98':'96';
  if(/^visitAuthor\(/.test(code))target='5';
  if(/^choose63\(|^cast\(/.test(code))return {kind:'toggle',label};
  const explicit=code.match(/(?:openPage|parent\.openPage)\((['"])(.*?)\1\)/);
  if(explicit)target=lookup(explicit[2])||mapping[explicit[2]+'|']||target;
  if(/begin16|new7/.test(code))target=/Story/.test(code)?'86':/Event/.test(code)?'56':/Community Help/.test(code)?'87':'91';
  if(!target)target=lookup(label);
  if(target&&target!=='-1')return {kind:'navigate',target};
  if(/flip|toggle|Follow|connect12|connect|accept12|Join|join/.test(code)||/^(Follow|Connect|Join|Save|Like|Favorite|Accept|Decline|Block)/i.test(label))return {kind:'toggle',label};
  if(/add10|Buy now|Add to bag/i.test(code+' '+label))return {kind:'cart',target:'16',label};
  if(/checkout|Sample checkout/i.test(label))return {kind:'navigate',target:'124'};
  if(/apply|register/i.test(label)&&['81','82'].includes(id))return {kind:'navigate',target:id==='81'?'89':'90'};
  if(/submit|save|send|post|publish|share|create|continue|finish|confirm|approve|decline|reset|invite|apply|register|log hours|complete|order/i.test(label))return {kind:'submit',label};
  if(/export|download|print/i.test(label))return {kind:'export',label};
  if(code&&ctx.tabKeys?.has(code))return {kind:'variant',target:ctx.tabKeys.get(code)};
  return {kind:'feedback',label:label||'Options'};
}
const cssCache = new WeakMap();
function computed(el) {if(!cssCache.has(el))cssCache.set(el,el.ownerDocument.defaultView.getComputedStyle(el));return cssCache.get(el);}
function tree(el,ctx,key='root') {
  if(el.nodeType===3) {const text=el.textContent.replace(/\s+/g,' ');return text.trim()?{type:'text',key,text}:null;}
  if(el.nodeType!==1)return null;
  const tag=el.tagName.toLowerCase();
  if(['script','style','iframe','dialog','aside','option','datalist','source'].includes(tag)||el.hidden||el.getAttribute('aria-hidden')==='true'&&tag!=='svg')return null;
  const cs=computed(el);if(cs.display==='none'||cs.visibility==='hidden')return null;
  const style=nativeStyle(el,cs), typography=textStyle(cs);
  const node={type:'container',key,style,typography};
  if(tag==='svg') {
    const svg=el.outerHTML.replace(/class="[^"]*"/g,'');
    // SVGs are supplied artwork/icons, preserved verbatim rather than approximated.
    return {type:'svg',key,asset:asset('data:image/svg+xml;base64,'+Buffer.from(svg).toString('base64')),style:{width:cs.width?.endsWith('%')?'100%':numeric(cs.width)||22,height:numeric(cs.height)||(cs.width?.endsWith('%')?180:22)},typography};
  }
  const children=()=>Array.from(el.childNodes).map((e,i)=>tree(e,ctx,`${key}.${i}`)).filter(Boolean);
  if(tag==='img')return {type:'image',key,asset:asset(el.src),label:el.alt,style:{...style,height:style.height||190,width:'100%'}};
  if(tag==='video')return {type:'media',key,label:'Video preview',style};
  if(tag==='input'||tag==='textarea'||el.getAttribute('contenteditable')==='true') {
    const type=el.type||'text';if(type==='hidden')return null;
    const label=el.getAttribute('aria-label')||el.labels?.[0]?.textContent.trim()||el.getAttribute('placeholder')||el.previousElementSibling?.textContent||'Enter value';
    return {type:['checkbox','radio'].includes(type)?'toggle':type==='file'?'upload':'input',key,field:el.id||el.name||key,label:label.slice(0,150),placeholder:el.getAttribute('placeholder')||'',value:el.value||el.textContent||'',inputType:type,multiline:tag==='textarea'||el.getAttribute('contenteditable')==='true',required:el.required||/required|\*/i.test(label),checked:!!el.checked,readOnly:el.readOnly,style,typography};
  }
  if(tag==='select')return {type:'select',key,field:el.id||key,label:el.getAttribute('aria-label')||el.labels?.[0]?.textContent||el.previousElementSibling?.textContent||'Choose an option',value:el.value,options:Array.from(el.options).map(o=>({label:o.textContent,value:o.value})),style,typography};
  if(tag==='details')node.type='accordion';
  if(tag==='button'||tag==='a'||tag==='summary'&&el.parentElement?.tagName!=='DETAILS'||el.getAttribute('onclick')) {
    node.type='button';node.action=actionFor(el,ctx);node.label=el.getAttribute('aria-label')||el.textContent.trim().slice(0,150);node.selected=el.getAttribute('aria-pressed')==='true'||el.getAttribute('aria-current')==='page'||el.classList.contains('on')||el.classList.contains('active');node.disabled=el.disabled;
    const code=el.getAttribute('onclick');if(ctx.tabKeys?.has(code))node.action={kind:'variant',target:ctx.tabKeys.get(code)};
  }
  if(tag==='h1'||tag==='h2'||tag==='h3'||tag==='h4')node.heading=true;
  if(['p','b','strong','small','h1','h2','h3','h4','em','i','blockquote','legend','summary'].includes(tag))node.type=node.type==='button'?'button':'textBlock';
  // Background sprite sheets stay as images with source-defined crop coordinates.
  let bg=cs.backgroundImage;
  if(bg?.includes('var('))bg=bg.replace(/var\((--[^)]+)\)/g,(_,v)=>computed(el.ownerDocument.documentElement).getPropertyValue(v));
  const uri=bg?.match(/url\(["']?(data:[^"')]+)["']?\)/)?.[1];
  if(uri) {node.background={asset:asset(uri),size:cs.backgroundSize,position:cs.backgroundPosition};if(!style.height)style.minHeight ||= el.classList.contains('portrait')?42:160;}
  if(bg?.includes('gradient')&&!style.backgroundColor) {style.backgroundColor='#0A6263';typography.color='#FFFFFF';}
  if(cs.display==='grid')node.layout='grid';
  if((cs.overflowX==='auto'||cs.overflow==='auto')&&cs.display==='flex'&&cs.flexDirection!=='column') {node.layout='rail';delete style.flexWrap;}
  node.children=children();
  if(!node.children.length&&!node.background&&!Object.keys(style).length)return null;
  return node;
}
function capture(c, prepared, suffix='', tabs=new Map()) {
  const id=String(c[1]),ctx={id,tabKeys:tabs};
  return {id:id+suffix,catalogId:c[1],title:c[2],section:c[0],feature:features[c[0]]||'community',target:c[3],entry:!!prepared.entry,content:Array.from(prepared.el.childNodes).map((n,i)=>tree(n,ctx,String(i))).filter(Boolean)};
}
let progress=0;
for(const c of catalog) {
  let prepared=prepare(c);const tabKeys=new Map(), candidates=[];
  if(!prepared.entry)for(const b of prepared.el.querySelectorAll('button')) {
    const code=b.getAttribute('onclick')||'';
    if(/switchTab\(|(?:^|;)tab\s*=|^setFeed\(|^changeFeed\(|^changeFormat\(|^choice67=/.test(code)&&!code.includes('openPage'))candidates.push({code,label:b.textContent});
  }
  for(const {code,label} of candidates.slice(0,14)) {
    try {
      const current=prepare(c);const w=current.el.ownerDocument.defaultView;
      const trigger=Array.from(current.el.querySelectorAll('button')).find(button=>button.getAttribute('onclick')===code);
      w.Function(code).call(trigger);
      const m=current.w.document.querySelector('main');
      const el=m.hidden?current.w.document.querySelector('#stream').contentDocument.querySelector('#composer').parentElement:m;
      const key=String(c[1])+'~'+hash(code).slice(0,8);tabKeys.set(code,key);
      variants[key]=capture(c,{w:current.w,el},'~'+hash(code).slice(0,8));variants[key].variantLabel=label;
    }catch(e){errors.push('Variant '+c[1]+': '+e.message);}
  }
  const tabLabels=new Map(candidates.filter(candidate=>tabKeys.has(candidate.code)).map(candidate=>[candidate.label.trim().replace(/\s+/g,' '),tabKeys.get(candidate.code)]));
  function connectTabs(nodes){for(const node of nodes){if(node.type==='button'&&tabLabels.has(node.label?.trim().replace(/\s+/g,' ')))node.action={kind:'variant',target:tabLabels.get(node.label.trim().replace(/\s+/g,' '))};if(node.children)connectTabs(node.children);}}
  for(const [key,variant] of Object.entries(variants))if(key.startsWith(String(c[1])+'~'))connectTabs(variant.content);
  prepared=prepare(c);records.push(capture(c,prepared,'',tabKeys));
  if(++progress%25===0)console.log('Imported',progress,'/',catalog.length);
}
// Source-linked detail screens beyond the review catalogue (for example member profiles).
const supplementalScreens=[];
importingLinkedDetails=true;
for(const [id,target] of [...supplemental]){
  if(supplementalScreens.length>=300)throw new Error('Unexpectedly large supplemental route graph');
  try{
    existing.window.eval('page="Home";tab="";');existing.window.openPage(target);
    const el=existing.window.document.querySelector('main');
    const screen=capture(['Linked details',-1,target,target],{w:existing.window,el});screen.id=id;screen.feature='community';
    supplementalScreens.push(screen);
  }catch(error){throw new Error('Unable to import linked screen '+target+': '+error.message);}
}
// Route aliases are resolved at build time; no source callbacks are included in the app.
const all=[...records,...Object.values(variants),...supplementalScreens];
const byFeature={};for(const s of all)(byFeature[s.feature]??=[]).push(s);
for(const [feature,screens] of Object.entries(byFeature)) {
  const dir=path.join(root,'src/features',feature,'data');fs.mkdirSync(dir,{recursive:true});
  fs.writeFileSync(path.join(dir,'handoff-screens.json'),JSON.stringify(screens));
}
const manifest=records.map(({content,...s})=>s);
const generated=path.join(root,'src/design-system/generated');fs.mkdirSync(generated,{recursive:true});
fs.writeFileSync(path.join(generated,'catalog.json'),JSON.stringify(manifest,null,2));
fs.writeFileSync(path.join(generated,'assets.ts'),`// Supplied V81 artwork. Generated by scripts/import-v81.mjs.\nimport type { ImageSourcePropType } from 'react-native';\nexport const handoffAssets: Record<string, ImageSourcePropType> = {\n${Object.entries(assets).filter(([,v])=>!['svg','ttf'].includes(v.file.split('.').pop())).map(([k,v])=>`  '${k}': require('../../../assets/handoff/${v.file}'),`).join('\n')}\n};\nexport const imageDimensions: Record<string, {width:number;height:number}> = ${JSON.stringify(dimensions)};\nexport const handoffSvg: Record<string, string> = ${JSON.stringify(Object.fromEntries(Object.entries(assets).filter(([,v])=>v.mime==='image/svg+xml').map(([k,v])=>[k,fs.readFileSync(path.join(assetDir,v.file),'utf8')])))};\n`);
const fonts=[...html.matchAll(/@font-face\{font-family:P;(font-weight:700;)?src:url\((data:font\/ttf;base64,[^)]+)\)/g)].slice(0,2);
for(let i=0;i<fonts.length;i++){const id=asset(fonts[i][2]);fs.copyFileSync(path.join(assetDir,assets[id].file),path.join(assetDir,i?'Poppins-Bold.ttf':'Poppins-Regular.ttf'));}
// Discard unused serialized SVG/font files; their data is represented in the generated module/font files.
for(const v of Object.values(assets))if(v.mime==='image/svg+xml'||v.mime==='font/ttf')fs.unlinkSync(path.join(assetDir,v.file));
fs.writeFileSync(path.join(generated,'import-report.json'),JSON.stringify({source:path.basename(source),screens:records.length,supplemental:supplementalScreens.length,variants:Object.keys(variants).length,assets:Object.keys(assets).length,errors:[...new Set(errors)]},null,2));
console.log('Complete:',records.length,'screens,',Object.keys(variants).length,'tab states,',Object.keys(assets).length,'assets');
existing.window.close();fresh.window.close();entry.window.close();process.exit(0);

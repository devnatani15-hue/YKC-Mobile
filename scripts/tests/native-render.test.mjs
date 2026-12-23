import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Module, { createRequire } from 'node:module';
import { transformSync } from '@babel/core';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
const require=createRequire(import.meta.url);
const originalLoad=Module._load, originalResolve=Module._resolveFilename;
// Render native primitives through React Native Web. Platform artwork/icon adapters are
// stubbed; screens still execute the real NativeContent, input, modal and image code.
Module._load=function(request,parent,...rest){
  if(request==='@expo/vector-icons')return {Ionicons:({name})=>React.createElement('span',{'data-icon':name})};
  if(request==='react-native-svg')return {SvgXml:()=>React.createElement('svg',{'aria-hidden':true})};
  return originalLoad.call(this,request,parent,...rest);
};
Module._resolveFilename=function(request,parent,...rest){
  if(request==='react-native')request='react-native-web';
  if(request.startsWith('@/'))request=path.resolve('apps/mobile/src',request.slice(2));
  return originalResolve.call(this,request,parent,...rest);
};
for(const ext of ['.ts','.tsx'])Module._extensions[ext]=(mod,filename)=>{
  const {code}=transformSync(fs.readFileSync(filename,'utf8'),{filename,configFile:false,babelrc:false,presets:[['@babel/preset-typescript',{allExtensions:true,isTSX:ext==='.tsx'}]],plugins:[['@babel/plugin-transform-react-jsx',{runtime:'automatic'}],'@babel/plugin-transform-modules-commonjs']});
  mod._compile(code,filename);
};
for(const ext of ['.png','.jpg','.webp'])Module._extensions[ext]=(mod,filename)=>{mod.exports={uri:`/test-assets/${path.basename(filename)}`,width:1536,height:1024};};
const {NativeContent}=require('../../apps/mobile/src/design-system/native-content.tsx');
const root=path.resolve('apps/mobile/src');
const catalog=JSON.parse(fs.readFileSync(path.join(root,'design-system/generated/catalog.json')));
const screens=fs.readdirSync(path.join(root,'features')).flatMap(feature=>{
  const file=path.join(root,'features',feature,'data/handoff-screens.json');return fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):[];
});
test('every catalogue screen renders native content without throwing',()=>{
  for(const entry of catalog){
    const screen=screens.find(s=>s.id===entry.id);
    const context={values:{},toggles:{},errors:[],screenId:screen.id,onChange(){},onAction(){}};
    assert.doesNotThrow(()=>{
      const markup=renderToStaticMarkup(React.createElement('div',{},screen.content.map(node=>React.createElement(NativeContent,{key:node.key,node,context}))));
      assert.ok(markup.length>20,entry.title);
    },`${entry.id}: ${entry.title}`);
  }
});

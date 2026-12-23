import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cartTotal, validateRequired } from '../../apps/mobile/src/features/preview/domain/preview-state.ts';
const root = path.resolve('apps/mobile');
const catalog = JSON.parse(fs.readFileSync(path.join(root,'src/design-system/generated/catalog.json')));
const screens = fs.readdirSync(path.join(root,'src/features')).flatMap(feature=>{
  const file=path.join(root,'src/features',feature,'data/handoff-screens.json');
  return fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):[];
});
const byId=new Map(screens.map(screen=>[screen.id,screen]));
function nodes(list) { return list.flatMap(node=>[node,...nodes(node.children||[])]); }
test('all 170 review screens are unique and contain native content',()=>{
  assert.equal(catalog.length,170);
  assert.equal(new Set(catalog.map(screen=>screen.id)).size,170);
  for(const entry of catalog) {
    const screen=byId.get(entry.id);assert.ok(screen,entry.title);assert.ok(screen.content.length,entry.title);
    assert.ok(nodes(screen.content).some(node=>node.type==='text'&&node.text.trim()),entry.title);
  }
});
test('all generated navigation and tab destinations resolve',()=>{
  for(const screen of screens)for(const node of nodes(screen.content)) {
    if(['navigate','variant','cart'].includes(node.action?.kind))assert.ok(byId.has(node.action.target),`${screen.id} / ${node.label} -> ${node.action.target}`);
  }
});
test('screen data contains no executable callbacks or embedded HTML documents',()=>{
  const allowed=new Set(['text','textBlock','container','image','svg','button','input','select','toggle','upload','accordion','media']);
  for(const screen of screens)for(const node of nodes(screen.content)) {
    assert.ok(allowed.has(node.type));
    assert.equal(node.onclick,undefined);assert.equal(node.onchange,undefined);assert.equal(node.html,undefined);
  }
});
test('onboarding, post composition, shop and messaging journeys have their required controls',()=>{
  for(const id of ['101','105','107','96','97','98','99','126','55','56','57','85','142'])assert.ok(nodes(byId.get(id).content).some(node=>['input','select'].includes(node.type)),id);
  assert.ok(nodes(byId.get('100').content).some(node=>node.action?.target==='105'));
  assert.ok(nodes(byId.get('123').content).some(node=>node.action?.kind==='cart'));
  assert.ok(nodes(byId.get('124').content).some(node=>node.label==='Place demo order'));
});
test('required form values reject blank and whitespace-only entries',()=>{
  assert.deepEqual(validateRequired({name:'  ',description:'Ready'},['name','description','category']),['name','category']);
  assert.deepEqual(validateRequired({name:'Community pantry'},['name']),[]);
});
test('preview cart uses integer minor units and clamps negative quantities',()=>{
  assert.equal(cartTotal(3),4500);assert.equal(cartTotal(-1),0);assert.equal(cartTotal(1.9),1500);
});

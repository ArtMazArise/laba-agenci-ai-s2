import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

// Kontrolki układu wolno modyfikować wyłącznie preferencje i atrybuty korzenia.
// Bez przeglądarki, logowania, API i wywołań modeli.
test('Telefon → Komputer → Telefon zmienia wyłącznie preferencje, bez nawigacji i wywołań API', async () => {
 const attrs={},storage=new Map(),listeners=new Map();
 const dataset = new Proxy(attrs,{set(target,key,value){assert.ok(['theme','themePreference','layout'].includes(key));target[key]=value;return true;}});
 const root={dataset};
 const document={documentElement:root};
 const noNavigation = () => { throw Error('Zmiana wyglądu nie może odświeżać strony ani resetować czatów'); };
 const window={matchMedia:()=>({matches:true,addEventListener(){},removeEventListener(){}}),location:{reload:noNavigation,replace:noNavigation},addEventListener:(name,callback)=>listeners.set(name,callback),removeEventListener:(name)=>listeners.delete(name),dispatchEvent:(event)=>listeners.get(event.type)?.()};
 const context={exports:{},document,window,fetch:noNavigation,Event:class{constructor(type){this.type=type;}},localStorage:{getItem:key=>storage.get(key)??null,setItem(key,value){assert.ok(['max-theme','max-layout'].includes(key));storage.set(key,value);}},require(name){
  if(name==='react')return{useSyncExternalStore(subscribe,getSnapshot){subscribe(()=>{});return getSnapshot();}};
  if(name==='react/jsx-runtime')return{jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})};
  throw Error(name);
 }};
 const source=await readFile(new URL('../app/appearance-settings.tsx',import.meta.url),'utf8');
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText,context);
 const render=()=>context.exports.default().props.children.props.children;
 for(const theme of ['auto','skeleton','halloween','gothic','christmas','newyear']){
  render()[0].props.children.find(item=>item.props.children[1].props.children===({auto:'Auto',skeleton:'Szkielet',halloween:'Halloween',gothic:'Gotyk',christmas:'Święta',newyear:'Sylwester'})[theme]).props.onClick();
  for(const layout of ['desktop','mobile','desktop','mobile','auto']){
   render()[1].props.children[1].props.onChange({target:{value:layout}});
   assert.equal(attrs.layout,layout);assert.equal(storage.get('max-layout'),layout);
  }
 }
});

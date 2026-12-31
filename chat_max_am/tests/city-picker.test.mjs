import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../app/city-picker.tsx',import.meta.url),'utf8');
function setup(){
 let states=[],cursor=0,value='',selected;
 const options=Array.from({length:4000},(_,i)=>({value:`Miasto ${i}, Region, US`,label:`Miasto ${i} — Region, USA`,group:'Miasta USA'}));
 const useState=initial=>{const index=cursor++;if(!(index in states))states[index]=typeof initial==='function'?initial():initial;return[states[index],next=>{states[index]=typeof next==='function'?next(states[index]):next;}];};
 const element=(type,props)=>({type,props});
 const context={exports:{},require(name){
  if(name==='react')return{useState,useRef:initial=>useState({current:initial})[0],useId:()=> 'test-city',useMemo:fn=>fn(),useEffect(){}};
  if(name==='react/jsx-runtime')return{jsx:element,jsxs:element,Fragment:'fragment'};
  if(name==='@/lib/city-options')return{filterCityOptions:query=>options.filter(x=>x.label.toLowerCase().includes(query.toLowerCase()))};
  if(name==='./mic-button')return{default:'mic'};
  throw Error(name);
 }};
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText,context);
 const render=()=>{cursor=0;return context.exports.default({label:'Miasto',value,disabled:false,onChange:next=>{value=next;selected=next;}});};
 return{render,get selected(){return selected;}};
}
function all(node,predicate){if(!node||typeof node!=='object')return[];const children=node.props?.children;return[...(predicate(node)?[node]:[]),...(Array.isArray(children)?children:[children]).flatMap(child=>Array.isArray(child)?child.flatMap(x=>all(x,predicate)):all(child,predicate))];}
test('lista tysięcy miast renderuje tylko fragment i wybiera właściwą pozycję po przewinięciu oraz filtrowaniu',()=>{
 const app=setup();let tree=app.render();all(tree,x=>x.type==='input')[0].props.onFocus();tree=app.render();
 let list=all(tree,x=>x.props?.role==='listbox')[0];
 assert.ok(all(list,x=>x.props?.role==='option').length<=24);
 list.props.onScroll({currentTarget:{scrollTop:100*56}});tree=app.render();
 list=all(tree,x=>x.props?.role==='listbox')[0];
 const option=all(list,x=>x.props?.role==='option').find(x=>x.props['aria-posinset']===101);
 assert.ok(option);option.props.onClick();assert.equal(app.selected,'Miasto 100, Region, US');
 tree=app.render();all(tree,x=>x.type==='input')[0].props.onChange({target:{value:'Miasto 3999'}});tree=app.render();
 const filtered=all(tree,x=>x.props?.role==='option');assert.equal(filtered.length,1);assert.equal(filtered[0].props['aria-setsize'],1);
 all(tree,x=>x.type==='input')[0].props.onKeyDown({key:'ArrowDown',preventDefault(){}});tree=app.render();
 all(tree,x=>x.type==='input')[0].props.onKeyDown({key:'Enter',preventDefault(){}});assert.equal(app.selected,'Miasto 3999, Region, US');
});

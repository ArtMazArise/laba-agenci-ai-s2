import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { tool, jsonSchema } from 'ai';
async function setup() {
  const context = vm.createContext({ AbortSignal });
  const module = new vm.SourceTextModule(ts.transpileModule(await readFile(new URL('../lib/extra-tools.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText, { context });
  const ai = new vm.SyntheticModule(['tool','jsonSchema'], function(){ this.setExport('tool',tool);this.setExport('jsonSchema',jsonSchema); },{context});
  await module.link((name)=> { assert.equal(name,'ai');return ai; });await module.evaluate();return module.namespace;
}
const now = () => new Date('2032-01-01T12:00:00Z');
const json = (data, status=200) => ({ ok: status===200,status,json:async()=>data });
const plain = (v) => JSON.parse(JSON.stringify(v));

test('święta: kraj i rok, regionalne oraz ogólnokrajowe, źródło i godzina', async()=>{
  const {swietaNagerDate}=await setup(); const network=[];
  const output=await swietaNagerDate({country:'de',year:2032},{now,onNetwork:(s)=>network.push(s),fetcher:async(url)=>{
    assert.equal(url,'https://nagerholidays.com/api/v4/Holidays/DE/2032');
    return json([{date:'2032-01-01',countryCode:'DE',name:'New Year',nationalHoliday:true,subdivisionCodes:null,holidayTypes:['Public']},{date:'2032-01-06',countryCode:'DE',name:'Regional',nationalHoliday:false,subdivisionCodes:['DE-BY'],holidayTypes:['Public']},{date:'2032-01-07',countryCode:'DE',name:'Observance',nationalHoliday:true,holidayTypes:['Observance']}]);
  }});
  assert.equal(output.ok,true);assert.equal(output.holidays.length,2);assert.equal(output.holidays[1].nationwide,false);assert.deepEqual(plain(output.holidays[1].regions),['DE-BY']);assert.equal(output.fetchedAt,now().toISOString());assert.deepEqual(network,['nager']);assert.equal(output.sources.length,1);
  for(const deps of [{fetcher:async()=>json({},404)},{fetcher:async()=>json({wrong:1})},{fetcher:async()=>{throw Error('PRIVATE')}}])assert.equal((await swietaNagerDate({country:'ZZ',year:2032},deps)).ok,false);
  assert.equal((await swietaNagerDate({country:'https://example.org',year:2032})).ok,false);
});

test('Wikipedia: streszczenie, bez HTML i obcych linków, brak hasła, wieloznaczność i awaria',async()=>{
 const {wikipedia}=await setup();const network=[];
 const result=await wikipedia({title:'Test / hasło'},{now,onNetwork:(s)=>network.push(s),fetcher:async(url)=>{assert.equal(url,'https://pl.wikipedia.org/api/rest_v1/page/summary/Test_%2F_has%C5%82o');return json({title:'Testowe hasło',extract:'<b>Opis</b> artykułu.',content_urls:{desktop:{page:'https://evil.example'}}});}});
 assert.equal(result.summary,'Opis artykułu.');assert.ok(result.sources[0].url.startsWith('https://pl.wikipedia.org/wiki/'));assert.deepEqual(network,['wikipedia']);
 for(const response of [json({},404),json({type:'disambiguation'}),json({title:'test'}),json({},503)])assert.equal((await wikipedia({title:'Test'},{fetcher:async()=>response})).ok,false);
 assert.equal((await wikipedia({title:'Test'},{fetcher:async()=>{throw Error('PRIVATE')}})).ok,false);
});

test('kalkulator: sześć operacji, zero, nieskończoność i brak wykonywania kodu',async()=>{
 const {kalkulator}=await setup();
 for(const [operation,a,b,result] of [['add',2,3,5],['subtract',2,3,-1],['multiply',2,3,6],['divide',9,3,3],['power',2,3,8],['percent',150,20,30]])assert.equal(kalkulator({operation,a,b},{now}).result,result);
 for(const v of [{operation:'divide',a:1,b:0},{operation:'power',a:1e300,b:30},{operation:'add',a:'process.exit()',b:1},{operation:'eval',a:1,b:2}])assert.equal(kalkulator(v).ok,false);
});

test('notatki: izolacja sesji, odczyt, ponowienie bez duplikatu i restart',async()=>{
 const {notatki}=await setup();
 assert.equal(notatki({action:'save',text:'Próba'},undefined,{now}).ok,false);
 assert.equal(notatki({action:'save',text:'Próba'},'session-a',{now}).notes.length,1);
 assert.equal(notatki({action:'save',text:'Próba'},'session-a',{now}).notes.length,1);
 assert.equal(notatki({action:'list',text:''},'session-a',{now}).notes[0].text,'Próba');
 assert.equal(notatki({action:'list',text:''},'session-b',{now}).notes.length,0);
 assert.equal(notatki({action:'save',text:' '},'session-a',{now}).ok,false);
 const restarted=await setup();assert.equal(restarted.notatki({action:'list',text:''},'session-a',{now}).notes.length,0);
 assert.equal(notatki({action:'list',text:''},'session-a',{now:()=>new Date('2032-01-02T12:00:00Z')}).notes.length,0);
});

test('ścisłe inputSchema i diagnostyka: tylko jawne flagi, bez sekretów i sesji',async()=>{
 const {createExtraTools}=await setup();
 const tools=createExtraTools({scope:'PRIVATE-SESSION',model:()=>({configured:'test/model',actual:null}),availableTools:()=>['kalkulator','diagnostyka','web_search'],stepLimit:5,environment:()=>({CHAT_PASSWORD:true,SESSION_SECRET:false}),now});
 const valid={swietaNagerDate:{country:'PL',year:2032},wikipedia:{title:'Test'},kalkulator:{operation:'add',a:1,b:2},notatki:{action:'list',text:''},diagnostyka:{}};
 for(const [name,t]of Object.entries(tools)){
  assert.equal((await t.inputSchema.validate(valid[name])).success,true);
  assert.equal((await t.inputSchema.validate({...valid[name],send_now:true})).success,false);
  assert.equal((await t.inputSchema.validate(null)).success,false);
 }
 const result=await tools.diagnostyka.execute({});assert.equal(result.stepLimit,5);assert.deepEqual(result.environment,{CHAT_PASSWORD:true,SESSION_SECRET:false});assert.equal(result.model.actual,null);assert.ok(!JSON.stringify(result).includes('PRIVATE-SESSION'));
 assert.equal((await tools.kalkulator.inputSchema.validate({operation:'add',a:'code',b:2})).success,false);
});

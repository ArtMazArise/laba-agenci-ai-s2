import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { tool, jsonSchema } from 'ai';
import { loadGuardModules, memoryNotes } from './guard-helper.mjs';
async function setup() {
  const context = vm.createContext({ AbortSignal, URL, URLSearchParams });
  const module = new vm.SourceTextModule(ts.transpileModule(await readFile(new URL('../lib/extra-tools.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText, { context });
  const ai = new vm.SyntheticModule(['tool','jsonSchema'], function(){ this.setExport('tool',tool);this.setExport('jsonSchema',jsonSchema); },{context});
  const geocoding = new vm.SourceTextModule(ts.transpileModule(await readFile(new URL('../lib/geocoding.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText, { context });
  await geocoding.link(() => { throw Error('Unexpected geocoding import'); });
  const guard = await loadGuardModules(context);
  await module.link((name)=> { if(name === './geocoding') return geocoding; if(guard[name]) return guard[name]; assert.equal(name,'ai');return ai; });await module.evaluate();
  // Druga nazwa sesji to drugie konto.
  const stores = new Map(), store = (name) => { if (!name) return undefined; if (!stores.has(name)) stores.set(name, memoryNotes(name, now)); return stores.get(name); };
  return { ...module.namespace, notatki: (input, name, deps) => module.namespace.notatki(input, store(name), deps) };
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

test('notatki: osobne konta, identyczne treści jako nowe wpisy',async()=>{
 const {notatki}=await setup();
 assert.equal((await notatki({action:'save',text:'Próba'},undefined,{now})).ok,false);
 assert.equal((await notatki({action:'save',text:'Próba'},'session-a',{now})).notes.length,1);
 assert.equal((await notatki({action:'save',text:'Próba'},'session-a',{now})).notes.length,2);
 assert.equal((await notatki({action:'list',text:''},'session-a',{now})).notes[0].text,'Próba');
 assert.equal((await notatki({action:'list',text:''},'session-b',{now})).notes.length,0);
 assert.equal((await notatki({action:'save',text:' '},'session-a',{now})).ok,false);
});

test('ścisłe inputSchema i diagnostyka: tylko jawne flagi, bez sekretów i sesji',async()=>{
 const {createExtraTools}=await setup();
 const tools=createExtraTools({notes:memoryNotes('PRIVATE-SESSION'),model:()=>({configured:'test/model',actual:null}),availableTools:()=>['kalkulator','diagnostyka','web_search'],stepLimit:5,environment:()=>({CHAT_PASSWORD:true,SESSION_SECRET:false}),now});
 const valid={firmaNIP_MF:{nip:"1234563218",date:""},swiatloSunriseSunset:{city:"Test",date:"tomorrow"},powietrzeOpenMeteo:{city:"Test"},swietaNagerDate:{country:'PL',year:2032},wikipedia:{title:'Test'},kalkulator:{operation:'add',a:1,b:2},notatki:{action:'list',text:''},diagnostyka:{}};
 for(const [name,t]of Object.entries(tools)){
  assert.equal((await t.inputSchema.validate(valid[name])).success,true);
  assert.equal((await t.inputSchema.validate({...valid[name],send_now:true})).success,false);
  assert.equal((await t.inputSchema.validate(null)).success,false);
 }
 const result=await tools.diagnostyka.execute({});assert.equal(result.stepLimit,5);assert.deepEqual(result.environment,{CHAT_PASSWORD:true,SESSION_SECRET:false});assert.equal(result.model.actual,null);assert.ok(!JSON.stringify(result).includes('PRIVATE-SESSION'));
 assert.equal((await tools.kalkulator.inputSchema.validate({operation:'add',a:'code',b:2})).success,false);
});


test('notatki: liczba i czas wprowadzenia nie zmieniają się podczas odczytu', async () => {
 const {notatki}=await setup();
 const first=(await notatki({action:'save',text:'Nowy wpis'},'time-session',{now}));
 assert.equal(first.count,1);assert.equal(first.notes[0].savedAt,'2032-01-01T12:00:00.000Z');
 assert.match(first.notes[0].savedAtLocal,/2032/);assert.match(first.notes[0].savedAtLocal,/13:00:00/);
 const later=(await notatki({action:'list',text:''},'time-session',{now:()=>new Date('2032-01-01T13:00:00Z')}));
 assert.equal(later.count,1);assert.equal(later.timezone,'Europe/Warsaw');
 assert.equal(later.notes[0].savedAtLocal,first.notes[0].savedAtLocal);assert.equal(later.notes[0].savedAt,first.notes[0].savedAt);
 assert.notEqual(later.fetchedAt,first.fetchedAt);
});


test('notatki: wspólna wysyłka daje jeden wpis, nowa wysyłka tej samej treści daje kolejny', async()=>{
 const {notatki,parseNoteCommand,formatNoteCommand}=await setup();
 const command=parseNoteCommand('Zapisz notatkę: Testowa treść. Potem pokaż wszystkie moje notatki.');
 assert.equal(command.view,'both');assert.equal(command.text,'Testowa treść');
 const first=(await notatki(command,'session-shared',{now,writeId:'shared:send-1'}));
 const second=(await notatki(command,'session-shared',{now,writeId:'shared:send-1'}));
 assert.equal(first.count,1);assert.equal(second.count,1);
 assert.equal((await notatki(command,'session-shared',{now,writeId:'shared:send-2'})).count,2);
 assert.equal((await notatki(command,'session-shared',{now,writeId:'single:send-3'})).count,3);
 assert.match(formatNoteCommand(command,second),/2032/);
 assert.ok(!JSON.stringify(second).includes('shared:send-1'));
 for(const text of ['wypisz notatki','Pokaż wszystkie moje notatki.','Sprawdź, ile jest notatek.','sprawdz ile jest notatek i je wypisz'])assert.equal(parseNoteCommand(text).action,'list');
 assert.equal(parseNoteCommand('Opisz klientowi: wypisz notatki'),undefined);
 assert.equal(parseNoteCommand('Jak działa funkcja notatek?'),undefined);
});

test('usuwanie notatek: separatory, stałe numery, izolacja i idempotencja wspólnej wysyłki',async()=>{
 const {notatki,parseNoteCommand,parseNoteNumbers,formatNoteCommand}=await setup();
 for(const text of ['1.2.3','1, 2, 3','1 2 3','1. 2, 3'])assert.deepEqual(plain(parseNoteNumbers(text)),[1,2,3]);
 for(const text of ['0','-1','1e2','1;2','test'])assert.equal(parseNoteNumbers(text),undefined);
 for(let i=0;i<5;i++)(await notatki({action:'save',text:`Wpis ${i}`},'delete-session',{now}));
 const command=parseNoteCommand('Usuń notatki 1, 3');
 const first=(await notatki(command,'delete-session',{now,writeId:'batch-delete'}));
 assert.equal(first.removedCount,2);assert.deepEqual(plain(first.notes.map(n=>n.id)),[2,4,5]);
 const second=(await notatki(command,'delete-session',{now,writeId:'batch-delete'}));
 assert.equal(second.removedCount,2);assert.deepEqual(plain(second.notes.map(n=>n.id)),[2,4,5]);
 assert.equal((await notatki({action:'delete',text:'2,99'},'delete-session',{now})).ok,false);
 assert.equal((await notatki({action:'list',text:''},'delete-session',{now})).count,3);
 assert.equal((await notatki({action:'list',text:''},'other-session',{now})).count,0);
 assert.equal(parseNoteCommand('2.4'),undefined);assert.equal(parseNoteCommand('2.4',true).action,'delete');
 assert.equal(parseNoteCommand('tak',true).view,'prompt');assert.equal(parseNoteCommand('nie',true).view,'cancel');
 const read=(await notatki({action:'list',text:''},'delete-session',{now}));
 assert.match(formatNoteCommand(parseNoteCommand('ile jest notatek'),read),/Czy chcesz usunąć/);
 assert.match(formatNoteCommand(parseNoteCommand('wypisz notatki'),read),/2\. Wpis 1/);
 const clear=parseNoteCommand('Usuń wszystkie notatki');
 assert.equal((await notatki(clear,'delete-session',{now,writeId:'batch-clear'})).count,0);
 (await notatki({action:'save',text:'Nowy wpis po czyszczeniu'},'delete-session',{now}));
 assert.equal((await notatki(clear,'delete-session',{now,writeId:'batch-clear'})).count,1);
 assert.equal((await notatki(clear,'delete-session',{now,writeId:'new-clear'})).count,0);
});

const geo = {results:[{name:'Testowe miasto',country:'Polska',latitude:50,longitude:20,timezone:'Europe/Warsaw'}]};
const sun = {date:'2032-01-01',tzid:'Europe/Warsaw',sun_status:'normal',sunrise:'2032-01-01T08:00:00+01:00',sunset:'2032-01-01T16:00:00+01:00',day_length:28800,golden_hour:{morning:{begin:'2032-01-01T07:40:00+01:00',end:'2032-01-01T08:40:00+01:00'},evening:{begin:'2032-01-01T15:20:00+01:00',end:'2032-01-01T16:20:00+01:00'}}};
test('firma NIP: checksum, aktualny adres MF, minimalne pola i awarie',async()=>{
 const {firmaNIP_MF,validNIP}=await setup();assert.equal(validNIP('1234563218'),true);assert.equal(validNIP('1234563210'),false);
 const network=[];
 const output=await firmaNIP_MF({nip:'123-456-32-18',date:''},{now,onNetwork:s=>network.push(s),fetcher:async url=>{
  assert.equal(url,'https://wykazpodatnikowvat.mf.gov.pl/api/search/nip/1234563218?date=2032-01-01');
  return json({result:{subject:{nip:'1234563218',name:'Test',statusVat:'Czynny',pesel:'NEVER_RETURN',accountNumbers:['NEVER_RETURN']}}});
 }});
 assert.equal(output.ok,true);assert.equal(output.name,'Test');assert.ok(!JSON.stringify(output).includes('NEVER_RETURN'));assert.deepEqual(network,['mf-vat']);
 assert.equal((await firmaNIP_MF({nip:'1234563210',date:''},{fetcher:()=>{throw Error('no call')}})).ok,false);
 for(const response of [json({},429),json({result:{subject:null}}),json({result:{subject:{nip:'1234563218',name:'Test',statusVat:'wrong'}}})])assert.equal((await firmaNIP_MF({nip:'1234563218',date:''},{now,fetcher:async()=>response})).ok,false);
 assert.equal((await firmaNIP_MF({nip:'1234563218',date:'2040-01-01'},{now})).ok,false);
 assert.equal((await firmaNIP_MF({nip:'1234563218',date:''},{now,fetcher:async()=>{throw Error('PRIVATE')}})).ok,false);
});

test('światło: geokodowanie, godziny ze strefą, złota godzina i polarne null',async()=>{
 const {swiatloSunriseSunset}=await setup();const calls=[];
 const deps={now,fetcher:async url=>{calls.push(String(url));return json(String(url).includes('geocoding')?geo:sun);}};
 const output=await swiatloSunriseSunset({city:'Testowe miasto',date:'2032-01-01'},deps);
 assert.equal(output.ok,true);assert.equal(output.timezone,'Europe/Warsaw');assert.equal(output.goldenHour.morning.begin,sun.golden_hour.morning.begin);assert.equal(output.sources[0].url,'https://sunrise-sunset.org');assert.ok(calls[1].includes('tz=Europe%2FWarsaw'));
 const polar=await swiatloSunriseSunset({city:'Test',date:''},{now,fetcher:async url=>json(String(url).includes('geocoding')?geo:{...sun,sun_status:'polar_night',sunrise:null,sunset:null,day_length:0,golden_hour:{morning:{begin:null,end:null},evening:{begin:null,end:null}}})});
 assert.equal(polar.ok,true);assert.equal(polar.sunrise,null);assert.equal(polar.goldenHour.morning.begin,null);
 for(const final of [json({},503),json({...sun,sunrise:'bad'}),json({})])assert.equal((await swiatloSunriseSunset({city:'Test',date:''},{now,fetcher:async url=>String(url).includes('geocoding')?json(geo):final})).ok,false);
 assert.equal((await swiatloSunriseSunset({city:'Test',date:''},{fetcher:async()=>json({results:[]})})).ok,false);
 assert.equal((await swiatloSunriseSunset({city:'Test',date:'not-date'})).ok,false);
});

test('powietrze: AQI i PM z jednostkami, CAMS, brak miasta, null i timeout',async()=>{
 const {powietrzeOpenMeteo}=await setup();
 const air={timezone:'Europe/Warsaw',current:{time:'2032-01-01T12:00',european_aqi:42,pm2_5:12,pm10:21},current_units:{pm2_5:'μg/m³',pm10:'μg/m³'}};
 const output=await powietrzeOpenMeteo({city:'Test'},{now,fetcher:async url=>json(String(url).includes('geocoding')?geo:air)});
 assert.equal(output.ok,true);assert.equal(output.pm25,12);assert.equal(output.dataTime,'2032-01-01T12:00');assert.match(output.sources[0].title,/CAMS/);
 for(const data of [{...air,current:{...air.current,pm10:null}},{...air,current_units:{pm2_5:'wrong',pm10:'wrong'}}])assert.equal((await powietrzeOpenMeteo({city:'Test'},{now,fetcher:async url=>json(String(url).includes('geocoding')?geo:data)})).ok,false);
 assert.equal((await powietrzeOpenMeteo({city:'Test'},{fetcher:async()=>json({results:[]})})).ok,false);
 assert.equal((await powietrzeOpenMeteo({city:'Test'},{fetcher:async()=>{throw Error('PRIVATE')}})).ok,false);
});

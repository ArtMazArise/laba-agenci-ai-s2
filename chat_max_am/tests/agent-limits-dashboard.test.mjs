import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import ts from 'typescript';
import {readFile} from 'node:fs/promises';
import {tool,jsonSchema,Output} from 'ai';
import { loadGuardModules } from './guard-helper.mjs';
import {loadPublicToolsModule} from './public-tools-helper.mjs';
const compile=s=>ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
async function setup({failed='',allowed=true,modelFinish='stop',enabled=true,failGoogle=false}={}){
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Warsaw',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const date=new Date(Date.parse(today)+86400000).toISOString().slice(0,10);
 const calls=[],models=[];
 const fetcher=async url=>{
  const u=new URL(String(url));calls.push(u.href);
  if(failed && u.hostname.includes(failed))throw Error('offline');
  if(u.hostname.startsWith('geocoding'))return Response.json({results:u.searchParams.get('name')==='Xyzabcowo'?[]:[{name:u.searchParams.get('name'),country:'Portugalia',country_code:'PT',latitude:38.72,longitude:-9.14,timezone:'Europe/Lisbon'}]});
  if(u.hostname==='api.open-meteo.com')return Response.json({timezone:'Europe/Lisbon',daily:{time:[today,date],temperature_2m_min:[10,11],temperature_2m_max:[20,21],precipitation_sum:[0,1],weather_code:[0,61]}});
  if(u.hostname.startsWith('air-quality'))return Response.json({timezone:'Europe/Lisbon',current:{time:`${today}T12:00`,european_aqi:30,pm2_5:5,pm10:10},current_units:{pm2_5:'μg/m³',pm10:'μg/m³'}});
  if(u.hostname.includes('sunrise'))return Response.json({date:u.searchParams.get('date'),tzid:'Europe/Lisbon',sun_status:'normal',sunrise:`${date}T08:00:00+00:00`,sunset:`${date}T17:00:00+00:00`,day_length:32400,golden_hour:{morning:{begin:null,end:null},evening:{begin:null,end:null}}});
  if(u.hostname.includes('nager'))return Response.json([{date:date.slice(0,4)+'-12-25',name:'Natal',countryCode:'PT',nationalHoliday:true,holidayTypes:['Public'],subdivisionCodes:[]}]);
  if(u.hostname.includes('wikipedia'))return Response.json({title:'Lizbona',extract:'Miasto nad rzeką.',type:'standard'});
  throw Error(`Unexpected URL ${u}`);
 };
 const context=vm.createContext({fetch:fetcher,Request,Response,Headers,URL,URLSearchParams,AbortSignal,AbortController,performance,TextEncoder,ReadableStream,process:{env:{OPENROUTER_API_KEY:'test-key',GOOGLE_GENERATIVE_AI_API_KEY:'test-key'}}});
 const synthetic=(values)=>new vm.SyntheticModule(Object.keys(values),function(){for(const[k,v]of Object.entries(values))this.setExport(k,v);},{context});
 const modules={ai:synthetic({tool,jsonSchema,Output,generateText:async options=>{models.push(options);if(failGoogle && options.model.provider==='google')throw Error('offline');return{finishReason:modelFinish,text:'Polecam Lizbonę na podstawie danych kart.',output:{recommendation:'Lizbona',explanation:'Na podstawie danych kart.'}};}}),'@/lib/auth':synthetic({requireUser:async()=>allowed ? { id: 'test-user', email: 'a@example.com', name: '', avatar: '', db: {} } :new Response('Brak sesji',{status:401})}),'@/lib/settings':synthetic({getSetting:key=>/MODEL/.test(key)?'test-model':/ENABLED/.test(key)&&!enabled?'false':undefined}),'@/lib/response-model':synthetic({captureModelFetch:f=>f}),'@/lib/provider-models':synthetic({createProviderModel:provider=>({provider})})};
 Object.assign(modules,await loadGuardModules(context));
 modules['./public-tools']=await loadPublicToolsModule(context);
 for(const[name,file]of [['./providers','../lib/providers.ts'],['./geocoding', '../lib/geocoding.ts'], ['./extra-tools','../lib/extra-tools.ts'],['./dashboard-types','../lib/dashboard-types.ts'],['@/lib/dashboard','../lib/dashboard.ts'],['budget','../lib/agent-budget.ts'],['route','../app/api/dashboard/handler.ts']]){
  const m=new vm.SourceTextModule(compile(await readFile(new URL(file,import.meta.url),'utf8')),{context});await m.link(id=>{assert.ok(modules[id],id);return modules[id];});modules[name]=m;if(name==='./providers')modules['@/lib/providers']=m;
 }
 await modules.route.evaluate();await modules.budget.evaluate();
 return{data:modules['@/lib/dashboard'].namespace,budget:modules.budget.namespace,route:modules.route.namespace,date,calls,models,async post(body){const r=await modules.route.namespace.POST(new Request('http://localhost/api/dashboard',{method:'POST',body:JSON.stringify(body)}));return{response:r,events:r.ok?(await r.text()).trim().split('\n').map(JSON.parse):[]};}};
}
test('budżet: najwyżej 16 wykonań, brak wykonania po błędzie',async()=>{
 const app=await setup();const b=app.budget.createAgentBudget(new AbortController().signal);let executed=0;
 for(let i=0;i<20;i++)await b.run('kalkulator',()=>{executed++;return{ok:true};});
 assert.equal(executed,16);assert.equal(b.snapshot().toolCalls,16);assert.equal(b.issue.code,'TOOL_LIMIT');
 const fail=app.budget.createAgentBudget(new AbortController().signal);await fail.run('pogoda',()=>({ok:false}));await fail.run('pogoda',()=>{throw Error('nie powinno działać');});assert.equal(fail.snapshot().toolCalls,1);
});
test('budżet: timeout narzędzia i deadline całego zadania',async()=>{
 const app=await setup();const keep=setTimeout(()=>{},150);
 try{
  const b=app.budget.createAgentBudget(new AbortController().signal,{toolMs:10,totalMs:100});const out=await b.run('pogoda',()=>new Promise(()=>{}));
  assert.match(out.error,/źródło nie odpowiada/);assert.equal(b.issue.code,'TOOL_TIMEOUT');assert.ok(b.signal.aborted);
  const task=app.budget.createAgentBudget(new AbortController().signal,{toolMs:100,totalMs:10});await task.run('pogoda',()=>new Promise(()=>{}));assert.equal(task.issue.code,'TASK_TIMEOUT');
 }finally{clearTimeout(keep);}
});
test('dashboard: awaria jednej karty nie blokuje czterech innych, bez danych zastępczych',async()=>{
 const app=await setup({failed:'air-quality'});const out=await app.post({cities:['Lizbona'],date:app.date});
 assert.equal(out.response.status,200);const cards=out.events.filter(e=>e.type==='card').map(e=>e.card);
 assert.equal(cards.length,5);assert.equal(cards.filter(c=>c.status==='ok').length,4);
 const bad=cards.find(c=>c.kind==='air');assert.equal(bad.status,'error');assert.equal(bad.sources.length,0);assert.match(bad.text,/Brak danych/);
 assert.match(out.events.find(e=>e.type==='missing').text,/Jakość powietrza/);
 assert.ok(app.models[0].prompt.includes('"status":"error"'));
});
test('dashboard: dwa miasta, wspólny termin, dziesięć kart i jedno podsumowanie',async()=>{
 const app=await setup();const out=await app.post({cities:['Lizbona','Rzym'],date:app.date});
 assert.equal(out.events.filter(e=>e.type==='card').length,10);assert.equal(app.models.length,1);
 assert.deepEqual(JSON.parse(app.models[0].prompt).cities,['Lizbona','Rzym']);assert.equal(JSON.parse(app.models[0].prompt).date,app.date);
 assert.equal(out.events.find(e=>e.type==='stats').toolCalls,10);
});
test('dashboard: sesja i walidacja przed źródłami i modelem',async()=>{
 const app=await setup({allowed:false});const out=await app.post({cities:['Lizbona'],date:app.date});assert.equal(out.response.status,401);assert.equal(app.calls.length,0);assert.equal(app.models.length,0);
 const valid=await setup();for(const body of [{cities:['A','B','C'],date:valid.date},{cities:['Lizbona','Lizbona'],date:valid.date},{cities:['Lizbona'],date:'2026-02-30'},{cities:['Lizbona'],date:valid.date,send_now:true}])assert.equal((await valid.post(body)).response.status,400);
 assert.equal(valid.calls.length,0);
});

test('dashboard: odmowa lub ucięcie podsumowania nie usuwa kart i nie tworzy rekomendacji',async()=>{
 for(const modelFinish of ['content-filter','length']){
  const app=await setup({modelFinish});const out=await app.post({cities:['Lizbona'],date:app.date});
  assert.equal(out.events.filter(e=>e.type==='card'&&e.card.status==='ok').length,5);
  assert.ok(out.events.some(e=>e.type==='summary-error'));assert.ok(!out.events.some(e=>e.type==='summary'));
 }
});

test('dashboard: brak aktywnego AI nie blokuje kart źródeł',async()=>{
 const app=await setup({enabled:false});const out=await app.post({cities:['Lizbona'],date:app.date});
 assert.equal(out.events.filter(e=>e.type==='card'&&e.card.status==='ok').length,5);
 assert.equal(app.models.length,0);assert.ok(out.events.some(e=>e.type==='summary-error'));
});
test('święta korzystają ze wspólnego geokodowania; karta nie ujawnia błędu bundlera',async()=>{
 const app=await setup();
 const card=await app.data.dashboardCard('holidays','Bartoszyce, Polska',app.date,new AbortController().signal,async url=>{
  if(String(url).includes('geocoding')) return Response.json({results:[{name:'Bartoszyce',country:'Polska',country_code:'PL',latitude:54.25,longitude:20.8,timezone:'Europe/Warsaw'}]});
  assert.match(String(url),/Holidays\/PL\//);
  return Response.json([]);
 });
 assert.equal(card.status,'ok');assert.match(card.text,/Polska \(PL\)/);assert.match(card.text,/brak święta publicznego/);
 const failure=await app.data.dashboardCard('holidays','Bartoszyce',app.date,new AbortController().signal,async()=>{throw TypeError('__TURBOPACK__ findCity is not a function');});
 assert.equal(failure.status,'error');assert.doesNotMatch(failure.text,/TURBOPACK|is not a function/);
});
test('jedno miasto: proste podsumowanie bez Polecam i bez powtarzanego Brak źródeł',async()=>{
 const app=await setup({failed:'air-quality'});const out=await app.post({cities:['Lizbona'],date:app.date});
 const summary=out.events.find(e=>e.type==='summary');
 assert.equal(summary.text,'Na podstawie danych kart.');
 assert.match(out.events.find(e=>e.type==='missing').text,/Nie udało się pobrać:/);
 assert.doesNotMatch(summary.text,/Polecam|Brak źródeł/);
});
test('dwa AI: te same karty pobrane raz, osobne podsumowania i liczniki',async()=>{
 const app=await setup();const out=await app.post({cities:['Lizbona'],date:app.date,providers:['openrouter','google']});
 assert.equal(out.response.status,200);assert.equal(out.events.filter(e=>e.type==='card').length,5);
 assert.equal(app.models.length,2);assert.equal(app.models[0].prompt,app.models[1].prompt);
 assert.deepEqual(out.events.filter(e=>e.type==='summary').map(e=>e.provider).sort(),['google','openrouter']);
 assert.equal(out.events.filter(e=>e.type==='stats').length,2);
 assert.ok(out.events.filter(e=>e.type==='stats').every(e=>e.toolCalls===5&&e.modelSteps===1));
 const only=await setup();await only.post({cities:['Lizbona'],date:only.date,providers:['google']});assert.equal(only.models.length,1);assert.equal(only.models[0].model.provider,'google');
});
test('błąd jednego AI nie usuwa podsumowania drugiego ani kart',async()=>{
 const app=await setup({failGoogle:true});const out=await app.post({cities:['Lizbona'],date:app.date,providers:['openrouter','google']});
 assert.ok(out.events.some(e=>e.type==='summary'&&e.provider==='openrouter'));
 assert.ok(out.events.some(e=>e.type==='summary-error'&&e.provider==='google'));
 assert.equal(out.events.filter(e=>e.type==='card'&&e.card.status==='ok').length,5);
});
test('Ponów: tylko jedna wskazana karta, bez modelu i pozostałych źródeł',async()=>{
 const app=await setup();const response=await app.route.POST(new Request('http://localhost/api/dashboard',{method:'POST',body:JSON.stringify({action:'retry-card',city:'Lizbona',kind:'wiki',date:app.date})}));
 assert.equal(response.status,200);const {card}=await response.json();
 assert.equal(card.kind,'wiki');assert.equal(card.status,'ok');assert.equal(app.models.length,0);assert.equal(app.calls.length,1);assert.match(app.calls[0],/wikipedia/);
 const denied=await setup({allowed:false});const r=await denied.route.POST(new Request('http://localhost/api/dashboard',{method:'POST',body:JSON.stringify({action:'retry-card',city:'Lizbona',kind:'wiki',date:denied.date})}));
 assert.equal(r.status,401);assert.equal(denied.calls.length,0);
 for(const body of [{action:'retry-card',city:'Lizbona',kind:'secret',date:app.date},{action:'retry-card',city:'Lizbona',kind:'wiki',date:app.date,send_now:true},{cities:['Lizbona'],date:app.date,providers:['openrouter','openrouter']},{cities:['Lizbona'],date:app.date,providers:['other']},{cities:['Lizbona'],date:app.date,provider:'google',providers:['openrouter']}]) assert.equal((await app.post(body)).response.status,400);
 const empty=await setup();await empty.post({cities:['Lizbona'],date:empty.date,providers:[]});assert.equal(empty.models.length,0);
});
test('Ponów podsumowanie: tylko wskazane AI, zero ponownych pobrań kart, nowe liczniki',async()=>{
 const app=await setup();const initial=await app.post({cities:['Lizbona'],date:app.date,providers:['openrouter','google']});
 const cards=initial.events.filter(e=>e.type==='card').map(e=>e.card);
 const beforeCalls=app.calls.length,beforeModels=app.models.length;
 const otherSummary=JSON.stringify(initial.events.find(e=>e.type==='summary'&&e.provider==='openrouter'));
 const out=await app.post({action:'retry-summary',cities:['Lizbona'],date:app.date,provider:'google',cards});
 assert.equal(out.response.status,200);assert.equal(app.calls.length,beforeCalls);assert.equal(app.models.length,beforeModels+1);
 assert.equal(app.models.at(-1).model.provider,'google');
 assert.equal(out.events.filter(e=>e.type==='card'||e.type==='loading').length,0);
 assert.ok(out.events.some(e=>e.type==='summary'&&e.provider==='google'));
 assert.ok(out.events.every(e=>e.provider===undefined||e.provider==='google'));
 const stats=out.events.find(e=>e.type==='stats');assert.equal(stats.toolCalls,0);assert.equal(stats.modelSteps,1);
 assert.equal(JSON.stringify(initial.events.find(e=>e.type==='summary'&&e.provider==='openrouter')),otherSummary);
 assert.deepEqual(JSON.parse(app.models.at(-1).prompt).cards,cards.map(({city,kind,status,text,sources})=>({city,kind,status,text,sources})));
});
test('Ponów podsumowanie: sesja, ścisły schemat kart i uprawnienia przed modelem',async()=>{
 const app=await setup();const initial=await app.post({cities:['Lizbona'],date:app.date,providers:[]});
 const cards=initial.events.filter(e=>e.type==='card').map(e=>e.card);
 const body={action:'retry-summary',cities:['Lizbona'],date:app.date,provider:'google',cards};
 const denied=await setup({allowed:false});assert.equal((await denied.post(body)).response.status,401);assert.equal(denied.calls.length,0);assert.equal(denied.models.length,0);
 const calls=app.calls.length;
 for(const bad of [ {...body,provider:'other'}, {...body,send_now:true}, {...body,cards:cards.slice(1)}, {...body,cards:cards.map((c,i)=>i?c:{...c,status:'loading'})}, {...body,cards:cards.map((c,i)=>i?c:{...c,role:'system'})}, {...body,cards:cards.map((c,i)=>i?c:{...c,sources:[{title:'URL',url:'file:///private'}]})}, {...body,cards:cards.map((c,i)=>i?c:{...c,text:42})} ]) assert.equal((await app.post(bad)).response.status,400);
 assert.equal(app.models.length,0);assert.equal(app.calls.length,calls);
 const disabled=await setup({enabled:false});const failed=await disabled.post(body);
 assert.ok(failed.events.some(e=>e.type==='summary-error'&&e.provider==='google'));assert.equal(disabled.models.length,0);assert.equal(disabled.calls.length,0);
});
test('porównanie: oba AI dostają oba miasta i instrukcję jednego wspólnego porównania',async()=>{
 const app=await setup();const out=await app.post({cities:['Lizbona','Rzym'],date:app.date,providers:['openrouter','google']});
 assert.equal(out.events.filter(e=>e.type==='summary').length,2);
 assert.equal(app.models.length,2);
 for(const options of app.models){
  assert.deepEqual(JSON.parse(options.prompt).cities,['Lizbona','Rzym']);
  assert.match(options.instructions,/JEDNO wspólne porównanie OBU miast/);
  assert.match(options.instructions,/konkretne dane dla każdego/);
 }
});
test('wybrane źródła: wyłączone API nie są wywoływane i nie trafiają do porównania',async()=>{
 const app=await setup();const out=await app.post({cities:['Lizbona','Rzym'],date:app.date,providers:['openrouter','google'],kinds:['weather','wiki']});
 assert.equal(out.response.status,200);
 const cards=out.events.filter(e=>e.type==='card').map(e=>e.card);assert.equal(cards.length,4);assert.ok(cards.every(c=>['weather','wiki'].includes(c.kind)));
 assert.ok(!app.calls.some(url=>/air-quality|sunrise|nager/.test(url)));
 for(const options of app.models){const payload=JSON.parse(options.prompt);assert.deepEqual(payload.kinds,['weather','wiki']);assert.ok(payload.cards.every(c=>['weather','wiki'].includes(c.kind)));assert.match(options.instructions,/wyłączone/);}
 assert.ok(out.events.filter(e=>e.type==='stats').every(e=>e.toolCalls===4));
 for(const provider of ['openrouter','google']){
  const request=out.events.filter(e=>e.type==='summary-request'&&e.provider===provider).at(-1).request;
  assert.equal(request.attempted,true);assert.deepEqual(request.input,JSON.parse(app.models.find(m=>m.model.provider===provider).prompt));
  assert.ok(!JSON.stringify(request).includes('test-key'));assert.ok(!('headers'in request));assert.ok(!('instructions'in request));
 }
});
test('wybrane źródła: Ponów podsumowanie respektuje zestaw kart, walidacja odrzuca nadmiar i pusty zestaw',async()=>{
 const app=await setup();const initial=await app.post({cities:['Lizbona'],date:app.date,providers:[],kinds:['wiki']});
 const cards=initial.events.filter(e=>e.type==='card').map(e=>e.card);assert.equal(cards.length,1);
 const before=app.calls.length;
 const body={action:'retry-summary',cities:['Lizbona'],date:app.date,provider:'google',kinds:['wiki'],cards};
 const out=await app.post(body);assert.equal(out.response.status,200);assert.equal(app.calls.length,before);assert.equal(app.models.length,1);
 assert.deepEqual(JSON.parse(app.models[0].prompt).kinds,['wiki']);assert.equal(out.events.find(e=>e.type==='stats').toolCalls,0);
 for(const kinds of [[],['wiki','wiki'],['notes'],['wiki','air']]){
  if(kinds.length===2&&kinds[1]==='air'){assert.equal((await app.post({...body,kinds})).response.status,400);continue;}
  assert.equal((await app.post({cities:['Lizbona'],date:app.date,kinds})).response.status,400);
 }
});

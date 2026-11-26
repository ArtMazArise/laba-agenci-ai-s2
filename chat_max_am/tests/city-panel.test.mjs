import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { readFile } from 'node:fs/promises';
async function load(path, context = vm.createContext({}), cache = new Map()) {
  if (cache.has(path)) return cache.get(path);
  if (path.endsWith('.json')) {
    const data = JSON.parse(await readFile(new URL(path), 'utf8'));
    const mod = new vm.SyntheticModule(['default'], function () { this.setExport('default', data); }, { context });
    cache.set(path, mod); return mod;
  }
  const source = await readFile(new URL(path), 'utf8');
  const mod = new vm.SourceTextModule(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText, { context });
  cache.set(path, mod);
  await mod.link((specifier) => load(new URL(specifier.endsWith('.json') ? specifier : `${specifier}.ts`, path).href, context, cache));
  return mod;
}
const cities = await load(new URL('../lib/city-options.ts', import.meta.url).href); await cities.evaluate();
const copy = await load(new URL('../lib/dashboard-copy.ts', import.meta.url).href); await copy.evaluate();
test('miasta: pełna lista, bez duplikatów, polskie znaki i angielskie aliasy', () => {
  const { cityOptions, filterCityOptions } = cities.namespace;
  assert.ok(cityOptions.length > 400);
  assert.equal(new Set(cityOptions.map(x => x.value)).size, cityOptions.length);
  assert.ok(cityOptions.every(x => x.value.length <= 80));
  for (const [query, name] of [['lodz', 'Łódź'], ['wro', 'Wrocław'], ['Lisbon', 'Lizbona'], ['Warsaw', 'Warszawa']]) assert.ok(filterCityOptions(query).some(x => x.name === name), query);
  assert.equal(filterCityOptions('').length, cityOptions.length);
  assert.equal(filterCityOptions('Xyzabcowo').length, 0);
});
test('kopia całości zawiera oba miasta, źródła, błędy i statystyki bez wymyślonych danych', () => {
  const data = { cards: [
    { city: 'Radom, Polska', kind: 'weather', status: 'ok', text: 'Temperatura 5°C', sources: [{title:'Źródło',url:'https://example.org/weather'}], fetchedAt:'2026-11-26T10:00:00Z' },
    { city: 'Lizbona, Portugalia', kind: 'air', status: 'error', text: 'Brak danych — spróbuj odświeżyć', sources: [], fetchedAt:'' }
  ], date:'2026-11-27', summary:'Nie porównuję brakujących danych.', model:'test-model', missing:'Brak jakości powietrza.', error:'', stats:{modelSteps:1,toolCalls:10,elapsedMs:1234} };
  const text = copy.namespace.copyWholePanel(data);
  for (const part of ['Radom','Lizbona','2026-11-27','Temperatura 5°C','Brak danych','test-model','narzędzia: 10','1.23 s','Europe/Warsaw']) assert.ok(text.includes(part), part);
  assert.equal(text.includes('https://'), false);
  assert.equal(copy.namespace.copyWholePanel({...data,cards:[],summary:'',error:''}), '');
});
test('kopia z JSON zachowuje prawdziwe dane, błędy i stany oraz nie dodaje JSON do zwykłej kopii', () => {
  const data = { cards: [{ city:'Radom', kind:'weather', status:'loading', text:'', sources:[], fetchedAt:'' }, { city:'Rzym', kind:'wiki', status:'error', text:'Źródło nie odpowiada', sources:[], fetchedAt:'' }], date:'2026-11-27', summary:'', model:null, missing:'Brak danych', error:'Przerwane połączenie' };
  const text = copy.namespace.copyWholePanel(data, true);
  const json = JSON.parse(text.split('\n\nJSON:\n')[1]);
  assert.deepEqual(json.cities, ['Radom', 'Rzym']);
  assert.deepEqual(json.cards, data.cards);
  assert.equal(json.date, data.date);
  assert.equal(json.error, data.error);
  assert.equal(json.model, null);
  assert.equal(json.summary, null);
  assert.equal(json.stats, null);
  assert.equal(copy.namespace.copyWholePanel(data).includes('\nJSON:'), false);
  assert.equal(copy.namespace.copyWholePanel({...data,cards:[],error:''}, true), '');
});
test('kopiowanie grupuje miasto raz, pięć danych jako punkty, bez linków także w JSON', () => {
 const card = {city:'Radom, Polska',kind:'weather',status:'ok',text:'Prognoza\n\n5°C https://example.org/hidden',sources:[{title:'Open-Meteo',url:'https://example.org'}],fetchedAt:'2026-11-26T10:00:00Z'};
 const cards = [card,{...card,kind:'air',text:'AQI 32'}];
 const city = copy.namespace.copyPanelCity(cards);
 assert.equal(city.split('Radom, Polska').length-1,1);
 assert.match(city, /Radom, Polska\n- Pogoda: Prognoza 5°C\n- Jakość powietrza: AQI 32\nPobrano:/);
 assert.equal(city.includes('\n\n'),false);
 const result = copy.namespace.copyWholePanel({cards,date:'2026-11-26',summary:'Źródło https://example.org/s',model:null,missing:'',error:''},true);
 assert.equal(result.includes('https://'),false);
 const json = JSON.parse(result.split('\n\nJSON:\n')[1]);
 assert.deepEqual(json.cards[0].sources,[{title:'Open-Meteo'}]);
 assert.equal(json.cards[0].text,'Prognoza 5°C');
});
test('kopia miasta zawiera podsumowanie i statystyki, a kopia całości nie dubluje licznika', () => {
 const cards=[{city:'Radom',kind:'weather',status:'ok',text:'5°C',sources:[],fetchedAt:''}];
 const context={summary:'Dobry dzień na spacer.',model:'test-model',missing:'',error:'',stats:{modelSteps:1,toolCalls:5,elapsedMs:2000}};
 const city=copy.namespace.copyPanelCity(cards,context);
 assert.match(city,/Podsumowanie agenta: Dobry dzień na spacer/);
 assert.match(city,/Kroki modelu: 1 · narzędzia: 5/);
 const whole=copy.namespace.copyWholePanel({...context,cards,date:'2026-11-26'});
 assert.equal(whole.split('Kroki modelu:').length-1,1);
});
test('kopie miasta i całości zawierają oba podsumowania, ich błędy i informację o nieaktualności', () => {
 const cards=[{city:'Radom',kind:'weather',status:'ok',text:'5°C',sources:[],fetchedAt:''}];
 const analyses=[{provider:'openrouter',summary:'Spacer możliwy.',model:'model-a',error:'',stats:{modelSteps:1,toolCalls:5,elapsedMs:1000},stale:true},{provider:'google',summary:'',model:null,error:'Model jest niedostępny.'}];
 const context={summary:'',model:null,missing:'',error:'',analyses};
 const city=copy.namespace.copyPanelCity(cards,context);
 for(const part of ['MAX · OpenRouter','MAX · Gemini','Spacer możliwy.','Model jest niedostępny.','sprzed ponowienia karty','Kroki modelu: 1']) assert.ok(city.includes(part),part);
 const whole=copy.namespace.copyWholePanel({...context,cards,date:'2026-11-26'},true);
 const json=JSON.parse(whole.split('\n\nJSON:\n')[1]);assert.equal(json.analyses.length,2);assert.equal(json.analyses[0].stale,true);
});
test('takie same miasta: jeden wynik, pięć unikalnych kart zamiast dziesięciu', async () => {
 const types=await load(new URL('../lib/dashboard-types.ts',import.meta.url).href);await types.evaluate();
 const {sameDashboardCity,selectedDashboardCities,dashboardKinds}=types.namespace;
 assert.equal(sameDashboardCity(' Waszyngton, Stany Zjednoczone ', 'waszyngton,  Stany Zjednoczone'),true);
 const selected=selectedDashboardCities('Waszyngton, Stany Zjednoczone','Waszyngton, Stany Zjednoczone',true);
 assert.equal(selected.length,1);
 assert.equal(selected.flatMap(city=>dashboardKinds.map(kind=>`${city}:${kind}`)).length,5);
 assert.equal(selectedDashboardCities('Radom','Warszawa',true).length,2);
 assert.equal(selectedDashboardCities('Radom','Warszawa',false).length,1);
});
test('kopia JSON pojedynczej karty i AI zachowuje dane oraz statystyki, bez linków', () => {
 const card={city:'Radom',kind:'air',status:'error',text:'Brak danych',sources:[{title:'Źródło',url:'https://example.org'}],fetchedAt:''};
 const cardCopy=copy.namespace.copyPanelCard(card,true);
 const json=JSON.parse(cardCopy.split('\nJSON:\n')[1]);
 assert.equal(json.kind,'air');assert.equal(json.status,'error');assert.equal(json.text,'Brak danych');assert.equal(cardCopy.includes('https://'),false);
 const analysis={provider:'google',summary:'Porównanie miast.',model:'test-model',error:'',stats:{modelSteps:1,toolCalls:10,elapsedMs:1000}};
 const output=JSON.parse(copy.namespace.copyPanelAnalyses([analysis],true).split('\nJSON:\n')[1]);
 assert.equal(output.provider,'google');assert.equal(output.stats.toolCalls,10);
});
test('katalog: wszystkie 50 stolic stanów USA oraz duże i znane miasta, bez dublowania państw i miast Polski', async () => {
 const source=JSON.parse(await readFile(new URL('../config/city-regions.json',import.meta.url),'utf8'));
 const stateCapitals=source.cities.filter(city=>city.countryCode==='US'&&city.featureCode==='PPLA');
 assert.equal(new Set(stateCapitals.map(city=>city.regionCode)).size,50);
 assert.ok(source.cities.filter(city=>city.featureCode==='PPLA').length>=3400);
 const {cityOptions,filterCityOptions}=cities.namespace;
 assert.ok(cityOptions.length>3900);
 for(const name of ['Los Angeles','Las Vegas','San Francisco','Chicago','Miami','Orlando','Beverly Hills','Key West','Aspen','Sacramento','Albany','Annapolis','Monachium','Sydney']) assert.ok(cityOptions.some(city=>city.name===name),name);
 assert.equal(cityOptions.filter(city=>city.name==='Warszawa'&&city.countryCode==='PL').length,1);
 for(const city of stateCapitals) assert.ok(cityOptions.some(option=>option.countryCode==='US' && [option.name,...option.aliases].includes(city.name)),city.name);
 assert.ok(filterCityOptions('Los Angeles Kalifornia').some(city=>city.name==='Los Angeles'));
 assert.ok(filterCityOptions('Springfield Illinois').some(city=>city.value==='Springfield, Illinois, US'));
 assert.ok(filterCityOptions('Springfield Missouri').some(city=>city.value==='Springfield, Missouri, US'));
 assert.ok(filterCityOptions('Springfield Massachusetts').some(city=>city.value==='Springfield, Massachusetts, US'));
 assert.equal(cityOptions.filter(city=>city.name==='Waszyngton'&&city.countryCode==='US').length,1);
});
test('geokodowanie: region i kraj rozdzielone, stara składnia bez zmian', async () => {
 const geo=await load(new URL('../lib/geocoding.ts',import.meta.url).href);await geo.evaluate();
 assert.equal(geo.namespace.cityGeocodingParams('Springfield, Illinois, US').name,'Springfield, Illinois');
 assert.equal(geo.namespace.cityGeocodingParams('Springfield, Illinois, US').countryCode,'US');
 assert.equal(geo.namespace.cityGeocodingParams('Radom, Polska').name,'Radom, Polska');
 assert.equal(geo.namespace.cityGeocodingParams('Radom, Polska').countryCode,undefined);
});

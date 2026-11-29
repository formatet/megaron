import test from 'node:test';
import assert from 'node:assert/strict';
import { State } from '../../state.js';
State.TICK_SECONDS=60;
import { warehouseHTML } from './city_warehouse.js';
import { productionSectionsHTML } from './city_production.js';
import { readFileSync } from 'node:fs';
const pd=(extra={})=>({forecast:{food:{net:-0.5,days:104.8,flows:[]}},food:{coverage_ticks:240,food_net_per_tick:1,herd:{count:40,cap:50}},...extra});
const good=(key,name,amount,cap=0)=>({key,name,amount,cap});
const goods=[good('timber','Timber',120,0),good('grain','Grain',463.9,2000),good('fish','Fish',88.8,2000),good('oil','Oil',15.9,2000),
 good('bronze','Bronze',7,0),good('stone','Stone',300,300),good('wine','Wine',0,0),good('livestock','Livestock',40,0),good('copper','Copper',9,1000)];
const labels=html=>[...html.matchAll(/sr-label">([^<]*)</g)].map(m=>m[1]);

test('Warehouse: food with granary cap, herd with pen cap, goods alphabetical with caps',()=>{
 const html=warehouseHTML(pd(),goods);
 assert.match(html,/Food<\/span><span class="sr-val neg">\u22120.5 per game day · lasts 104.8 game days/);
 assert.doesNotMatch(html,/240|Food for/,'the people-only coverage is not shown');
 assert.match(html,/Grain<\/span><span class="sr-val">463 \/ 2,000/);
 assert.match(html,/Fish<\/span><span class="sr-val">88 \/ 2,000/);
 assert.match(html,/Herd 40 \/ 50/);
 const goodsPart=html.split('dsec-title">Goods')[1];
 assert.deepEqual(labels(goodsPart),['Bronze','Copper','Stone','Timber'],'alphabetical, no food, no livestock, no zero amounts');
 assert.match(goodsPart,/Copper<\/span><span class="sr-val">9 \/ 1,000/);
 assert.match(goodsPart,/Timber<\/span><span class="sr-val">120</);
 assert.doesNotMatch(html,/ticks/);
 assert.match(html,/openCodex\('granary'\)/);
});
test('Warehouse: a store at its cap is marked full with the shared class',()=>{
 const html=warehouseHTML(pd(),goods);
 assert.match(html,/stat-row wh-full[^>]*><span class="sr-label">Stone<\/span><span class="sr-val">300 \/ 300 · full/);
 assert.equal((html.match(/wh-full/g)||[]).length,1);
 assert.match(readFileSync(new URL('../../../../megaron.css',import.meta.url),'utf8'),/\.wh-full\b/,'class exists in megaron.css');
});
test('Warehouse: empty city says so instead of rendering nothing',()=>{
 const html=warehouseHTML({},[]);
 assert.match(html,/No food stored/);assert.match(html,/No goods stored/);assert.doesNotMatch(html,/Herd/);
});
test('Warehouse: tab exists in City, between Production and Buildings',()=>{
 const src=readFileSync(new URL('./city.js',import.meta.url),'utf8');
 assert.match(src,/data-tab="produktion">Production<\/button>\s*<button class="dtab" data-tab="forrad">Warehouse<\/button>\s*<button class="dtab" data-tab="byggnader"/);
 assert.match(src,/id="ctab-forrad"/);
 assert.doesNotMatch(productionSectionsHTML({is_capital:false}),/Food for/);
});
test('Garrison: Recruit link opens War on the Recruit tab for that city',async()=>{
 const city=readFileSync(new URL('./city.js',import.meta.url),'utf8');
 assert.match(city,/Whole forces in[^`]*onclick="warOpenRecruit\('\$\{esc\(capital\.id\)\}'\)">Recruit<\/button>/);
 const opened=[];
 const noopEl=new Proxy({}, {get:(_t,k)=>k==='style'?{}:()=>noopEl,set:()=>true});
 globalThis.window={openDrawer:n=>opened.push(n),closeDrawer:n=>opened.push('close-'+n),addEventListener(){},matchMedia:()=>({matches:false,addEventListener(){}})};
 globalThis.document={getElementById:()=>noopEl,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},createElement:()=>noopEl};
 globalThis.localStorage={getItem:()=>null,setItem(){}};globalThis.ResizeObserver??=class{observe(){}};
 const {warOpenRecruit,loadWarDrawer}=await import('./war.js');
 State.WORLD_ID='w';State.provinceData=[{id:'a',own:true,is_capital:true,name:'A'},{id:'b',own:true,name:'B'}];
 warOpenRecruit('b');
 assert.deepEqual(opened,['close-city','war']);
 const active=[];
 const tabs=['army','recruit','movements'].map(t=>({dataset:{tab:t},classList:{toggle:(c,on)=>on&&active.push(t),remove(){},add(){}},addEventListener(){}}));
 const bodyEl={innerHTML:'',querySelector:()=>null,querySelectorAll:q=>q==='.dtab'?tabs:[]};
 const els={};
 document.getElementById=k=>k==='war-body'?bodyEl:(els[k]||={style:{},innerHTML:'',classList:{toggle(){}},dataset:{}});
 globalThis.fetch=async()=>new Response("{}",{status:500});
 await loadWarDrawer().catch(()=>{});
 assert.deepEqual(active,["recruit"],"War opens on the Recruit tab");
});
test('Warehouse: net per game day per good, food runway from the forecast, steady food says so',()=>{
 const fc={goods:[{good_key:'grain',net:-3.04},{good_key:'timber',net:2}],food:{days:18.2,net:-3,flows:[{label:'Army rations',amount:-2},{label:'Citizens\' meals',amount:-1}]}};
 let html=warehouseHTML(pd({forecast:fc}),goods);
 assert.match(html,/Food<\/span><span class="sr-val neg">\u22123 per game day · lasts 18.2 game days/);
 assert.match(html,/Grain<\/span><span class="sr-val">463 \/ 2,000 · \u22123 per game day/);
 assert.match(html,/Timber<\/span><span class="sr-val">120 · \+2 per game day/);
 assert.match(html,/Army rations<\/span><span class="sr-val neg">−2/);
 html=warehouseHTML(pd({forecast:{goods:[],food:{days:null,net:1.5,flows:[]}}}),goods);
 assert.match(html,/Food<\/span><span class="sr-val">\+1.5 per game day</);
 assert.doesNotMatch(html,/lasts|game days</,'not running down: no day count at all');
 assert.doesNotMatch(html,/indefinitely/);
});

test('Warehouse: the Storehouse row is "Stores X / Y"; its goods carry no cap of their own',()=>{
 const sg=[{...good('stone','Stone',300,500),stored_in:'storehouse'},{...good('timber','Timber',120,500),stored_in:'storehouse'},good('grain','Grain',10,2000)];
 const html=warehouseHTML(pd({storehouse:{level:0,capacity:500,amount:420}}),sg);
 const goodsPart=html.split('dsec-title">Goods')[1];
 assert.deepEqual(labels(goodsPart),['Stores','Stone','Timber']);
 assert.match(goodsPart,/Stores<\/span><span class="sr-val">420 \/ 500/);
 assert.match(goodsPart,/Stone<\/span><span class="sr-val">300</);
 assert.doesNotMatch(goodsPart,/Stone<\/span><span class="sr-val">300 \//,'a stored_in good never shows a cap');
 assert.match(goodsPart,/No Storehouse built/);
 assert.match(html,/openCodex\('storehouse'\)/);
 const built=warehouseHTML(pd({storehouse:{level:2,capacity:2500,amount:2500}}),sg);
 assert.match(built,/wh-full[^>]*><span class="sr-label">Stores<\/span><span class="sr-val">2,500 \/ 2,500 · full/);
 assert.doesNotMatch(built,/No Storehouse built/);
});

test('SMAFEL7: red (sr-val neg) marks a loss only; a positive net and a plain amount stay neutral', () => {
  const html = warehouseHTML({ forecast: { goods: [{ good_key: 'stone', net: 5.6 }, { good_key: 'timber', net: -1 }], food: { flows: [{ label: 'Production', amount: 5.6 }, { label: 'Citizens’ meals', amount: -5 }] } } },
    [{ key: 'stone', name: 'Stone', amount: 10, cap: 0 }, { key: 'timber', name: 'Timber', amount: 3, cap: 0 }]);
  assert.match(html, /sr-val neg">−5</);
  assert.match(html, /sr-val">\+5\.6</);
  assert.match(html, /Timber<\/span><span class="sr-val neg">/);
  assert.match(html, /Stone<\/span><span class="sr-val">/);
});

test('F: per-good food rows are never red; only the Food line is, and only when food runs down', () => {
  const goods = [{ key: 'grain', name: 'Grain', amount: 50, cap: 100 }, { key: 'fish', name: 'Fish', amount: 20, cap: 100 }];
  const pd = (net) => ({ forecast: { goods: [{ good_key: 'grain', net: -5.9 }, { good_key: 'fish', net: 6.4 }], food: { net, days: net < 0 ? 8 : null, flows: [] } } });
  const up = warehouseHTML(pd(0.5), goods);
  assert.doesNotMatch(up, /sr-val neg/);
  const down = warehouseHTML(pd(-0.5), goods);
  assert.equal((down.match(/sr-val neg/g) || []).length, 1);
  assert.match(down, /<span class="sr-label">Food<\/span><span class="sr-val neg">/);
});
test('Warehouse: Goods ends in "Send goods from this city →" for the shown city, absent without one',()=>{
 const html=warehouseHTML(pd(),goods,'province-b');
 assert.match(html.split('dsec-title">Goods')[1],/<button type="button" class="btn-small" onclick="openSendGoods\(null,'province-b'\)">Send goods from this city →<\/button><\/div>$/);
 assert.doesNotMatch(warehouseHTML(pd(),goods),/Send goods from this city/);
 assert.match(readFileSync(new URL('./city.js',import.meta.url),'utf8'),/warehouseHTML\(pd, goods, activeCitySettlement\(\)\?\.id\)/);
});
test('Warehouse: a good with no net at one decimal gets no "+0 per game day" tail',()=>{
 const html=warehouseHTML(pd({forecast:{food:{net:1,days:null,flows:[]},goods:[{good_key:'timber',net:0},{good_key:'copper',net:0.04},{good_key:'bronze',net:-0.04},{good_key:'stone',net:0.05}]}}),goods);
 assert.doesNotMatch(html,/[+−]0 per game day/);
 assert.match(html,/Timber<\/span><span class="sr-val">120<\/span>/);
 assert.match(html,/Stone<\/span><span class="sr-val">300 \/ 300 · full · \+0.1 per game day/);
});

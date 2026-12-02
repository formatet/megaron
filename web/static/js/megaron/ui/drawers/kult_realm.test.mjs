import test from 'node:test';
import assert from 'node:assert/strict';
import { realmKultHTML,prayerActionID } from './kult_realm.js';

test('three temples and two gods in different cities retain separate city actions',()=>{
 const temples=[{id:'one',name:'Stillness',god_id:'stillness',city_name:'Tylissos',province_id:'p1',settlement_id:'s1'},{id:'two',name:'Asterion',god_id:'asterion',city_name:'Amnissos',province_id:'p2',settlement_id:'s2'},{id:'three',name:'Asterion',god_id:'asterion',city_name:'Kommos',province_id:'p3',settlement_id:'s3'}].map(t=>({...t,level:1,staffed:1,capacity:2,offer:{fed:true,offering:{grain:.25}}}));
 const prayers=temples.map(t=>({id:t.god_id,settlement_id:t.settlement_id,city_name:t.city_name,temple:t.name,name:'Prayer',min_kharis:5,has_temple:true}));
 const html=realmKultHTML({temples,prayers,unbuilt_temples:[{name:'Potnia',city_name:'Kommos',province_id:'p3'}]},'temples',p=>`action:${p.id}`);
 assert.equal((html.match(/data-cult-temple=/g)||[]).length,3);
 for(const t of temples){assert.ok(html.includes(t.city_name));assert.ok(html.includes(`data-cult-staff="${t.province_id}" data-god="${t.god_id}"`));assert.ok(html.includes(`data-cult-demolish="${t.id}"`));}
 assert.ok(html.indexOf('data-cult-temple="three"')<html.indexOf('Not built'));
 assert.ok(html.includes('action:s2__asterion'));assert.ok(html.includes('action:s3__asterion'));
 assert.ok(html.includes('data-cult-panel="temples">'));assert.ok(html.includes('data-cult-panel="prayers" hidden'));
 assert.notEqual(prayerActionID(prayers[1]),prayerActionID(prayers[2]));
});

test('realm labels are escaped and absent projections do not invent kharis',()=>{
 const html=realmKultHTML({temples:[{id:'x',name:'<temple>',city_name:'<city>',offer:{}}],prayers:[],unbuilt_temples:[]});
 assert.ok(html.includes('&lt;temple&gt;'));assert.ok(html.includes('&lt;city&gt;'));assert.ok(!html.includes('Kharis 0'));
});

test('realm workforce is labelled across the realm, not here',()=>{
 const html=realmKultHTML({kharis:{temple_staffed:3,temple_capacity:6},temples:[],prayers:[],unbuilt_temples:[]});
 assert.ok(html.includes('Temple workers across your realm'));assert.ok(!html.includes('Temple workers here'));
});

test('prayer row says "Required kharis: N" and "Offering:", never the prose; the gods-weigh-gifts table is not in the panel', () => {
 const prayers=[{id:'p',settlement_id:'s',city_name:'Tylissos',temple:'Temple',name:'Vision',min_kharis:5,offering:{grain:10},effect:'x'}];
 const html=realmKultHTML({prayers,temples:[],unbuilt_temples:[],kharis:{divine_values:{bronze:37.5}}},'prayers');
 assert.match(html,/Required kharis: 5/);assert.match(html,/Offering: 10 grain/);
 assert.doesNotMatch(html,/requirement, not spent|≥5|Traditional offering|gods weigh gifts|37\.5/);
});

test('empty realm: short "No cities" / "No temples"', () => {
 const html=realmKultHTML({prayers:[],temples:[],unbuilt_temples:[]});
 assert.match(html,/>No cities</);assert.match(html,/>No temples</);assert.doesNotMatch(html,/will not climb|Found a city/);
});

test('temple row: Reference/Stock/Next gift only; no Alternatives, weight or tithe prose', () => {
 const t={id:'t',name:'Potnia',city_name:'C',province_id:'p',level:1,staffed:1,capacity:2,offer:{required_goods:{grain:1},alternatives:{fish:2},stock:{grain:5},fed:true,offering:{grain:1},weight:3,effective_weight:2.5,paid_fraction:1,parts:[{good:'grain',paid:true},{good:'silver',paid:false}]}};
 const html=realmKultHTML({temples:[t],prayers:[],unbuilt_temples:[]},'temples');
 assert.match(html,/Reference: 1 grain per game day/);assert.match(html,/Next gift: 1 grain/);assert.match(html,/grain: paid · silver: missing/);
 assert.doesNotMatch(html,/Alternatives|Weight|of tithe/);
});

test('rich offering: off shows a good picker and one button, on shows status and a stop button',()=>{
 const base={id:'t',name:'Potnia',god_id:'potnia',city_name:'Knossos',province_id:'p',level:1,staffed:2,capacity:2};
 const off=realmKultHTML({temples:[{...base,offer:{parts:[{good:'grain',paid:true}],stock:{grain:5,fish:3,incense:0}}}]},'temples');
 assert.ok(off.includes('data-cult-rich-on="t"'));
 assert.ok(off.includes('<option value="fish">')&&!off.includes('<option value="incense">'));
 assert.ok(!off.includes('data-cult-rich-off'));
 const paid=realmKultHTML({temples:[{...base,offer:{parts:[{good:'grain',paid:true}],stock:{fish:3},rich_offering_good:'fish',rich_offering_amount:.0625,rich_offering_paid:true}}]},'temples');
 assert.ok(paid.includes('data-cult-rich-off="t"')&&paid.includes('Rich offering: 0.063 fish — paid, +50%'));
 const missing=realmKultHTML({temples:[{...base,offer:{parts:[{good:'grain',paid:true}],stock:{},rich_offering_good:'fish',rich_offering_amount:.0625,rich_offering_paid:false}}]},'temples');
 assert.ok(missing.includes('fish — not paid'));
});

test('L: an unbuilt temple row carries the god domain, cost and build time', async () => {
  const { templeInfoLine } = await import('../build_rows.js');
  const cat = [{ type: 'temple', costs: { timber: 10, stone: 20 }, duration_game_days: 6 }];
  const line = templeInfoLine('potnia', cat);
  assert.match(line, /^Mistress of animals and the sea · 20 stone 10 timber · 6 game days/);
  assert.equal(templeInfoLine('potnia', null), 'Mistress of animals and the sea');
  const html = realmKultHTML({ unbuilt_temples: [{ god_id: 'potnia', name: 'Temple of Potnia', city_name: 'Pylos', province_id: 'p' }] }, 'temples', undefined, g => templeInfoLine(g, cat));
  assert.match(html, /build-row-sub">Mistress of animals/);
});

test('temple stock: one decimal, rounded down, only goods held (prov 6)', () => {
 const t={id:'t',name:'Potnia',city_name:'C',province_id:'p',level:1,staffed:1,capacity:2,offer:{required_goods:{grain:1},stock:{bronze:0,cedar:0,timber:29.21,grain:4.99},parts:[]}};
 const html=realmKultHTML({temples:[t],prayers:[],unbuilt_temples:[]},'temples');
 assert.match(html,/Stock: 4\.9 grain, 29\.2 timber</);
 assert.doesNotMatch(html,/bronze|cedar/);
 const empty=realmKultHTML({temples:[{...t,offer:{...t.offer,stock:{timber:0}}}],prayers:[],unbuilt_temples:[]},'temples');
 assert.match(empty,/Stock: nothing</);
});

test('built temple: Manage in City carries the city and god for the worker row (prov 6)', () => {
 const t={id:'t',name:'Potnia',god_id:'potnia',city_name:'C',province_id:'p1',level:1,staffed:0,capacity:2,offer:{parts:[]}};
 const html=realmKultHTML({temples:[t],prayers:[],unbuilt_temples:[{name:'Poseidon',city_name:'C',province_id:'p1',god_id:'poseidon'}]},'temples');
 assert.ok(html.includes('data-cult-staff="p1" data-god="potnia">Manage in City'));
 assert.ok(html.includes('data-cult-city="p1">Open City to build'));
});

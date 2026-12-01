import test from 'node:test';
import assert from 'node:assert/strict';

// citygrid.js imports api.js/state.js, whose import graph touches browser
// globals at module load — same stub-then-dynamic-import trick as
// report.test.mjs and marchctx.test.mjs.
const noopEl = new Proxy({}, {
  get: (_t, k) => (k === 'style' ? {} : (k === 'value' ? '' : () => noopEl)),
  set: () => true,
});
globalThis.document ??= {
  addEventListener() {},
  getElementById: () => noopEl,
  createElement: () => noopEl,
  querySelector: () => noopEl,
  querySelectorAll: () => [],
  body: noopEl,
};
globalThis.window ??= { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };

const { placementOutcome, refusalText, selectionKey, takeLabel, goodRowHTML, cityBuildingsHTML,placementTargetKey, sortGoods, shipyardShareNote, hexWorkersLine, ratesWithPlacements, syncFreeToWork, placesNote, freeHint } = await import('./citygrid.js');

// The refusal sentences below are copied verbatim from the server
// (api/handlers/settlement_placement.go) — they are the actual bodies this
// endpoint returns, not invented fixtures. If the server rewords one, these
// tests keep passing (the point is that whatever it says reaches the player),
// but the strings document what a player really sees.
const POOL_EMPTY = 'no citizens left in the pool — every citizen is already placed';
const FOG        = "that hex hasn't been scouted yet — fog-of-war hexes can't be staffed";
const NO_OPTION  = 'this hex has no production option for that good';
const FULLY      = 'this hex is fully staffed for that good';

// playerError capitalises a rule refusal and gives it a full stop; the words stay the server's.
const polish = (t) => { const c = t[0].toUpperCase() + t.slice(1); return /[.!?]$/.test(c) ? c : c + '.'; };
const refuse = (status, error) => ({ ok: false, status, json: async () => ({ error }) });
const accept = (body = {}) => ({ ok: true, status: 200, json: async () => body });

const HEX = { target_kind: 'hex', hex_ordinal: 5 };
const base = (fetchImpl) => ({
  placementsURL: '/api/v1/worlds/W/provinces/P/placements',
  targetBody: HEX, good: 'grain', cap: 4, fetchImpl,
});

// ── The bug this slice closes ────────────────────────────────────────────────
// doAction awaited every fetch without reading res.ok, so a refusal and a
// success were indistinguishable: click +1, nothing moves, nothing is said.

test('CG1: a refused +1 carries the server\'s own reason, and does NOT count as a change', async () => {
  const out = await placementOutcome('place1', base(async () => refuse(409, POOL_EMPTY)));
  assert.equal(out.refusal, polish(POOL_EMPTY), 'the pool refusal must reach the player verbatim');
  assert.equal(out.changed, false, 'nothing changed server-side, so nothing to re-render');
});

test('CG2: each distinct server refusal surfaces as itself — not one generic line', async () => {
  const seen = [];
  for (const [status, msg] of [[403, FOG], [422, NO_OPTION], [409, FULLY]]) {
    const out = await placementOutcome('place1', base(async () => refuse(status, msg)));
    seen.push(out.refusal);
  }
  assert.deepEqual(seen, [FOG, NO_OPTION, FULLY].map(polish));
  assert.equal(new Set(seen).size, 3, 'three different situations must read as three different lines');
});

test('CG3: a successful +1 reports a change and says nothing', async () => {
  const out = await placementOutcome('place1', base(async () => accept()));
  assert.equal(out.changed, true);
  assert.equal(out.refusal, null);
});

// ── Fill ────────────────────────────────────────────────────────────────────

test('CG4: Fill that places nothing at all explains why (the old code broke out silently)', async () => {
  const out = await placementOutcome('fill', base(async () => refuse(409, POOL_EMPTY)));
  assert.equal(out.refusal, polish(POOL_EMPTY));
  assert.equal(out.changed, false);
});

test('CG5: Fill that places some then hits the cap stays quiet — the pips moved, that IS the feedback', async () => {
  let n = 0;
  const out = await placementOutcome('fill', base(async () => (++n <= 2 ? accept() : refuse(409, FULLY))));
  assert.equal(out.changed, true, 'two citizens were placed, so the grid must re-render');
  assert.equal(out.refusal, null, 'a partial fill is not a silent failure — do not nag');
});

test('CG6: Fill respects cap as its loop guard', async () => {
  let calls = 0;
  await placementOutcome('fill', { ...base(async () => { calls++; return accept(); }), cap: 3 });
  assert.equal(calls, 3);
});

// ── Unplace ─────────────────────────────────────────────────────────────────

test('CG7: −1 deletes the matching ordinal and reports a change', async () => {
  const urls = [];
  const out = await placementOutcome('unplace1', base(async (url, opts) => {
    urls.push((opts && opts.method) || 'GET');
    if (!opts) return accept({ placements: [{ good_key: 'grain', hex_ordinal: 5, gubbe_ordinal: 7 }] });
    return accept();
  }));
  assert.equal(out.changed, true);
  assert.equal(out.refusal, null);
  assert.deepEqual(urls, ['GET', 'DELETE']);
});

test('CG8: −1 with no matching citizen says so and refreshes instead of doing nothing', async () => {
  const out = await placementOutcome('unplace1', base(async (url, opts) =>
    opts ? accept() : accept({ placements: [] })));
  assert.match(out.refusal, /No citizen of yours/);
  assert.equal(out.refresh, true, 'a stale grid must be refreshed, not left as-is');
  assert.equal(out.changed, false);
});

test('CG9: a failed DELETE is reported, not swallowed', async () => {
  const out = await placementOutcome('unplace1', base(async (url, opts) =>
    opts ? refuse(403, 'not your settlement')
         : accept({ placements: [{ good_key: 'grain', hex_ordinal: 5, gubbe_ordinal: 7 }] })));
  assert.equal(out.refusal, 'Not your settlement.');
  assert.equal(out.changed, false);
});

// ── refusalText robustness ──────────────────────────────────────────────────

test('CG10: an empty or non-JSON error body still produces a line, never blank silence', async () => {
  const text = await refusalText({ ok: false, status: 502, json: async () => { throw new SyntaxError('no body'); } });
  assert.match(text, /could not do that just now/);
  assert.notEqual(text.trim(), '');
});

test('CG11: an expired session reads as the server\'s own sentence, not "error 401"', async () => {
  // auth.SessionExpiredMessage — the API middleware's 401 body since 2026-09-23.
  const msg = 'Your session has expired — reload the page to log in again.';
  const text = await refusalText({ ok: false, status: 401, json: async () => ({ error: msg }) });
  assert.equal(text, msg);
});

// ── Keeping the panel open across a re-render ───────────────────────────────
// +1/−1 used to close the panel the player was clicking in: the re-render
// rebuilt the whole widget and the detail pane fell back to its empty state.
// selectionKey is what lets the restore path find the same hex again.

test('CG12: the city centre and a hex are never confused for one another', () => {
  assert.equal(selectionKey({ dataset: { target: 'city' } }), 'city');
  assert.equal(selectionKey({ dataset: { target: 'hex', ordinal: '5' } }), 'hex:5');
  assert.notEqual(selectionKey({ dataset: { target: 'city' } }),
                  selectionKey({ dataset: { target: 'hex', ordinal: '5' } }));
});

test('CG13: two different hexes get different keys — a restore must not land on the wrong one', () => {
  const keys = ['1', '5', '18'].map(o => selectionKey({ dataset: { target: 'hex', ordinal: o } }));
  assert.equal(new Set(keys).size, 3);
});

test('CG14: the key survives a round trip through a re-rendered element with the same identity', () => {
  // The restore matches on key, not on object identity — the <g> after a
  // re-render is a different element carrying the same dataset.
  const before = { dataset: { target: 'hex', ordinal: '12' } };
  const afterRerender = { dataset: { target: 'hex', ordinal: '12' } };
  assert.equal(selectionKey(before), selectionKey(afterRerender));
});

test('CG15: a missing or dataset-less element yields null, so nothing is restored rather than throwing', () => {
  assert.equal(selectionKey(null), null);
  assert.equal(selectionKey({}), null);
});

test('CG11: insufficient_goods is delegated to formatApiError, the same helper every other surface uses', async () => {
  const text = await refusalText({
    ok: false, status: 422,
    json: async () => ({ error: 'insufficient_goods', missing: [{ good: 'timber', need: 12.4, have: 3.02 }] }),
  });
  assert.match(text, /timber 12 needed, 3 in store/);
});

test('takeLabel says what taking does, building part only when one stands there', () => {
  assert.equal(
    takeLabel({ held_by: 'Petras', takeable: true, held_workers: 3, held_building: { type: 'farm', level: 2 } }),
    "Take: Petras's 3 workers go home, its Farm becomes yours",
  );
  assert.equal(
    takeLabel({ held_by: 'Petras', takeable: true, held_workers: 1 }),
    "Take: Petras's 1 worker goes home",
  );
  assert.equal(takeLabel({ held_by: 'Petras', takeable: false, held_workers: 3 }), null);
  assert.equal(takeLabel({}), null);
});

// Delad catchment: on a hex another city holds, `placed` is that city's
// occupancy (it reads full), but none of those gubbar are yours — −1 must be
// disabled, or it promises an unplace the server has nothing to do for.
test('CG16: −1 is disabled on a held hex where none of the gubbar are yours', () => {
  const hex = { target_kind: 'hex', hex_ordinal: 12 };
  const held = goodRowHTML(hex, { good_key: 'fish', rate_per_tick: 1, cap: 2, placed: 2, marginal_yield: 0 }, null);
  assert.match(held, /data-verb="unplace1" disabled/);
  const own = goodRowHTML(hex, { good_key: 'fish', rate_per_tick: 1, cap: 2, placed: 2, placed_ordinals: [3], marginal_yield: 0 }, null);
  assert.doesNotMatch(own, /data-verb="unplace1" disabled/);
});

// Fishing capacities arrive from economy, including a locked deep-water hex.
test('CG fishing: zero places disables adding; coast, bay and harbour capacities and yields are server values', () => {
  const target = { target_kind: 'hex', hex_ordinal: 8 };
  const row = (cap, yieldPerWorker) => goodRowHTML(target, {
    good_key: 'fish', cap, placed: 0, placed_ordinals: [],
    rate_per_tick: 0, marginal_yield: yieldPerWorker,
  });
  const locked = row(0, 0);
  assert.match(locked, /data-verb="place1" disabled/);
  assert.match(locked, /data-verb="fill" disabled/); // kept in place, disabled: buttons never shift under the finger
  assert.doesNotMatch(locked, /gubbe-pip/);
  for (const [cap, rate] of [[2, 1], [2, 2], [1, 1], [4, 1]]) {
    const html = row(cap, rate);
    assert.equal((html.match(/class="gubbe-pip empty"/g) || []).length, cap);
    assert.match(html, new RegExp('\\+' + rate.toString().replace('.', '\\.') + ' per game day next'));
    assert.doesNotMatch(html, /data-verb="place1" disabled/);
  }
});

test('ORDER15: two temples are two named cards and each staffing target carries its god', () => {
  const good = { good_key: 'cult', staffing_only: true, cap: 2, placed: 0, placed_ordinals: [] };
  const html = cityBuildingsHTML([
    { building_type: 'temple', god_id: 'potnia', name: 'Temple of Potnia', level: 1, goods: [good] },
    { building_type: 'temple', god_id: 'velchanos', name: 'Temple of Velchanos', level: 1, goods: [good] },
  ]);
  assert.match(html, /Temple of Potnia L1/);
  assert.match(html, /Temple of Velchanos L1/);
  assert.match(html, /&quot;god&quot;:&quot;potnia&quot;/);
  assert.match(html, /&quot;god&quot;:&quot;velchanos&quot;/);
  assert.doesNotMatch(cityBuildingsHTML([{ building_type: 'farm', level: 1, goods: [good] }]), /god/);
});

test('ORDER15: staffing posts god and -1 removes a worker at that god\'s temple only', async () => {
  const bodies = [];
  const target = { target_kind: 'building', building_type: 'temple', god: 'velchanos' };
  await placementOutcome('place1', { placementsURL: 'u', targetBody: target, good: 'cult', cap: 2,
    fetchImpl: async (url, opts) => { bodies.push(JSON.parse(opts.body)); return accept(); } });
  assert.equal(bodies[0].god, 'velchanos');
  const urls = [];
  const out = await placementOutcome('unplace1', { placementsURL: 'u', targetBody: target, good: 'cult', cap: 2,
    fetchImpl: async (url, opts) => {
      urls.push(url);
      if (!opts) return accept({ placements: [
        { good_key: 'cult', building_type: 'temple', god_id: 'potnia', gubbe_ordinal: 1 },
        { good_key: 'cult', building_type: 'temple', god_id: 'velchanos', gubbe_ordinal: 9 }] });
      return accept();
    } });
  assert.equal(out.changed, true);
  assert.equal(urls[1], 'u/9');
});

test('ORDER28: shipyard staffing shows its pace (1x-3x) and preserves temple labels',()=>{
 const goods=placed=>[{good_key:'shipbuilding',staffing_only:true,cap:3,placed,placed_ordinals:placed?[1]:[]}];
 const empty=cityBuildingsHTML([{building_type:'shipyard',level:1,goods:goods(0)}]);
 assert.match(empty,/waiting for shipyard workers/);
 assert.match(empty,/0 shipyard workers/);
 assert.doesNotMatch(empty,/Devotion|temple workers|per game day/);
 const working=cityBuildingsHTML([{building_type:'shipyard',level:1,goods:goods(1)}]);
 assert.match(working,/1x working pace/);
 const three=cityBuildingsHTML([{building_type:'shipyard',level:3,goods:[{good_key:'shipbuilding',staffing_only:true,cap:3,placed:3,placed_ordinals:[1,2,3]}]}]);
 assert.match(three,/3x working pace/);
});

test('workshop staffing: builders set the pace, base pace 1x without them',()=>{
 const goods=placed=>[{good_key:'building',staffing_only:true,cap:3,placed,placed_ordinals:placed?[1,2].slice(0,placed):[]}];
 const none=cityBuildingsHTML([{building_type:'workshop',level:1,goods:goods(0)}]);
 assert.match(none,/Construction/);
 assert.match(none,/base building pace 1x/);
 assert.doesNotMatch(none,/Devotion|temple workers|shipyard/);
 const two=cityBuildingsHTML([{building_type:'workshop',level:2,goods:goods(2)}]);
 assert.match(two,/2 builders/);
 assert.match(two,/2x building pace/);
});

test('ORDER30: server workplace options without market render only assignable workplaces', () => {
  // The server omits market from placement-options. Keep the renderer generic:
  // a market remains a building, but is not a staffing destination.
  const options = { buildings: [
    { building_type: 'shipyard', level: 1, goods: [
      { good_key: 'shipbuilding', staffing_only: true, cap: 3, placed: 1, placed_ordinals: [7] },
    ] },
    { building_type: 'foundry', level: 1, goods: [
      { good_key: 'bronze', cap: 3, placed: 0, placed_ordinals: [], marginal_yield: 1, rate_per_tick: 0 },
    ] },
  ] };
  const html = cityBuildingsHTML(options.buildings);
  assert.doesNotMatch(html, /market|&quot;good_key&quot;:&quot;silver&quot;/);
  assert.match(html, /&quot;building_type&quot;:&quot;shipyard&quot;/);
  assert.match(html, /&quot;building_type&quot;:&quot;foundry&quot;/);
  assert.match(html, /data-good="bronze"/);
  assert.equal((html.match(/data-verb="place1"/g) || []).length, 2);
});

test('a dispatch selects the actual reached build-site ordinal, never an arbitrary hex or capital',()=>{
 const hexes=[{hex_q:0,hex_r:7,hex_ordinal:9},{hex_q:1,hex_r:7,hex_ordinal:10}];
 assert.equal(placementTargetKey(hexes,{q:0,r:7}),'hex:9');
 assert.equal(placementTargetKey(hexes,{q:1,r:7}),'hex:10');
 assert.equal(placementTargetKey(hexes,{q:999,r:7}),null);
 assert.equal(placementTargetKey(hexes,null,'city'),'city');
});

test('goods are listed alphabetically by shown label, whatever order the server sends', () => {
  const g = k => ({ good_key: k, rate_per_tick: 1, cap: 2, placed: 0, marginal_yield: 1 });
  const hex = { target_kind: 'hex', hex_ordinal: 1 };
  assert.deepEqual(sortGoods([g('olive_oil'), g('fish'), g('grain'), g('barley')], hex).map(x => x.good_key),
    ['barley', 'fish', 'grain', 'olive_oil']);
  const html = cityBuildingsHTML([{ building_type: 'farm', level: 1, goods: [g('wine'), g('grain'), g('barley')] }]);
  const order = [...html.matchAll(/data-good="([a-z_]+)"/g)].map(m => m[1]);
  assert.deepEqual(order, ['barley', 'grain', 'wine']);
});

test('shipyardShareNote says how the yard divides its workers, only when ships share', () => {
  assert.equal(shipyardShareNote(3, 3), '3 workers shared by 3 ships');
  assert.equal(shipyardShareNote(1, 2), '1 worker shared by 2 ships');
  assert.equal(shipyardShareNote(3, 1), '');
  assert.equal(shipyardShareNote(0, 2), '');
  assert.equal(shipyardShareNote(undefined, undefined), '');
});

test('SMAFEL1: the city panel Free to work is rewritten from the grid pool_size', () => {
  const el = { textContent: '7' };
  syncFreeToWork({ querySelector: (sel) => (sel === '#city-free-to-work .sr-val' ? el : null) }, 5);
  assert.equal(el.textContent, '5');
  syncFreeToWork({ querySelector: () => null }, 5); // no city panel open: nothing to throw
});

test('SMAFEL2: a hex names the citizens of yours standing on it, and a row with none says so plainly', () => {
  const goods = [{ good_key: 'stone', placed_ordinals: [3, 4] }, { good_key: 'timber', placed_ordinals: [5] }, { good_key: 'copper', placed_ordinals: [] }];
  assert.equal(hexWorkersLine(goods), 'Your citizens here: stone 2, timber 1');
  assert.equal(hexWorkersLine([{ good_key: 'copper' }]), '');
  const html = goodRowHTML({ target_kind: 'hex', hex_ordinal: 1 }, { good_key: 'copper', placed: 0, cap: 1, marginal_yield: 1, rate_per_tick: 0, placed_ordinals: [] });
  assert.match(html, /None of yours</);
});

test('SMAFEL6: the take button names a held building by its player-facing label, not the raw key', () => {
  const t = takeLabel({ held_by: 'Rival', takeable: true, held_workers: 1, held_building: { type: 'olive_press' } });
  assert.match(t, /its Olive Press becomes yours/);
  assert.doesNotMatch(t, /olive_press/);
});

test('placesNote says the land caps the good and what raises it, from the server numbers', () => {
  assert.equal(placesNote({ good_key: 'timber', cap: 1, placed: 1, raised_by: 'lumbermill', extra_places: 4 }),
    '1 place here, 1 worked · a Lumbermill adds 4');
  assert.equal(placesNote({ good_key: 'oil', cap: 2, placed: 0 }), '');
  const html = goodRowHTML({ target_kind: 'hex', hex_ordinal: 3 }, { good_key: 'timber', cap: 1, placed: 0, rate_per_tick: 1, marginal_yield: 1, raised_by: 'lumbermill', extra_places: 4 });
  assert.match(html, /gubbe-places-note/);
});

test('freeHint explains moving a worker only when none are free', () => {
  assert.match(freeHint({ total_gubbar: 10, pool_size: 0 }), /press −1 where they stand, then \+1 here/);
  assert.equal(freeHint({ total_gubbar: 10, pool_size: 2 }), '');
});

test('R: at phone width the hex labels are at least 11px on screen and the goods-count line is dropped', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../../../megaron.css', import.meta.url), 'utf8');
  const m = css.match(/@media \(max-width: 480px\) \{\s*\.gubbe-hex-label \{ font-size: (\d+)px;[\s\S]*?\.gubbe-hex-sub \{ display: none; \}/);
  assert.ok(m, 'phone rule present');
  assert.ok(Number(m[1]) * 0.87 >= 11, 'label font x the grid scale (0.87) is at least 11px');
  assert.match(goodRowHTML({ target_kind: 'hex', hex_ordinal: 1 }, { good_key: 'grain', cap: 1, placed: 0, rate_per_tick: 1, marginal_yield: 1 }), /gubbe-actions/);
});

test('hex row rate says it is for this hex, not the city, and carries no inline colour', () => {
  const html = goodRowHTML({ target_kind: 'hex', hex_ordinal: 8 }, { good_key: 'grain', cap: 2, placed: 1, placed_ordinals: [1], rate_per_tick: 2.5, marginal_yield: 1 });
  assert.match(html, /2\.5 per game day on this hex/);
  assert.doesNotMatch(html, /per game day total|color:var\(--text-dim\)">[^<]*per game day on/);
});

test('prov 4: a placement refusal sits under the clicked row, not at the bottom of the panel', async () => {
  const { insertGridNote } = await import('./citygrid.js');
  const log = [];
  const node = name => ({ name, isConnected: true, after: el => log.push(`${el.name} after ${name}`) });
  const detail = { querySelector: () => node('title'), appendChild: el => log.push(`${el.name} at end`) };
  insertGridNote(detail, { name: 'refusal' }, { after: node('grain row') });
  insertGridNote(detail, { name: 'refusal' }, { after: { ...node('gone row'), isConnected: false } });
  insertGridNote(detail, { name: 'build answer' }, { top: true });
  assert.deepEqual(log, ['refusal after grain row', 'refusal at end', 'build answer after title']);
});

// Prov 5 (2026-12-01): "Your citizens here: stone 2, timber 1" stood above "Nobody here makes
// stone or timber." — the rates were the forecast read when the drawer opened, before the placement.
test('a good with citizens placed on it is never "made by nobody"', async () => {
  const { nobodyMakesLine } = await import('./build_rows.js');
  const hexes = [{ goods: [{ good_key: 'stone', placed_ordinals: [1, 2] }, { good_key: 'timber', placed_ordinals: [3] }, { good_key: 'copper' }] }];
  const live = ratesWithPlacements({ stone: 0, timber: 0, copper: 0 }, hexes);
  assert.equal(nobodyMakesLine(['stone', 'timber', 'copper'], live), 'Nobody here makes copper.');
  assert.equal(ratesWithPlacements(null, hexes), null);
});

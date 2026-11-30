import { State as timeTestState } from './../state.js';
import { fmtTickTime as testTickTime } from './fmt_clock.js';
timeTestState.CURRENT_TICK=0; timeTestState.TICK_SECONDS=60; timeTestState.TICK_ANCHOR_MS=Date.now();
import test from 'node:test';
import assert from 'node:assert/strict';
import { notifText, fmtSilver, formatApiError, purseLine } from './format.js';

// Decimal-silver formatter (Timothy 2026-08-13: sexagesimal shekel/mina/talang
// retired). One decimal, trailing ".0" dropped, always suffixed " silver".
test('fmtSilver: whole amounts render as plain integers', () => {
  assert.equal(fmtSilver(0), '0 silver');
  assert.equal(fmtSilver(42), '42 silver');
  assert.equal(fmtSilver(3600), '3600 silver');
});

test('fmtSilver: fractional amounts keep one decimal', () => {
  assert.equal(fmtSilver(3.24), '3.2 silver');
  assert.equal(fmtSilver(142.05), '142.1 silver');
});

test('fmtSilver: a value that rounds to a whole number drops the decimal', () => {
  assert.equal(fmtSilver(9.99), '10 silver');
});

test('fmtSilver: missing/invalid input is treated as zero, never NaN', () => {
  assert.equal(fmtSilver(undefined), '0 silver');
  assert.equal(fmtSilver(null), '0 silver');
});

// Plan B — default arm stops throwing away the payload for notification kinds
// notifText has no case for. See format.js's PAYLOAD_SUMMARY_MAX_* comment
// for why the cap exists and what it does.

test('unknown kind with payload: line contains the kind and every payload value', () => {
  const body = { foo: 'bar', n: 3 };
  const line = notifText('TotallyUnknownKind', body);
  assert.match(line, /TotallyUnknownKind/);
  assert.match(line, /bar/);
  assert.match(line, /3/);
});

test('unknown kind with empty payload: exactly the kind, nothing more', () => {
  assert.equal(notifText('TotallyUnknownKind', {}), 'TotallyUnknownKind');
});

test('unknown kind with undefined payload: does not throw, gives the kind', () => {
  assert.equal(notifText('TotallyUnknownKind', undefined), 'TotallyUnknownKind');
});

test('unknown kind: stable key order regardless of insertion order', () => {
  const a = notifText('TotallyUnknownKind', { q: 7, r: 40 });
  const b = notifText('TotallyUnknownKind', { r: 40, q: 7 });
  assert.equal(a, b);
});

test('unknown kind: payload with more keys than the cap is truncated with an ellipsis', () => {
  const body = { a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, g: 7, h: 8 };
  const line = notifText('TotallyUnknownKind', body);
  assert.match(line, /…$/);
});

// No regression — strings captured from a run against unmodified master
// (32c16fa), not read off the switch statement:
//   BuildComplete: "Build complete: farm"
//   ScoutReport:   "Explored (7, 40) — hills, copper"
//   UpkeepUnpaid:  "infantry unpaid (period 2) — one more unpaid period and they desert"
test('known kinds are unaffected by the default-arm change', () => {
  assert.equal(
    notifText('BuildComplete', { building_type: 'farm' }),
    'Farm built for your city',
  );
  assert.equal(
    notifText('ScoutReport', { q: 7, r: 40, terrain: 'hills', copper_deposit: true }),
    'Explored (7, 40) — hills, copper',
  );
  assert.equal(
    notifText('UpkeepUnpaid', { unit_type: 'infantry', unpaid_periods: 2, periods_until_desertion: 1 }),
    'infantry unpaid (period 2) — one more unpaid period and they desert',
  );
});

// The actual notification Timothy received in the acceptance world 2026-08-05
// — this is the line the default arm must now produce for it.
test('FieldBattleWon with the real acceptance-world payload', () => {
  assert.equal(notifText('FieldBattleWon', { q: 7, r: 40 }), 'FieldBattleWon — q: 7, r: 40');
});

// Stridsrapport (megaron_plan_stridsrapport.md §S5): the KR3 battle-end
// notification kind is 'BattleWon'/'BattleLost' (BattleTickHandler.
// notifyBattleEnded), not the plan's original field-specific
// FieldBattleWon/Lost — the case above is untouched. Red-before this slice:
// BattleWon/BattleLost had no case, so this fell to the raw-payload default.
test('BattleLost renders opponent name and both sides losses, no place', () => {
  const line = notifText('BattleLost', {
    role: 'defender', outcome: 'attacker_wins', opponent_name: 'Wanax3',
    own_unit: { type: 'spearman', size_before: 100, size_after: 41, pop_lost: 59 },
    enemy_unit: { type: 'elite_infantry', size_before: 100, size_after: 77 },
    q: 7, r: 40,
  });
  assert.equal(
    line,
    "Defeat at (7, 40) — your spearman (100→41, −59 dead) vs Wanax3's elite_infantry (100→77). The field was lost.",
  );
});

test('BattleWon uses place name when the server resolved a settlement', () => {
  const line = notifText('BattleWon', {
    role: 'attacker', outcome: 'attacker_wins', opponent_name: 'Wanax3',
    own_unit: { type: 'spearman', size_before: 1000, size_after: 940, pop_lost: 60 },
    enemy_unit: { type: 'spearman', size_before: 10, size_after: 0 },
    q: 1, r: 0, place: 'PolisCm4',
  });
  assert.equal(
    line,
    "Victory at PolisCm4 — your spearman (1000→940, −60 dead) vs Wanax3's spearman (10→0). The field was taken.",
  );
});

test('mutual_wipe trailer reads as neither side holding', () => {
  const line = notifText('BattleLost', {
    role: 'attacker', outcome: 'mutual_wipe', opponent_name: 'Wanax3',
    own_unit: { type: 'spearman', size_before: 50, size_after: 0, pop_lost: 50 },
    enemy_unit: { type: 'spearman', size_before: 50, size_after: 0 },
    q: 1, r: 0,
  });
  assert.match(line, /No survivors on either side\.$/);
});

// megaron_plan_skeppsreparation.md Slice B point 6 — BattleTickHandler.
// notifyShipDamaged's payload. Red-before this slice: ShipDamaged had no
// case, so it fell to the raw-payload default.
test('ShipDamaged: sunk reads as a loss, not a hull number', () => {
  const line = notifText('ShipDamaged', { unit_type: 'galley', hull: 0, hull_max: 5, sunk: true, returning_home: false });
  assert.equal(line, 'Your Galley was sunk in battle');
});

test('ShipDamaged: routed survivor is limping home for repair', () => {
  const line = notifText('ShipDamaged', { unit_type: 'war_galley', hull: 3, hull_max: 5, sunk: false, returning_home: true });
  assert.equal(line, 'Your War Galley took damage (hull 3/5) and is limping home for repair');
});

test('ShipDamaged: winning side keeps its orders', () => {
  const line = notifText('ShipDamaged', { unit_type: 'merchantman', hull: 4, hull_max: 5, sunk: false, returning_home: false });
  assert.equal(line, 'Your Emporos took damage (hull 4/5) but holds its orders');
});

// Böner steg 4: a ship with Stout Hulls for ever is repaired to its own ceiling.
test('ShipRepaired: reads the ship\'s own ceiling, 6 with the permanent plank', () => {
  assert.equal(notifText('ShipRepaired', { unit_type: 'galley', hull: 6, hull_max: 6 }), 'Your Galley is repaired (hull 6/6) and ready to sail');
  assert.equal(notifText('ShipRepaired', { unit_type: 'galley', hull: 5 }), 'Your Galley is repaired (hull 5/5) and ready to sail');
});

// A7 (megaron_mvp_mandag.md §A7): 16 NotifyPlayer kinds fell through to the
// raw-payload default before this slice — real server payloads (grepped from
// each call site, not invented) now get real text. Red-before: every one of
// these produced "<Kind> — key: value, …" via the default arm.
test('A7: the sixteen previously-uncased kinds get real text, not the default arm', () => {
  assert.equal(
    notifText('SettlementCaptured', { settlement_id: 'x', role: 'defender' }),
    'One of your settlements has fallen to conquest',
  );
  assert.equal(
    notifText('SettlementCaptured', { settlement_id: 'x', role: 'attacker' }),
    'Your army has taken an enemy settlement',
  );
  assert.equal(
    notifText('SettlementDefended', { role: 'defender', outcome: 'attacker_routed' }),
    'Your settlement held — the attacking army was routed',
  );
  assert.equal(
    notifText('SettlementSacked', { role: 'attacker', looted: { copper: 12, grain: 300 } }),
    'You sacked and razed a settlement — looted 12 copper, 300 grain',
  );
  assert.equal(
    notifText('SettlementSacked', { role: 'defender' }),
    'Your settlement was sacked and razed',
  );
  assert.equal(
    notifText('CityCollapsed', { name: 'PolisCm4', last_settlement: true }),
    'PolisCm4 has collapsed — that was your last settlement',
  );
  assert.equal(
    notifText('UnitLostAtSea', { unit_type: 'infantry', lost: 40, reason: 'grain_shortage' }),
    'infantry lost at sea — the ship starved, 40 men gone',
  );
  assert.equal(
    notifText('CaravanSeized', { transport_id: 'x', q: 3, r: 4 }),
    'You seized an enemy caravan at (3, 4)',
  );
  assert.equal(
    notifText('CaravanRaided', { transport_id: 'x', q: 3, r: 4 }),
    'Your caravan was raided at (3, 4)',
  );
  assert.equal(
    notifText('MarchStalled', { unit_id: 'x', reason: 'system fault, reissue the order' }),
    'system fault, reissue the order',
  );
  assert.equal(
    notifText('UnitArrived', { unit_id: 'x', type: 'ship', q: 5, r: 6, status: 'positioned', stance: 'sentry' }),
    'Galley arrived at (5, 6) — off the coast, standing sentry',
  );
  assert.equal(
    notifText('UnitExploreReturned', { unit_id: 'x', q: 1, r: 1 }),
    'Scout returning home',
  );
  assert.equal(
    notifText('UnitReturnedStarving', { unit_id: 'x', q: 1, r: 1, crew_after: 10 }),
    "Ship's crew starved to half strength (crew down to 10) — turning home on its own, sailing slower",
  );
  assert.equal(
    notifText('OrderFailed', { verb: 'recall', reason: 'the army had already resolved' }),
    'Order failed (recall): the army had already resolved',
  );
  assert.equal(
    notifText('UnitRecalled', { unit_id: 'x', target_q: 2, target_r: 3 }),
    'Unit recalled — new course to (2, 3)',
  );
  assert.equal(
    notifText('UnitRedirected', { unit_id: 'x', target_q: 2, target_r: 3 }),
    'Unit redirected — new course to (2, 3)',
  );
  // Historical only: retain the frozen archive notification rendering.
  assert.equal(
    notifText('SitosGranaryRelease', { food_released: 450, coverage_days: 3, granary_empty: true }),
    "Granary released 450 grain (3 game days of coverage) — granary now empty",
  );
  assert.equal(
    notifText('TransferDelivered', { dest_name: 'PolisCm4', goods: [{ good_key: 'grain', quantity: 200 }] }),
    'Transfer delivered to PolisCm4: 200 grain',
  );
  assert.equal(
    notifText('SentryAlerted', { foreign_owner: 'Wanax3', foreign_type: 'chariot', q: 9, r: 9 }),
    "Sentry spotted Wanax3's Chariot at (9, 9)",
  );
});

// megaron_plan_tre_tysta_notiserna.md: DivinePunishment/DivineBlessing/
// FoodShortfall used to fall to the raw-JSON default arm and none of them
// named the settlement. amount's UNIT depends on `type` for both divine
// kinds — a generic "+N" line would be wrong for two of three branches.
test('DivinePunishment names the settlement and the right unit per type', () => {
  assert.equal(
    notifText('DivinePunishment', { type: 'chariot_loss', amount: 18, name: 'Phaistos' }),
    'The gods scattered your chariots in the night at Phaistos — 18 lost',
  );
  assert.equal(
    notifText('DivinePunishment', { type: 'ship_loss', amount: 1, name: 'Phaistos' }),
    'A divine storm claimed a vessel from your harbour at Phaistos',
  );
  assert.equal(
    notifText('DivinePunishment', { type: 'harvest_failure', amount: 1200, name: 'Phaistos' }),
    'The fields lay fallow by divine will at Phaistos — 1200 grain rotted',
  );
  assert.equal(
    notifText('DivinePunishment', { type: 'garrison_plague', amount: 20, name: 'Phaistos' }),
    'A pestilence swept the barracks at Phaistos — 20 fell',
  );
});

test('DivinePunishment without a name (older persisted notification) omits the place clause, not an empty one', () => {
  const line = notifText('DivinePunishment', { type: 'ship_loss', amount: 1 });
  assert.equal(line, 'A divine storm claimed a vessel from your harbour');
  assert.doesNotMatch(line, / at $/);
});

test('DivinePunishment unknown type falls to the raw-payload default, invents nothing', () => {
  const line = notifText('DivinePunishment', { type: 'locust_swarm', amount: 40, name: 'Phaistos' });
  assert.match(line, /^DivinePunishment/);
  assert.match(line, /locust_swarm/);
});

test('DivineBlessing names the settlement and the right unit per type', () => {
  assert.equal(
    notifText('DivineBlessing', { type: 'harvest_blessing', amount: 100, name: 'Phaistos' }),
    'The gods fill your granaries at Phaistos — +100 grain',
  );
  assert.equal(
    notifText('DivineBlessing', { type: 'bountiful_harvest', amount: 25, name: 'Phaistos' }),
    'The gods bless the fields at Phaistos — grain, oil and wine yield a quarter more for 25 game days',
  );
  assert.equal(
    notifText('DivineBlessing', { type: 'divine_recruits', amount: 4, name: 'Phaistos' }),
    'Warriors answer a divine call at Phaistos — +4 men',
  );
  assert.equal(
    notifText('DivineBlessing', { type: 'sea_blessing', amount: 1, name: 'Phaistos' }),
    'Poseidon guides a vessel to your harbour at Phaistos — +1 Galley',
  );
});

test('DivineBlessing unknown type falls to the raw-payload default, invents nothing', () => {
  const line = notifText('DivineBlessing', { type: 'unknown_favour', amount: 40, name: 'Phaistos' });
  assert.match(line, /^DivineBlessing/);
  assert.match(line, /unknown_favour/);
});

test('FoodShortfall names the settlement and the unmet ration', () => {
  assert.equal(
    notifText('FoodShortfall', { unmet: 312, name: 'Phaistos' }),
    'Phaistos went hungry today — 312 grain unmet',
  );
});

test('FoodShortfall without a name falls back to a generic settlement label', () => {
  assert.equal(
    notifText('FoodShortfall', { unmet: 312 }),
    'A settlement went hungry today — 312 grain unmet',
  );
});

// Blockad med enhet (megaron_plan_blockad_med_enhet.md, Timothy 2026-09-05):
// HexBlockaded/HexUnblockaded must name the settlement, the worker count
// (singular/plural), and carry q/r in the body so resolveDestination
// (dispatch_window.js) can jump the map straight to it.
test('HexBlockaded names the settlement, the worker count, and the hex', () => {
  assert.equal(
    notifText('HexBlockaded', { name: 'Petras', workers: 4, q: 14, r: 33 }),
    '4 workers in Petras have stopped — a foreign unit stands on (14, 33)',
  );
});

test('HexBlockaded uses singular phrasing for exactly one worker', () => {
  assert.equal(
    notifText('HexBlockaded', { name: 'Petras', workers: 1, q: 14, r: 33 }),
    '1 worker in Petras has stopped — a foreign unit stands on (14, 33)',
  );
});

test('HexUnblockaded names the settlement, the worker count, and the hex', () => {
  assert.equal(
    notifText('HexUnblockaded', { name: 'Petras', workers: 4, q: 14, r: 33 }),
    '4 workers in Petras have resumed work — the foreign unit at (14, 33) is gone',
  );
});

// SiegeStarted/SiegeLifted (economy.SyncSiegeState,
// megaron_plan_belagringsdispatch.md, Timothy 2026-09-06): a Wanax away for
// nine hours must learn a siege started or lifted — asynchronicity gate 2.
test('SiegeStarted names the settlement and the besieger', () => {
  assert.equal(
    notifText('SiegeStarted', { name: 'Petras', besieger_name: 'Idomeneus', q: 14, r: 33 }),
    'Petras is under siege — Idomeneus holds the approaches',
  );
});

test('SiegeStarted falls back to "an enemy" when besieger_name is missing', () => {
  assert.equal(
    notifText('SiegeStarted', { name: 'Petras', q: 14, r: 33 }),
    'Petras is under siege — an enemy holds the approaches',
  );
});

test('SiegeLifted names the settlement', () => {
  assert.equal(
    notifText('SiegeLifted', { name: 'Petras', q: 14, r: 33 }),
    'The siege of Petras has lifted',
  );
});

// Dispatches naming (megaron_plan_dispatches.md §4, bug report da660376):
// "'Scout returning home — arrives in ~10 min' — is it the galley that's
// meant?" — every unit-carrying kind now gets a `name` field from the
// server (unit.LoadDisplayName), and notifText must prefer it over the bare
// category. Bodies without a name (persisted before this slice, or a failed
// lookup) fall back to the old generic wording — proven above, unchanged.

test('UnitExploreReturned names the returning unit instead of a bare category', () => {
  assert.equal(
    notifText('UnitExploreReturned', { unit_id: 'x', q: 1, r: 1, name: 'Nomadic Host of formatet' }),
    'Nomadic Host of formatet returning home',
  );
});

test('UnitArrived names the unit over the type', () => {
  assert.equal(
    notifText('UnitArrived', { unit_id: 'x', type: 'ship', name: 'White Dolphin, Galley of Kydonia', q: 5, r: 6, status: 'positioned' }),
    'White Dolphin, Galley of Kydonia arrived at (5, 6) — off the coast',
  );
});

test('UnitReturnedStarving names the ship possessively', () => {
  assert.equal(
    notifText('UnitReturnedStarving', { unit_id: 'x', q: 1, r: 1, crew_after: 10, name: 'White Dolphin, Galley of Kydonia' }),
    "White Dolphin, Galley of Kydonia's crew starved to half strength (crew down to 10) — turning home on its own, sailing slower",
  );
});

test('UnitAttrition and UnitDeserted name the unit', () => {
  assert.equal(
    notifText('UnitAttrition', { unit_type: 'infantry', name: '2nd Spearmen of Knossos', lost: 12, disbanded: false }),
    '2nd Spearmen of Knossos starving — lost 12 to hunger',
  );
  assert.equal(
    notifText('UnitDeserted', { unit_type: 'infantry', name: '2nd Spearmen of Knossos', disbanded: true }),
    '2nd Spearmen of Knossos deserted — unpaid, unit lost',
  );
});

test('UpkeepUnpaid names the unit', () => {
  assert.equal(
    notifText('UpkeepUnpaid', { unit_type: 'infantry', name: '2nd Spearmen of Knossos', unpaid_periods: 2, periods_until_desertion: 1 }),
    '2nd Spearmen of Knossos unpaid (period 2) — one more unpaid period and they desert',
  );
});

test('UnitLostAtSea names the unit', () => {
  assert.equal(
    notifText('UnitLostAtSea', { unit_type: 'infantry', name: '2nd Spearmen of Knossos', lost: 40, reason: 'grain_shortage' }),
    '2nd Spearmen of Knossos lost at sea — the ship starved, 40 men gone',
  );
});

test('UnitRecalled and UnitRedirected name the unit', () => {
  assert.equal(
    notifText('UnitRecalled', { unit_id: 'x', name: '2nd Spearmen of Knossos', target_q: 2, target_r: 3 }),
    '2nd Spearmen of Knossos recalled — new course to (2, 3)',
  );
  assert.equal(
    notifText('UnitRedirected', { unit_id: 'x', name: '2nd Spearmen of Knossos', target_q: 2, target_r: 3 }),
    '2nd Spearmen of Knossos redirected — new course to (2, 3)',
  );
});

test('OrderFailed prefixes the named unit when present', () => {
  assert.equal(
    notifText('OrderFailed', { verb: 'recall', name: '2nd Spearmen of Knossos', reason: 'the army had already resolved' }),
    '2nd Spearmen of Knossos — Order failed (recall): the army had already resolved',
  );
});

test('caravan seizure notices name the cargo when the payload carries it', () => {
  const goods = [{ good_key: 'tin', quantity: 30 }, { good_key: 'grain', quantity: 12.7 }];
  assert.equal(notifText('CaravanRaided', { q: 7, r: 0, goods }), 'Your caravan carrying 12 grain, 30 tin was raided at (7, 0)');
  assert.equal(notifText('CaravanSeized', { q: 7, r: 0, goods }), 'You seized an enemy caravan carrying 12 grain, 30 tin at (7, 0)');
  // Bodies persisted before the manifest was added keep their old wording.
  assert.equal(notifText('CaravanRaided', { q: 7, r: 0 }), 'Your caravan was raided at (7, 0)');
});

// megaron_plan_sjohandel_kraver_skepp.md R5: ship_outcome is present only for
// a naval transport. body.goods is always the FULL pre-outcome manifest
// (seize()'s own doc comment) — for "limped"/"sunk" the raider never actually
// got it, so the text must say so instead of claiming cargo that was
// destroyed or sailed home with the victim.
test('naval seizure notices tell the truth about each ship outcome, never claiming cargo nobody got', () => {
  const goods = [{ good_key: 'silver', quantity: 100 }];

  assert.equal(
    notifText('CaravanSeized', { q: 2, r: 0, goods, ship_outcome: 'captured' }),
    'You seized an enemy caravan carrying 100 silver and the ship at (2, 0)',
  );
  assert.equal(
    notifText('CaravanRaided', { q: 2, r: 0, goods, ship_outcome: 'captured' }),
    'Your caravan carrying 100 silver and the ship was raided at (2, 0)',
  );

  assert.equal(
    notifText('CaravanSeized', { q: 2, r: 0, goods, ship_outcome: 'limped' }),
    'You caught an enemy ship at (2, 0) — it limped home with half its cargo, the rest lost in the scramble',
  );
  assert.equal(
    notifText('CaravanRaided', { q: 2, r: 0, goods, ship_outcome: 'limped' }),
    'Your ship was caught at (2, 0) — it limped home with half its cargo, the rest lost',
  );

  assert.equal(
    notifText('CaravanSeized', { q: 2, r: 0, goods, ship_outcome: 'sunk' }),
    'You caught an enemy ship at (2, 0) — it sank with its cargo before you could take anything',
  );
  assert.equal(
    notifText('CaravanRaided', { q: 2, r: 0, goods, ship_outcome: 'sunk' }),
    'Your ship was sunk at (2, 0), with everything it carried',
  );
});

test('ShipCaptured/ShipLost/ShipStranded read correctly', () => {
  assert.equal(
    notifText('ShipCaptured', { q: 5, r: 1 }),
    'You captured an enemy ship at (5, 1) — it is under way to your nearest port',
  );
  assert.equal(
    notifText('ShipLost', { q: 5, r: 1 }),
    'Your ship was captured at (5, 1) and is gone',
  );
  assert.equal(
    notifText('ShipStranded', { q: 8, r: 8 }),
    'Your ship has nowhere left to dock and sits stranded at (8, 8) — give it a new order',
  );
});

test('ForeignMarchSightedV2 says which way — never where — and an arrival only if bound for you', () => {
  assert.equal(
    notifText('ForeignMarchSightedV2', { owner: 'Minos', unit_type: 'spearman', size: 100, q: 15, r: 0, heading: 'south-east' }),
    "Minos's Spearmen (100) sighted at (15,0), heading south-east",
  );
  assert.equal(
    notifText('ForeignMarchSightedV2', { owner: 'Minos', unit_type: 'spearman', size: 100, q: 15, r: 0, heading: 'south-east',
      threatens_name: 'Mycenae', eta_if_tick: 3017 }),
    "Minos's Spearmen (100) is heading for Mycenae's lands — there by " + testTickTime(3017) + " if that is its goal",
  );
});

test('OrderFailed never shows the raw server verb key', () => {
  assert.equal(
    notifText('OrderFailed', { verb: 'stance_pursuit', reason: 'the target is gone' }),
    'Order failed (pursuit): the target is gone',
  );
  assert.equal(notifText('OrderFailed', { verb: 'occupy_action' }), 'Order failed (occupation)');
  assert.equal(notifText('OrderFailed', { verb: 'something_new' }), 'Order failed');
});

test('ShipDamaged and ShipRepaired name the ship over the bare type', () => {
  assert.equal(
    notifText('ShipDamaged', { unit_type: 'galley', name: 'White Dolphin, Galley of Kydonia', hull: 0, hull_max: 5, sunk: true, returning_home: false }),
    'Your White Dolphin, Galley of Kydonia was sunk in battle',
  );
  assert.equal(
    notifText('ShipRepaired', { unit_type: 'galley', name: 'White Dolphin, Galley of Kydonia', hull: 5 }),
    'Your White Dolphin, Galley of Kydonia is repaired (hull 5/5) and ready to sail',
  );
});

// formatApiError — bug report bee16ca7 (tick 230): the web threw away the
// server's structured 422 {"error":"insufficient_goods","missing":[...]}
// (writeGoodsError, api/handlers/helpers.go) and showed only the raw string
// "insufficient_goods". Every good must be named with both need and have.

test('insufficient_goods with one missing good names it with need and have', () => {
  const data = { error: 'insufficient_goods', missing: [{ good: 'timber', need: 40, have: 12 }] };
  assert.equal(formatApiError(data, 'Build failed.'), 'Not enough: timber 40 needed, 12 in store. Produce it here, or send it from another of your cities (Economy → Send goods).');
});

test('insufficient_goods with several missing goods lists every one', () => {
  const data = {
    error: 'insufficient_goods',
    missing: [
      { good: 'timber', need: 40, have: 12 },
      { good: 'copper', need: 10, have: 0 },
    ],
  };
  assert.equal(
    formatApiError(data, 'Build failed.'),
    'Not enough: timber 40 needed, 12 in store; copper 10 needed, 0 in store. Produce it here, or send it from another of your cities (Economy → Send goods).',
  );
});

test('insufficient_goods rounds fractional need/have so a lazy-eval float never reaches the eye', () => {
  const data = { error: 'insufficient_goods', missing: [{ good: 'grain', need: 39.999999, have: 4.2 }] };
  assert.equal(formatApiError(data, 'Build failed.'), 'Not enough: grain 40 needed, 4 in store. Produce it here, or send it from another of your cities (Economy → Send goods).');
});

test('insufficient_goods with an empty missing array falls back to data.error', () => {
  const data = { error: 'insufficient_goods', missing: [] };
  assert.equal(formatApiError(data, 'Build failed.'), 'insufficient_goods');
});

test('a different error code is passed through untouched', () => {
  const data = { error: 'not_owner' };
  assert.equal(formatApiError(data, 'Build failed.'), 'not_owner');
});

test('an empty response body (fetchAuth catch-guard) falls back to the fallback string', () => {
  assert.equal(formatApiError({}, 'Build failed.'), 'Build failed.');
  assert.equal(formatApiError(null, 'Build failed.'), 'Build failed.');
  assert.equal(formatApiError(undefined, 'Build failed.'), 'Build failed.');
});

// Messenger notices (messenger/handler.go notifyDelivered / notifyReturned).
// Body keys mirror the Go map literally; offer keys mirror the trade_offer JSON
// written by api/handlers/messenger.go.
test('MessengerArrival names the sender and the city it reached', () => {
  assert.equal(
    notifText('MessengerArrival', { from: 'Polyidos', name: 'Knossos', message: 'Peace?' }),
    'Messenger from Polyidos arrived at Knossos — "Peace?"',
  );
  assert.equal(notifText('MessengerArrival', {}), 'Messenger from an unknown Wanax arrived');
});

test('MessengerArrival with an offer states the bargain, both directions', () => {
  assert.equal(
    notifText('MessengerArrival', { from: 'Polyidos', name: 'Knossos',
      offer: { kind: 'buy', want_good: 'tin', want_qty: 40, offer_silver: 120 } }),
    'Trade offer from Polyidos at Knossos — wants 40 tin, offers 120 silver',
  );
  assert.equal(
    notifText('MessengerArrival', { from: 'Polyidos',
      offer: { kind: 'sell', offer_good: 'copper', offer_qty: 25, want_silver: 90 } }),
    'Trade offer from Polyidos — wants 90 silver, offers 25 copper',
  );
});

test('MessengerReturned says whether an answer came back', () => {
  assert.equal(
    notifText('MessengerReturned', { name: 'Pylos', to: 'Knossos', replied: true, reply: 'Yes' }),
    'Your messenger returned to Pylos from Knossos with a reply — "Yes"',
  );
  assert.equal(
    notifText('MessengerReturned', { to: 'Knossos' }),
    'Your messenger returned from Knossos with no reply',
  );
});

// HexTaken (shared catchment): sent to the loser, names taker, hex, idle workers.
test('HexTaken names taker, hex, loser, idle workers and the building', () => {
  assert.equal(
    notifText('HexTaken', { name: 'Petras', taker: 'Knossos', workers: 3, q: 14, r: 33, building: 'farm' }),
    "Knossos took the hex at (14, 33) from Petras — 3 workers are idle in Petras, its farm is now Knossos's",
  );
});

test('HexTaken omits the building clause when none stood there and singularises', () => {
  assert.equal(
    notifText('HexTaken', { name: 'Petras', taker: 'Knossos', workers: 1, q: 14, r: 33, building: '' }),
    'Knossos took the hex at (14, 33) from Petras — 1 worker is idle in Petras',
  );
});

// The colonist purse at dispatch — same three cases keryx prints.
test('purseLine: full purse, short purse, empty purse, no purse', () => {
  assert.equal(purseLine({ carried_silver: 120, purse_shortfall: 0 }),
    "Carries 120 silver from home — the colony purse, drawn from the city's coffers now.");
  assert.equal(purseLine({ carried_silver: 90, purse_shortfall: 30 }),
    "Carries 90 silver from home — 30 silver short of the colony purse. The colony will be founded poor.");
  assert.match(purseLine({ carried_silver: 0, purse_shortfall: 120 }), /^⚠ Carries no silver/);
  assert.equal(purseLine({ status: 'order_dispatched' }), '');
  assert.equal(purseLine(undefined), '');
});

test('agora_ready directs to Account and ignores unexpected secret fields', () => {
  const line = notifText('agora_ready', { user_id: '@agamemnon:agora.test', password: 'never-render-this' });
  assert.match(line, /@agamemnon:agora.test/);
  assert.match(line, /open Account/);
  assert.doesNotMatch(line, /never-render-this/);
});

// Upptäckarexpeditionen: the turn names its reason; the homecoming report
// groups deposits by kind, names foreign cities, and says "no ore deposits, cedar or foreign cities recorded"
// rather than going blank.
test('notifText: expedition return states completion and estimates wall time', async () => {
  const {State}=await import('../state.js');
  const {serverNow}=await import('../clock.js');
  const saved={CURRENT_TICK:State.CURRENT_TICK,TICK_SECONDS:State.TICK_SECONDS,TICK_ANCHOR_MS:State.TICK_ANCHOR_MS};
  try {
    Object.assign(State,{CURRENT_TICK:10,TICK_SECONDS:60,TICK_ANCHOR_MS:serverNow()});
    const t=notifText('ExpeditionTurnedHome',{name:'Spearmen I',reason:'area_known',arrive_tick:11});
    assert.match(t,/^Mission complete — Spearmen I is returning home\. Expected home around (today|tomorrow) \d{2}:\d{2}\.$/);
    assert.doesNotMatch(t,/game day 11|no further unseen/);
    State.TICK_ANCHOR_MS=null;
    assert.match(notifText('ExpeditionTurnedHome',{arrive_tick:11}),/Return time unavailable/);
  } finally { Object.assign(State,saved); }
});

test('notifText: ExpeditionReport groups finds and names cities', () => {
  const t = notifText('ExpeditionReport', {
    name: 'Spearmen I', home: 'Kommos', area_q: 5, area_r: 0, ticks_out: 9, furthest: 7, hexes_seen: 40,
    finds: [
      { kind: 'copper', q: 6, r: -1 }, { kind: 'copper', q: 7, r: 2 },
      { kind: 'city', q: 8, r: 0, name: 'Mycenae', owner: 'Atreus' },
    ],
  });
  assert.equal(t, 'Spearmen I is home in Kommos after 9 game days, 7 hexes out at the furthest — saw 40 hexes around (5, 0): ' +
    'copper at (6, -1), (7, 2); cities: Mycenae (Atreus) at (8, 0)');
});

test('notifText: ExpeditionReport with no finds is a report, not a blank', () => {
  const t = notifText('ExpeditionReport', { area_q: 1, area_r: 1, ticks_out: 4, furthest: 3, hexes_seen: 12, finds: [] });
  assert.match(t, /: no ore deposits, cedar or foreign cities recorded$/);
});

// Slice T: storm notices. ship_foundered.json is a payload the server really
// persisted (sea_storm_test.go checks its keys against the DB row).
import { readFileSync } from 'node:fs';
const foundered = JSON.parse(readFileSync(new URL('./testdata/ship_foundered.json', import.meta.url)));

test('ShipFoundered: names the ship, the hex and the cargo lost with her', () => {
  assert.equal(notifText('ShipFoundered', foundered),
    'Your Galley foundered in a storm at (6,0) — lost with her: 40 silver');
});

test('ShipFoundered: drowned troops are named', () => {
  const line = notifText('ShipFoundered', { ...foundered, cargo: undefined, troops: { size: 100, unit_type: 'infantry' } });
  assert.equal(line, 'Your Galley foundered in a storm at (6,0) — lost with her: 100 infantry');
});

test('ShipStormDamaged: reads as hull left, not as a loss', () => {
  const line = notifText('ShipStormDamaged', { ...foundered, foundered: false, hull: 3, hull_before: 4, cargo: undefined });
  assert.equal(line, 'Your Galley was battered by a storm at (6,0) — hull 3/5');
});

test('storm notices: a named storm is called by name; the first to meet an unnamed one is told they may name it', () => {
  const hit = { ...foundered, foundered: false, hull: 3, hull_before: 5, cargo: undefined };
  assert.equal(notifText('ShipStormDamaged', { ...hit, storm_name: 'Skyla' }),
    'Your Galley was battered by the storm Skyla at (6,0) — hull 3/5');
  assert.equal(notifText('ShipStormDamaged', { ...hit, first_to_meet: true }),
    'Your Galley was battered by a storm at (6,0) — hull 3/5. You were the first to meet this storm — click it on the map to name it.');
  assert.match(notifText('ShipFoundered', { ...foundered, first_to_meet: true }), /lost with her: 40 silver\. You were the first to meet this storm/);
});

test('storm notices: the gods\' hand is named in the outcome (R2)', () => {
  const hit = { ...foundered, foundered: false, cargo: undefined };
  assert.equal(notifText('ShipStormSpared', { ...hit, hull: 5, hull_before: 5, divine: 'spared' }),
    'Poseidon held back the waves: your Galley met a storm at (6,0) unharmed — hull 5/5');
  assert.equal(notifText('ShipStormDamaged', { ...hit, hull: 2, hull_before: 5, divine: 'wrath' }),
    "Your Galley was battered by a storm at (6,0) — hull 2/5 — the gods' wrath struck harder");
});

test('storm notices: a Stout Hulls ward reads as unharmed, never as a battering (steg 2a)', () => {
  const hit = { ...foundered, foundered: false, cargo: undefined, hull: 5, hull_before: 5, damage: 0, divine: 'warded' };
  assert.equal(notifText('ShipStormDamaged', hit),
    "The Sea Daimons' blessing took the blow: your Galley met a storm at (6,0) unharmed — hull 5/5");
});

test('kharis decline warning: risk begins at 30, countdown to Wrathful (R2); old notices keep their text', () => {
  assert.equal(notifText('KharisDeclining', { kharis: 28.9, net_per_tick: -1.2, wrath_threshold: 30, wrath_probability: .02, days_to_wrathful: 20, wrathful_threshold: 5, wrathful_probability: .04 }),
    'Kharis is falling (28.9, net -1.2 per game day). Below 30 the gods may punish you, with or without a temple: about 2% each game day, 4% below 5. At this rate it falls below 5 in 20 game days. Staff and feed your temples.');
  assert.match(notifText('KharisDeclining', { kharis: 28.9, net_per_tick: -1.2, days_to_15: 12, wrath_threshold: 15 }), /At this rate it reaches 15 in 12 game days/);
});

test('battle notices: the gods\' hand is named in the outcome (R2)', () => {
  const body = { role: 'attacker', outcome: 'attacker_wins', opponent_name: 'Nestor', place: 'Pylos',
    own_unit: { type: 'spearman', size_before: 100, size_after: 80, pop_lost: 20 }, enemy_unit: { type: 'spearman', size_before: 50, size_after: 0 } };
  assert.equal(notifText('BattleWon', { ...body, divine: 'favor' }),
    "Victory at Pylos — your spearman (100→80, −20 dead) vs Nestor's spearman (50→0). The field was taken. The gods stood with your men.");
  assert.match(notifText('BattleLost', { ...body, role: 'defender', divine: 'wrath' }), /The field was lost\. The gods' wrath weighed on your men\.$/);
  assert.doesNotMatch(notifText('BattleWon', body), /gods/);
});

test('playtest: internal delivery has a neutral delivery name and UUID founding gift remains readable', () => {
  assert.equal(notifText('TradeDelivery', {quantity: 20, good_key: 'grain'}), 'Delivery arrived: 20 grain');
  assert.match(notifText('MetropolisFounded', {name: 'Knossos', poseidon_gift: 'de291886-44cb-4f4e-8b52-6d488f8fd053'}), /Knossos.*Poseidon grants a Galley \(War › Ships\)/);
});


test('fish-fed colony uses additive full food balance rather than legacy grain deficit', async () => {
 const {colonyFoundedGrainLine}=await import('./format.js');
 const fed=colonyFoundedGrainLine({name:'Amnissos',grain_amount:0,grain_net_per_tick:-5,food_net_per_tick:0,loyalty_warning:''});
 assert.match(fed,/food production covers consumption/);
 assert.doesNotMatch(fed,/loyalty can fall|does not feed|grain store/);
 const deficit=colonyFoundedGrainLine({name:'Coast',food_net_per_tick:-2,loyalty_warning:'Meals may become short'});
 assert.match(deficit,/falls short by 2.0/);assert.match(deficit,/Stored food feeds/);assert.match(deficit,/Meals may become short/);
 // Old persisted payloads remain readable, without inventing a new empty-grain penalty.
 assert.match(colonyFoundedGrainLine({grain_net_per_tick:2,grain_amount:0}),/grain/);
 assert.doesNotMatch(colonyFoundedGrainLine({grain_net_per_tick:2,grain_amount:0}),/loyalty can fall/);
});

test('AI shortage gives time only for positive authoritative production', () => {
 assert.match(formatApiError({error:'insufficient_goods',missing:[{good:'stone',need:4,have:2,rate_per_tick:2}]}),/≈1 game day at current production/);
 assert.doesNotMatch(formatApiError({error:'insufficient_goods',missing:[{good:'stone',need:4,have:2,rate_per_tick:0}]}),/production/);
});

test('founding notifications use food net and suppress persisted dust runways', async()=>{
 const {colonyFoundedGrainLine}=await import('./format.js');
 for(const body of [{grain_net_per_tick:-5,food_net_per_tick:0,grain_ticks:240},{grain_net_per_tick:-1e-15,food_net_per_tick:-1e-15},{grain_net_per_tick:-1e-15,grain_ticks:675539944105574400}]){
 const text=colonyFoundedGrainLine(body);assert.doesNotMatch(text,/675539944105574400|falls short|-0.0|does not feed itself/);
 }
 assert.match(colonyFoundedGrainLine({grain_net_per_tick:-5,food_net_per_tick:-0.3}),/falls short by 0.3/);
});

// Haiku-7: the galley "arrived", then vanished from the unit list. A storm in
// harbour now names the ship it sank.
test('DivinePunishment ship_loss names the sunk ship when the payload carries it', () => {
  assert.equal(
    notifText('DivinePunishment', { type: 'ship_loss', amount: 1, name: 'Scheria', unit_name: 'Spirit of Bronze, Galley of Scheria' }),
    'A divine storm sank Spirit of Bronze, Galley of Scheria in your harbour at Scheria — the ship is lost',
  );
});

// Order 29 (GPT20: ~90 silver lost without a word).
test('StorageOverflow names the city, the loss and the source', () => {
  const line = notifText('StorageOverflow', { name: 'MalliaWest', good_key: 'silver', cap: 60, lost_quantity: 90, reason: 'transfer_delivery' });
  assert.match(line, /MalliaWest/);
  assert.match(line, /lost 90 silver/);
  assert.match(line, /an internal transfer/);
});
test('StorageCapacityWarning names the good and the game days left', () => {
  const line = notifText('StorageCapacityWarning', { name: 'MalliaWest', good_key: 'silver', cap: 960, full_in_ticks: 3 });
  assert.match(line, /silver storage full in 3/);
});

test('failed order escapes text and retains destination and delivery context',()=>{
 const html=notifText('OrderFailed',{name:'<img src=x onerror=alert(1)>',verb:'march',target_q:31,target_r:16,messenger_id:'runner',reason:'--unit <id> --target <q>,<r>'});
 assert.doesNotMatch(html,/<img|<id>|<q>|<r>/);
 assert.match(html,/&lt;id&gt;/);assert.match(html,/to \(31,16\) when the Runner arrived/);
});


test('saved sighting dispatches use the canonical ship type without inventing a ship name', () => {
 for (const kind of ['ForeignMarchSighted', 'ForeignMarchSightedV2']) {
  const body = { owner: 'Petras', unit_type: 'merchantman', size: 1, q: 21, r: 15, target_q: 22, target_r: 15 };
  const text = notifText(kind, body);
  assert.match(text, /Emporos/);
  assert.doesNotMatch(text, /merchantman|Scout/);
  assert.equal(body.unit_type, 'merchantman', 'stored outcome remains unchanged');
 }
});

test('BattleBegun puts the Wanax before the place and carries a clock time', () => {
  const text = notifText('BattleBegun', { opponent_name: 'Idomeneus', place: 'Petras', q: 1, r: 0, occurred_at: '2026-10-24T18:45:00Z' });
  assert.ok(text.startsWith('Idomeneus — battle has begun at Petras · '));
  assert.match(text, /\d\d:\d\d/);
  assert.equal(notifText('BattleBegun', { opponent_name: 'Nestor', q: 1, r: 0, joined: true }), 'Nestor — your forces joined the battle at (1, 0)');
});

test('completion dispatches name the city, player building/unit and actual build hex',()=>{
 assert.match(notifText('BuildComplete',{building_type:'lumbermill',settlement_name:'Tylissos',hex_q:0,hex_r:7,unlocked_goods:['timber']}),/Lumbermill built at \(0,7\) for Tylissos/);
 for(const [unit,label] of [['merchantman','Emporos'],['war_galley','War Galley'],['elite_infantry','Bronze Guard'],['galley','Galley']]){
  const text=notifText('TrainComplete',{unit_type:unit,count:1,settlement_name:'Tylissos'});assert.match(text,new RegExp(label+' ready in Tylissos'));assert.doesNotMatch(text,/merchantman|war_galley|elite_infantry|\bgalley\b/);
 }
});

test('legacy unit type fallbacks use player names across loss, pay and sentry dispatches',()=>{
 for(const type of ['merchantman','war_galley','elite_infantry','galley'])for(const kind of ['TrainComplete','UnitAttrition','UnitDeserted','UpkeepUnpaid','ShipDamaged','ShipRepaired','UnitLostAtSea','UnitArrived','SentryAlerted']){
  const text=notifText(kind,{unit_type:type,type,foreign_type:type,settlement_name:'Tylissos',q:1,r:2});
  assert.doesNotMatch(text,/merchantman|war_galley|elite_infantry|\bgalley\b/,kind+' '+type);
 }
});

test('FoodRunningLow: names the city, game days, wall clock and who eats', () => {
  const line = notifText('FoodRunningLow', { name: 'Knossos', days: 18, runs_out_tick: 100, flows: { meal: -5, army_ration: -2, 'temple_tithe:demeter': -1, production: 3 } });
  assert.match(line, /^Food in Knossos runs out in about 18 game days/);
  assert.match(line, /army −2\.0/);
  assert.match(line, /temples −1\.0/);
  assert.match(line, /citizens −5\.0/);
  assert.match(line, /a game day\.$/);
});

test('PlacementsLifted shows the server sentence and escapes it',()=>{
 assert.equal(notifText('PlacementsLifted',{text:'A citizen left their work in Gournia: 1 on grain at (30, 45) (men were drafted).'}),'A citizen left their work in Gournia: 1 on grain at (30, 45) (men were drafted).');
 assert.doesNotMatch(notifText('PlacementsLifted',{text:'<b>x</b>'}),/<b>/);
});

test('StorageOverflow from the Storehouse is ONE line about the store, not a good', () => {
  const line = notifText('StorageOverflow', { name: 'Knossos', good_key: 'stone', cap: 500, lost_quantity: 12, reason: 'production', pool: 'storehouse', pool_amount: 500, pool_capacity: 500 });
  assert.match(line, /Knossos: Storehouse full \(500 \/ 500\)/);
  assert.doesNotMatch(line, /stone/);
  assert.match(notifText('StorageOverflow', { name: 'Knossos', good_key: 'stone', cap: 500, lost_quantity: 12, reason: 'gift_delivery', pool: 'storehouse' }), /lost 12 stone/);
});

test('cargo lists are written alphabetically by good, whatever the payload order', () => {
  const goods = [{ good_key: 'wine', quantity: 5 }, { good_key: 'grain', quantity: 20 }, { good_key: 'oil', quantity: 7 }];
  assert.equal(notifText('CaravanRaided', { q: 1, r: 2, goods }), 'Your caravan carrying 20 grain, 7 oil, 5 wine was raided at (1, 2)');
  assert.ok(notifText('ShipFoundered', { name: 'Ariadne', q: 1, r: 2, cargo: goods }).includes('lost with her: 20 grain, 7 oil, 5 wine'));
});

test('steg 5a: DivinePunishmentAverted says the goat bore it and nothing was lost', () => {
  const line = notifText('DivinePunishmentAverted', { would_have: 'harvest_failure', name: 'Phaistos', protection_until: '2026-10-23T18:30:00Z' });
  assert.match(line, /anger fell on the scapegoat at Phaistos/);
  assert.match(line, /would have taken half your grain stores; nothing was lost/);
  assert.match(line, /Protected from further divine punishment until/);
  assert.doesNotMatch(notifText('DivinePunishmentAverted', { would_have: 'ship_loss' }), /undefined/);
});

test('O: a unit arriving in its own city is home in it; no bare "garrison" in the notice', () => {
  assert.equal(notifText('UnitArrived', { name: 'Salt and Myrrh', q: 2, r: 59, status: 'garrison', home_city: 'Pylos' }), 'Salt and Myrrh is home in Pylos (2, 59)');
  const old = notifText('UnitArrived', { name: 'Salt and Myrrh', q: 2, r: 59, status: 'garrison' });
  assert.doesNotMatch(old, /garrison/);
  assert.match(notifText('UnitArrived', { name: 'Scouts', q: 1, r: 1, status: 'positioned' }), /in the field$/);
});

test('UnitArrived speaks plain words and carries the server\'s note', () => {
  assert.equal(notifText('UnitArrived', { type: 'spearman', name: 'Bronze Guard', q: 2, r: 3, status: 'positioned' }), 'Bronze Guard arrived at (2, 3) — in the field');
  assert.equal(notifText('UnitArrived', { name: 'Bronze Guard', q: 2, r: 3, status: 'positioned', note: 'Too near another city to found a colony' }),
    'Bronze Guard arrived at (2, 3) — Too near another city to found a colony');
  assert.equal(notifText('UnitArrived', { name: 'Swift', note: 'the ship turns for home' }), 'Swift — the ship turns for home');
});

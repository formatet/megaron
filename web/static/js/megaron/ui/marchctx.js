import { orderPursuitText } from './runner_status.js';
import { openMobilePanel, closeMobilePanel } from './mobile_panels.js';
import { State } from '../state.js';
import { fetchAuth } from '../api.js';
import { esc, formatApiError, passageNote, supersededOrderNote, purseLine } from './format.js';
import { unitTypeLabel } from './actornames.js';
import { fmtNum, fmtDays, fmtDuration } from './fmt_num.js';
import { arrivalHTML, fmtArrival } from './time.js';
import { stanceSentLine } from './stance.js';
import { MusicPlayer } from './misc.js';
import { playWarHorn } from './sfx.js';
import { configureExpedition, expeditionTicks, expeditionMissionText, revealRefusedDuration, selectOnFocus } from './expedition.js';
import { createMarchPreview, loadMarchPreview } from './march_preview.js';
import { destinationCities, destinationCityOptions, destinationFromCity, cityDestinationLabel } from './city_targets.js';
import { canvas, tileAt, destFromHex, hexClientPos } from '../render/map.js';
import { pickHex, pickShortcuts } from './hexpick.js';

// ── March context menu (per-unit model) ───────────────────────────────────
// Right-clicking a hex orders individual units to it via
// POST /worlds/{id}/units/{unitID}/march. The old aggregate
// /provinces/{id}/march route was removed in the per-unit migration; the map
// now marches discrete units, the same model the War drawer uses. A sea hex
// lists only ships (galleys); a land hex lists only land units; an unseen
// (fog) hex lists both, since terrain is unknown until scouted. Attack vs
// reinforce is decided server-side on arrival from the target's ownership.
// Client-chosen intent: optional colonize, optional explore (forced on an
// unseen hex — the server's FOW rule accepts nothing else there), + stance.

let expeditionRules;
let marchSelectionVersion=0;
const marchCtx = document.getElementById('march-ctx');
let cityChoices = [];
let cityChoiceVersion = 0;
async function loadMarchCities() {
  const version=++cityChoiceVersion, world=State.WORLD_ID;
  const select=document.getElementById('mctx-city');
  if (!select) return;
  cityChoices=[];
  document.getElementById('mctx-city-row').hidden=false;
  select.disabled=true;
  select.innerHTML='<option value="">Loading known cities…</option>';
  const note=document.getElementById('mctx-city-note');note.textContent='';
  try {
    const response=await fetchAuth(`/api/v1/worlds/${world}/cities`);
    if (!response.ok) throw new Error('unavailable');
    const rows=await response.json();
    if (version!==cityChoiceVersion || world!==State.WORLD_ID) return;
    cityChoices=destinationCities(rows);
    select.innerHTML=destinationCityOptions(cityChoices);
    select.disabled=!cityChoices.length;
    const dest=State.marchCtxDest;
    const current=cityChoices.find(c => dest && c.q===dest.q && c.r===dest.r);
    select.value=current?.settlement_id || '';
    if (!cityChoices.length) note.textContent='No known cities yet. Choose a destination on the map.';
    repositionMarchCtx();
  } catch {
    if (version!==cityChoiceVersion || world!==State.WORLD_ID) return;
    select.innerHTML='<option value="">City list unavailable</option>';
    note.textContent='Choose a destination on the map, or reopen to retry.';
  }
}
document.getElementById('mctx-city')?.addEventListener('change', event => {
  event.stopPropagation();
  const city=cityChoices.find(c => c.settlement_id===event.target.value);
  if (city) openMarchCtx(destinationFromCity(city), lastCtxPos?.x ?? 8, lastCtxPos?.y ?? 80);
});


const marchPreview = createMarchPreview(html => {
  const el = document.getElementById('mctx-eta');
  if (el) { el.innerHTML = html; el.style.display = html ? 'block' : 'none'; }
  revealRefusedDuration(html, document.getElementById('mctx-more'), document.getElementById('mctx-ticks'));
  repositionMarchCtx();
}, fetchAuth);

function updateMarchPreview() {
  ++marchSelectionVersion;
  if (!State.marchCtxDest) return;
  const picks = selectedMarchPicks(State.marchCtxGroups, (i,k)=>document.getElementById(`mg-${i}-${k}`)?.checked);
  const colonize = document.getElementById('mctx-colonize-chk')?.checked
    && document.getElementById('mctx-colonize-row').style.display !== 'none';
  const explore = document.getElementById('mctx-explore-chk')?.checked
    && document.getElementById('mctx-explore-row').style.display !== 'none';
  const options = marchIntentOptions(State.marchCtxDest, { landing: landingSelected(), colonize, explore,
    name: colonize ? document.getElementById('mctx-colony-name')?.value.trim() : '',
    stance: document.getElementById('mctx-stance').value });
  picks.forEach(p => { p.order = marchUnitOptions(State.marchCtxDest, p.category, options); });
  const intent = options.intent || '';
  const duration = document.getElementById('mctx-expedition');
  const exploring = (!picks.length ? intent === 'explore' : picks.some(p => p.order.intent === 'explore'));
  duration.style.display = exploring ? 'block' : 'none';
  let ticks;
  try { if (exploring) ticks = expeditionTicks(document.getElementById('mctx-ticks')); }
  catch (error) { document.getElementById('mctx-mission').textContent = error.message; marchPreview.update(State.WORLD_ID, [], {}); return; }
  document.getElementById('mctx-mission').textContent = exploring
    ? 'Explore for ' + fmtDuration(ticks) + ', then return home.'
      + (picks.some(p => p.mode === 'redirect') ? ' Forces already marching turn onto it when the Runner reaches them.' : '')
    : '';
  marchPreview.update(State.WORLD_ID, picks, {
    target_q: State.marchCtxDest.q, target_r: State.marchCtxDest.r,
    ticks,
  });
}
selectOnFocus(document.getElementById('mctx-ticks'));
marchCtx.addEventListener('input', updateMarchPreview);
marchCtx.addEventListener('change', updateMarchPreview);

export function closeMarchCtx() {
  ++marchSelectionVersion;
  ++cityChoiceVersion;
  cityChoices=[];
  marchPreview.cancel();
  closeMobilePanel(marchCtx);
  marchCtx.style.display = 'none';
  State.marchCtxUnitID = null;
  State.marchCtxDest   = null;
  State.marchCtxUnits  = [];
  State.marchCtxAll    = [];
  State.marchCtxGroups = [];
  document.getElementById('mctx-err').textContent = '';
  const etaEl = document.getElementById('mctx-eta');
  if (etaEl) { etaEl.style.display = 'none'; etaEl.innerHTML = ''; }
  document.getElementById('mctx-send').style.display = ''; // restore after a post-send confirmation collapse
  const nameEl = document.getElementById('mctx-colony-name');
  if (nameEl) { nameEl.value = ''; nameEl.style.display = 'none'; }
  const chk = document.getElementById('mctx-colonize-chk');
  if (chk) chk.checked = false;
  const prevEl = document.getElementById('mctx-colonize-preview');
  if (prevEl) { prevEl.style.display = 'none'; prevEl.innerHTML = ''; }
  const exploreRow = document.getElementById('mctx-explore-row');
  if (exploreRow) exploreRow.style.display = 'none';
  const exploreChk = document.getElementById('mctx-explore-chk');
  if (exploreChk) { exploreChk.checked = false; exploreChk.disabled = false; }
  // The menu is gone — so is any catchment preview it armed (Bugg 3).
  State.catchmentPreview = null;
  State.dirty = true;
}

// Explore and colonize are mutually exclusive intents for the same order —
// checking one clears the other rather than letting both compete silently.
export function onExploreToggle() {
  const eChk = document.getElementById('mctx-explore-chk');
  const cChk = document.getElementById('mctx-colonize-chk');
  if (eChk && eChk.checked && cChk && cChk.checked) {
    cChk.checked = false;
    onColonizeToggle();
  }
  updateMarchPreview();
}

export async function onColonizeToggle() {
  const chk = document.getElementById('mctx-colonize-chk');
  const nameEl = document.getElementById('mctx-colony-name');
  if (nameEl) nameEl.style.display = chk && chk.checked ? 'block' : 'none';
  const eChk = document.getElementById('mctx-explore-chk');
  if (chk && chk.checked && eChk && eChk.checked && !eChk.disabled) eChk.checked = false;

  // 7-hex catchment tint (render §3.6) while the colonize box is armed — NOT
  // the FOV band (that's the plain march button's affordance, bindMarchButton
  // in render/map.js). Mirrors the box's own on/off, independent of whether
  // the forecast text below (colonize-preview element) exists.
  State.catchmentPreview = (chk && chk.checked && State.marchCtxDest)
    ? { q: State.marchCtxDest.q, r: State.marchCtxDest.r } : null;
  State.dirty = true;
  updateMarchPreview();

  // Colonize catchment forecast (DEL A parity with keryx): show the founding
  // grain balance before the march is committed. Best-effort — a failed fetch
  // never blocks the March button.
  const prevEl = document.getElementById('mctx-colonize-preview');
  if (!prevEl) return;
  if (!(chk && chk.checked) || !State.marchCtxDest || landingSelected()) {
    prevEl.style.display = 'none';
    prevEl.innerHTML = '';
    repositionMarchCtx();
    return;
  }
  const dest = State.marchCtxDest;
  prevEl.style.display = 'block';
  prevEl.innerHTML = '<span style="color:var(--text-dim)">Reading the land…</span>';
  repositionMarchCtx();
  try {
    const r = await fetchAuth(`/api/v1/worlds/${State.WORLD_ID}/colonize-preview?q=${dest.q}&r=${dest.r}`);
    if (!r.ok) throw new Error();
    const p = await r.json();
    if (State.marchCtxDest !== dest) return; // the menu moved on while we fetched
    prevEl.innerHTML = renderColonizePreviewHTML(p);
  } catch (_) {
    if (State.marchCtxDest === dest) prevEl.innerHTML = '<span style="color:var(--text-dim)">No forecast available.</span>';
  }
  repositionMarchCtx();
}

// Mirrors keryx's renderColonizePreview (cmd_unit.go): grain prod − cons = net
// per tick (tick == day, mig 109 — the server's rates are already per-tick,
// no ×24), seed reach, farm note, plus known deposits/goods. FOW-safe — only
// known:true catchment hexes
// contribute to the deposit list; unknown hexes are counted, not guessed at.
// Exported for the founder-phase Host panel (render/map.js via the window
// bridge) — the founding forecast is the SAME surface with ?pop=&seed=.
// firstCity: the founder-phase host, which has no city to send grain from.
export function renderColonizePreviewHTML(p, { firstCity = false } = {}) {
  const g = p.grain || {};
  const total = (p.catchment || []).length;
  const known = total - (p.unknown_hexes || 0);
  // base_per_tick/est_net_per_tick/with_farm_per_tick are already per-tick —
  // no ×24 here now that tick == day (mig 109); that used to convert an
  // hourly tick rate to a daily one and is the same class of stale scaling
  // as cmd_goods.go's Rate/d bug.
  const prodTick = g.base_per_tick || 0;
  const rawNet = g.food_net_per_tick ?? g.est_net_per_tick ?? 0;
  const netTick = Math.abs(rawNet)<1e-9 ? 0 : rawNet;
  const netLabel = n => Math.abs(n)<0.05 ? "about even" : `${n>=0?"+":""}${n.toFixed(1)}`;
  const consTick = g.consumption_per_tick ?? (prodTick - netTick);

  let html = `<div style="color:var(--text-dim)">Catchment forecast — ${fmtNum(known)} of ${fmtNum(total)} hexes known</div>`;
  if (p.timber_warning) html += `<div>${esc(p.timber_warning)}</div>`;
  if (p.harbour_note) html += `<div>${esc(p.harbour_note)}</div>`;
  html += `<div>Food: grain ${prodTick.toFixed(1)} + fish ${(g.fish_per_tick || 0).toFixed(1)} − consumption ${consTick.toFixed(1)} per game day = ` +
    `<b style="color:${netTick < 0 ? 'var(--accent)' : 'var(--safe-text)'}">net ${netLabel(netTick)} per game day</b></div>`;
  if (netTick < 0) {
    const reach = g.ticks_until_empty != null ? ` → lasts about ${fmtDays(Math.round(g.ticks_until_empty))}` : '';
    const farmNetTick = g.with_farm_food_net_per_tick ?? ((g.with_farm_per_tick || 0) - consTick);
    const farmNote = g.starter_farm_included ? " (Demeter's farm is already included in this forecast)" : g.farm_possible === false ? ' (no farmland in known catchment — a farm will not help here)' : '';
    html += `<div>Seed ${fmtNum(Math.round(g.seed || 0))} grain${reach}. With farm: net ${netLabel(farmNetTick)} per game day${farmNote}</div>`;
    html += `<div style="color:var(--text-dim)">${firstCity ? 'This city would not feed itself — build a farm if the land bears it, or found where the land feeds more.' : 'A colony does not feed itself — build a farm if the land bears it, or send grain by internal transfer.'}</div>`;
  } else {
    html += `<div>Seed ${fmtNum(Math.round(g.seed || 0))} grain — production covers food demand.</div>`;
  }

  const dep = {};
  (p.catchment || []).forEach(ce => {
    if (!ce.known) return;
    if (ce.copper_deposit) dep.copper = true;
    if (ce.tin_deposit)    dep.tin = true;
    if (ce.silver_deposit) dep.silver = true;
    if (ce.cedar_deposit)  dep.cedar = true;
    if (ce.incense_deposit) dep.incense = true;
  });
  const extras = ['cedar', 'copper', 'incense', 'silver', 'tin'].filter(d => dep[d]).map(d => d + '-deposit ✓');
  Object.keys(p.goods || {}).sort().forEach(gk => {
    if (gk === 'grain') return;
    const rate = p.goods[gk] || 0;
    if (rate > 0) extras.push(`${esc(gk)} about ${fmtNum(Math.round(rate))} per game day`);
  });
  if (extras.length) html += `<div style="color:var(--text-dim)">Also: ${extras.join(', ')}</div>`;

  // Founding gifts (metropolis only — the server sends founding_gifts for
  // ?starter_farm=1). They fall out of the same geography as the numbers above,
  // so a founder comparing two sites sees them here instead of discovering them
  // after the irreversible settle.
  (p.founding_gifts || []).forEach(gift => {
    html += `<div>🎁 <b>${gift.label}</b> <span style="color:var(--text-dim)">— ${gift.detail}</span></div>`;
  });

  // Per-hex breakdown (DEL C — terräng-luckan): the aggregate above answers
  // "will it feed itself"; this answers "what IS the catchment" hex by hex, so
  // the Host panel lets a founder actually inspect the ground before settling
  // instead of only seeing the one hex the host stands on. FOW-safe: a
  // catchment entry only carries terrain/deposit fields when known:true — an
  // unknown hex has nothing here to leak. Server orders `catchment` as
  // [centre, ...6 neighbours] (world.go ColonizePreview) — entry 0 is tagged
  // "centrum" for readability, but nothing above depends on that ordering.
  const hexRows = (p.catchment || []).map((ce, i) => {
    const centerTag = i === 0 ? ' <span style="color:var(--text-dim)">(center)</span>' : '';
    if (!ce.known) return `<div>? <span style="color:var(--text-dim)">unexplored</span>${centerTag}</div>`;
    const hexDeps = [];
    if (ce.copper_deposit) hexDeps.push('copper');
    if (ce.tin_deposit)    hexDeps.push('tin');
    if (ce.silver_deposit) hexDeps.push('silver');
    if (ce.cedar_deposit)  hexDeps.push('cedar');
    if (ce.incense_deposit) hexDeps.push('incense');
    const depStr = hexDeps.length ? ` <span style="color:var(--text-dim)">· ${hexDeps.join(', ')}</span>` : '';
    return `<div>${catchmentTerrainLabel(ce.terrain)}${depStr}${centerTag}</div>`;
  }).join('');
  if (hexRows) {
    html += `<div style="font-size:.7rem;line-height:1.4;margin-top:.4rem;border-top:1px solid var(--border);padding-top:.3rem">${hexRows}</div>`;
  }
  return html;
}

// Human terrain label for the per-hex catchment breakdown above. Not the full
// TERRAIN_LABELS map from render/map.js (not importable here without pulling
// in the whole canvas renderer) — same fallback shape as its terrainLabel().
function catchmentTerrainLabel(t) {
  return t.charAt(0).toUpperCase() + t.slice(1).replaceAll('_', ' ');
}

// The answer to a press of March (refusal or confirmation) is read where the button is: whatever the
// dialog holds, the line is scrolled into the visible part of it (first-hour round three, item 1a).
function setMarchErr(text, html = false) {
  const el = document.getElementById('mctx-err');
  if (html) el.innerHTML = text; else el.textContent = text;
  el.scrollIntoView?.({ block: 'nearest' });
}

// The map's own quiet notice line (the pick bar's look): on a phone the march sheet closes on success
// and the confirmation is shown here, over the map.
export function showMapNotice(text) {
  document.getElementById('map-notice')?.remove();
  const bar = document.createElement('div');
  bar.id = 'map-notice'; bar.className = 'hexpick-bar map-notice'; bar.setAttribute('role', 'status');
  const msg = document.createElement('span'); msg.className = 'hexpick-prompt'; msg.textContent = text;
  const x = document.createElement('button'); x.type = 'button'; x.className = 'hexpick-cancel'; x.textContent = '✕'; x.title = 'Dismiss';
  x.addEventListener('click', () => bar.remove());
  bar.append(msg, x);
  (document.getElementById('map-root') || document.body).appendChild(bar);
  setTimeout(() => bar.remove(), 15000);
}

// A land force aimed at water: ships carry soldiers, soldiers do not walk on it. Null when the order is fine.
export const WATER_REFUSAL = 'Soldiers cannot cross water. They need a ship: build one in a coastal city.';
export function waterRefusal(dest, units, unitID = null) {
  if (!dest || !dest.isSea || dest.known === false) return null;
  if (marchEligibleUnits(units, dest, unitID).length) return null;
  const pinned = unitID && units.find(u => u.id === unitID);
  const landForce = pinned ? pinned.category !== 'naval' : units.some(u => u.category !== 'naval' && marchCtxOrderMode(u) !== null);
  return landForce ? WATER_REFUSAL : null;
}

let lastCtxPos = null;

function positionMarchCtx(screenX, screenY) {
  lastCtxPos = { x: screenX, y: screenY };
  const vw = window.innerWidth, vh = window.innerHeight;
  marchCtx.style.maxHeight = ''; // measure initial placement without a previous opening's limit
  const w = marchCtx.offsetWidth, h = marchCtx.offsetHeight;
  marchCtx.style.left = Math.min(screenX + 8, vw - w - 8) + 'px';
  // Clamp top ≥ 8 too: a menu taller than the viewport must anchor at the top
  // (max-height + overflow in .march-ctx takes it from there), never above it.
  marchCtx.style.top  = Math.max(8, Math.min(screenY + 8, vh - h - 8)) + 'px';
  repositionMarchCtx();
}

// Forecasts change height on every selection edit. Keep the established top
// and left so controls stay under the pointer; scroll additional content inside
// the remaining viewport instead of anchoring the menu's bottom to the screen.
function repositionMarchCtx() {
  if (lastCtxPos && marchCtx.style.display !== 'none') {
    const top = parseFloat(marchCtx.style.top) || 8;
    marchCtx.style.maxHeight = Math.max(0, window.innerHeight - top - 8) + 'px';
  }
}

// Pure decision helpers (AK-style extraction, see marchctx.test.mjs) — kept
// free of the DOM so a unit test can drive them directly.

// Explore is offered as an optional order on any land hex that isn't a
// settlement (attack/reinforce owns those). Sea already always explores
// (sendMarch/resolveMarchIntent below), so the checkbox would be redundant
// there.
export function exploreRowVisible(dest) {
  return !dest.isSea && !dest.isSettlement;
}

// Which march intent to send, given the destination's FOW knowledge and
// whether the player asked to explore. Mirrors march_start.go: a sea target
// always explores (no separate recall order exists for ships); an unseen
// (known === false) target accepts ONLY explore — that is the one intent the
// server's FOW rule exempts from "none of your men have ever seen it"; a
// known land target is a plain march unless the player opted into explore.
export function resolveMarchIntent(dest, exploreWanted) {
  if (dest.isSea) return 'explore';
  if (dest.known === false) return 'explore';
  return exploreWanted ? 'explore' : '';
}

// Open the march menu for a destination hex.
// dest = { q, r, terrain, isSea, known, name, isSettlement, allied }
// known === false means the hex is still fog to this Wanax — nobody of theirs
// has ever seen it, so terrain (land or sea) is unknown too. march_start.go's
// FOW rule then accepts only intent=explore (exploreRowVisible below and the
// resolveMarchIntent forcing it here mirror that server rule).
// War chooses WHO; the shared map pick (ui/hexpick.js) chooses WHERE, with every panel hidden. Confirming
// opens the real menu for that hex with the unit pinned; cancelling leaves nothing armed. The known-cities
// shortcuts ride along behind the bar's "Cities" button.
const defaultPickEnv = () => ({
  pickHex, setPickShortcuts: pickShortcuts, tileAt, destFromHex, hexClientPos, openMarchCtx,
  fetchCities: async () => {
    const response = await fetchAuth(`/api/v1/worlds/${State.WORLD_ID}/cities`);
    if (!response.ok) throw new Error('unavailable');
    return response.json();
  },
});

// Keep the menu off the chosen hex: it sits on whichever side of it has more room.
function menuXBesideHex(x) {
  return x > window.innerWidth / 2 ? Math.max(8, x - 210 - 40) : x + 28;
}

export async function chooseMarchTarget(unitID, verb = 'March', env = defaultPickEnv()) {
  closeMarchCtx();
  const unit = (State.unitsData || []).find(u => u.id === unitID);
  const picking = env.pickHex({
    prompt: verb + ' ' + ((unit && unit.display_name) || 'this force') + ': tap the destination',
    accept: ({ q, r }) => (env.tileAt(q, r) ? null : 'Not on the map.'),
  });
  env.fetchCities().then(rows => {
    const list = destinationCities(rows).map(c => ({ label: c.name + ' — ' + (c.own ? 'your city' : (c.owner || 'owner unknown')), q: c.q, r: c.r }));
    if (list.length) env.setPickShortcuts(list);
  }).catch(() => {});
  const hex = await picking;
  State.marchCtxUnitID = null;
  if (!hex) return null; // cancelled: the caller may put back what it closed
  const tile = env.tileAt(hex.q, hex.r);
  if (!tile) return null;
  const target = (State.provinceData || []).find(p => p.q === hex.q && p.r === hex.r);
  const at = env.hexClientPos(hex.q, hex.r);
  State.marchCtxUnitID = unitID;
  env.openMarchCtx(env.destFromHex(hex, tile, target), menuXBesideHex(at.x), Math.max(8, at.y - 60));
  return hex;
}

export function marchDefaultQuantity(group, index) {
  return index === 0 && group.ids.length ? 1 : 0;
}

export function ownPortDestination(dest) {
  return dest.known !== false && dest.isSettlement && dest.own === true
    && (dest.coastal === true || dest.has_harbour === true);
}

export function marchEligibleUnits(units, dest, unitID = null) {
  return units.filter(u => (!unitID || u.id === unitID) && marchCtxOrderMode(u) !== null
    && (dest.known === false || (u.category === 'naval') === dest.isSea || (dest.terrain === 'river_ford' && u.category === 'naval')
      || (ownPortDestination(dest) && u.category === 'naval')
      || (dest.isSettlement && dest.coastal === true && u.category === 'naval' && u.cargo_unit_id)
      || (unitID && !dest.isSea && !dest.isSettlement && u.category === 'naval' && u.status === 'garrison' && u.cargo_unit_id)));
}

// A ford admits both categories. Ships still need a naval mission, while land
// orders retain their existing intent. This same per-unit order feeds preview/send.
export function marchUnitOptions(dest, category, order) {
  if (category === 'naval' && dest.isSettlement) {
    const dock = { ...order };
    delete dock.stance;
    delete dock.name;
    delete dock.cargo_intent;
    if (!ownPortDestination(dest) || dock.intent !== 'land') delete dock.intent;
    return dock;
  }
  if (dest.terrain !== 'river_ford' || category !== 'naval') return { ...order };
  const naval = { ...order, intent: 'explore' };
  delete naval.stance;
  delete naval.name;
  delete naval.cargo_intent;
  return naval;
}

export function marchIntentOptions(dest, { landing = false, colonize = false, explore = false, name = '', stance = '' } = {}) {
  const options = {};
  const intent = landing ? 'land' : colonize ? 'colonize' : resolveMarchIntent(dest, explore);
  if (intent) options.intent = intent;
  if (landing && colonize) options.cargo_intent = 'colonize';
  if (colonize && name) options.name = name;
  if (!landing && !dest.isSea && stance) options.stance = stance;
  return options;
}

function landingSelected() {
  const dest = State.marchCtxDest;
  return !!(dest && dest.known !== false && !dest.isSea && dest.terrain !== 'river_ford' && (!dest.isSettlement || ownPortDestination(dest)) && State.marchCtxUnitID
    && State.marchCtxUnits.some(u => u.id === State.marchCtxUnitID && u.category === 'naval' && u.cargo_unit_id));
}

export async function openMarchCtx(dest, screenX, screenY) {
  ++marchSelectionVersion;
  marchPreview.cancel();
  State.marchCtxGroups = [];
  const more = document.getElementById('mctx-more');
  more.open = false;
  more.style.display = '';
  document.getElementById('mctx-eta').style.display = 'none';
  document.getElementById('mctx-send').style.display = '';
  document.getElementById('mctx-send').disabled = false;
  State.marchCtxDest  = dest;
  State.marchCtxUnits = [];
  hiketeiaConfirmed = false;
  document.getElementById('mctx-err').textContent = '';
  document.getElementById('mctx-name').textContent = dest.name;

  expeditionRules = undefined;
  configureExpedition(document.getElementById('mctx-ticks'), undefined);
  const unknown = dest.known === false;
  let hint;
  if (unknown)                hint = 'Travel here first, then explore nearby and return home.';
  else if (dest.isSea)        hint = 'Explore reachable sea nearby, then sail home.';
  else if (ownPortDestination(dest)) hint = 'Sail ships here to dock and stay. Everyone aboard joins this city’s garrison; land forces reinforce it. Ships take their next voyage’s provisions from this harbour.';
  else if (dest.isSettlement) hint = dest.allied ? 'March land forces here to reinforce the garrison on arrival.' : 'March land forces here, or send a laden ship to assault this coastal city on arrival.';
  else                        hint = 'March land forces to this hex, found a new settlement here, or explore and return home.';
  const waterNo = waterRefusal(dest, State.unitsData || [], State.marchCtxUnitID);
  if (waterNo) hint = waterNo;
  document.getElementById('mctx-hint').textContent = hint;

  // Colonize option only for empty, ALREADY-SEEN land tiles — and never in
  // founder phase: a people without a city cannot colonize, they FOUND (the
  // Host panel owns that affordance). Never offered blind (unknown) — the
  // server would reject it anyway (colonize is not FOW-exempt) and a founder
  // choosing a site needs the catchment forecast, which needs known ground.
  const colRow = document.getElementById('mctx-colonize-row');
  colRow.style.display = (!unknown && !dest.isSea && !dest.isSettlement && !State.founderPhase) ? 'block' : 'none';
  const chk = document.getElementById('mctx-colonize-chk');
  if (chk) chk.checked = false;

  // Explore option: any non-settlement, non-sea hex (sea already always
  // explores — see sendMarch). Forced and locked when the hex is unseen,
  // since it is the only intent that hex accepts.
  const exploreRow = document.getElementById('mctx-explore-row');
  if (exploreRow) exploreRow.style.display = exploreRowVisible(dest) ? 'block' : 'none';
  const exploreChk = document.getElementById('mctx-explore-chk');
  if (exploreChk) { exploreChk.checked = unknown; exploreChk.disabled = unknown; }

  onColonizeToggle();

  openMobilePanel(marchCtx, closeMarchCtx, { popup: true });
  marchCtx.style.display = 'flex'; // column: header · scrolling body · forecast · March → (map.html)
  positionMarchCtx(screenX, screenY);

  loadMarchCities();
  document.getElementById('mctx-units').innerHTML = '<span style="color:var(--text-dim);font-size:.75rem">Loading forces…</span>';
  const res = await fetchAuth(`/api/v1/worlds/${State.WORLD_ID}/units`);
  if (!res.ok) { document.getElementById('mctx-units').innerHTML = '<span style="color:var(--accent);font-size:.75rem">Could not load forces.</span>'; return; }
  const unitResponse = await res.json();
  if (State.marchCtxDest !== dest) return;
  expeditionRules = unitResponse.expedition_rules;
  configureExpedition(document.getElementById('mctx-ticks'), expeditionRules);
  const all = unitResponse.units || [];
  State.marchCtxAll = all;

  // Eligible: garrisoned/positioned units start a march; a unit already
  // MARCHING is eligible too — right-clicking a new destination sends it a
  // redirect via Runner (Timothy 2026-09-25: "they must be reachable by
  // orders"; marchCtxOrderMode decides march vs redirect vs not at all).
  // Naval hex → ships; land hex → land units. Unknown hex → either could fit
  // (terrain is unseen by definition), so the category filter is skipped and
  // the server sorts out a wrong-category pick (formatApiError shows why).
  State.marchCtxUnits = marchEligibleUnits(all, dest, State.marchCtxUnitID);
  const waterNoNow = waterRefusal(dest, all, State.marchCtxUnitID);
  if (waterNoNow) document.getElementById('mctx-hint').textContent = waterNoNow;
  const landing = landingSelected();
  if (landing) {
    document.getElementById('mctx-hint').textContent = ownPortDestination(dest)
      ? 'Land everyone aboard in this city’s garrison. The ship docks and stays here. Its next voyage takes provisions from this harbour.'
      : 'Land the troops here. The ship then sails home.';
    if (exploreRow) exploreRow.style.display = 'none';
  }
  renderMarchUnitList();
  updateMarchPreview();
  positionMarchCtx(screenX, screenY);
}

// Pure: which order does clicking a destination hex send for this unit —
// 'march' (fresh order, unit is idle), 'redirect' (unit is already marching,
// a Runner carries the new course to it — Timothy 2026-09-25: "it doesn't
// seem possible to give orders to units that have already been given
// orders — that is wrong, they must be reachable by orders"), or null (not
// eligible at all, e.g. still forming or fortified). Category/hex-type match
// is the caller's job (openMarchCtx) — this only judges the unit's own state.
export function marchCtxOrderMode(u) {
  if (!u.deployable) return null;
  // A marching ship is on a mission with a built-in return leg and takes no
  // orders at all (R3, megaron_plan_skeppsuppdrag_landsatt.md) — the server
  // would refuse a redirect, so it is not offered here either (the semantic
  // grind: never promise an order the game cannot deliver). Land units are
  // unaffected.
  if (u.status === 'marching') return u.category === 'naval' ? null : 'redirect';
  if (u.status === 'garrison' || u.status === 'positioned') {
    return u.stance === 'fortify' ? null : 'march';
  }
  return null;
}

// Origin groups keep type, location and order mode readable. Every member
// retains its name alongside its ID and is selected independently.
export function groupMarchUnits(units, provinceData) {
  const byKey = new Map();
  for (const u of units) {
    // A marching unit's send goes to a different endpoint (redirect via
    // Runner, not a fresh march) — mode is part of the group key so it never
    // merges with a garrisoned/positioned group of the same type+location.
    const mode = marchCtxOrderMode(u) || 'march';
    const prov = (provinceData || []).find(p => p.settlement_id === u.settlement_id || p.id === u.settlement_id);
    const loc  = prov ? prov.name : (u.q != null ? '(' + u.q + ',' + u.r + ')' : '');
    const key  = mode + '|' + u.type + '|' + loc;
    if (!byKey.has(key)) byKey.set(key, { type: u.type, category: u.category, loc, mode, ids: [], names: [] });
    const g = byKey.get(key);
    g.ids.push(u.id);
    // display_name is server-formatted ("1st Spearmen of Knossos") and always
    // present today; the type label is a fallback so a partial payload leaves a
    // readable row rather than a blank one.
    g.names.push(u.display_name || unitTypeLabel(u.type));
  }
  return Array.from(byKey.values());
}

// A group of one is fungible with nothing, so it wears its own name. A group of
// several keeps the type label — the count is the affordance there, and the
// members are listed by marchGroupNamesHTML below.
export function marchGroupLabelHTML(g) {
  const single = g.ids.length === 1;
  const head   = single ? g.names[0] : unitTypeLabel(g.type);
  // "First Spearmen of Knossos · Knossos" says Knossos twice: the name's "of X"
  // is the SUPPORTING town, loc is where the unit stands, and for a garrisoned
  // unit those coincide. Drop the tag only when it literally repeats the name's
  // own tail — a field unit's (q,r), or a unit garrisoned away from home, keeps it.
  const redundant = single && head.endsWith('of ' + g.loc);
  const locTag = (g.loc && !redundant)
    ? ' <span class="mctx-loc">· ' + esc(g.loc) + '</span>'
    : '';
  // Marked distinctly — this send is a redirect order carried by Runner, not
  // an immediate march (Timothy 2026-09-25).
  const redirectTag = g.mode === 'redirect'
    ? ' <span class="mctx-redirect">· on the march → redirect by messenger</span>'
    : '';
  return esc(head) + locTag + redirectTag;
}

// Every checkbox names its exact unit. Grouping keeps the origin readable;
// it never chooses unnamed siblings by expanding a quantity.
export function marchGroupNamesHTML(g,index=0) {
 return '<div class="mctx-names">'+g.names.map((name,k)=>
  '<label class="mctx-unit-choice"><input type="checkbox" id="mg-'+index+'-'+k+'"'
  +(k<marchDefaultQuantity(g,index)?' checked':'')+'> '+(g.ids.length===1?marchGroupLabelHTML(g):esc(name))+'</label>'
 ).join('')+'</div>';
}

export function selectedMarchPicks(groups,selected) {
 const picks=[];
 groups.forEach((g,i)=>g.ids.forEach((id,k)=>{
  if(selected(i,k))picks.push({id,name:g.names?.[k]||unitTypeLabel(g.type),mode:g.mode,category:g.category});
 }));
 return picks;
}

function renderMarchUnitList() {
  const el = document.getElementById('mctx-units');
  const stanceRow = document.getElementById('mctx-stance-row');
  State.marchCtxGroups = [];
  if (!State.marchCtxUnits.length) {
    const dest = State.marchCtxDest;
    let empty = 'No land forces ready to march.';
    if (waterRefusal(dest, State.marchCtxAll || [], State.marchCtxUnitID)) empty = '';
    else if (dest && dest.isSea) empty = 'No galleys available. Build ships in a coastal city first.';
    else if (dest && dest.known === false) empty = 'No forces ready to explore.';
    el.innerHTML = empty ? '<p style="font-size:.73rem;color:var(--text-dim);margin:.3rem 0">' + empty + '</p>' : '';
    stanceRow.style.display = 'none';
    return;
  }
  State.marchCtxGroups = groupMarchUnits(State.marchCtxUnits, State.provinceData);
  el.innerHTML = State.marchCtxGroups.map((g,i)=>
    (g.ids.length>1?'<div class="mctx-row"><span class="mctx-label">'+marchGroupLabelHTML(g)+'</span></div>':'')
    +marchGroupNamesHTML(g,i)
  ).join('');
  // Fleets have no stance — only land units take a stance.
  stanceRow.style.display = (landingSelected() || State.marchCtxDest?.isSea || State.marchCtxUnits.every(u => u.category === 'naval')) ? 'none' : 'block';
}

// Hiketeia (Timothy 2026-10-24): the server refuses an order against a risen
// host you can see until it is confirmed; "March anyway" sends it again.
let hiketeiaConfirmed = false;
export function hiketeiaRefusalHTML(failed) {
  const r = failed.find(f => f.data && f.data.hiketeia);
  return r ? esc(formatApiError(r.data, '')) + ' <button class="btn-small" id="mctx-hiketeia-go">March anyway</button>' : '';
}

export async function sendMarch() {
  const destination=State.marchCtxDest;
  if (!destination) return;
  // Each pick carries its own mode — a marching unit's send goes to
  // /recall (redirect), everyone else's to /march (Timothy 2026-09-25).
  // Mixed selections must work: some units march, some redirect, in the
  // same send.
  const picks = selectedMarchPicks(State.marchCtxGroups, (i,k)=>document.getElementById(`mg-${i}-${k}`)?.checked);
  if (!picks.length) {
    // An empty list never asks the player to choose from it: say why there is nothing to send.
    setMarchErr(State.marchCtxGroups.length ? 'Choose the forces to send by name.'
      : waterRefusal(State.marchCtxDest, State.marchCtxAll || [], State.marchCtxUnitID) || 'No forces are ready to send there.');
    return;
  }
  // Naval fleets carry no stance.
  const stance = State.marchCtxDest.isSea ? '' : (document.getElementById('mctx-stance').value || '');
  const chk = document.getElementById('mctx-colonize-chk');
  const colonize = !!(chk && chk.checked
    && document.getElementById('mctx-colonize-row').style.display !== 'none');
  const nameEl = document.getElementById('mctx-colony-name');
  const colonyName = colonize && nameEl ? nameEl.value.trim() : '';
  const exploreChk = document.getElementById('mctx-explore-chk');
  const exploreRow = document.getElementById('mctx-explore-row');
  const exploreWanted = !!(exploreChk && exploreChk.checked
    && exploreRow && exploreRow.style.display !== 'none');
  const options = marchIntentOptions(State.marchCtxDest, { landing: landingSelected(), colonize, explore: exploreWanted, name: colonyName, stance });
  picks.forEach(p => { p.order = marchUnitOptions(State.marchCtxDest, p.category, options); });
  const intent = options.intent || '';
  let ticks;
  try { if (picks.some(p => p.order.intent === 'explore')) ticks = expeditionTicks(document.getElementById('mctx-ticks')); }
  catch (error) { setMarchErr(error.message); return; }

  marchPreview.cancel();
  const canceledForecast = document.getElementById('mctx-eta');
  if (canceledForecast) { canceledForecast.innerHTML = ''; canceledForecast.style.display = 'none'; }
  document.getElementById('mctx-send').disabled = true;
  document.getElementById('mctx-err').textContent = '';

  const selectionVersion=marchSelectionVersion, world=State.WORLD_ID;
  try {
    // A 200 unavailable ETA still validates the budget without disclosing the
    // route. A refused forecast must leave every selected unit unordered.
    await Promise.all(picks.filter(p=>p.order.intent==='explore').map(p=>
      loadMarchPreview(world,p,{target_q:destination.q,target_r:destination.r,...p.order,ticks,unit_ids:picks.map(p=>p.id).join(',')},fetchAuth)));
  } catch(error) {
    if(selectionVersion===marchSelectionVersion&&world===State.WORLD_ID){
      setMarchErr('Nothing sent — '+error.message);
    }
    if(world===State.WORLD_ID&&destination===State.marchCtxDest)document.getElementById('mctx-send').disabled=false;
    return;
  }
  if(selectionVersion!==marchSelectionVersion||world!==State.WORLD_ID||destination!==State.marchCtxDest){
    document.getElementById('mctx-send').disabled=false;
    return;
  }

  const results = await Promise.all(picks.map(p => {
    // An expedition rides a redirect as a march order (Timothy 2026-11-01);
    // a plain redirect keeps the /recall route.
    if (p.mode === 'redirect' && p.order.intent !== 'explore') {
      // Already marching — a fresh /march is refused server-side
      // (march_start.go). Redirect it via the same Runner-borne /recall
      // endpoint War → Army's Redirect button uses; colonize/explore intent
      // don't apply to an order already under way. A chosen stance does: it
      // rides its own Runner, which must catch up with the marching unit
      // (megaron_styrande_beslut §11) — sent only once the redirect is accepted.
      const body = { target_q: destination.q, target_r: destination.r };
      return fetchAuth(`/api/v1/worlds/${State.WORLD_ID}/units/${p.id}/recall`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      }).then(async res => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return { ok: false, data, err: formatApiError(data, 'Redirect failed') };
        if (!stance) return { ok: true, data, err: '' };
        const sres = await fetchAuth(`/api/v1/worlds/${State.WORLD_ID}/units/${p.id}/stance`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stance }),
        });
        const sdata = await sres.json().catch(() => ({}));
        return { ok: true, data, stanceData: sres.ok ? sdata : null,
          err: sres.ok ? '' : formatApiError(sdata, 'Stance order failed') };
      });
    }
    const body = { target_q: destination.q, target_r: destination.r };
    Object.assign(body, p.order);
    if (p.order.intent === 'explore' && ticks !== undefined) body.ticks = ticks;
    if (hiketeiaConfirmed) body.confirm_hiketeia = true;
    return fetchAuth(`/api/v1/worlds/${State.WORLD_ID}/units/${p.id}/march`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }).then(async res => {
      const data = await res.json().catch(() => ({}));
      return { ok: res.ok, data, err: res.ok ? '' : formatApiError(data, 'March failed') };
    });
  }));

  if (State.marchCtxDest !== destination) return;
  document.getElementById('mctx-send').disabled = false;
  const failed = results.filter(r => !r.ok);
  if (failed.length < results.length) {
    // Horn only for units that received the order on the spot. A field unit's
    // order rides a Runner ('order_dispatched') and sounds when it lands, in
    // ws.js — command is never instant, and the sound must not say otherwise.
    if (results.some(r => r.ok && r.data.status !== 'order_dispatched')) playWarHorn();
    // Refetch the units the order just moved. Without this the unit stays
    // 'garrison' in State until the 30s poll — and worse, map.js's 3s fast
    // poll is GATED on State.unitsData containing a marching unit, so it can
    // never start itself: the data that would wake it is the data nobody
    // fetched. The unit is then invisible for up to 30s and reappears already
    // arrived, which reads as teleportation (Timothy 2026-08-04). Harmless in
    // the live world where a tick is 3600s — the poll always beats a multi-hour
    // march — and glaring in the acceptance world at tick 6s, where 30s is five
    // game hours and the whole march fits between two samples.
    fetchAuth(`/api/v1/worlds/${State.WORLD_ID}/units`)
      .then(r => r.ok && r.json().then(d => { State.unitsData = d.units || []; State.dirty = true; }));
    // A field unit's order rides a runner, so nothing is marching yet — the
    // messenger is what the fast poll must see (its own `courierOut` branch).
    if (results.some(r => r.ok && r.data.status === 'order_dispatched')) {
      fetchAuth(`/api/v1/worlds/${State.WORLD_ID}/messengers`)
        .then(r => r.ok && r.json().then(d => { State.messengerData = d; State.dirty = true; }));
    }
  }
  // Arrival line (Fas B): the march response carries the authoritative
  // arrival_tick + derived arrives_at_utc (K4). Same destination for every
  // unit sent, so the first success speaks for all of them. The panel stays
  // open so the ETA is readable — Escape/click-away closes it as usual.
  const first = results.find(r => r.ok);
  const etaEl = document.getElementById('mctx-eta');
  // A field unit's order travels by runner (temenos_orderlopare_plan.md
  // Fas 5): the 202 is a dispatch receipt with the COURIER's ETA — the march
  // begins only on delivery. Garrisoned units keep the immediate arrival line.
  const dispatched = first && first.data.status === 'order_dispatched';
  const showEta = first && etaEl && (dispatched || first.data.arrives_at_utc || first.data.arrives_at);
  if (showEta) {
    // A redirect's Runner catches a unit already under way — it keeps
    // marching on its ORIGINAL course until the order lands, unlike a fresh
    // dispatch, which hasn't started moving yet (unit.go's Recall doc
    // comment: "command is never instant").
    const redirecting = dispatched && first.data.verb === 'redirect';
    etaEl.innerHTML = dispatched && first.data.following_unit
      ? 'Order sent' + esc(cityDestinationLabel(destination)) + ' — ' + orderPursuitText(first.data, arrivalHTML(first.data.courier_arrives_at, first.data.courier_due_tick)) + passageNote(first.data) + supersededOrderNote(first.data)
      : dispatched
      ? 'A messenger carries the order' + esc(cityDestinationLabel(destination)) + ' — reaches the unit ' +
        arrivalHTML(first.data.courier_arrives_at, first.data.courier_due_tick) +
        (first.data.catch_up === 'at_destination' ? '; follows the unit to its destination and applies there if it is still present' : redirecting ? '; the unit holds its current course until then' : '; the march begins on delivery') +
        passageNote(first.data) + supersededOrderNote(first.data)
      : '✓ Forces marching' + esc(cityDestinationLabel(destination)) + ' — arrives ' +
        arrivalHTML(first.data.arrives_at_utc || first.data.arrives_at, first.data.arrival_tick);
    // The stance for a marching unit rides a second Runner that must catch up.
    if (first.data.expedition) etaEl.innerHTML += '<br>' + esc(expeditionMissionText(first.data.expedition));
    const purse = purseLine(first.data);
    if (purse) etaEl.innerHTML += '<br>' + esc(purse);
    const sd = first.stanceData;
    if (sd) {
      etaEl.innerHTML += '<br>' + esc(stanceSentLine(sd, fmtArrival(sd.courier_arrives_at, sd.courier_due_tick)));
    }
    etaEl.style.display = 'block';
    etaEl.scrollIntoView?.({ block: 'nearest' });
  }
  // A redirect that went out but whose stance order was refused is sent, not
  // failed — the refusal still has to be read.
  const stanceRefused = results.filter(r => r.ok && r.err);
  const hiketeia = hiketeiaConfirmed ? '' : hiketeiaRefusalHTML(failed);
  if (hiketeia) {
    setMarchErr(hiketeia, true);
    document.getElementById('mctx-hiketeia-go').addEventListener('click', () => { hiketeiaConfirmed = true; sendMarch(); });
  } else if (failed.length) {
    const okCount = results.length - failed.length;
    setMarchErr((okCount ? fmtNum(okCount) + ' sent · ' : '') + failed[0].err);
  } else if (stanceRefused.length) {
    setMarchErr(stanceRefused[0].err);
  } else if (showEta) {
    // All sent — collapse the order form into a confirmation so a second
    // "March →" can't re-send the same (now marching) units. Escape/click-away
    // closes; openMarchCtx rebuilds the form from scratch next time.
    State.marchCtxUnitID = null;
    document.getElementById('mctx-city-row').hidden = true;
    document.getElementById('mctx-more').style.display = 'none';
    document.getElementById('mctx-units').innerHTML = '';
    document.getElementById('mctx-stance-row').style.display = 'none';
    document.getElementById('mctx-colonize-row').style.display = 'none';
    if (exploreRow) exploreRow.style.display = 'none';
    document.getElementById('mctx-send').style.display = 'none';
    // A phone shows the sheet full-screen: nothing is left on it but the receipt. Back to the map, receipt there.
    if (window.matchMedia?.('(max-width: 480px)').matches) {
      const receipt = etaEl.innerText || etaEl.textContent;
      closeMarchCtx();
      showMapNotice(receipt.replace(/\s*\n\s*/g, ' · ').trim());
    }
  } else {
    closeMarchCtx();
  }
  // Refresh either way — some units may have dispatched. Units drive the map's
  // per-unit movement layer.
  fetchAuth(`/api/v1/worlds/${State.WORLD_ID}/units`).then(r => r.ok && r.json().then(d => { State.unitsData = d.units || []; State.dirty = true; }));
  // …and messengers, so a dispatched runner appears on the map at once.
  fetchAuth(`/api/v1/worlds/${State.WORLD_ID}/messengers`).then(r => r.ok && r.json().then(d => { State.messengerData = d; State.dirty = true; }));
}

document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMarchCtx(); });
document.addEventListener('mousedown', e => {
  if (marchCtx.style.display !== 'none' && !marchCtx.contains(e.target) && e.target !== canvas) {
    closeMarchCtx();
  }
});

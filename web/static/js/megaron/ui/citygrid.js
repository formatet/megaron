import {stormHexPanelHTML} from './stormname.js';
import { buildingLabel } from './building_names.js';
import { fmtNum } from './fmt_num.js';
import { State } from '../state.js';
import { fetchAuth } from '../api.js';
import { playerError, esc } from './format.js';
import { isNavigable } from '../terrain.js';
import { getBuildingCatalogue, hexRowsHTML, loadStock, pickHexes, showBuildResult } from './build_rows.js';
import { BUILDING_LABELS } from './building_names.js';

// Who sends a build (city.js registers startBuild here; citygrid cannot import
// city.js, which imports this file). Returns { ok, text }.
let buildHandler = null;
export function setBuildHandler(fn) { buildHandler = fn; }

// Gubbe placement grid (P5: megaron_plan_fysisk_gubbemodell.md). Replaces the
// old percent-per-good allocation table (DE2=B, 2026-08-07) with the P0-UI-
// locked hex raster: 18 catchment hexes + a centre hex that drills into the
// settlement's built workplaces. This module owns rendering AND the
// place/unplace actions — the whole placement surface lives here, not spread
// across city.js.
//
// Layout math is a small self-contained flat-top axial→pixel projection
// (redblobgames' standard formula), deliberately NOT importing render/map.js
// — that module is a large stateful world-camera renderer, this is a static
// 19-cell widget; duplicating ~6 lines of hex-corner math beats coupling to
// map.js's internals (see P5 research: hexPts/hexPath aren't exported and
// are tightly bound to State.camera/SCALE).
//
// Colour discipline: only megaron.css :root tokens are used (no new hex
// codes) — water hexes read via --sea (already the sea's own colour
// elsewhere in the UI), land via --bg-raised, selection via --accent, full
// via --safe. Terrain TYPE is read from the printed name, not invented hue —
// consistent with the "silhouette/text over colour-coding" convention
// elsewhere (megaron_kartaktorer.md's unit-type-in-silhouette principle,
// applied to a DOM widget instead of a sprite).

const HEX_SIZE = 30; // px, centre-to-corner

function hexCorners(cx, cy, size) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const angle = Math.PI / 180 * (60 * i);
    pts.push([cx + size * Math.cos(angle), cy + size * Math.sin(angle)]);
  }
  return pts.map(p => p.join(',')).join(' ');
}

function hexCenterPx(dq, dr) {
  return {
    x: HEX_SIZE * 1.5 * dq,
    y: HEX_SIZE * Math.sqrt(3) * (dr + dq / 2),
  };
}

// Exported: the Construct flow's hex picker (ui/drawers/city.js) reuses this
// for its own option labels ("(3,-1) Plains — build") instead of a second
// copy of the same terrain-string formatting.
// The yard's workers are shared equally by every ship it is working on (server: shipyard_workers / shipyard_sharing).
export function shipyardShareNote(workers, sharing) {
  if (!(workers > 0) || !(sharing > 1)) return '';
  return `${workers} worker${workers === 1 ? '' : 's'} shared by ${sharing} ships`;
}

// The forecast rates are read once when the drawer opens; a citizen placed since then makes that good,
// so the build list must not say "Nobody here makes" it (prov 5, 2026-12-01).
export function ratesWithPlacements(rates, hexes) {
  if (!rates) return rates;
  const made = new Set((hexes || []).flatMap(h => (h.goods || []).filter(g => (g.placed_ordinals || []).length > 0).map(g => g.good_key)));
  return Object.fromEntries(Object.entries(rates).map(([k, v]) => [k, made.has(k) ? Math.max(v, 1e-6) : v]));
}

// The line under a hex's title: where this city's own citizens stand on the hex, so a row with none
// ("None of yours") is read against the hex's real workers.
export function hexWorkersLine(goods) {
  const here = (goods || []).map(g => [g.good_key, (g.placed_ordinals || []).length]).filter(([, k]) => k > 0).sort((a, b) => a[0].localeCompare(b[0], 'en'));
  return here.length ? `Your citizens here: ${here.map(([k, c]) => `${k} ${fmtNum(c)}`).join(', ')}` : '';
}

// The one free-citizen count on screen is placement-options' pool_size; the city panel's top
// row (loaded with the drawer) is rewritten from it after every grid render.
export function syncFreeToWork(root, pool) {
  const el = root?.querySelector?.('#city-free-to-work .sr-val');
  if (el) el.textContent = fmtNum(pool);
}

// On a phone the hexes are small: the pick label is the level the building becomes ("L1"), not "L0 → L1".
export function shortStep(step) {
  const narrow = typeof window !== 'undefined' && window.matchMedia?.('(max-width: 480px)').matches;
  return narrow ? String(step).replace(/^.*→\s*/, '') : step;
}

export function terrainLabel(t) {
  return (t || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

// takeLabel is the button text for taking a hex another city holds
// (megaron_plan_delad_catchment.md): says what the placement will do. Null when
// the hex is not takeable. held_building is absent when nothing stands there.
export function takeLabel(hex) {
  if (!hex || !hex.held_by || !hex.takeable) return null;
  const n = hex.held_workers || 0;
  const bld = hex.held_building ? `, its ${buildingLabel(hex.held_building.type)} becomes yours` : '';
  return `Take: ${hex.held_by}'s ${fmtNum(n)} worker${n === 1 ? ' goes' : 's go'} home${bld}`;
}

// target is {target_kind:'hex', hex_ordinal} or {target_kind:'building', building_type}
// — resolved once by the caller (which already knows which hex/building this
// row belongs to) and carried on the row as JSON, so the click handler never
// has to re-derive it from the DOM.
// The name the player reads on a row — the single source for both the row's
// heading and the alphabetical order below.
function goodLabel(target, good) {
  const shipyard = good.staffing_only && target.building_type === 'shipyard';
  const workshop = good.staffing_only && target.building_type === 'workshop';
  return shipyard ? 'Shipbuilding and repairs' : workshop ? 'Construction' : good.staffing_only ? 'Devotion' : good.good_key;
}

// Goods are always listed in alphabetical order of the label shown, whatever
// order the server sends them in (it differs per hex).
export function sortGoods(goods, target) {
  return [...(goods || [])].sort((a, b) => goodLabel(target, a).localeCompare(goodLabel(target, b), 'en'));
}

// placesNote is the line that says the land caps a good: how many places the hex has, how many are
// worked, and what building would add more. Empty when no unbuilt building raises the good here
// (the numbers come from placement-options: cap, placed, raised_by, extra_places).
// freeHint: with every citizen placed there is no +1 to press; say how a worker is moved.
export function freeHint(opts) {
  return opts && opts.total_gubbar > 0 && opts.pool_size === 0 ? 'To move one, press −1 where they stand, then +1 here.' : '';
}

export function placesNote(good) {
  if (!good || !good.raised_by || !(good.extra_places > 0) || good.cap == null) return '';
  const n = good.cap;
  return `${fmtNum(n)} place${n === 1 ? '' : 's'} here, ${fmtNum(good.placed)} worked · a ${buildingLabel(good.raised_by)} adds ${fmtNum(good.extra_places)}`;
}

export function goodRowHTML(target, good, take) {
  // −1 keys off THIS city's own gubbar (placed_ordinals), never `placed` —
  // `placed` is the hex's global occupancy, and on a hex another city holds it
  // reads full while none of those gubbar are yours (delad catchment).
  const mine = (good.placed_ordinals || []).length;
  const capped = good.cap != null;
  const full = capped && good.placed >= good.cap;
  const pipsHTML = capped
    ? Array.from({ length: good.cap }, (_, i) =>
        `<span class="gubbe-pip${i < good.placed ? '' : ' empty'}"></span>`).join('')
    : `<span style="color:var(--text-dim)">${fmtNum(good.placed)} placed, uncapped</span>`;
  const shipyard = good.staffing_only && target.building_type === 'shipyard';
  const workshop = good.staffing_only && target.building_type === 'workshop';
  const pace = Math.min(good.placed, 3);
  const nextLabel = shipyard ? (good.placed > 0 ? `${pace}x working pace` : 'waiting for shipyard workers') : workshop ? (good.placed > 0 ? `${pace}x building pace` : 'base building pace 1x — place a builder to go faster') : good.staffing_only ? (full ? 'full' : 'serves the temple') : full ? 'full' : `+${fmtNum(Number(good.marginal_yield.toFixed(1)))} per game day next`;
  const targetAttr = JSON.stringify(target).replace(/"/g, '&quot;');
  return `
    <div class="gubbe-good-row" data-good="${good.good_key}" data-cap="${good.cap ?? ''}" data-target="${targetAttr}">
      <div class="gubbe-good-text">
        <div class="gubbe-good-line"><b>${goodLabel(target, good)}</b> <span class="gubbe-dim">${good.staffing_only ? fmtNum(good.placed) + (shipyard ? ' shipyard workers' : workshop ? ' builders' : ' temple workers') : fmtNum(Number(good.rate_per_tick.toFixed(1))) + ' per game day on this hex'}</span></div>
        <div class="gubbe-good-line gubbe-good-next" style="color:var(--text-dim)">${nextLabel}</div>
        <div>${pipsHTML}</div>
        ${placesNote(good) ? `<div class="gubbe-places-note" title="${esc(placesNote(good))}">${esc(placesNote(good))}</div>` : ''}
      </div>
      <div class="gubbe-actions">
        ${take
          ? `<button class="btn-small gubbe-act gubbe-take" data-verb="place1">${esc(take)}</button>`
          : `<button class="btn-small gubbe-act" data-verb="place1" ${full ? 'disabled' : ''}>+1</button>
        <button class="btn-small gubbe-act" data-verb="fill" ${full ? 'disabled' : ''}>Fill</button>
        <button class="btn-small gubbe-act" data-verb="unplace1" ${mine > 0 ? '' : 'disabled'}>−1</button>
        <span class="btn-reason gubbe-reason">${[full ? 'Full' : '', mine > 0 ? '' : 'None of yours'].filter(Boolean).join(' · ') || '&nbsp;'}</span>`}
      </div>
    </div>`;
}

// One card per workplace building; a temple is one card per god and its
// placements carry `god` so the server knows which temple the worker stands at.
export function cityBuildingsHTML(buildings) {
  return buildings.map(b => {
    const target = { target_kind: 'building', building_type: b.building_type, ...(b.god_id ? { god: b.god_id } : {}) };
    return `
        <div class="dsec-title" data-building-type="${esc(b.building_type)}" ${b.god_id ? `data-god="${esc(b.god_id)}"` : ''}>${esc(b.name || buildingLabel(b.building_type))} L${b.level}</div>
        ${sortGoods(b.goods, target).map(good => goodRowHTML(target, good)).join('')}
      `;
  }).join('');
}

// refusalText turns a failed placement response into the line the player reads.
//
// The server has written eight distinct, human-readable refusals for this
// endpoint since it was built (api/handlers/settlement_placement.go): an empty
// citizen pool, an unscouted hex, a hex already fully staffed for that good, a
// good the terrain cannot produce, a hex outside the catchment, and so on.
// doAction used to `await fetchAuth(...)` without ever reading res.ok, so every
// one of those was thrown away and a refusal was indistinguishable from a
// working game — the player clicked +1, nothing moved, nothing was said. That
// is the most-repeated interaction in a new player's first hour.
//
// No new wording is invented here: the server's own sentence is what surfaces.
// formatApiError is the same helper every other action surface in the client
// already routes failures through (build, recruit, march, stance, load, repair,
// trade — 17 call sites); the placement grid was the only one that never
// adopted it. The status-code fallback covers a body that is empty or not JSON,
// which res.json() throws on.
export async function refusalText(res) {
  let data = null;
  try {
    data = await res.json();
  } catch {
    // empty or non-JSON body — fall through to the status-code fallback
  }
  return playerError(res, data, `Could not place that citizen (error ${res.status}).`);
}

// insertGridNote places an answer in the hex panel: under the row the player
// clicked (prov 4: a refusal at the very bottom of the panel was found only by
// scrolling; the row itself never moves), else a build answer under the hex's
// title, else at the end.
export function insertGridNote(detail, el, { top = false, after = null } = {}) {
  if (after?.isConnected) { after.after(el); return; }
  const title = top && detail.querySelector('.dsec-title');
  if (title) title.after(el); else detail.appendChild(el);
}

// placementOutcome is the network half of a grid action, with no DOM in sight —
// the same "export the pure half" seam report.js uses for buildContext. It
// answers the only two questions the caller has: did anything change (→ worth
// re-rendering), and is there something to tell the player (→ refusal).
//
// Keeping this separate is what makes the silent-failure fix testable at all:
// the widget's own render path is SVG + innerHTML + listeners, and a test that
// had to fake all of that would prove nothing about the decision.
//
// `fetchImpl` is injected so a test can drive the whole verb table off scripted
// responses. Returns { changed, refusal, refresh }.
export async function placementOutcome(verb, ctx) {
  const { placementsURL, targetBody, good, cap, fetchImpl } = ctx;
  const post = () => fetchImpl(placementsURL, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...targetBody, good_key: good }),
  });

  if (verb === 'place1') {
    const res = await post();
    if (!res.ok) return { changed: false, refusal: await refusalText(res) };
    return { changed: true, refusal: null };
  }

  if (verb === 'unplace1') {
    // Gubbar are anonymous/interchangeable (P0-UI) — removing "one" from
    // this hex/good just means the first ordinal found there.
    const listRes = await fetchImpl(placementsURL);
    if (!listRes.ok) return { changed: false, refusal: await refusalText(listRes) };
    const list = (await listRes.json()).placements || [];
    const match = list.find(p =>
      p.good_key === good &&
      (targetBody.target_kind === 'hex' ? p.hex_ordinal === targetBody.hex_ordinal
        : p.building_type === targetBody.building_type && (!targetBody.god || p.god_id === targetBody.god)));
    if (!match) {
      // The −1 button is only enabled when placed > 0, so an empty match means
      // the grid is stale — say so AND refresh, rather than the old silent
      // return that left a button which visibly did nothing.
      return { changed: false, refresh: true, refusal: 'No citizen of yours is working that here any more — refreshing.' };
    }
    const del = await fetchImpl(`${placementsURL}/${match.gubbe_ordinal}`, { method: 'DELETE' });
    if (!del.ok) return { changed: false, refusal: await refusalText(del) };
    return { changed: true, refusal: null };
  }

  if (verb === 'fill') {
    // Client-side bulk loop (no bulk endpoint) — same "+1 repeated" the
    // player could do by hand, just automated for THIS place (P0-UI:
    // "Fyll den här platsen" is fine, "Fyll bästa X" over hexes is not —
    // this never chooses WHERE, only repeats the already-chosen target).
    const guard = cap != null ? cap : 500; // uncapped (grain): a sane stop, not a real limit
    let placedCount = 0;
    for (let i = 0; i < guard; i++) {
      const r = await post();
      if (!r.ok) {
        // Placed nothing at all: no pip will move, so this is the silent case
        // and the reason has to be said. Placed some and then stopped: the
        // pips moved, the player got their feedback, and the stop reason is
        // visible in the re-rendered row.
        if (placedCount === 0) return { changed: false, refusal: await refusalText(r) };
        break;
      }
      placedCount++;
    }
    return { changed: placedCount > 0, refusal: null };
  }

  return { changed: false, refusal: null };
}

// selectionKey identifies which hex (or the city centre) the player has open,
// so a re-render can put them back where they were. Kept as a tiny pure helper
// because it is the one piece of the restore path worth locking in a test.
export function placementTargetKey(hexes,targetHex,selected=null){
 if(!targetHex)return selected;
 const hex=hexes.find(h=>h.hex_q===targetHex.q&&h.hex_r===targetHex.r);
 return hex?`hex:${hex.hex_ordinal}`:null;
}

export function selectionKey(g) {
  if (!g || !g.dataset) return null;
  return g.dataset.target === 'city' ? 'city' : 'hex:' + g.dataset.ordinal;
}

// Only the newest render may paint. Clicking +1 three times quickly fires three
// POSTs and three re-renders whose fetches can settle out of order — without
// this guard the last DOM written could be the OLDEST response, so the grid
// would show one citizen placed when three were. Repeated clicking is exactly
// the workflow this widget is for, so the race is the normal case, not an edge.
let renderSeq = 0;
// What the player has open per grid. A silent refresh started earlier must
// restore THIS, not the selection it was started with — the player may have
// clicked another hex while its reply was in flight.
const liveSelection = new WeakMap();

// renderGubbeGrid mounts the whole widget (SVG raster + selection panel)
// into containerEl. centerQ/centerR are the settlement's own tile — the
// catchment ring is relative to it (server returns absolute hex_q/hex_r).
//
// opts.selected  — a selectionKey() to re-open after painting, so +1/−1 leaves
//                  the player on the hex they were working on.
// opts.silent    — skip the "Loading…" wipe. A re-render after an action must
//                  never collapse the widget to a one-line box and grow back:
//                  that flicker is what made the panel appear to jump away on
//                  every click (Timothy 2026-09-10).
// The pick mode the live grid is in (null outside it): a drawer rebuilt by a live update asks this to
// put the player's pending "choose a hex" back where it was.
let livePick = null;
// The last build answer given in the grid's detail panel: it stays through the redraws until the player acts again.
let gridNote = null;
export function currentPick() { return livePick; }

export async function renderGubbeGrid(containerEl, provinceID, centerQ, centerR, renderOpts = {}) {
  const { selected = null, silent = false, targetHex=null, buildingType=null, god=null, pick=null, rates=null } = renderOpts;
  const mySeq = ++renderSeq;
  livePick = pick;
  if (!silent) { liveSelection.delete(containerEl); containerEl.innerHTML = '<div class="loading" style="font-size:.8rem">Loading…</div>'; }

  let opts;
  const stockP = loadStock(provinceID); // what the city holds, for the Build here rows
  try {
    const res = await fetchAuth(`/api/v1/worlds/${State.WORLD_ID}/provinces/${provinceID}/placement-options`);
    if (!res.ok) throw new Error('placement-options ' + res.status);
    opts = await res.json();
  } catch (e) {
    console.error('renderGubbeGrid', e);
    // A failed background refresh must not destroy a working grid the player is
    // mid-click in; only the first load has nothing to preserve.
    if (!silent) containerEl.innerHTML = '<p class="empty-state">Could not load catchment.</p>';
    return;
  }
  if (mySeq !== renderSeq) return; // a newer click already owns the DOM

  const hexes = opts.hexes || [];
  const buildings = opts.buildings || [];
  // Null when the catalogue cannot be loaded: then no build rows, the grid still works.
  const catalogue = await getBuildingCatalogue();
  const stock = await stockP;
  if (mySeq !== renderSeq) return;
  // Pick mode: hex "q,r" -> level step, for every hex that can take pick.type now.
  const pickable = pick ? pickHexes(pick.type, opts) : null;
  const pickName = pick ? (BUILDING_LABELS[pick.type] || pick.type) : '';
  const selectedHex=targetHex&&hexes.find(h=>h.hex_q===targetHex.q&&h.hex_r===targetHex.r);

  // SVG viewBox: compute from actual hex centres so the widget scales to
  // whatever the catchment ring's true pixel spread is, rather than a
  // hardcoded guess (a fixed guess would clip a differently-sized ring
  // silently — the ring is always 18, but paranoia here is cheap).
  const points = [{ dq: 0, dr: 0, isCentre: true, ordinal: 0 }]
    .concat(hexes.map(h => ({ dq: h.hex_q - centerQ, dr: h.hex_r - centerR, hex: h })));
  const pixels = points.map(p => ({ ...p, ...hexCenterPx(p.dq, p.dr) }));
  const pad = HEX_SIZE * 1.4;
  const minX = Math.min(...pixels.map(p => p.x)) - pad;
  const maxX = Math.max(...pixels.map(p => p.x)) + pad;
  const minY = Math.min(...pixels.map(p => p.y)) - pad;
  const maxY = Math.max(...pixels.map(p => p.y)) + pad;

  const cells = pixels.map(p => {
    if (p.isCentre) {
      return `<g class="gubbe-hex-g" data-target="city">
        <polygon class="gubbe-hex gubbe-city-hex${pick ? ' pick-dim' : ''}" points="${hexCorners(p.x, p.y, HEX_SIZE)}"></polygon>
        <text x="${p.x}" y="${p.y}" class="gubbe-hex-label">City</text>
      </g>`;
    }
    const h = p.hex;
    const water = isNavigable(h.terrain);
    const anyGood = (h.goods || [])[0];
    const full = anyGood && anyGood.cap != null && (h.goods || []).every(g => g.cap == null || g.placed >= g.cap);
    const step = pickable && pickable.get(`${h.hex_q},${h.hex_r}`);
    const cls = ['gubbe-hex', water ? 'water' : '', full ? 'full' : '', h.held_by ? (h.takeable ? 'takeable' : 'held') : '', pick ? (step ? 'pick-ok' : 'pick-dim') : ''].filter(Boolean).join(' ');
    return `<g class="gubbe-hex-g" data-target="hex" data-ordinal="${h.hex_ordinal}">
      <polygon class="${cls}" points="${hexCorners(p.x, p.y, HEX_SIZE)}"></polygon>
      <text x="${p.x}" y="${p.y - 4}" class="gubbe-hex-label">${h.hex_q},${h.hex_r}</text>
      <text x="${p.x}" y="${p.y + 9}" class="gubbe-hex-sub${step ? ' pick-step' : ''}">${step ? shortStep(step) : `${fmtNum((h.goods || []).length)} good${(h.goods || []).length === 1 ? '' : 's'}`}</text>
    </g>`;
  }).join('');

  // 18 revealed ring positions is the norm (own catchment ⊂ own sight
  // radius, P4 §P4 doc comment) — but an ordinal missing here IS a real fog
  // hex (P0-UI: "FOW-hex = svart = icke-placerbar"), not a bug, so a gap in
  // the ring is drawn as a dim placeholder rather than silently omitted.
  const seenOrdinals = new Set(hexes.map(h => h.hex_ordinal));
  let fowCells = '';
  for (let ord = 1; ord <= 18; ord++) {
    if (seenOrdinals.has(ord)) continue;
    // No coordinate is known for an unseen hex ordinal — there is nowhere
    // principled to place it on the grid, so it is listed in text instead
    // of guessed onto the canvas.
    fowCells += `<div class="gubbe-fow-note">#${ord} not yet scouted</div>`;
  }

  containerEl.innerHTML = `
    <div class="gubbe-head">
      <div class="gubbe-head-row"><span>Citizens: <b>${fmtNum(opts.total_gubbar - opts.pool_size)} of ${fmtNum(opts.total_gubbar)}</b> placed</span><span class="gubbe-head-free">${fmtNum(opts.pool_size)} free</span></div>
      <div class="gubbe-head-hint">${esc(freeHint(opts)) || '&nbsp;'}</div>
    </div>
    ${pick ? `<div class="build-pick-bar">${pickable.size ? `Choose a hex for the ${esc(pickName)}` : `No hex in your catchment can take a ${esc(pickName)} now`} · <button class="btn-small" data-pick-cancel>Cancel</button></div>` : ''}
    <svg class="gubbe-svg" viewBox="${minX} ${minY} ${maxX - minX} ${maxY - minY}" preserveAspectRatio="xMidYMid meet">${cells}</svg>
    ${fowCells ? `<div class="gubbe-fow-list">${fowCells}</div>` : ''}
    <div id="gubbe-detail" class="gubbe-detail-panel">
      <p class="empty-state">Click a catchment hex, or the city hex for buildings.</p>
    </div>`;

  syncFreeToWork(document, opts.pool_size);

  // What the player has open right now. Updated by selectTarget and handed to
  // the next render so +1/−1 does not close the panel they are clicking in.
  let openKey = silent && liveSelection.has(containerEl) ? liveSelection.get(containerEl) : placementTargetKey(hexes,targetHex,selected);

  const rerender = (extra = {}) => renderGubbeGrid(containerEl, provinceID, centerQ, centerR,
    { selected: openKey, silent: true, rates, ...extra });

  // A refusal is shown where the player just clicked and does NOT re-render:
  // nothing changed on the server, so rebuilding the widget would only throw
  // away the selected hex and leave the player with no way back to the button
  // they pressed. On success we re-render as before.
  const showRefusal = (msg, ok = false, { top = false, after = null } = {}) => {
    const detail = containerEl.querySelector('#gubbe-detail');
    if (!detail) return;
    let el = detail.querySelector('.gubbe-refusal');
    if (!el) {
      el = document.createElement('div');
      insertGridNote(detail, el, { top, after });
    }
    el.className = ok ? 'gubbe-refusal gubbe-built' : 'gubbe-refusal';
    el.textContent = msg;
    el.scrollIntoView?.({ block: 'nearest' });
    if (top) gridNote = { key: openKey, msg, ok };
  };

  // [Build] on a hex row: same function as the Construct list. Success leaves
  // pick mode and repaints; a refusal stays where the player clicked.
  const buildOnHex = async (btn) => {
    if (!buildHandler) return;
    const stale = containerEl.querySelector('.gubbe-refusal');
    if (stale) stale.remove();
    gridNote = null;
    btn.disabled = true;
    const spec = { type: btn.dataset.buildType, hex_q: Number(btn.dataset.buildQ), hex_r: Number(btn.dataset.buildR) };
    const out = await buildHandler(spec);
    if (out.ok) await rerender({ pick: null });
    else btn.disabled = false;
    // Under the clicked row; if that row is gone (built, redrawn) the old place at the end.
    if (!showBuildResult(containerEl, spec, out.text, out.ok, out.detail)) showRefusal(out.text, out.ok, { top: true });
  };

  const doAction = async (verb, targetBody, good, cap, row = null) => {
    // Clear any refusal from a previous click so a stale line never reads as
    // the verdict on this one.
    const stale = containerEl.querySelector('.gubbe-refusal');
    if (stale) stale.remove();

    const out = await placementOutcome(verb, {
      placementsURL: `/api/v1/worlds/${State.WORLD_ID}/provinces/${provinceID}/placements`,
      targetBody, good, cap, fetchImpl: fetchAuth,
    });
    // Re-render FIRST, then speak: rerender rebuilds #gubbe-detail, so a
    // refusal written before it would be wiped by the refresh it asked for.
    if (out.changed || out.refresh) await rerender();
    // A re-render replaced the clicked row: find its twin (same good, same target) in the new panel.
    const anchor = row?.isConnected ? row : Array.from(containerEl.querySelectorAll('#gubbe-detail .gubbe-good-row'))
      .find(r => r.dataset.good === good && r.dataset.target === row?.dataset.target) || null;
    if (out.refusal) showRefusal(out.refusal, false, { after: anchor });
  };

  // selectTarget opens one hex (or the city centre) in the detail panel. Shared
  // verbatim by the click handler and by the post-render restore below — the
  // restore must not be a second, drifting copy of the selection logic.
  const selectTarget = (g) => {
    containerEl.querySelectorAll('.gubbe-hex').forEach(el => el.classList.remove('selected'));
    const poly = g.querySelector('.gubbe-hex');
    if (poly) poly.classList.add('selected');
    openKey = selectionKey(g);
    liveSelection.set(containerEl, openKey);
    const detail = containerEl.querySelector('#gubbe-detail');
    if (!detail) return;

    const cityLink = '<p class="build-city-link">Build in the city → <button class="btn-small" data-goto-buildings>Buildings</button></p>';
    if (pick) {
      // Pick mode: only the build row for the chosen type, on an eligible hex.
      const hex = g.dataset.target === 'hex' && hexes.find(h => h.hex_ordinal === Number(g.dataset.ordinal));
      const rows = hex ? hexRowsHTML(catalogue, opts, hex.hex_q, hex.hex_r, pick.type, stock, ratesWithPlacements(rates, hexes)) : '';
      detail.innerHTML = hex
        ? `<div class="dsec-title">(${hex.hex_q},${hex.hex_r}) — ${terrainLabel(hex.terrain)}</div>${rows || `<p class="empty-state">A ${esc(pickName)} cannot be built here.</p>`}`
        : `<p class="empty-state">A ${esc(pickName)} is built on a catchment hex, not in the city.</p>`;
    } else if (g.dataset.target === 'city') {
      detail.innerHTML = (buildings.length ? cityBuildingsHTML(buildings) : '<p class="empty-state">No workplace buildings staffed here yet.</p>') + cityLink;
    } else {
      const ordinal = Number(g.dataset.ordinal);
      const hex = hexes.find(h => h.hex_ordinal === ordinal);
      if (!hex) return;
      const buildHere = hexRowsHTML(catalogue, opts, hex.hex_q, hex.hex_r, undefined, stock, ratesWithPlacements(rates, hexes));
      detail.innerHTML = `
        <div class="dsec-title">(${hex.hex_q},${hex.hex_r}) — ${terrainLabel(hex.terrain)}</div>
        ${isNavigable(hex.terrain)?stormHexPanelHTML(hex.hex_q,hex.hex_r):''}
        <p class="gubbe-hex-workers" title="${esc(hexWorkersLine(hex.goods))}">${esc(hexWorkersLine(hex.goods)) || '&nbsp;'}</p>
        ${hex.held_by ? `<p class="gubbe-held-note">Held by ${esc(hex.held_by)} — already worked by another city${hex.takeable ? '' : ' — stand a unit there in fortify or sentry to take it'}</p>` : ''}
        ${(hex.goods || []).length
          ? sortGoods(hex.goods, { target_kind: 'hex', hex_ordinal: hex.hex_ordinal }).map(good => goodRowHTML({ target_kind: 'hex', hex_ordinal: hex.hex_ordinal }, good, takeLabel(hex))).join('')
          : '<p class="empty-state">No producible good on this hex.</p>'}
        ${buildHere ? `<div class="dsec-title">Build here</div>${buildHere}` : ''}`;
    }

    if (gridNote && gridNote.key === openKey && !detail.querySelector('.gubbe-refusal')) {
      const el = document.createElement('div');
      el.className = gridNote.ok ? 'gubbe-refusal gubbe-built' : 'gubbe-refusal';
      el.textContent = gridNote.msg;
      const title = detail.querySelector('.dsec-title');
      if (title) title.after(el); else detail.prepend(el);
    }
    detail.querySelectorAll('[data-build-act="build-hex"]').forEach(btn => btn.addEventListener('click', () => buildOnHex(btn)));
    detail.querySelector('[data-goto-buildings]')?.addEventListener('click', () => document.querySelector('#city-body [data-tab="byggnader"]')?.click());

    detail.querySelectorAll('.gubbe-act').forEach(btn => {
      btn.addEventListener('click', () => {
        const row = btn.closest('.gubbe-good-row');
        const good = row.dataset.good;
        const cap = row.dataset.cap === '' ? null : Number(row.dataset.cap);
        // dataset already HTML-entity-decodes the attribute (the &quot;
        // escaping in goodRowHTML is only needed to keep the attribute
        // itself well-formed), so this is plain JSON by the time it's read.
        const target = JSON.parse(row.dataset.target);
        doAction(btn.dataset.verb, target, good, cap, row);
      });
    });
  };

  containerEl.querySelector('[data-pick-cancel]')?.addEventListener('click', () => rerender());
  const groups = Array.from(containerEl.querySelectorAll('.gubbe-hex-g'));
  groups.forEach(g => g.addEventListener('click', () => {
    gridNote = null; // the player acts again: the last answer has been read
    selectTarget(g);
    // Picking a hex for a building: its Build button must be in view, not below the fold.
    if (pick) containerEl.querySelector('#gubbe-detail .build-row')?.scrollIntoView?.({ block: 'nearest' });
  }));

  // Put the player back on the hex they were working on. A hex that vanished
  // between renders (fog, ownership) simply leaves the panel closed rather
  // than throwing.
  if (openKey) {
    const again = groups.find(g => selectionKey(g) === openKey);
    if (again) selectTarget(again);
    if(buildingType&&!selectedHex&&!pick){
      const title=[...containerEl.querySelectorAll('[data-building-type]')].find(el=>el.dataset.buildingType===buildingType&&(!god||el.dataset.god===god));
      if(title){title.classList.add('ucard-focus');title.scrollIntoView({block:'center'});}
    }
  }
}

import { templeTitheHTML } from './kult_kharis.js';
import { confirmInline, showInlineResult } from '../inline_result.js';
import { State, ownCapital } from '../../state.js';
import { fetchAuth } from '../../api.js';
import { registerDrawerTab } from '../codex.js';
import { esc, playerError, errorDetail } from '../format.js';
import { fmtEta } from '../time.js';
import { fmtDays } from '../fmt_num.js';
import { serverNow } from '../../clock.js';
import { renderLockedActions } from '../misc.js';
import { demolishPrompt, demolishResultLine } from '../demolish.js';
import { realmKultHTML, prayerActionID } from './kult_realm.js';
import { getBuildingCatalogue, templeInfoLine } from '../build_rows.js';
import { offerRowHTML, giftStepsHTML, giftSteps, checkedStep, offeringFromEntries, offerFoodText, chosenTarget, scopeFactor, scaledRecipe, stormHexRefusal, stormHexText } from './kult_offer.js';
import { pickHex } from '../hexpick.js';
import { kharisNetView, kharisDecayHTML, kharisRulesHTML, kharisStandingHTML } from './kult_kharis.js';

// ── Kult drawer ───────────────────────────────────────────────────────────
// See cityLoadSeq: an older reply must not replace what a newer load rendered.
let dispatchCityID=null,dispatchWorldID=null;
const dispatchCity=()=>dispatchWorldID===State.WORLD_ID?dispatchCityID:null;
export function kultCityForID(provinces,id,fallback){
 return id?provinces.find(p=>p.own&&p.id===id)||null:fallback;
}
const activeKultCity=()=>kultCityForID(State.provinceData||[],dispatchCity(),ownCapital());
const activeKultSettlement=()=>{const city=activeKultCity();return city?.settlement_id||(!dispatchCity()?State.MY_SETTLEMENT_ID:null);};
export async function openKultFromDispatch(id){
 if(!kultCityForID(State.provinceData||[],id,null))return;
 dispatchCityID=id;dispatchWorldID=State.WORLD_ID;kultTab='prayers';window.openDrawer?.('kult');await loadKultDrawer();
}
let kultLoadSeq = 0;
let kultTab = 'kharis';
registerDrawerTab('kult', () => kultTab);
export async function loadKultDrawer() {
 const seq=++kultLoadSeq, world=State.WORLD_ID;
 const el=document.getElementById('kult-body');
 el.innerHTML='<div class="loading">Loading…</div>';
 try {
  const response=await fetchAuth('/api/v1/worlds/'+world+'/cult');
  if(!response.ok)throw new Error('cult unavailable');
  const view=await response.json();
  const locked=await renderLockedActions('cult');
  const catalogue=(view.unbuilt_temples||[]).length?await getBuildingCatalogue():null;
  if(seq!==kultLoadSeq||world!==State.WORLD_ID)return;
  prayerFood.clear();
  prayerCatalog=(view.prayers||[]).map(p=>({...p,action_id:prayerActionID(p)}));
  el.innerHTML=realmKultHTML(view,kultTab,prayerStatusHTML,god=>templeInfoLine(god,catalogue))+locked;
  el.querySelectorAll?.('[data-cult-tab]').forEach(button=>button.addEventListener('click',()=>{
   kultTab=button.dataset.cultTab;
   el.querySelectorAll('[data-cult-tab]').forEach(b=>{b.classList.toggle('active',b===button);b.setAttribute('aria-selected',b===button?'true':'false');});
   el.querySelectorAll('[data-cult-panel]').forEach(panel=>panel.hidden=panel.dataset.cultPanel!==kultTab);
  }));
  el.querySelectorAll?.('[data-cult-demolish]').forEach(button=>button.addEventListener('click',()=>demolishCultTemple(view.temples.find(t=>t.id===button.dataset.cultDemolish))));
  el.querySelectorAll?.('[data-cult-rich-on]').forEach(button=>button.addEventListener('click',()=>setRichOffering(button.dataset.cultRichOn,el.querySelector('[data-cult-rich-good="'+button.dataset.cultRichOn+'"]')?.value)));
  el.querySelectorAll?.('[data-cult-rich-off]').forEach(button=>button.addEventListener('click',()=>setRichOffering(button.dataset.cultRichOff,null)));
  // A built temple opens on its own worker row, not the plain City drawer (prov 6: 0/2 workers for ~30 game days).
  el.querySelectorAll?.('[data-cult-staff]').forEach(button=>button.addEventListener('click',async()=>(await import('./city.js')).openCityFromDispatch({type:'staff',id:button.dataset.cultStaff,building:'temple',god:button.dataset.god||null})));
  el.querySelectorAll?.('[data-cult-city]').forEach(button=>button.addEventListener('click',()=>window.openCitySettlement(button.dataset.cultCity)));
 }catch(error){if(seq===kultLoadSeq&&world===State.WORLD_ID)el.innerHTML='<p class="empty-state">Could not load your realm’s cult. Try again.</p>';}
}

// PUT turns the temple's rich offering on with a good, DELETE turns it off. The
// fetchAuth telemetry records the verb (rich_offering_set / rich_offering_cleared).
async function setRichOffering(templeID,good){
 const url='/api/v1/worlds/'+State.WORLD_ID+'/temples/'+templeID+'/rich-offering';
 try{
  const res=await fetchAuth(url,good?{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({good})}:{method:'DELETE'});
  if(!res.ok){const r=await res.json().catch(()=>({}));showInlineResult('kult-body',playerError(res,r,'Could not change the rich offering'),true,errorDetail(res,r));return;}
  await loadKultDrawer();
 }catch(_){showInlineResult('kult-body','Could not change the rich offering. Try again.',true);}
}

async function demolishCultTemple(temple){
 if(!temple)return;
 const host=document.getElementById('cult-demolish-'+temple.id);
 const url='/api/v1/worlds/'+State.WORLD_ID+'/provinces/'+temple.province_id+'/buildings';
 try{
  const response=await fetchAuth(url);if(!response.ok)throw new Error();
  const building=(await response.json()).find(b=>b.id===temple.id);
  if(!building?.demolition_kharis){showInlineResult(host,'Temple consequences are unavailable. Try again.',true);return;}
  confirmInline(host,demolishPrompt(temple.name+' in '+temple.city_name,building.demolition_kharis),async()=>{
   const res=await fetchAuth(url+'/'+temple.id,{method:'DELETE'});const result=await res.json();
   if(!res.ok){showInlineResult(host,playerError(res,result,'Could not demolish'),true,errorDetail(res,result));return;}
   await loadKultDrawer();showInlineResult('kult-body',demolishResultLine(temple.name,result.citizens_lifted,result.demolition_kharis));
  },{confirmLabel:'Demolish',cancelLabel:'Keep it'});
 }catch(_){showInlineResult(host,'Could not load demolition consequences. Try again.',true);}
}

// Tithe priority order (grain first, then fish, timber, silver) — meaningful, not alphabetical.
const TEMPLE_GOOD_ORDER = ['grain', 'fish', 'timber', 'silver'];
function templeGoodsText(goods, separator) {
  const entries = Object.entries(goods || {}).sort(([a], [b]) => {
    const ai = TEMPLE_GOOD_ORDER.indexOf(a), bi = TEMPLE_GOOD_ORDER.indexOf(b);
    return (ai < 0 ? 4 : ai) - (bi < 0 ? 4 : bi) || a.localeCompare(b);
  });
  return entries.map(([good, amount]) => esc(String(Number(amount.toPrecision(4)))) + ' ' + esc(good)).join(separator) || '—';
}

export function templeOfferingsHTML(offers) {
  let html = '<div class="dsec"><div class="dsec-title">Temple offerings</div>';
  if (!offers.length) {
    return html + '<p class="empty-state">No temples</p></div>';
  }
  for (const t of offers) {
    const mark = t.fed ? '<span style="color:var(--safe)">✓</span>' : '<span style="color:var(--accent)">✗</span>';
    const next = (t.paid_fraction > 0 || t.fed) ? templeGoodsText(t.offering, ' + ') : 'unfunded (nothing taken)';
    html += '<div class="stat-row" style="align-items:flex-start;flex-wrap:wrap"><span class="sr-label">' + esc(t.name || '') + (t.temple ? ' — ' + esc(t.temple) : '') + ': </span> ' +
      '<span class="sr-val">reference ' + templeGoodsText(t.required_goods, ' + ') + ' per game day<br>' +
      'Alternatives: ' + templeGoodsText(t.alternatives, ' or ') + '<br>' +
      'Stock: ' + templeGoodsText(t.stock, ', ') + '<br>' +
      'Next gift: ' + next + ' ' + mark + templeTitheHTML(t) + '</span></div>';
  }
  return html + '</div>';
}

// sd.cult_level is NOT a five-tier cult-level progression — the server never
// runs one. internal/kharis/tick.go's deriveMood "replaces player-set
// cult_level" and writes ONE of the same four kharis-mood tiers as
// sd.divine_mood into this column instead, just spelled in Swedish:
// tveksam/vardig/overdadig/vredgad (religion.MoodSuspicious/Indifferent/
// Favorable thresholds). 'enkel' is settlement.go's fallback for a player
// whose first daily tick hasn't run yet (no mood derived at all) — also not
// a tier. 'forsummad'/'praktfull' were the old five-tier model's labels and
// the server can never send them (2026-08-26 audit, megaron_arbetssatt.md
// semantic gate — this table was leaking 'tveksam'/'vredgad' straight to the
// screen as raw Swedish).
const CULT_LABELS = { enkel:'Not yet assessed', tveksam:'Suspicious', vardig:'Indifferent', overdadig:'Favorable', vredgad:'Wrathful' };

// cultLevelLabel translates sd.cult_level for display. Pure — no DOM/State —
// so it can be unit-tested directly (economy.js/cargo.js pattern).
export function cultLevelLabel(cultLevel) {
  return CULT_LABELS[cultLevel] || cultLevel;
}

let prayerCatalog = [];
const prayerFood = new Map();

// Offer opens the offering row under the prayer; nothing is sent yet.
export async function okRite(prayerID) {
  const prayer = prayerCatalog.find(p => p.action_id === prayerID || p.id === prayerID);
  const host = document.getElementById('offer-row-' + prayerID);
  if (!prayer || !host) return;
  const stock = {};
  try {
    const base='/api/v1/worlds/'+State.WORLD_ID+'/provinces/'+prayer.province_id;
    const [r,status]=await Promise.all([fetchAuth(base+'/goods'),fetchAuth(base)]);
    if(!r.ok||!status.ok)throw new Error('city unavailable');
    (await r.json()).forEach(g=>{stock[g.key]=g.amount;});
    prayerFood.set(prayerID,(await status.json()).settlement?.food);
  } catch (_) {showInlineResult(host,'Could not load this temple’s city. Try again.',true);return;}
  host.innerHTML = offerRowHTML({...prayer,id:prayerID}, stock);
  // The food line follows the fields as the gift is changed.
  const foodLine = host.querySelector('[data-offer-food]');
  const inputs = Array.from(host.querySelectorAll('.offer-input'));
  const update = () => {
    const offering = Object.fromEntries(inputs.map(i => [i.dataset.good, Number(i.value) || 0]));
    if (foodLine) foodLine.textContent = offerFoodText(offering, stock, prayerFood.get(prayerID), prayer.city_name);
  };
  inputs.forEach(i => i.addEventListener('input', update));
  // The fields mirror the checked gift step. A wider blessing re-prices the steps; a changed
  // field in "Offer other goods" is what is sent (bringOffering compares the fields to the recipe).
  const gifts = host.querySelector('[data-offer-gifts]');
  const fill = goods => { inputs.forEach(i => { i.value = goods[i.dataset.good] || 0; }); update(); };
  const refresh = keepN => {
    const scope = prayer.targets ? chosenTarget(host).target_scope : undefined;
    if (gifts) gifts.innerHTML = giftStepsHTML(prayer, scope, stock, keepN);
    const step = checkedStep(giftSteps(prayer, scope, stock), keepN);
    if (step) fill(step.goods);
    else if (!(prayer.can_prepare_offering && !prayer.affordable)) fill(scaledRecipe(prayer.offering, prayer.targets ? scopeFactor(prayer, scope) : 1));
  };
  host.querySelectorAll('.offer-scope input[type=radio]').forEach(radio => radio.addEventListener('change', () => {
    const kept = gifts?.querySelector('.offer-step-radio:checked');
    refresh(kept ? Number(kept.value) : undefined);
  }));
  if (gifts) gifts.addEventListener('change', e => {
    if (e.target?.classList?.contains('offer-step-radio')) refresh(Number(e.target.value));
  });
  update();
}

export function cancelOffering(prayerID) {
  const host = document.getElementById('offer-row-' + prayerID);
  if (host) host.innerHTML = '';
}

// Wake the Storm: the sea hex is tapped on the map; the field is filled and stays editable.
export async function pickStormHex(button) {
  const input = button?.closest?.('.offer-target')?.querySelector('.offer-target-hex');
  const hex = await pickHex({
    prompt: 'Wake the Storm: tap a sea hex of your own map',
    accept: h => stormHexRefusal((State.tileData || []).find(t => t.q === h.q && t.r === h.r)),
  });
  if (hex && input) input.value = stormHexText(hex);
}

export async function bringOffering(prayerID) {
  const prayer = prayerCatalog.find(p => p.action_id === prayerID || p.id === prayerID);
  const host = document.getElementById('offer-row-' + prayerID);
  const inputs = host ? Array.from(host.querySelectorAll('.offer-input')) : [];
  if (prayer?.can_prepare_offering && !prayer.affordable && !inputs.some(i => Number.isFinite(Number(i.value)) && Number(i.value) > 0)) {
    showInlineResult(host, 'Choose goods for your offering.', true);
    return;
  }
  const target = prayer?.targets ? chosenTarget(host) : {};
  const stormPrayer = prayer?.targets?.kind === 'storm' || prayer?.targets?.kind === 'hex' || prayer?.targets?.kind === 'city' || prayer?.targets?.kind === 'place';
  if (stormPrayer && !target.target) {
    showInlineResult(host, prayer.targets.kind === 'hex' ? 'Give the sea hex as q,r.' : prayer.targets.kind === 'city' ? 'Choose the city whose wall falls.' : prayer.targets.kind === 'place' ? 'Choose the place the birds watch.' : 'Choose the storm to still.', true);
    return;
  }
  if (prayer?.targets && !stormPrayer && !target.target_scope) {
    showInlineResult(host, 'Choose who is blessed.', true);
    return;
  }
  if ((target.target_scope === 'unit' || target.target_scope === 'permanent') && !target.target) {
    showInlineResult(host, 'Choose the unit to bless.', true);
    return;
  }
  if (target.target_scope === 'permanent' && (prayer.targets.unit || []).find(u => u.id === target.target)?.forever) {
    showInlineResult(host, 'That one is already blessed for ever.', true);
    return;
  }
  const recipe = scaledRecipe(prayer && prayer.offering, prayer?.targets ? scopeFactor(prayer, target.target_scope) : 1);
  const offering = offeringFromEntries(inputs.map(i => ({ good: i.dataset.good, value: i.value })), recipe);
  return castRite(prayerID, offering, host, target);
}

// No offering = the prayer's traditional recipe on the server.
async function castRite(prayerID, offering, host, target = {}) {
  const prayer=prayerCatalog.find(p=>p.action_id===prayerID||p.id===prayerID);
  if(!prayer)return;
  const body = { prayer: prayer.id, ...target };
  if (offering) body.offering = offering;
  const r = await fetchAuth('/api/v1/worlds/' + State.WORLD_ID + '/settlements/' + prayer.settlement_id + '/rite', {
    method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body),
  });
  const d = await r.json().catch(function(){return {};});
  if (r.ok) {
    await loadKultDrawer();
    showInlineResult('kult-body', prayerResultText(d, prayerCatalog.find(p => p.action_id === prayerID || p.id === prayerID)));
  } else {
    showInlineResult(host || 'kult-body', playerError(r, d, 'Rite failed'), true, errorDetail(r, d));
  }
}

// The temple rests, not the god (bönegrunden): which temple, how long, and
// whether the rest stands still for want of servants. '' when it is not resting.
export function templeRestText(p) {
  const days = p.rest_remaining_game_days || 0;
  if (days <= 0) return '';
  let text = `${p.temple || 'Temple'} rests ${fmtDays(days)}`;
  if (p.rest_paused) text += ` — paused: ${p.temple_staffed || 0} of ${p.temple_capacity || 0} servants`;
  return text;
}

// Server-owned waiting/active state gates the same Offer button the drawer uses.
export function prayerStatusHTML(p, frenzyActive = false, frenzyUntil = null) {
  const waitDays = p.cooldown_remaining_game_days || 0;
  const rest = templeRestText(p);
  if (p.can_prepare_offering && !p.affordable) {
    return `<button class="obj-cta btn-small" onclick="okRite('${p.id}')">Compose offering</button> <span class="empty-state">Gift unavailable</span>`;
  }
  if (p.unavailable_reason) return `<span class="empty-state">${esc(p.unavailable_reason)}</span>`;
  if (p.active_remaining_game_days > 0) {
    return `<span class="empty-state">active — ${esc(fmtDays(p.active_remaining_game_days))} left</span>`;
  }
  if (p.effect_type === 'battle_frenzy' && frenzyActive) {
    return `<span style="color:var(--safe-text);font-size:.72rem">active — expires ${fmtEta(frenzyUntil, undefined, 'expired')}</span>`;
  }
  if (rest) {
    return `<span style="color:var(--text-dim);font-size:.72rem">${esc(rest)}</span>`;
  }
  if (waitDays > 0) {
    return `<span style="color:var(--text-dim);font-size:.72rem">on cooldown — ${esc(fmtDays(waitDays))}</span>`;
  }
  if (!p.affordable) {
    return '<span style="color:var(--text-dim);font-size:.72rem">not affordable</span>';
  }
  return `<button class="obj-cta btn-small" onclick="okRite('${p.id}')">Offer</button>`;
}

// Current everyday prayers cannot receive a silent answer. Historical and legacy
// refusals still keep their recorded meaning.
export function prayerResultText(result, prayer) {
  if (result.message) return result.message;
  if (result.success) return 'The gods answered!';
  return prayer?.god_id ? 'The prayer could not be completed.' : 'The gods are silent.';
}

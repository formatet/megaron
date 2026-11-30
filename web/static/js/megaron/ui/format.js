import { buildingLabel } from './building_names.js';
import { demolitionKharisText } from './demolish.js';
// ── Shared formatting helpers ──────────────────────────────────────────────
// Formatting helpers; clock/world anchor are shared lower-layer dependencies.
// No DOM dependencies — safe for any other module to import
// directly regardless of layer (config/state ← api/ws ← render ← ui ← main).
// (clock.js sits on the same low layer, so importing it keeps that promise.)
import { unitTypeLabel } from './actornames.js';
import { giftText, manifestOutcomeText } from './gifts.js';
import { fmtNum, fmtDays } from './fmt_num.js';
import { fmtTickTime } from './fmt_clock.js';
import { fmtClock } from './fmt_clock.js';
import { serverNow } from '../clock.js';
import { msUntilWorldTick } from '../world_time.js';
// Goods lists are shown alphabetically by displayed name.
export const byGoodName = (a, b) => (a.name || a.key).localeCompare(b.name || b.key, 'en');
// "this lake", "these hills": the one place that knows hills is plural (round three, item 6).
const PLACE_WORDS = { river: 'river', massif: 'mountain massif', desert: 'desert', forest: 'cedar forest', lake: 'lake', island: 'island', strait: 'strait', bay: 'bay', cape: 'cape', plain: 'plain', hills: 'hills', delta: 'delta' };
export function thisPlace(kind) { return kind === 'hills' ? 'these hills' : 'this ' + (PLACE_WORDS[kind] || 'place'); }
export function placePronoun(kind) { return kind === 'hills' ? 'them' : 'it'; }

export function esc(s) { return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

// passageNote (megaron_plan_budet_liftar.md): appended to any dispatch/order
// status line built from a server response that MAY carry
// passage_status/passage_port — set only when the runner's route needs the
// sea and no land alternative exists, so it is waiting in its own port for a
// real ship — there is no other way across (megaron_plan_ordna_passage.md
// 3b-4: the old instant abstract-boat crossing is gone). '' for the ordinary,
// unaffected land case (the server omits the field entirely then).
// Fula ord (Timothy 2026-10-29): a coarse word in a letter or a name costs kharis.
export function godsAngeredText(body = {}) {
  const lost = Number(body.kharis_lost) || 0;
  return 'The gods heard what was written in your name.' +
    (lost > 0 ? ` Your realm loses ${fmtNum(lost)} kharis.` : ' Your realm\'s kharis is already at its floor.');
}
export function supersededOrderNote(data) {
  const n = Array.isArray(data?.superseded_messenger_ids) ? data.superseded_messenger_ids.length : 0;
  return n ? ` · ${n} earlier unboarded ${n === 1 ? 'order' : 'orders'} withdrawn; ${n === 1 ? 'its Runner is' : 'their Runners are'} walking home` : '';
}

export function passageNote(data) {
  if (data && data.passage_status === 'awaiting_passage') {
    return data.passage_port
      ? ' · waiting in ' + esc(data.passage_port) + ' for a ship'
      : ' · waiting for a ship';
  }
  return '';
}

// purseLine (mig 107): the colonist purse a founding order carried out of the
// sending city, from the march response's carried_silver/purse_shortfall —
// set for a colonize march and for a landing with a grounding order. Shown at
// dispatch because it is the last moment the Wanax can recall the column and
// fund it properly; keryx prints the same three cases. Plain text; '' when
// the response carries no purse (an ordinary march, or a field unit whose
// order rides a runner and pays on delivery).
export function purseLine(data) {
  const carried = Number(data && data.carried_silver) || 0;
  const short = Number(data && data.purse_shortfall) || 0;
  if (short > 0 && carried > 0) {
    return 'Carries ' + fmtSilver(carried) + ' from home — ' + fmtSilver(short) +
      ' short of the colony purse. The colony will be founded poor.';
  }
  if (short > 0) {
    return '⚠ Carries no silver — the city had nothing to send. The colony is founded at 0 and needs silver before it can pay professionals.';
  }
  if (carried > 0) return 'Carries ' + fmtSilver(carried) + ' from home — the colony purse, drawn from the city\'s coffers now.';
  return '';
}

// True when `el` is a live text-entry target — an <input>/<textarea>/<select>
// or any contenteditable region — and single-letter keyboard shortcuts (map
// pan, search's f//) must not fire. Takes the element instead of reading
// document.activeElement itself, keeping this pure per the file header;
// callers pass document.activeElement.
export function isTypingTarget(el) {
  if (!el) return false;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return true;
  return !!el.isContentEditable;
}

// The single JS home for silver formatting. The currency is DECIMAL silver now
// (Timothy 2026-08-13: "sexagesimalt shekel/mina/talang är för krångligt —
// räkna i silver och decimala fraktioner"). The old sexagesimal ladder
// (shekel/mina/talang) is retired; the data model was always plain float64
// silver, so this is a presentation change only, no migration. base.html used
// to carry a second, dead copy of this function for its classic pages — dropped
// in the same slice, so this is the ONLY fmtSilver on the client. The Go
// template funcmap keeps a matching decimal formatter server-side (web.go).
export function fmtSilver(amount) {
  const v = Number(amount) || 0;
  const r = Math.round(v * 10) / 10; // one decimal
  const s = Number.isInteger(r) ? String(r) : r.toFixed(1);
  return s + ' silver';
}

// fmtEta moved to ui/time.js (Tid & kalender Fas B) — the whole ETA family
// (relative, local-clock, tick-aware) lives there now.

export function fmtAgo(iso) {
  const at = new Date(iso).getTime();
  if (!Number.isFinite(at)) return '';
  return fmtClock(at);
}

// formatApiError turns a failed fetchAuth response body into player-readable
// text. The server's writeGoodsError (api/handlers/helpers.go) sends
// 422 {"error":"insufficient_goods","missing":[{good,need,have},...]} for
// every goods-gated action (build, recruit, craft, ...) — until this helper
// existed, every drawer call site printed the raw string "insufficient_goods"
// verbatim (bug report bee16ca7, tick 230: "hade varit bättre om den visade
// vad man har för resurser samtidigt som den avslår"). Rounds need/have so a
// lazy-eval float like 39.999999 never reaches the eye. Any other shape
// (missing 422, different error, empty/absent missing array) falls back to
// the plain error string exactly as every call site did before, so this is
// additive, not a behaviour change for the common non-goods case.
export function formatApiError(data, fallback) {
  return playerError(null, data, fallback);
}

// playerError is the one function that decides what the player reads when the
// server refuses or fails. docs/reviews/serverfel/classification.md sorts every
// server string. Game-rule refusals pass through unchanged (capitalised, with a
// full stop); technical ones become a friendly line. Pass res (the fetch
// Response) when you have it so a 401 / 5xx is recognised; opts.network marks a
// thrown fetch or an unreadable body.
export const TECHNICAL_ERRORS = [
  'invalid JSON', 'invalid request body', 'commit failed', 'transaction error',
  'could not begin transaction', 'world not found', 'db error', 'delete failed', 'insert failed',
  'query failed', 'update failed', 'scan error', 'pathfinding error', 'unknown building type in queue',
];
// Measured on server/api: every "could not …" string is sent with a 5xx status
// (none with a 4xx), so the whole prefix is technical, not just load/check/write/record.
export const TECHNICAL_PREFIXES = ['could not '];
const TECHNICAL_ID = /^invalid .*\b(?:ID|_id)$/;
const LOGGED_OUT_ERRORS = ['not authenticated', 'unauthorized', 'authentication required'];
export function isTechnicalError(msg) {
  if (typeof msg !== 'string') return false;
  return TECHNICAL_ERRORS.includes(msg) || TECHNICAL_PREFIXES.some(p => msg.startsWith(p)) || TECHNICAL_ID.test(msg);
}
// A 401 whose body is already a readable sentence (the session-expired text,
// invalid credentials) keeps it; a bare/empty/technical 401 becomes "logged out".
const isLoggedOut = (res, msg) => LOGGED_OUT_ERRORS.includes(msg) ||
  (!!res && res.status === 401 && (!msg || isTechnicalError(msg)));
const isTechnical = (res, msg) => (!!res && res.status >= 500) || isTechnicalError(msg);

export function playerError(res, data, fallback, opts = {}) {
  const goods = goodsText(data);
  if (goods) return goods;
  const msg = data && typeof data.error === 'string' ? data.error : '';
  if (isLoggedOut(res, msg)) return 'You have been logged out. Log in again.';
  if (isTechnical(res, msg)) return 'The server could not do that just now. Try again in a moment.';
  if (opts.network) return 'No answer from the server. Check your connection and try again.';
  if (!msg) return fallback;
  if (!/\s/.test(msg)) return msg; // a bare code such as not_owner: nothing to polish
  const t = msg.charAt(0).toUpperCase() + msg.slice(1);
  return /[.!?]$/.test(t) ? t : t + '.';
}

// errorDetail is the raw server string behind a friendly line ('' for a rule
// refusal) — carried in title/data-detail so a bug report can quote it.
export function errorDetail(res, data) {
  const msg = data && typeof data.error === 'string' ? data.error : '';
  return msg && (isLoggedOut(res, msg) || isTechnical(res, msg)) ? msg : '';
}

// setErrorText writes the player line into el and the raw detail beside it.
export function setErrorText(el, res, data, fallback, opts) {
  if (!el) return;
  el.textContent = playerError(res, data, fallback, opts);
  const d = errorDetail(res, data);
  if (d) { el.title = d; if (el.dataset) el.dataset.detail = d; }
  else { el.title = ''; if (el.dataset) delete el.dataset.detail; }
}

function goodsText(data) {
  if (data?.build_context && data.message) return data.message;
  if (data && data.error === 'insufficient_goods' && Array.isArray(data.missing) && data.missing.length) {
    const parts = data.missing.map(m => {
      const need = Math.round(Number(m.need) || 0);
      const have = Math.round(Number(m.have) || 0);
      const wait = m.rate_per_tick > 0 ? ` — ≈${fmtDays(Math.ceil((Number(m.need)-Number(m.have))/m.rate_per_tick))} at current production (before other use)` : '';
      return `${m.good || 'goods'} ${need} needed, ${have} in store${wait}`;
    });
    return 'Not enough: ' + parts.join('; ') + '. Produce it here, or send it from another of your cities (Economy → Send goods).';
  }
  return null;
}

// Notification wall-clock estimates share the same clock/date formatter as ETAs.
function fmtSoon(iso) {
  const t = iso ? new Date(iso).getTime() : NaN;
  if (!Number.isFinite(t)) return '';
  const ms = t - serverNow();
  return ms <= 0 ? 'any moment now' : '≈ ' + fmtClock(Date.now() + ms);
}

// notifDomain maps a notification kind to the colour family a dispatch chip
// wears (.dc-war/.dc-city/.dc-trade/.dc-diplomacy/.dc-kult/.dc-system in
// megaron.css). It exists because the strip is fed generically now: ws.js used
// to name a domain by hand in each of its 19 branches, which is exactly why 33
// server kinds never got a chip at all — a kind nobody remembered to add was
// silently dropped. Here an unmapped kind still gets a chip, in the neutral
// system colour, so the failure mode is a dull chip instead of silence.
export function notifDomain(kind) {
  const domains = {
    // War — units, battles, sieges, orders in the field, who holds what.
    ArmyArrival: 'war', BattleBegun: 'war', BattleWon: 'war', BattleLost: 'war', TrainComplete: 'war',
    ForeignMarchSighted: 'war', ForeignMarchSightedV2: 'war', SentryAlerted: 'war', ScoutReport: 'war',
    UnitArrived: 'war', RoadEdgeBuilt: 'war', UnitExploreReturned: 'war', UnitReturnedStarving: 'war', ShipCameHomeForFood: 'war', ShipSweptFromSea: 'war',
    ExpeditionTurnedHome: 'war', ExpeditionReport: 'war',
    PickupWaiting: 'war', UnitFetched: 'war', PickupTimedOut: 'war',
    UnitAttrition: 'war', UnitDeserted: 'war', UnitLostAtSea: 'war',
    UnitRecalled: 'war', UnitRedirected: 'war', MarchStalled: 'war', OrderFailed: 'war',
    GarrisonStarvationStarted: 'war', GarrisonStarvationEnded: 'war', UpkeepUnpaid: 'war', ShipDamaged: 'war', ShipRepaired: 'war',
    PlaceFirstReached: 'war', PlacesInNewCity: 'city', WanaxEntered: 'city', KeryxReleased: 'city',
    ShipStormDamaged: 'war', ShipStormSpared: 'war', ShipFoundered: 'war',
    ShipCaptured: 'war', ShipLost: 'war', ShipStranded: 'war',
    SiegeStarted: 'war', SiegeLifted: 'war',
    CityOccupied: 'war', OccupationDefended: 'war', CityAnnexReady: 'war',
    SettlementCaptured: 'war', SettlementBurned: 'war', SettlementLooted: 'war',
    SettlementDefended: 'war', SettlementSacked: 'war', CityCollapsed: 'war',
    OutpostCaptured: 'war',
    // City — what your own settlements build, grow, eat and stop producing.
    StorageCapacityWarning: 'city', StorageOverflow: 'city', FoodRunningLow: 'city',
    BuildComplete: 'city', GoodsCrafted: 'city', ColonyFounded: 'city',
    MetropolisFounded: 'city', OutpostEstablished: 'city',
    FoodShortfall: 'city', CivilianStarvationStarted: 'city', CivilianStarvationEnded: 'city', SubsistenceWarning: 'city',
    // Historical only: archived food-reserve notification icons.
    SitosGranaryRelease: 'city', SitosIntervention: 'city', SitosFundLow: 'city',
    HexBlockaded: 'city', HexUnblockaded: 'city', HexTaken: 'city', PlacementsLifted: 'city',
    // Trade — goods on the move, and the offers that set them moving.
    GiftDispatchedV2:'trade', GiftDeliveredV2:'trade', GiftLostV2:'trade', TransferDeliveredV2:'trade', TransferLostV2:'trade', GiftDelivered: 'trade', GiftLost: 'trade', TradeDelivery: 'trade', TradeReturn: 'trade', TradeLost: 'trade',
    TradeCaravanArrival: 'trade', TransferDelivered: 'trade',
    CaravanSeized: 'trade', CaravanRaided: 'trade',
    StandingOrderDispatched: 'trade', StandingOrderPaused: 'trade',
    OfferAccepted: 'trade', OfferDeclined: 'trade', OfferExpired: 'trade',
    // Diplomacy — the messenger channel.
    MessengerLostAtSea: 'diplomacy', MessengerRescuedAtSea: 'diplomacy', MessengerArrival: 'diplomacy', MessengerReturned: 'diplomacy', PlaceTold: 'diplomacy', PassageStalled: 'diplomacy',
    // Kult — the gods answering.
    ReligionRuleChangedV2: 'kult', RiteAnswered: 'kult', WallsOmen: 'kult', WallsFell: 'kult', TempleDemolitionWrath: 'kult', GodsAngered: 'kult', KharisDeclining: 'kult', KharisBandChanged: 'kult', DivinePunishment: 'kult', DivinePunishmentAverted: 'kult', DivineBlessing: 'kult', KharisEvent: 'kult',
  };
  return domains[kind] || 'system';
}

export function notifIcon(kind) {
  const icons = {
    OpeningDispatch: '📜',
    agora_ready: '✉',
    BuildComplete:      '🏛',
    GoodsCrafted:       '🔨',
    TrainComplete:      '⚔',
    ArmyArrival:        '⚔',
    ColonyFounded:      '🏛',
    MetropolisFounded:  '👑',
    OutpostEstablished: '⛺',
    OutpostCaptured:    '⚔',
    TradeDelivery:      '🐂',
    GiftDispatchedV2:'🎁', GiftDeliveredV2:'🎁', GiftLostV2:'🌊', TransferDeliveredV2:'🐂', TransferLostV2:'🌊',
    GiftDelivered:     '🎁',
    GiftLost:          '🌊',
    TradeLost:          '🌊',
    TradeReturn:        '🐂',
    MessengerArrival:   '✉',
    PlaceTold:          '✉',
    MessengerLostAtSea: '🌊',
    MessengerRescuedAtSea: '📜',
    MessengerReturned:  '📜',
    PassageStalled:     '⚓',
    UnitAttrition:      '💀',
    UnitDeserted:       '🏃',
    UpkeepUnpaid:       '⚠',
    ForeignMarchSighted: '🛡',
    ForeignMarchSightedV2: '🛡',
    SubsistenceWarning: '🌾',
    GarrisonStarvationStarted: '🌾', GarrisonStarvationEnded: '🌾', TempleDemolitionWrath: '🏛', GodsAngered: '🏛', KharisDeclining: '🏛', KharisBandChanged: '🏛',
    OfferAccepted:      '🤝',
    OfferDeclined:      '🚫',
    OfferExpired:       '⏳',
    ScoutReport:        '🔭',
    ExpeditionTurnedHome: '🔭',
    ExpeditionReport:   '🔭',
    BattleBegun:        '⚔',
    BattleWon:          '⚔',
    BattleLost:         '⚔',
    ShipCameHomeForFood: '⛵',
    ShipDamaged:        '⛵',
    PlaceFirstReached: '🌊',
    PlacesInNewCity:    '🗺',
    WanaxEntered:       '🏺',
    KeryxReleased:      '📜',
    ShipStormDamaged:   '🌊',
    ShipStormSpared:    '🌊',
    ShipFoundered:      '🌊',
    ShipRepaired:       '🔨',
    ShipCaptured:       '⛵',
    ShipLost:           '⚔',
    ShipStranded:       '⚠',
    DivinePunishment:   '⚡',
    DivinePunishmentAverted: '🐐',
    DivineBlessing:     '✨',
    RiteAnswered:       '🕯',
    WallsOmen:          '🕯',
    WallsFell:          '🧱',
    CivilianStarvationStarted: '🍽', CivilianStarvationEnded: '🍽',
    StorageCapacityWarning: '📦', StorageOverflow: '📦', FoodRunningLow: '🍽',
    FoodShortfall:      '🍽',
    PlacementsLifted:   '👤',
    HexBlockaded:       '🚧',
    HexUnblockaded:     '↩',
    HexTaken:           '🚩',
    SiegeStarted:       '⚔️',
    SiegeLifted:        '🕊️',
    PickupWaiting:      '⚓',
    UnitFetched:        '⛵',
    PickupTimedOut:     '⚠',
  };
  return icons[kind] || '◉';
}

// Caps for payloadSummary below: a notif chip is one line, so both a key
// count and a character count are enforced — either one alone can be beaten
// (few keys with huge values, or many keys with tiny ones).
// "200 grain, 50 fish" from a [{good_key, quantity}] payload list
// (StandingOrderDispatched, CaravanSeized/CaravanRaided). '' when empty/absent.
// expeditionReportText is the homecoming report (ExpeditionReportPayload):
// how long and how far, how much it saw, and what of value — deposits grouped
// by kind, then foreign cities by name. "Nothing of value" is a real report,
// never an empty one (same rule as ScoutReport).
function expeditionReportText(body) {
  const subject = body.name || 'The expedition';
  const finds = body.finds || [];
  const byKind = {};
  const cities = [];
  for (const f of finds) {
    if (f.kind === 'city') {
      cities.push(`${f.name}${f.owner ? ` (${f.owner})` : ''} at (${f.q}, ${f.r})`);
    } else {
      (byKind[f.kind] = byKind[f.kind] || []).push(`(${f.q}, ${f.r})`);
    }
  }
  const parts = Object.entries(byKind).map(([k, at]) => `${k} at ${at.join(', ')}`);
  if (cities.length) parts.push(`cities: ${cities.join(', ')}`);
  const found = parts.length ? parts.join('; ') : 'no ore deposits, cedar or foreign cities recorded';
  return `${subject} is home${body.home ? ` in ${body.home}` : ''} after ${fmtDays(body.ticks_out ?? '?')}, ${body.furthest ?? '?'} hexes out at the furthest — ` +
         `saw ${body.hexes_seen ?? 0} hexes around (${body.area_q}, ${body.area_r}): ${found}`;
}

function fmtGoods(goods) {
  return [...(goods || [])]
    .sort((a, b) => String(a.good_key || '').localeCompare(String(b.good_key || '')))
    .map(g => `${Math.floor(g.quantity || 0)} ${g.good_key || ''}`.trim())
    .filter(Boolean).join(', ');
}

// Player-facing names for OrderFailed's body.verb — one per order key the
// server can reject (messenger/order_delivery.go, messenger/recall.go).
const ORDER_VERB_LABELS = {
  march: 'march',
  stance: 'stance',
  stance_pursuit: 'pursuit',
  recall: 'recall',
  redirect: 'redirect',
  standing_orders: 'standing orders',
  occupy_action: 'occupation',
  build_road: 'road',
};

const PAYLOAD_SUMMARY_MAX_KEYS = 6;
const PAYLOAD_SUMMARY_MAX_CHARS = 120;

// Turns an arbitrary notification payload into a short, readable tail —
// "key: value, key: value" — for notifText's default arm (below). Keys are
// sorted so the same notif always reads the same way, never leaning on
// insertion order or json.Marshal's incidental ordering. null/undefined
// values are skipped; nested objects/arrays fall back to JSON.stringify
// rather than printing '[object Object]'. Returns '' for an empty or
// missing payload so the caller can omit the tail entirely.
function payloadSummary(body) {
  if (!body || typeof body !== 'object') return '';
  const keys = Object.keys(body).sort();
  const parts = [];
  let truncated = false;
  for (const key of keys) {
    if (parts.length >= PAYLOAD_SUMMARY_MAX_KEYS) { truncated = true; break; }
    let value = body[key];
    if (value == null) continue;
    if (typeof value === 'number') value = Number.isInteger(value) ? value : Math.round(value);
    else if (typeof value === 'object') value = JSON.stringify(value);
    parts.push(`${key.replace(/_/g, ' ')}: ${value}`);
  }
  if (!parts.length) return '';
  let out = parts.join(', ');
  if (out.length > PAYLOAD_SUMMARY_MAX_CHARS) {
    out = out.slice(0, PAYLOAD_SUMMARY_MAX_CHARS);
    truncated = true;
  }
  return truncated ? out + '…' : out;
}

function storageReason(reason) {
  return ({production:'production', refining:'refining', transfer_delivery:'an internal transfer',
    trade_delivery:'a trade delivery', trade_return:'returned trade goods', gift_delivery:'a gift delivery',
    seized_cargo:'seized cargo', returned_provisions:'returned provisions', returned_purse:'a returned purse',
    build_refund:'a building refund', escrow_refund:'an offer refund', founder_stores:'founding stores'})[reason] || 'incoming goods';
}

export function notifText(kind, body) {
  switch (kind) {
    case 'GiftDispatchedV2': case 'GiftDeliveredV2': case 'GiftLostV2':
    case 'TransferDeliveredV2': case 'TransferLostV2': return manifestOutcomeText(kind,body);
    case 'StorageCapacityWarning':
      return `${esc(body.name || 'Your city')}: ${esc(body.good_key || 'goods')} storage ${Number.isFinite(body.full_in_ticks) ? 'full in ' + fmtDays(body.full_in_ticks) : 'forecast unavailable'} (capacity ${fmtNum(body.cap)}). Send goods away or trade.`;
    case 'FoodRunningLow': {
      const f = body.flows || {};
      const sum = pred => Object.entries(f).filter(([k]) => pred(k)).reduce((t, [, v]) => t + Number(v), 0);
      const part = (label, v) => Math.abs(v) < 0.05 ? '' : `${label} ${v < 0 ? '\u2212' : '+'}${Math.abs(v).toFixed(1)}`;
      const parts = [part('citizens', sum(k => k === 'meal')), part('army', sum(k => k === 'army_ration')), part('temples', sum(k => k.startsWith('temple_tithe'))),
        part('production', sum(k => k === 'production' || k === 'herd_surplus'))].filter(Boolean).join(', ');
      return `Food in ${esc(body.name || 'your city')} runs out in about ${fmtDays(body.days)}${Number.isInteger(body.runs_out_tick) ? ' (' + fmtTickTime(body.runs_out_tick) + ')' : ''}${parts ? ': ' + parts + ' a game day' : ''}.`;
    }
    case 'StorageOverflow':
      if (body.pool === 'storehouse' && body.reason === 'production') return `${esc(body.name || 'Your city')}: Storehouse full (${fmtNum(body.pool_amount)} / ${fmtNum(body.pool_capacity)}) — production is being lost until space is freed. Spend or send goods away, or build a bigger Storehouse.`;
      return `${esc(body.name || 'Your city')}: storage full — lost ${body.lost_quantity == null ? 'an unknown amount of' : fmtNum(body.lost_quantity)} ${esc(body.good_key || 'goods')} from ${storageReason(body.reason)} (capacity ${fmtNum(body.cap)}). Send goods away or trade.`;
    case 'GarrisonStarvationStarted': return body.food_category === true
      ? `${esc(body.name || 'Your city')}: the garrison is losing men to hunger. Soldiers share the city's fish, grain and oil. Produce or transfer more food here.`
      : `${esc(body.name || 'Your city')}: the garrison is losing men to hunger. Soldiers need grain even when the city has a food surplus. Place citizens on grain or transfer grain here.`;
    case 'GarrisonStarvationEnded': return `${esc(body.name || 'Your city')}: the garrison is no longer losing men to hunger.`;
    case 'TempleDemolitionWrath': return demolitionKharisText(body);
    case 'GodsAngered': return godsAngeredText(body);
    case 'ReligionRuleChangedV2': return `The gods ask ${fmtNum(body.demand)} of your realm; your temples give ${fmtNum(body.given_weight)}. Temple tithes now depend on level. You are protected from divine punishment for ${fmtDays(body.protection_ticks)} while you adjust your temples.`;
    case 'KharisDeclining': if (Number.isFinite(body.days_to_wrathful)) {
      // R2 (2026-10-30): the crossing below 30 is where risk begins; the countdown is to Wrathful.
      return `${esc(body.kharis_standing?.summary || '')}${body.kharis_standing?.summary ? '. ' : ''}Kharis is falling (${fmtNum(body.kharis || 0)}, net ${fmtNum(body.net_per_tick || 0)} per game day). ` +
        `Below ${body.wrath_threshold} the gods may punish you, with or without a temple: about ${Math.round((body.wrath_probability || 0) * 100)}% each game day, ` +
        `${Math.round((body.wrathful_probability || 0) * 100)}% below ${body.wrathful_threshold}. At this rate it falls below ${body.wrathful_threshold} in ${fmtDays(body.days_to_wrathful)}. Staff and feed your temples.`;
    }
    return `${esc(body.kharis_standing?.summary || '')}${body.kharis_standing?.summary ? '. ' : ''}Kharis is falling (${fmtNum(body.kharis || 0)}, net ${fmtNum(body.net_per_tick || 0)} per game day). At this rate it reaches ${body.wrath_threshold || 15} in ${fmtDays(body.days_to_15 || 0)}. Below that, the gods may punish you, with or without a temple. Staff and feed your temples.`;
    case 'KharisBandChanged': return `${esc(body.kharis_standing?.summary || '')}${body.kharis_standing?.summary ? '. ' : ''}Kharis: ${esc(body.from_band || '?')} → ${esc(body.to_band || '?')} (${fmtNum(body.kharis || 0)}). Check Kult for decay and temple support; staff and feed your temples.`;

    case 'OpeningDispatch': return esc(body.title || 'Opening dispatch');
    case 'agora_ready': return `Community chat account ready: ${body.user_id || 'your Wanax account'} — open Account to get your chat password.`;
    case 'BuildComplete': {
      const what=body.temple || body.building_name || buildingLabel(body.building_type);
      const site=body.hex_q != null && body.hex_r != null ? ` at (${body.hex_q},${body.hex_r})` : '';
      const city=body.settlement_name || 'your city';
      return `${esc(what)} built${site} for ${esc(city)}${body.unlocked_goods?.length ? ' — place workers to start production' : ''}`;
    }
    case 'GoodsCrafted': {
      // Payload per ProvinceHandler.Craft: output_key, produced, consumed{good:qty}.
      // Name what went in — casting bronze is the moment the copper/tin chain pays
      // off, and the player should see the trade it made, not just the output.
      // Sort by good name so the line reads the same every time — Go's
      // json.Marshal happens to emit map keys sorted, but don't lean on that.
      const from = Object.entries(body.consumed || {})
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([g, q]) => `${Math.round(q)} ${g}`).join(' + ');
      return `Cast ${Math.round(body.produced || 0)} ${body.output_key || ''}` +
             (from ? ` from ${from}` : '');
    }
    case 'PlaceFirstReached': {
      const place = thisPlace(body.kind);
      return `Your ${esc(body.unit_name || unitTypeLabel(body.unit_type) || 'unit')} is the first to reach ${place} — you may name ${placePronoun(body.kind)}. Click ${placePronoun(body.kind)} at (${body.q},${body.r}) on the map.`;
    }
    case 'PlacesInNewCity': {
      // One notice per founding: the unnamed places in the new city's own catchment.
      const label = { river: 'river', massif: 'mountain massif', desert: 'desert', forest: 'cedar forest', lake: 'lake', island: 'island', strait: 'strait', bay: 'bay', cape: 'cape', plain: 'plain', hills: 'hills', delta: 'delta' };
      const counts = new Map();
      for (const p of body.places || []) counts.set(p.kind, (counts.get(p.kind) || 0) + 1);
      const phrase = [...counts].map(([k, n]) => {
        const l = label[k] || 'place';
        if (n > 1) return `${n} ${l === 'hills' ? l : l + 's'}`;
        return `${/^[aeiou]/.test(l) ? 'an' : 'a'} ${l}`;
      });
      const list = phrase.length > 1 ? `${phrase.slice(0, -1).join(', ')} and ${phrase[phrase.length - 1]}` : phrase[0] || 'ground';
      return `${esc(body.settlement_name || 'Your city')} lies beside places no one has named: ${list}. You may name them — click each on the map.`;
    }
    case 'WanaxEntered':
      // Who and what they say — never where (a deliberate exception to the messenger pillar).
      return `A new Wanax has entered the Thalassa: ${esc(body.wanax_name || 'a stranger')}.` + (body.message ? ` They say: \u201c${esc(body.message)}\u201d` : '');
    case 'KeryxReleased': {
      // A new keryx binary is out; the link only if the server's address is https.
      const url = String(body.url || '');
      const link = /^https:\/\//.test(url) ? ` <a class="notif-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">Download</a>.` : '';
      return `A new keryx is out (${esc(body.commit || '')}).${link}`;
    }
    case 'TrainComplete': return `${esc(body.unit_name || unitTypeLabel(body.unit_type))} ready in ${esc(body.settlement_name || 'your city')}`;
    case 'ArmyArrival':        return `Army arrived — ${body.outcome || ''}`;
    case 'ColonyFounded':      return `Colony founded: ${body.name || ''}`;
    case 'MetropolisFounded': {
      // The founder phase's closing line: the one-per-world capital. Catchment
      // knowledge + Poseidon ride along; the grain balance reuses the colony line
      // (colonyFoundedGrainLine reads the same grain_* fields).
      const parts = [`Your metropolis is founded: ${body.name || ''}`];
      if (body.known_hexes != null) parts.push(`${body.known_hexes}/${(body.known_hexes || 0) + (body.unknown_hexes || 0)} catchment hexes known`);
      if (body.poseidon_gift) parts.push('Poseidon grants a Galley (War › Ships)');
      return parts.join(' — ');
    }
    case 'OutpostEstablished': return 'Outpost established';
    case 'OutpostCaptured':    return 'Enemy outpost captured';
    case 'TradeDelivery':      return `Delivery arrived: ${Math.floor(body.quantity || 0)} ${body.good_key || ''}`;
    case 'GiftDelivered':
    case 'GiftLost': return giftText(kind, body);
    case 'TradeLost':          return `Caravan lost to ${body.reason || 'misfortune'}`;
    case 'TradeReturn':        return `Trade returned: ${Math.floor(body.quantity || 0)} ${body.good_key || ''}`;
    case 'PlaceTold': {
      const place = { river: 'river', massif: 'mountain massif', desert: 'desert', forest: 'cedar forest', lake: 'lake', island: 'island', strait: 'strait', bay: 'bay', cape: 'cape', plain: 'plain', hills: 'hills', delta: 'delta', city: 'city' }[body.place_kind] || 'place';
      return `${esc(body.from || 'A Wanax')} tells you of the ${place} ${esc(body.place || '')} — ${body.hexes || 0} hexes now on your map as they saw them. Its cities are as they last saw them; you cannot trade there until your own people arrive.`;
    }
    case 'MessengerArrival': {
      // A messenger standing in your court (messenger/handler.go
      // notifyDelivered). Names the sender by Wanax name and the city it
      // reached — "a messenger arrived" tells a Wanax with five cities
      // nothing. An offer-bearing messenger states the bargain: the offer can
      // only be accepted while its bearer is still there, so the terms ARE the
      // notification.
      const from = body.from || 'an unknown Wanax';
      const place = body.name ? ` at ${body.name}` : '';
      const o = body.offer;
      if (o) {
        const wants = o.kind === 'sell'
          ? fmtSilver(o.want_silver || 0)
          : `${Math.floor(o.want_qty || 0)} ${o.want_good || ''}`.trim();
        const offers = o.kind === 'sell'
          ? `${Math.floor(o.offer_qty || 0)} ${o.offer_good || ''}`.trim()
          : fmtSilver(o.offer_silver || 0);
        return `Trade offer from ${from}${place} — wants ${wants}, offers ${offers}`;
      }
      return `Messenger from ${from} arrived${place}` + (body.message ? ` — "${body.message}"` : '');
    }
    case 'MessengerLostAtSea': {
      const e = body.envelope || {};
      const { to } = messengerEnvelopeParties(e);
      return `Your runner to ${esc(to)} was lost at sea` + (body.reason === 'storm' ? ' in a storm.' : ' with no surviving rescue ship.');
    }
    case 'MessengerRescuedAtSea': {
      const journey = body.journey || [];
      let account = '', landed = false;
      for (const j of journey) {
        if (j.ship) {
          account += account ? `, then was rescued at sea by the ${esc(j.ship)}` : `Your runner was rescued at sea by the ${esc(j.ship)}`;
          landed = false;
        }
        if (j.port) {
          account += !account ? `Your runner was put ashore at ${esc(j.port)}`
            : !landed ? ` and put ashore at ${esc(j.port)}`
            : `, then went ashore at ${esc(j.port)}`;
          landed = true;
        }
      }
      const home = Number.isInteger(body.home_tick) ? `Home ${fmtTickTime(body.home_tick)}.` : 'Home time unavailable.';
      return home + ' ' + (account || 'Your runner brings an account of its rescue at sea') + '.';
    }
    case 'MessengerReturned': {
      // Your own messenger is home. The reply rides back WITH it (never in
      // place — command is never instant), so this is where the exchange
      // closes for the sender.
      const to = body.to ? ` from ${body.to}` : '';
      const home = body.name ? ` to ${body.name}` : '';
      // withdrawn (megaron_plan_ordna_passage.md 3b-4 R5): a called-back
      // runner never reached its target — additive fields on the same
      // notification kind, never a reinterpretation of it.
      if (body.withdrawn) {
        return body.order
          ? `Order withdrawn${home} — the runner came home without delivering it`
          : `Your runner returned${home}${to} undelivered — you called it back`;
      }
      if (body.replied) {
        return `Your messenger returned${home}${to} with a reply — "${body.reply || ''}"`;
      }
      return `Your messenger returned${home}${to} with no reply`;
    }
    case 'PassageStalled': {
      // A runner has waited long enough with no real carrier that it is now
      // a decision, not something the game resolves on its own — the old
      // reserve/abstract crossing is gone (3b-4 R5).
      const target = body.target_name || 'its target';
      const verb = body.kind === 'order' && body.verb ? ` (${body.verb} order)` : '';
      return `A Runner${verb} is still waiting in ${body.port_name || 'port'} for a ship toward ${target}`;
    }
    // name (megaron_plan_dispatches.md §4, unit.LoadDisplayName server-side)
    // names the SUBJECT — "2nd Spearmen of Knossos", not the category "A
    // unit" — falling back to unit_type/'A unit' for older bodies persisted
    // before this slice, or a unit whose row could not be resolved.
    case 'UnitAttrition':      return body.disbanded
                                 ? `${body.name || unitTypeLabel(body.unit_type) || 'A unit'} starved to nothing — no ${body.reason === 'food_shortage' ? 'food' : 'grain'}`
                                 : `${body.name || unitTypeLabel(body.unit_type) || 'A unit'} starving — lost ${body.lost || 0} to hunger`;
    case 'UnitDeserted':       return body.disbanded
                                 ? `${body.name || unitTypeLabel(body.unit_type) || 'A unit'} deserted — unpaid, unit lost`
                                 : `${body.name || unitTypeLabel(body.unit_type) || 'A unit'} deserting — ${body.lost || 0} left (unpaid)`;
    case 'UpkeepUnpaid': {
      // Forewarning fired BEFORE desertion starts (SLICE A) — recordUnpaid's
      // else-branch used to bump unpaid_periods with zero player-facing signal
      // until desertion itself fired two speldygn later. periods_until_desertion
      // counts down to the final, urgent period.
      const left = body.periods_until_desertion;
      const tail = left === 1
        ? ' — one more unpaid period and they desert'
        : ` — ${left} periods left before desertion`;
      return `${body.name || unitTypeLabel(body.unit_type) || 'A unit'} unpaid (period ${body.unpaid_periods || 0})${tail}`;
    }
    case 'ForeignMarchSighted': {
      // The notice that starts the clock in the asynchronicity gate: a foreign
      // march entered this Wanax's live tier. Says WHO, WHERE IT IS GOING and
      // WHICH TICK IT LANDS — the tick because that is what the player plans in
      // (speldygn, never wall clock), and because the whole point is that there
      // is still travel time left to answer it.
      const owner = body.owner ? `${body.owner}'s` : 'An unknown';
      const force = unitTypeLabel(body.unit_type) || 'force';
      const size = body.size ? ` (${body.size})` : '';
      const lands = body.arrive_tick != null ? ` — lands ${fmtTickTime(body.arrive_tick)}` : '';
      // The threatened city is the urgent end of the irreversibility gradient
      // and must not read like a march merely passing through.
      if (body.threatens_name) {
        return `${owner} ${force}${size} is marching on ${body.threatens_name}${lands}`;
      }
      return `${owner} ${force}${size} sighted marching to (${body.target_q},${body.target_r})${lands}`;
    }
    case 'ForeignMarchSightedV2': {
      // Since 2026-09-26 (Timothy, "likrikta det"): WHO and WHICH WAY — never
      // where it is going. Toward your lands it names the city and when it
      // would get there IF that is its goal (combat/march_sighting.go V2).
      const owner = body.owner ? `${body.owner}'s` : 'An unknown';
      const force = unitTypeLabel(body.unit_type) || 'force';
      const size = body.size ? ` (${body.size})` : '';
      const heading = body.heading ? `, heading ${body.heading}` : '';
      if (body.threatens_name) {
        const when = body.eta_if_tick != null ? ` — there by ${fmtTickTime(body.eta_if_tick)} if that is its goal` : '';
        return `${owner} ${force}${size} is heading for ${body.threatens_name}'s lands${when}`;
      }
      return `${owner} ${force}${size} sighted at (${body.q},${body.r})${heading}`;
    }
    case 'SubsistenceWarning': {
      // Payload per kharis.emitSubsistenceWarning: name, tier, net_per_tick,
      // ticks_left, pop_loss. net_per_day/days_left are the pre-rename keys
      // (2026-08-06) — the server keeps writing them alongside the new ones so
      // old persisted notifications stay readable; prefer the new keys and
      // fall back to the old. Never a percent — ticks and grain/tick only.
      const name = body.name || 'A settlement';
      const netPerTick = body.net_per_tick ?? body.net_per_day;
      const ticksLeft = body.ticks_left ?? body.days_left;
      if (body.tier === 'critical') {
        return `${name} is STARVING — ${body.pop_loss || 0} citizens lost. Grain net ${(netPerTick || 0).toFixed(0)} per game day.`;
      }
      const ticks = ticksLeft ? ` — grain lasts ~${fmtDays(Math.round(ticksLeft))}` : '';
      return `${name}: grain net ${(netPerTick || 0) >= 0 ? '+' : ''}${(netPerTick || 0).toFixed(0)} per game day${ticks}`;
    }
    case 'OfferAccepted': {
      // Sent when the runner is home (messenger.ReturnHandler): good_key/quantity/silver are
      // already kind-branched correctly on the server, unlike Declined/Expired
      // below. Direction-aware ETA tail: for 'sell' the originator is the
      // seller waiting on the silver leg; for 'buy' the originator is the
      // buyer waiting on the goods leg.
      const qty = Math.floor(body.quantity || 0);
      const eta = body.kind === 'sell' ? fmtSoon(body.silver_arrives_at) : fmtSoon(body.goods_arrives_at);
      const tail = eta ? (body.kind === 'sell' ? ` — silver arrives ${eta}` : ` — goods arrive ${eta}`) : '';
      return `Offer accepted: ${qty} ${body.good_key || ''} ⇄ ${body.silver || 0} silver${tail}`;
    }
    case 'OfferDeclined':
    case 'OfferExpired': {
      // NOTE: unlike OfferAccepted, the server's Decline/Expiry handlers
      // (trade.go OfferExpiryHandler, messenger.go TradeDecline) query only
      // offer_good/offer_qty/offer_silver regardless of kind — those three
      // columns only exist in a 'sell' trade_offer JSON; a 'buy' offer stores
      // its good under want_good/want_qty. So for kind==='buy', good_key/
      // quantity in this payload are empty/0 (server-side bug, out of scope
      // for this client change). Sidestepping it: 'sell' escrows GOODS (whose
      // fields ARE correct here), 'buy' escrows SILVER (whose field IS
      // correct here) — so picking by kind shows only the correct half.
      // Refund is immediate (direct settlement_goods credit in the same DB
      // transaction, verified in trade.go) — no caravan, no later TradeReturn.
      const verb = kind === 'OfferDeclined' ? 'declined' : 'expired';
      const refund = body.kind === 'buy'
        ? `${body.silver || 0} silver`
        : `${Math.floor(body.quantity || 0)} ${body.good_key || ''}`;
      return `Offer ${verb}: ${refund} — escrow back in your stores`;
    }
    case 'ScoutReport': {
      // Payload per UnitScoutReportPayload: q/r/terrain + four deposit bools.
      // The common case is "no ore deposits, cedar or foreign cities recorded" — that must read as a clean
      // report, not a blank/empty one (temenos_todo.md's own example line).
      const deposits = [];
      if (body.copper_deposit) deposits.push('copper');
      if (body.tin_deposit)    deposits.push('tin');
      if (body.silver_deposit) deposits.push('silver');
      if (body.cedar_deposit)  deposits.push('cedar');
      if (body.incense_deposit) deposits.push('incense');
      const found = deposits.length ? deposits.join(', ') : 'no ore deposits, cedar or foreign cities recorded';
      return `Explored (${body.q}, ${body.r}) — ${body.terrain || 'unknown terrain'}, ${found}`;
    }
    case 'BattleBegun': {
      const who = body.opponent_name || 'an enemy';
      const place = body.place || `(${body.q}, ${body.r})`;
      const when = body.occurred_at ? ` · ${fmtClock(body.occurred_at)}` : '';
      return `${who} — ${body.joined ? 'your forces joined the battle' : 'battle has begun'} at ${place}${when}`;
    }
    case 'BattleWon':
    case 'BattleLost': {
      // Payload per BattleTickHandler.notifyBattleEnded (megaron_plan_stridsrapport.md
      // §4/S5) — the KR3 battle-end notification, sent to EVERY owner on both
      // sides (a field battle used to be totally silent; a defender got nothing
      // at all). own_unit/enemy_unit are aggregated across every unit that owner
      // had in the battle, not a single unit — a battle can hold several units
      // per side once the other entry points are cut over (plan §8).
      const own = body.own_unit || {};
      const enemy = body.enemy_unit || {};
      const place = body.place || `(${body.q}, ${body.r})`;
      const outcomeWord = kind === 'BattleWon' ? 'Victory' : 'Defeat';
      let trailer = '';
      if (body.outcome === 'mutual_wipe') trailer = ' No survivors on either side.';
      else if (body.outcome === 'attacker_wins' && body.role === 'attacker') trailer = ' The field was taken.';
      else if (body.outcome === 'attacker_wins' && body.role === 'defender') trailer = ' The field was lost.';
      else if (body.outcome === 'defender_holds' && body.role === 'defender') trailer = ' The field held.';
      else if (body.outcome === 'defender_holds' && body.role === 'attacker') trailer = ' The attack was repelled.';
      // R2: the gods' hand this owner's men carried into the battle.
      if (body.divine === 'favor') trailer += ' The gods stood with your men.';
      else if (body.divine === 'wrath') trailer += " The gods' wrath weighed on your men.";
      return `${outcomeWord} at ${place} — your ${own.type || 'unit'} (${own.size_before ?? '?'}→${own.size_after ?? '?'}, ` +
             `−${own.pop_lost ?? 0} dead) vs ${body.opponent_name || 'an enemy'}'s ${enemy.type || 'unit'} ` +
             `(${enemy.size_before ?? '?'}→${enemy.size_after ?? '?'}).${trailer}`;
    }
    case 'ShipDamaged': {
      // Payload per BattleTickHandler.notifyShipDamaged (megaron_plan_
      // skeppsreparation.md Slice B point 6): hull is the OUTCOME value after
      // the draw (0 ⇒ sunk is also true). returning_home is only ever true
      // for a routed side's survivor — the winning side's damaged ships keep
      // their orders and never carry this flag, even at the same hull loss.
      // subject falls back to unit_type/'ship' for bodies persisted before
      // the naming fix (megaron_plan_dispatches.md §4).
      const subject = `Your ${body.name || unitTypeLabel(body.unit_type) || 'ship'}`;
      if (body.sunk) return `${subject} was sunk in battle`;
      const hull = `hull ${body.hull ?? '?'}/${body.hull_max ?? 5}`;
      return body.returning_home
        ? `${subject} took damage (${hull}) and is limping home for repair`
        : `${subject} took damage (${hull}) but holds its orders`;
    }
    case 'ShipStormDamaged':
    case 'ShipStormSpared':
    case 'ShipFoundered': {
      // Payload per combat.SeaStormPayload (slice T): one storm, rolled once
      // when the ship entered sea hex (q,r); hull is the value after it.
      const subject = `Your ${body.name || body.ship_type || 'ship'}`;
      const at = `at (${body.q},${body.r})`;
      // A named storm is called by its name; the first Wanax to meet an unnamed one may name it.
      const storm = body.storm_name ? `the storm ${body.storm_name}` : 'a storm';
      const first = body.first_to_meet ? '. You were the first to meet this storm — click it on the map to name it.' : '';
      if (kind === 'ShipStormSpared') return `Poseidon held back the waves: ${subject.charAt(0).toLowerCase() + subject.slice(1)} met ${storm} ${at} unharmed — hull ${body.hull ?? '?'}/${body.hull_max ?? 5}${first}`;
      const wrath = body.divine === 'wrath' ? ' — the gods\' wrath struck harder' : '';
      if (kind === 'ShipStormDamaged' && body.divine === 'warded') return `The Sea Daimons' blessing took the blow: ${subject.charAt(0).toLowerCase() + subject.slice(1)} met ${storm} ${at} unharmed — hull ${body.hull ?? '?'}/${body.hull_max ?? 5}${first}`;
      if (kind === 'ShipStormDamaged') return `${subject} was battered by ${storm} ${at} — hull ${body.hull ?? '?'}/${body.hull_max ?? 5}${wrath}${first}`;
      const lost = [];
      for (const c of [...(body.cargo || [])].sort((a, b) => String(a.good_key || '').localeCompare(String(b.good_key || '')))) lost.push(`${fmtNum(c.quantity)} ${c.good_key}`);
      for (const t of [body.troops, ...(body.more_troops || [])]) if (t) lost.push(`${t.size} ${unitTypeLabel(t.unit_type)}`);
      return `${subject} foundered in ${storm} ${at}` + (lost.length ? ` — lost with her: ${lost.join(', ')}` : '') + first;
    }
    case 'ShipRepaired': {
      // Payload per ShipRepairCompleteHandler (megaron_plan_skeppsreparation.md
      // Slice C point 4) — hull is always hull_max here, the repair job's outcome.
      return `Your ${body.name || unitTypeLabel(body.unit_type) || 'ship'} is repaired (hull ${body.hull ?? 5}/${body.hull_max ?? 5}) and ready to sail`;
    }
    case 'CityOccupied': {
      // Payload per occupation.go's occupySettlement (megaron_plan_erovring.md
      // S1/S6) — the erövring victory notification. role distinguishes the
      // occupying attacker (offered the sack/burn/occupy choice — annex comes
      // later, once occupation_ticks_to_annex have passed unchallenged) from
      // the dispossessed defender (the city is not lost yet — a relief force
      // can still reset the occupant's counter).
      const ticks = body.occupation_ticks_to_annex;
      if (body.role === 'attacker') {
        return `${body.name || 'The city'} has fallen — your army holds it under occupation. ` +
               `Doing nothing leaves it occupied; annex becomes possible after ${fmtDays(ticks ?? '?', 'unchallenged')}.`;
      }
      return `${body.name || 'Your city'} has fallen under occupation — not lost yet. ` +
             `A relief force within ${fmtDays(ticks ?? '?')} resets the enemy's countdown.`;
    }
    case 'OccupationDefended':
      return `The occupation of ${body.name || 'the city'} held off an attack — the annex countdown reset ` +
             `(${fmtDays(body.occupation_ticks_to_annex ?? '?')} needed again).`;
    case 'CityAnnexReady':
      return `${body.name || 'The city'} has stood unchallenged long enough — you may annex it now.`;
    case 'SettlementLooted': {
      if (body.role === 'attacker') return `${body.name || 'The city'} was sacked — the loot is on its way home as a caravan (it can be intercepted).`;
      const hit = body.building_hit ? `, its ${body.building_hit} knocked down a level` : '';
      return `${body.name || 'Your city'} was sacked — population −⅓${hit}. It stands, weakened.`;
    }
    case 'SettlementBurned': {
      if (body.role === 'attacker') return `${body.name || 'The city'} was sacked and burned — the loot is on its way home; the ruin cannot be recolonized for a time.`;
      return `${body.name || 'Your city'} was sacked and burned — it is a ruin now.`;
    }
    case 'SettlementCaptured':
      // Payload (occupation.go's annex path, unit_arrival.go's land-march annex)
      // carries only settlement_id + role — no name survives to either side.
      return body.role === 'attacker'
        ? 'Your army has taken an enemy settlement'
        : 'One of your settlements has fallen to conquest';
    case 'SettlementDefended': {
      const outcomes = {
        attacker_destroyed: 'the attacking army was destroyed',
        attacker_routed:    'the attacking army was routed',
        attacker_beaten:    'the attacking army was beaten back',
      };
      const line = outcomes[body.outcome] || 'the attack was repelled';
      return body.role === 'attacker'
        ? `Your assault failed — ${line}`
        : `Your settlement held — ${line}`;
    }
    case 'SettlementSacked': {
      if (body.role === 'attacker') {
        const looted = Object.entries(body.looted || {})
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([g, q]) => `${Math.round(q)} ${g}`).join(', ');
        return `You sacked and razed a settlement${looted ? ` — looted ${looted}` : ''}`;
      }
      return 'Your settlement was sacked and razed';
    }
    case 'CityCollapsed': {
      const name = body.name || 'A settlement';
      return body.last_settlement
        ? `${name} has collapsed — that was your last settlement`
        : `${name} has collapsed`;
    }
    case 'UnitLostAtSea': {
      const cause = body.reason === 'silver_shortage' ? 'the ship went unpaid' : 'the ship starved';
      return `${body.name || unitTypeLabel(body.unit_type) || 'A unit'} lost at sea — ${cause}, ${body.lost || 0} men gone`;
    }
    case 'CaravanSeized': {
      // ship_outcome (megaron_plan_sjohandel_kraver_skepp.md R5) is present
      // only for a naval transport — land caravans keep the plain wording.
      // body.goods is the FULL pre-outcome manifest either way (seize()'s own
      // doc comment), which only actually reached the raider's hands for a
      // land caravan or a "captured" ship — "limped"/"sunk" must say so
      // instead of claiming cargo the raider never got.
      const cargo = fmtGoods(body.goods);
      if (body.ship_outcome === 'limped') {
        return `You caught an enemy ship at (${body.q}, ${body.r}) — it limped home with half its cargo, the rest lost in the scramble`;
      }
      if (body.ship_outcome === 'sunk') {
        return `You caught an enemy ship at (${body.q}, ${body.r}) — it sank with its cargo before you could take anything`;
      }
      const shipTail = body.ship_outcome === 'captured' ? ' and the ship' : '';
      return `You seized an enemy caravan${cargo ? ` carrying ${cargo}` : ''}${shipTail} at (${body.q}, ${body.r})`;
    }
    case 'CaravanRaided': {
      const cargo = fmtGoods(body.goods);
      if (body.ship_outcome === 'limped') {
        return `Your ship was caught at (${body.q}, ${body.r}) — it limped home with half its cargo, the rest lost`;
      }
      if (body.ship_outcome === 'sunk') {
        return `Your ship was sunk at (${body.q}, ${body.r}), with everything it carried`;
      }
      const shipTail = body.ship_outcome === 'captured' ? ' and the ship' : '';
      return `Your caravan${cargo ? ` carrying ${cargo}` : ''}${shipTail} was raided at (${body.q}, ${body.r})`;
    }
    case 'ShipCaptured': {
      // Payload per combat.NavalSeizureOutcomeHandler — fired the moment
      // ownership changes, before the ship's home march even lands.
      return `You captured an enemy ship at (${body.q}, ${body.r}) — it is under way to your nearest port`;
    }
    case 'ShipLost': {
      return `Your ship was captured at (${body.q}, ${body.r}) and is gone`;
    }
    case 'ShipStranded': {
      // Payload per transport.ArrivalHandler.releaseArrivedShip — a bound
      // ship came home to find no own port left at all.
      return `Your ship has nowhere left to dock and sits stranded at (${body.q}, ${body.r}) — give it a new order`;
    }
    // MarchStalled's reason is server-crafted (unit_arrival.go NotifyDeadLetter)
    // and already names the subject there — nothing to enrich client-side.
    case 'MarchStalled':    return body.reason || 'A march could not be processed';
    case 'RoadEdgeBuilt':
      return `Road finished between (${body.q}, ${body.r}) and (${body.target_q}, ${body.target_r}) — everyone may use it`;
    case 'UnitArrived': {
      const subject = body.name || unitTypeLabel(body.type) || 'A unit';
      const stance = body.stance ? `, standing ${body.stance}` : '';
      if (body.home_city) return `${subject} is home in ${body.home_city} (${body.q}, ${body.r})`;
      const at = Number.isInteger(body.q) && Number.isInteger(body.r) ? ` arrived at (${body.q}, ${body.r})` : '';
      // The server's note says why this arrival is not the ordinary one (landing refused, no colony, waiting for a runner).
      if (body.note) return `${subject}${at} — ${body.note}`;
      const naval = ['galley', 'ship', 'war_galley', 'merchantman'].includes(body.type);
      const where = ({ garrison: 'in the city', positioned: naval ? 'off the coast' : 'in the field' })[body.status] || (naval ? 'off the coast' : 'in the field');
      return `${subject}${at} — ${where}${stance}`;
    }
    case 'UnitExploreReturned': {
      // da660376 (megaron_plan_dispatches.md §4): "'Scout returning home' —
      // is it the galley that's meant?" — name falls back to the bare "Scout"
      // category only for bodies persisted before this slice / a lookup miss.
      const eta = fmtSoon(body.arrives_at);
      const subject = body.name || 'Scout';
      return `${subject} returning home${eta ? ` — arrives ${eta}` : ''}`;
    }
    case 'ExpeditionTurnedHome': {
      const subject = esc(body.name || 'The expedition');
      const ms = msUntilWorldTick(body.arrive_tick);
      const home = Number.isFinite(ms) ? ` Expected home around ${fmtClock(Date.now() + ms)}.` : ' Return time unavailable.';
      return `Mission complete — ${subject} is returning home.${home}`;
    }
    case 'ExpeditionReport': return expeditionReportText(body);
    case 'ShipCameHomeForFood': {
      const subject = esc(body.name || 'A ship');
      const crew = body.crew_after != null ? ` (${body.crew_after} crew home)` : '';
      return `${subject} came home early — food for the way back only${crew}`;
    }
    case 'UnitReturnedStarving': {
      // Payload per dispatchReturnHome's returnReasonStarvation branch
      // (megaron_plan_svaltretur_till_sjoss.md) — a ship at sea receives no
      // orders, so this turn-for-home is the unit's own decision, not one the
      // Wanax gave. Text must say why (crew starved to half strength) and what
      // it costs (a thinned crew sails slower), never reuse the scout's text.
      const eta = fmtSoon(body.arrives_at);
      const crew = body.crew_after != null ? ` (crew down to ${body.crew_after})` : '';
      const subject = body.name ? `${body.name}'s crew` : "Ship's crew";
      return `${subject} starved to half strength${crew} — turning home on its own, sailing slower${eta ? `, arrives ${eta}` : ''}`;
    }
    case 'ShipSweptFromSea': {
      // R6 (megaron_plan_skeppsuppdrag_landsatt.md): the one-time deploy
      // transition — a ship left 'positioned' at sea under the pre-R3 rules,
      // where ships at sea could still take orders, is swept home once R3
      // makes that no longer possible. A DELIBERATELY separate text from
      // UnitExploreReturned/UnitReturnedStarving — same mechanics, honest
      // different cause.
      const eta = fmtSoon(body.arrives_at);
      const subject = body.name || 'A ship';
      return `${subject} — ${body.reason || 'ships at sea take no orders'} — returning to port${eta ? `, arrives ${eta}` : ''}`;
    }
    // PickupWaiting/UnitFetched/PickupTimedOut (megaron_plan_hamta_hem.md,
    // slice 2b): all three are server-crafted in full, same posture as
    // MarchStalled's own reason above — the server already names the ship
    // and the fetched unit, nothing to enrich client-side.
    case 'PickupWaiting':   return body.note || 'A ship waits off the shore for a unit it was sent to fetch';
    case 'UnitFetched':     return body.note || 'A unit is aboard, sailing home';
    case 'PickupTimedOut':  return body.note || 'A ship gave up waiting and is sailing home';
    case 'OrderFailed': {
      // body.verb is the server's order key (order_delivery.go switch +
      // recall.go) — never shown raw: "Order failed (stance_pursuit)" told
      // the player nothing. An unknown key drops the parenthesis entirely.
      const prefix = body.name ? `${esc(body.name)} — ` : '';
      const label = ORDER_VERB_LABELS[body.verb];
      const what = label ? `Order failed (${label})` : 'Order failed';
      const target = body.target_q != null && body.target_r != null ? ` to (${esc(String(body.target_q))},${esc(String(body.target_r))})` : '';
      const delivery = body.messenger_id ? ' when the Runner arrived' : '';
      return body.reason ? `${prefix}${what}${target}${delivery}: ${esc(body.reason)}` : `${prefix}${what}${target}${delivery}`;
    }
    case 'UnitRecalled':
    case 'UnitRedirected': {
      const eta = fmtSoon(body.arrives_at);
      const verb = kind === 'UnitRecalled' ? 'recalled' : 'redirected';
      const subject = body.name || 'Unit';
      return `${subject} ${verb} — new course to (${body.target_q}, ${body.target_r})${eta ? `, arrives ${eta}` : ''}`;
    }
    case 'StandingOrderDispatched': {
      // Payload per combat.StandingOrderTickHandler.notifyDispatch: goods is
      // [{good_key, quantity}]. leg is 'outbound' (goods going out) or the
      // return leg of the same standing delivery.
      const goods = fmtGoods(body.goods);
      const leg = body.leg === 'return' ? 'returning' : 'setting out';
      return `Standing delivery ${leg}${goods ? ` — ${goods}` : ''}`;
    }
    case 'StandingOrderPaused':
      return `Standing delivery paused — ${body.reason || 'reason unknown'}`;
    // Historic archive kinds remain readable without exposing internal names.
    // Historical only: frozen notifications from the retired food reserve.
    case 'SitosIntervention': return 'Food support was given to the city';
    case 'SitosFundLow': return 'The city’s food reserve needs attention';
    case 'SitosGranaryRelease': {
      const empty = body.granary_empty ? ' — granary now empty' : '';
      return `Granary released ${Math.round(body.food_released || 0)} grain (${fmtDays(body.coverage_days || 0)} of coverage)${empty}`;
    }
    case 'TransferDelivered': {
      const goods = (body.goods || [])
        .map(g => `${Math.round(g.quantity || 0)} ${g.good_key}`).join(', ');
      return `Transfer delivered to ${body.dest_name || 'destination'}${goods ? `: ${goods}` : ''}`;
    }
    case 'SentryAlerted':
      return `Sentry spotted ${body.foreign_owner || 'an unknown'}'s ${unitTypeLabel(body.foreign_type) || 'unit'} at (${body.q}, ${body.r})`;
    case 'DivinePunishment': {
      // Payload: type/amount/name (megaron_plan_tre_tysta_notiserna.md — name
      // is additive, older persisted notifications may lack it). amount's UNIT
      // depends on type — a generic "+N" would be wrong for harvest_failure
      // (grain) vs the three man/ship-counting types.
      const place = body.name ? ` at ${body.name}` : '';
      const protection = body.protection_until ? ` Protected from further divine punishment until ${fmtClock(body.protection_until)}.` : '';
      const amount = body.amount || 0;
      switch (body.type) {
        case 'chariot_loss':    return `The gods scattered your chariots in the night${place} — ${amount} lost${protection}`;
        case 'ship_loss':       return body.unit_name
          ? `A divine storm sank ${body.unit_name} in your harbour${place} — the ship is lost${protection}`
          : `A divine storm claimed a vessel from your harbour${place}${protection}`;
        case 'harvest_failure': return `The fields lay fallow by divine will${place} — ${Math.round(amount)} grain rotted${protection}`;
        case 'garrison_plague': return `A pestilence swept the barracks${place} — ${amount} fell${protection}`;
        default:                return `${kind} — ${payloadSummary(body)}`;
      }
    }
    case 'DivinePunishmentAverted': {
      // The scapegoat bore it (steg 5a): nothing was lost. would_have names what was spared.
      const place = body.name ? ` at ${body.name}` : '';
      const spared = { chariot_loss: 'some of your chariots', ship_loss: 'a ship from your harbour', harvest_failure: 'half your grain stores', garrison_plague: 'many of your garrison' }[body.type || body.would_have] || 'something';
      const protection = body.protection_until ? ` Protected from further divine punishment until ${fmtClock(body.protection_until)}.` : '';
      return `The gods' anger fell on the scapegoat${place}. It would have taken ${spared}; nothing was lost.${protection}`;
    }
    case 'WallsOmen':
      // Only for a Wanax in good standing, and never who prayed.
      return esc(`Potnia's wrath gathers over the walls of ${body.name || 'your city'}: someone has prayed against them.`);
    case 'WallsFell': {
      const city = esc(body.name || 'your city');
      return body.wall_after > 0 ? `The gods struck the wall of ${city}: it lost a level and now stands at level ${body.wall_after}.`
        : `The gods struck the wall of ${city}: it fell and is gone.`;
    }
    case 'RiteAnswered': {
      // The answer to your own prayer (byggplan A.2); the server's message
      // already says what the god did.
      const who = body.prayer_name || 'Your prayer';
      const place = body.name ? ` at ${body.name}` : '';
      return esc(`${who}${place}: ${body.message || (body.success ? 'the gods answer' : 'the gods are silent')}`);
    }
    case 'DivineBlessing': {
      const place = body.name ? ` at ${body.name}` : '';
      const amount = body.amount || 0;
      switch (body.type) {
        case 'harvest_blessing': return `The gods fill your granaries${place} — +${Math.round(amount)} grain`;
        case 'bountiful_harvest': return `The gods bless the fields${place} — grain, oil and wine yield a quarter more for ${amount} game days`;
        case 'divine_recruits':  return `Warriors answer a divine call${place} — +${amount} men`;
        case 'sea_blessing':     return `Poseidon guides a vessel to your harbour${place} — +${amount} Galley`;
        default:                 return `${kind} — ${payloadSummary(body)}`;
      }
    }
    case 'CivilianStarvationStarted': {
      const amount = body.unmet > 0 && body.unmet < 0.1 ? '&lt;0.1' : fmtNum(body.unmet);
      return `${esc(body.name || 'Your city')}: people are going hungry — the meal fell short by ${amount} ${body.food_category === true ? 'food' : 'grain'}. ${body.food_category === true ? 'Produce fish, grain or oil' : 'Place citizens on fish or grain'}, or transfer food here.`;
    }
    case 'CivilianStarvationEnded':
      return body.reason === 'no_longer_owned_or_active'
        ? `${esc(body.name || 'Your city')}: civilian hunger warning closed — this city is no longer yours or active.`
        : `${esc(body.name || 'Your city')}: people were fed again.`;
    case 'FoodShortfall': {
      // unmet is the day's UNFULFILLED ration, not population lost (that is
      // SubsistenceWarning's pop_loss — a different mechanic, don't conflate).
      const place = body.name || 'A settlement';
      return `${place} went hungry today — ${Math.round(body.unmet || 0)} grain unmet`;
    }
    case 'PlacementsLifted':
      // economy.AnnouncePlacementsLifted: the server writes the one sentence (who left which work, and why).
      return esc(body.text || 'Citizens left their work');
    case 'HexBlockaded': {
      // Payload per economy.SyncHexBlockade (megaron_plan_blockad_med_enhet.md,
      // Timothy 2026-09-05): a foreign unit in fortify/sentry standing directly
      // on a worked catchment hex — the gubbar there stay placed but produce
      // nothing until the unit leaves (HexUnblockaded below).
      const n = body.workers || 0;
      const place = body.name || 'A settlement';
      return `${n} worker${n === 1 ? '' : 's'} in ${place} ${n === 1 ? 'has' : 'have'} stopped ` +
             `— a foreign unit stands on (${body.q}, ${body.r})`;
    }
    case 'HexUnblockaded': {
      const n = body.workers || 0;
      const place = body.name || 'A settlement';
      return `${n} worker${n === 1 ? '' : 's'} in ${place} ${n === 1 ? 'has' : 'have'} resumed work ` +
             `— the foreign unit at (${body.q}, ${body.r}) is gone`;
    }
    case 'HexTaken': {
      // Payload per the shared-catchment take (megaron_plan_delad_catchment.md),
      // sent to the LOSER: the taker's unit held the hex, their worker was
      // placed there, the loser's workers went home to the idle pool.
      const n = body.workers || 0;
      const place = body.name || 'A settlement';
      const taker = body.taker || 'Another city';
      const bld = body.building ? `, its ${body.building} is now ${taker}'s` : '';
      return `${taker} took the hex at (${body.q}, ${body.r}) from ${place} — ` +
             `${n} worker${n === 1 ? ' is' : 's are'} idle in ${place}${bld}`;
    }
    case 'SiegeStarted': {
      // Payload per economy.SyncSiegeState (megaron_plan_belagringsdispatch.md,
      // Timothy 2026-09-06). besieger_name is omitted when no sentry unit is
      // in range at sync time even though the reachability walk sees a block.
      const place = body.name || 'A settlement';
      const besieger = body.besieger_name || 'an enemy';
      return `${place} is under siege — ${besieger} holds the approaches`;
    }
    case 'SiegeLifted': {
      const place = body.name || 'A settlement';
      return `The siege of ${place} has lifted`;
    }
    // Every kind above is hand-written. This arm stays as a generic fallback
    // for any future NotifyPlayer kind added without a case here — the 2026-08-05
    // audit found 17 such kinds; all now have real text (A7, megaron_mvp_mandag.md
    // §A7). keryx never had this problem: cmd_notifications.go always prints the
    // whole body as raw JSON next to the kind.
    default: {
      const summary = payloadSummary(body);
      return summary ? `${kind} — ${summary}` : kind;
    }
  }
}

// Mirrors keryx's printColonyFoundedGrainLine (cmd_notifications.go): the
// founding grain balance carried additively in a ColonyFounded body. A colony
// does NOT feed itself automatically, so a founding deficit is surfaced
// immediately, with how long the seed lasts and the two remedies. Returns ''
// for older bodies without grain_net_per_tick (back-compatible).
// grain_ticks/grain_days: grain_days is the pre-rename key (2026-08-06) — the
// server keeps writing it alongside grain_ticks so old persisted
// notifications stay readable; prefer grain_ticks and fall back to grain_days.
export function colonyFoundedGrainLine(body) {
  if (!body) return '';
  if (body.food_net_per_tick != null) {
    const name = body.name || 'The colony';
    const net = Math.abs(body.food_net_per_tick)<1e-9 ? 0 : body.food_net_per_tick;
    const line = net >= 0
      ? `${name} food production covers consumption (net +${net.toFixed(1)} per game day).`
      : `${name} food production falls short by ${(-net).toFixed(1)} per game day. Stored food feeds people until it runs out.`;
    return `${line} ${body.loyalty_warning || ''}`.trim();
  }
  if (body.grain_net_per_tick == null) return '';
  const name = body.name || 'The colony';
  // grain_net_per_tick IS the per-tick rate now (tick == day, mig 109) — do
  // not scale it, that was the ×24 error found alongside cmd_goods.go's.
  const perTick = Math.abs(body.grain_net_per_tick)<1e-9 ? 0 : body.grain_net_per_tick;
  const ticksLeft = body.grain_ticks ?? body.grain_days;
  if (perTick < 0) {
    const ticks = ticksLeft != null ? ` — grain lasts ~${fmtDays(Math.round(ticksLeft))}` : '';
    return `${name} grain production falls short by ${(-perTick).toFixed(1)} per game day${ticks}. Build a farm if the land bears it, or send grain by internal transfer.`;
  }
  const warning = body.loyalty_warning || '';
  return `${name} produces enough grain (net ~+${perTick.toFixed(1)} per game day). ${warning}`.trim();
}

// The loss dispatch owns a frozen sealed envelope; never fetch the mutable
// letter/order later or truncate its contents to the chip's summary.
export function messengerEnvelopeText(body) {
  const e = body.envelope || {};
  const { from, to } = messengerEnvelopeParties(e);
  const sent = Number.isInteger(e.sent_tick) ? `Sent ${fmtTickTime(e.sent_tick)}` : 'Sent time unavailable';
  const lines = [sent, `From ${from} to ${to}`];
  if (e.message_text != null) lines.push(`Letter:\n${e.message_text}`);
  if (e.reply_text != null) lines.push(`Reply:\n${e.reply_text}`);
  if (e.trade_offer != null) lines.push(`Trade offer:\n${JSON.stringify(e.trade_offer, null, 2)}`);
  if (e.order_payload != null) lines.push(`Order:\n${JSON.stringify(e.order_payload, null, 2)}`);
  return lines.join('\n\n');
}

// Person first: these are sealed, frozen identities, never account logins.
function messengerEnvelopeParties(e) {
  const from = 'you' + (e.origin?.name ? `, at ${e.origin.name},` : '');
  const d = e.destination || {};
  if (e.kind === 'order' && d.own_unit) {
    const place = d.q != null && d.r != null ? ` at (${d.q}, ${d.r})` : '';
    return { from, to: `your ${d.unit_name || 'unit'}${place}` };
  }
  return { from, to: (d.wanax_name ? `Wanax ${d.wanax_name}` : 'an unknown Wanax') + (d.name ? ` at ${d.name}` : '') };
}

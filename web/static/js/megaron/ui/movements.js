// ── Movements — what is marching, out of your realm and into it ──
//
// Pure: the War drawer's Movements tab and the search overlay's "Your Armies"
// both list armies in the field. They once read a legacy march table (dropped, mig 261).
// The per-unit layer is where marches live now: own units with
// status 'marching' (GET /units) and foreign units in live vision that are
// marching onto one of your provinces (GET /foreign-units).
import { unitTypeLabel, actorName } from './actornames.js';

// What a march is for, in words. The server's intent names are plumbing; an unknown one still never shows an
// underscore (round three, item 6).
const INTENT_WORDS = {
  explore: 'exploring', explore_return: 'on the way home from exploring', colonize: 'to found a settlement',
  land: 'landing troops', passage: 'carrying a messenger', passage_wait: 'waiting to carry a messenger home',
  pickup: 'fetching a force', food_return: 'bringing food home', damaged_return: 'sailing home damaged',
  captured_return: 'sailing home', patrol: 'on patrol', sentry: 'on sentry', attack: 'attack', recall: 'recall',
  reinforce: 'reinforcing', support: 'reinforcing', dock: 'docking',
};
export function marchIntentWords(intent) { return INTENT_WORDS[intent] || String(intent || '').replace(/_/g, ' '); }

// warMovements returns { outgoing, incoming }, each a list of
// { title, target_q, target_r, origin_q, origin_r, arrives_at, arrival_tick }.
// title is the unit/column line without the place name — the caller names
// the place, since only it knows how (search shows coords, War shows names).
export function warMovements({ units = [], foreign = [], provinces = [] }) {
  const outgoing = units
    .filter(u => u.status === 'marching' && !u.bound_route_id && u.target_q != null && u.target_r != null)
    .map(u => ({
      title: actorName(u) + (u.march_intent ? ' · ' + marchIntentWords(u.march_intent) : ''),
      target_q: u.target_q, target_r: u.target_r,
      origin_q: u.q, origin_r: u.r,
      arrives_at: u.arrives_at,
      arrival_tick: u.arrival_tick,
    }));

  // A foreign march never discloses its target (Timothy 2026-09-26, "likrikta
  // det"): the server says only which of YOUR cities' lands it seems bound for
  // (u.toward) and when it would get there IF that is its goal — so these rows
  // carry ifBound, and the arrival is an estimate, never a fact.
  const incoming = foreign
    .filter(u => u.status === 'marching' && u.toward)
    .map(u => {
      const city = provinces.find(p => p.settlement_id === u.toward.settlement_id);
      return {
        title: unitTypeLabel(u.type) + ' (' + u.size + ') of ' + u.owner,
        target_q: city ? city.q : null, target_r: city ? city.r : null,
        origin_q: u.q, origin_r: u.r,
        arrives_at: u.toward.eta_at,
        ifBound: true,
      };
    })
    .filter(m => m.target_q != null);

  const byArrival = (a, b) => String(a.arrives_at).localeCompare(String(b.arrives_at));
  return { outgoing: outgoing.sort(byArrival), incoming: incoming.sort(byArrival) };
}

// incomingTargetKeys: "q,r" of every own province something hostile is
// marching onto — the map's pulsing red glow. Same incoming list the War tab
// shows, so the map and the drawer can never disagree about a threat.
export function incomingTargetKeys({ foreign = [], provinces = [] }) {
  const { incoming } = warMovements({ foreign, provinces });
  return new Set(incoming.map(m => m.target_q + ',' + m.target_r));
}

# MEGARON — Claude Workspace Context

Config file, not a knowledge base. **Instructions + pointers only — facts live in the vault and the code.**
If code and this file conflict, trust the code, then fix this file.
**Never quote a tunable number here as if it were an invariant** — thresholds, %, ranges and enums are
read from code or vault on demand. A `≥3` beside the word "invariant" makes an agent refuse to tune it.

- **Before a task:** read the relevant vault doc(s) — index at `~/Dokument/myltavault/megaron_moc.md` (**start here**).
  The vault root holds only current docs; finished plans, dated reports, research and snapshots live in
  `~/Dokument/myltavault/Arkiv/megaron/` under their old filenames (moved 2026-11-18) — history, not current state.
  **Decisions live in the topic doc for their mechanic** (registry: `megaron_styrande_beslut.md`, one line + link);
  architecture work (ownership, duplicates, guards) lives in `megaron_arkitekturprogram.md`.
  **And run `git status` + `git worktree list` first** — a session that died mid-slice leaves its work
  uncommitted and unrecorded (two slices sat 13 days in the tree before 2026-09-23). Rescue it before new work.
- **The gate** — mark every piece of work *blocks* / *proves* / *waits for* it:
  **The chain:** a competent player completes geografi → brist → brons → elit via web and keryx, with no
  developer intervention and **without hitting a surface that doesn't exist**. Progress is measured in **game
  days, never wall time** ("in one session" was struck 2026-08-02 — at 60 min/tick the chain spans real days).
- **Asynchronicity is a property, not a gate** (demoted by Timothy 2026-09-27): the world runs while you are
  away, and on login you should be able to read what happened. Orders are physical; command is never instant.
  The old "nine hours away / time to answer" test is **arbitrary** — do not mark work against it, do not use
  it as the argument for a design choice, and do not put it in research prompts. AIs have consistently
  over-weighted it. Argue from consistency, legibility and the game's own rules instead.
- **Before ending a session:** update `megaron_todo.md` — four queues with caps (NU ≤5 · BESLUT ≤7 ·
  VERIFIERING · SENARE). Not a diary: a line is next action · why · blocker · who decides, ≤ ~4 lines —
  what you did goes in `git log`, a process report or memory. (It grew to 241 KB of session logs; rewritten
  2026-09-23, history in `megaron_todo_arkiv_20260923`.) Group new observations by likely shared root first.
- **When a design decision changes:** update the relevant vault doc immediately — don't defer.
- **A verb lives on FOUR surfaces — change all four in the same slice** (Timothy 2026-09-25):
  **temenos** (server) · **keryx** (CLI) · **megaron** (web) · **codex** (`web/static/codex/`, the in-game
  wiki). The Codex is the player-facing truth; the vault's `megaron_spelmanual.md` is an archive. Parity
  table: `megaron_verblista.md`. A new notification kind needs a Codex article (`codex.test.mjs` goes red).
- **Timestamps:** pull the actual wall clock from plain `date`, never a guessed or remembered time.
  **Never a `TZ=` prefix** — git-for-Windows ships no zoneinfo DB, so it silently falls back to UTC.
  Format `(YYYY-MM-DD HH:MM)`.
- **Orders live in `.agents/`**; a finished order moves to `.agents/arkiv/` when merged (cleared 2026-11-30). The Codex chat channel (`chat.log`, `tools/agent-say.sh`) is dead since 2026-11-01.
  **Roles (Timothy 2026-11-01, replaces 10-28): Codex is gone** (ChatGPT Plus not renewed, ends 2026-11-04).
  **Sonnet builds from finished order files** (`.agents/order-*.md`, self-contained: steps, paths, success criteria);
  **Opus plans, writes orders, reviews in batches** (own mutants on core guards, live ground state, vault vs code) and takes
  design talks with Timothy. Evaluated later — is it worth the compute? **The coding pause ended 2026-11-04**
  (compute renewed). Timothy has delegated approval of the
  owner map (`megaron_arkitekturprogram` steps 3/5) to Claude; canon still goes to him.
- Vault rights: read/write `~/Dokument/myltavault` freely without asking.
- **Loose design dumps** are an inbox, not a home: triage every point into a todo line, a vault update or a
  reasoned rejection — then delete the dump.

**How work is done → `megaron_arbetssatt.md`** — standing instruction, takes precedence over local habits.
Read it before a slice. Core: contract before code · one slice = one thing · baseline first · judge visuals
at 1:1 · four gates (code/visual/**semantic**/**user**) · **BILD after merge, TEXT in playtest** (Timothy 2026-10-22: merge, then show the picture; he corrects after)
(rewritten 2026-08-28 — sort the check first: a picture needs Timothy's eye (no longer
blocking merge); a text line is judged by someone who does NOT already know what it should say, i.e. a
playtester; a function is a test and is never judged by eye. `megaron_ogonkoll` is split §A/§B/§C
accordingly — never file a row there without saying which sort it is) · deploy is
reproduction, not discovery · follow a data invariant through the whole lifecycle · substrate before sibling ·
name the concrete surface where the player meets it · stop and ask Timothy on canon · finish with a proof package.

---

## What this is

Persistent async multiplayer grand strategy, mythic Bronze Age east Mediterranean. 100 **Wanax** per world,
each ruling a network of settlements; kingdoms form organically; the world runs whether you're online or not.
Tone: serious, warm, human-scale. Setting: `temenos_worldbuilding.md`, `temenos_designprinciper.md`.
Current status and backlog: `megaron_todo.md` — do not restate them here.

**Names:** project = **Megaron** (game + web). Server = **Temenos**, CLI = **Keryx**, iOS = **Lawagetas**.
The code sweep is done (module `formatet/megaron/server`, binary `keryx`). **The infra sweep is not** —
`POLEIA_*` env, `poleia_token` cookie, `~/.config/poleia/`, `/var/lib/poleia/`, `/opt/poleia`,
`poleia.service` and the DB name are still live, so **commands in this file stay accurate to reality**.
Runs coordinated with Timothy; see `megaron_namn_hygien.md` §D.

## Stack

Go (minimum version in `server/go.mod`) · chi · PostgreSQL 16 (pgx/v5) · Redis 7 (go-redis) · gorilla/websocket · golang-migrate · log/slog · HTMX + vanilla JS.

- **Event sourcing is hybrid.** `events` is an append-only audit/notify log. **Loyalty, the one replay-derived projection, is gone** (
  removed 2026-10-18, mig 185). Resources, army, silver, kharis and population are mutated with direct `UPDATE`
  on projection tables — **`events` is not the source of truth for them**, so don't plan on rebuilding
  settlement state from the log. Write the events anyway (notifications + audit). Mutate atomically in a TX.
- **Lazy resource eval:** store `(amount, rate_per_tick, calc_tick)`, compute on read with the shared SQL `settled()` function.
- **Timed event queue** in PostgreSQL (SKIP LOCKED, worker polls every `min(10s, TickSeconds)`).
  WebSocket hub per world for push.

---

## Architecture rules (HARD — do not deviate)

### Time
- **Never call `time.Now()` directly** in game/tick logic. All game time goes through `clock.Clock.Now()`.
  Inject `clock.Clock` via constructor; use `clock.TestClock` in tests. Only `internal/events` and `main.go`
  may hold a `*clock.WallClock`.
- **Sanctioned wall-clock exceptions** (non-game time, deliberately outside `clock.Clock`): handler timing in `internal/events` · WS I/O deadlines
  (`internal/notify/hub.go`) · auth token/cookie expiry and authenticated-contact telemetry (`internal/auth`, `api/handlers/auth.go`) ·
  `internal/chronicle` · `cmd/create-world` seed · CLI display in `cmd/keryx` · the client-version cache (`cmd/server/webversion.go`).
  **No new exceptions without updating this list.**

### Events
- **Idempotency:** every handler registered with `events.Worker` must be safe to run twice. Either
  `SELECT … FOR UPDATE` → work → `UPDATE processed=true` in one transaction, or
  `INSERT … ON CONFLICT (event_id) DO NOTHING` for projection writes. If a handler isn't idempotent, mark it
  `// TODO: idempotent`.
- **Events store outcomes, not intentions.** Probabilistic rolls happen **once** in the handler; the result is
  what goes in the payload. `{"type":"chariot_loss","amount":3}`, never `{"roll_pending":true}`. No event may
  say "check if X happened" — it says "X happened" or doesn't exist.
- **Semantics are frozen forever.** Never change how an existing event type is interpreted; create a new type
  (`MessengerArrivedV2`) instead. Old handlers keep reading old types.
- **Handler timeouts (G2):** `events.Worker` wraps every handler in `context.WithTimeout` (default 5 s; the
  per-world daily ticks that walk every city — KharisTick, UpkeepTick, FoodTick — get `WorldTickHandlerTimeout`
  via `RegisterWithTimeout`, measured 2026-11-22), so handlers **must** pass `ctx` to every DB call. Three
  consecutive failures → dead-lettered. A handler past a fifth of its timeout logs `slow scheduled event handler`.

### Package dependency order (G1 — strict, no exceptions)
```
agora, ai, auth, clock, gossip, hexgrid, movement, notify, religion, unit, unit/shipnames, world  ← zero internal deps
  ↑
province(→hexgrid,movement)
  ↑
events(→clock) · carrier(→events; owns physical passenger witnesses, never messenger state) · tick(→clock,events) · chronicle(→events) · settlement(→province)
  ↑
economy(→carrier,clock,events,gossip,hexgrid,province,tick) · transport(→carrier,clock,economy,events,movement,province,religion,tick) · capabilities(→clock,province,religion,unit)
  ↑
kharis(→ai,clock,economy,events,hexgrid,religion,tick,unit) · loyalty(→clock,economy,events,settlement,tick)
  ↑
combat(→…,carrier,hexgrid,movement)  ← may use capabilities, economy, gossip, loyalty, province, religion, tick, transport, unit (+clock, events, movement)
  ↑
messenger(→carrier for witness consumption)  ← explicitly listed lower domain packages (not auth or notify)
  ↑
api/handlers, cmd/server  ← may use all (the only ones that may import notify — the hub is consumed
                            via consumer interfaces, e.g. transport.Broadcaster)
```
The executable G1 rule owner is `server/cmd/server/architecture_test.go` (`g1Allowed`).
The guard reads production imports through `go list`; unknown internal packages fail until classified.
`province → hexgrid` owns shared geometry; `province → movement` consumes the saved march
route decoder and physical tick position; upper consumers supply `tick.Anchor.MilliAt`.
`economy → province` consumes catalogues and routing. Economy owns voyage rations and
onboard provision ledgers; transport consumes that owner, including provision return
through bilateral-trade handlers in economy. Subpackages are classified individually.


A package may import **downward only**. Upward communication goes via event emission.
Consumer interfaces are defined in the **consuming** package, never in the implementing one.
(`kingdom` is not a package — kingdoms live in `api/handlers/kingdom.go` + `capabilities/kingdom_verbs.go`,
gated behind `KINGDOMS_ENABLED`.)

### Auth (G3)
Bearer token in the `Authorization` header. (A `poleia_token` cookie exists too, but ONLY for web page
navigation through `auth.WebMiddleware`; all API calls use Bearer.) Wired in
`web/static/js/megaron/api.js` (`fetchAuth`) and via the `htmx:configRequest` listener in
`web/templates/base.html`. iOS will use Keychain → Bearer. No CSRF tokens.

---

## Naming (MUST)

- **Lazy-tuple suffixes:** `*_amount`, `*_rate`, `*_cap`, `*_calc_tick` — NOT `*_last_calc_at`.
- **Time = ticks internally** (Timothy 2026-10-10): code, comments, plans, vault, todo and agent messages say
  **ticks**, the only fixed time the server knows. **On player surfaces (web, keryx output, Codex) a tick is a
  "game day"** (Timothy 2026-10-24; 30 min wall clock in the alfa) — durations and rates ("food for 12 game days"),
  usually with wall-clock orientation beside it: hours it takes, from the world's real tick length, and when it
  is done. **When something happens is wall clock** ("arrives today 18:34"); **no "day N" numbers in player
  text** (Timothy 2026-10-21, `megaron_dagsverkesskalan` §Tidsangivelser). Internally never convert ticks to hours.
- **Silver is a good in `settlement_goods`** (mig 057) — **no `silver_*`/`gold_*` columns on
  settlements, no exceptions.**
  Prefer **silver** over "gold" for the currency everywhere; "gold" is reserved for a future luxury good.
- **Army:** bare names — `infantry`, `chariot`, `ship`, `elite_infantry`. The army lives in `units`; the old
  integer columns on `settlements` were dropped by mig 078 (any SQL still naming them is a bug — see
  `megaron_arkitekturprogram` step 0). **`priest` is not a unit** — cult is temple labor.
- **Terminology (use → not):** Wanax not Player · Kharis not Mana · Era not Season · Province not Hex ·
  Settlement not Base · Kingdom not Alliance · Rite not Spell · March not Attack (verb) ·
  Sea Peoples not Boss · Collapse not Season-end · **The Thalassa** not The Sea.
- **The Thalassa** is the sea's in-world lore name and is permanent (`terrain = "sea"` in DB).
  Untouched by the Megaron rename, which is about the system, not the world.

## Design guardrails (respect the SHAPE — numbers live in code/vault)

Get the shape wrong and you write wrong code. Everything else: `megaron_moc.md`.

- **Province ≠ settlement** — separate tables. (The outpost model is gone — mig 138 dropped it, 2026-09-02.)
- **Loyalty is gone** (Timothy 2026-10-18, mig 185) — kharis is the expansion brake. Don't build on it.
- **Kharis** is a relationship, not mana; always a floor (never 0); realm pool per Wanax, cap driven by
  temple level. Cult is produced by population allocated to temples.
- **Messengers are physical and sacred** (uninterceptable); the reply arrives on return. **Load-bearing
  pillar:** ALL info-sharing flows through moving units, and orders to your own units travel by messenger —
  **command is never instant.** Everything else on the map *can* be intercepted.
  **One deliberate exception (Timothy 2026-10-08):** that YOUR OWN messenger is lost (storm, no rescue) reaches
  the sender at once — "den sortens information är omedelbar". It carries no other news. `megaron_transportrisk.md`.
  **Second exception (Timothy 2026-10-12, extended 2026-10-25): divine omens** may report true facts none of your people have seen. Normally vague; the approved highest kharis tier may rarely name a concrete hex for an urgent fact. Never exact strength, future arrival time or route; unknown place names stay hidden. Current contract: `temenos_kharis.md` §Sanna omen.
  **Third exception (Timothy 2026-10-31; built 2026-11-07, mig 253, `combat/bird_oracle.go`): the bird oracle prayer** gives live sight — units and strength included — over one named place on your own map for one tick; expensive, temple rest. `megaron_bonesystem_v3_20261031.md`.
  **Fourth exception (Timothy 2026-11-02): a new Wanax is heard by all.** When a Wanax founds their FIRST city, every other Wanax gets a `WanaxEntered` dispatch with the founder's name and the founder's own message — never where the city is (no position, no city name, no direction; FOW untouched). Not for colonies or a Wanax who rose again. `megaron_styrande_beslut.md`, built: `api/handlers/wanax_entered.go`.
- **Catchment is the only production source** — the settlement's own hex + a radius-2 ring around it
  (19 hexes, 18 worked; P1, 2026-08-07 — was radius-1/7 hexes before), worked without outposts; dynamic,
  lazy, deterministic. Radius lives in `internal/hexgrid.CatchmentRadius`.
- **Coast is not a terrain** — it's a property (neighbour of sea); `coast_beach` is gone from the enum.
- **Labor = individual placement (P4, 2026-08-08), NOT a weight/share of pop.** Legacy `settlement_labor` weights are retired by migration 201 and its atomic startup transition. Temple service uses physical placements too. Production is derived from `settlement_placement`:
  one row = one gubbe (`Temenos_varutaxonomi_sol.md` §1.1, 1 gubbe = 100 invånare) bound to ONE hex or
  building slot doing ONE good. **Hex production** uses `economy.hexYield` and `hex_rules.go`:
  terrain/deposits set base places and per-worker rate; the relevant building adds
  `BuildingExtraPlaces` and scales the rate by `1 + BuildingRatePerLevel * level`.
  **Grain has no exemption** from this hex rule. Silver requires its mine. Fishing follows
  the contextual economy owner and `temenos_arbete.md`: harbour enables deep-water places,
  with no coastal bonus or fishing rate multiplier. **City refining workplaces** (olive press/winery/foundry) keep
  their own `placementYield` and P6 weakest-link recipe model. These are different production
  contexts, not two competing hex formulas. Current contract: `megaron_plan_byggnadsregeln.md`.
  Slot numbers are **gubbe-scale**, not citizen-scale: a slot is one gubbe, not one citizen.
  **Do not build new weight/share-based labour logic** — use `settlement_placement` +
  `economy.LoadHexProductionOptions`/`LoadBuildingProductionOptions`. Founding
  (`create_metropolis.go`, `unit_arrival.go foundColony`) auto-places starting gubbar on best food
  hexes via `economy.PlaceStartingWorkforce` (greedy-until-self-sufficient, Timothy's algorithm);
  population growth crossing a new hundred leaves that citizen free for manual placement
  (Timothy2026-10-20; kharis/tick.go `applyDecay`). HTTP surface: `POST/DELETE/GET .../placements`
  (`api/handlers/settlement_placement.go`). Plan: `megaron_plan_fysisk_gubbemodell.md` (vault) §P4;
  design `Temenos_varutaxonomi_sol.md` §1.1, §8. **P1–P6 are ALL built and deployed** — including
  **P5, the web placement surface** (`web/static/js/megaron/ui/citygrid.js`, commit `c8197f0`,
  imported by `ui/drawers/city.js`; keryx `place`/`staff`). Temple staffing uses the same placement endpoints and workforce; economy owns its capacity and actual staffed count. `LaborAlloc`, PUT labor and Keryx allocate are removed.
  August's hex-cap/Form-A/Form-B formulas are historical — the current hex contract is `megaron_plan_byggnadsregeln.md`.
- **Cost ↔ upkeep** — upkeep = grain+silver ∝ build cost. Strategic metals belong in build gates, recruit
  and attrition, **never flat upkeep** (bronze upkeep = desertion spiral).
- **Trade & messenger layer — four distinct things, keep them apart:** (1) **message** = free text
  wanax↔wanax; (2) **trade offer** = structured, bilateral consent, **FOW-gated to cities you have actually
  contacted** (`visibleOrigins`) — no global trade catalogue; (3) **internal transfer** own→own settlement =
  logistics, no consent, a physical caravan; (4) **gift/tribute** (Timothy 2026-10-08) = goods or silver to
  ANOTHER Wanax's contacted city, nothing in return, no consent. Vault: `megaron_forslag_kredit_och_relationsminne.md`.
  **Risk is the same for all four kinds of transport** (Timothy 2026-10-08): on land only interception; at sea a
  drifting storm (`combat/sea_storm.go`; −2 hull per storm entered, hull 0 founders). The old flat
  trade die is GONE (T1, 2026-10-08) — `megaron_transportrisk.md`. Ownership never changes the risk; it only changes consent.
- **Kingdoms are POST-MVP** (Timothy 2026-07-08): all player surface disabled; server code kept gated.

## Visual style (palette lives in code)

- Use the CSS custom properties in `web/static/megaron.css` `:root`. **Never** hardcode hex in
  templates/CSS and never inline `style="color:#..."` — add a class to `megaron.css`.
- Pixel art: whole pixels, no anti-aliasing, blur or soft gradients (stepped bands and dithering are fine).
  **Contour hierarchy, not an outline on everything** — 1px CHARCOAL marks visual weight (wall, gate,
  banner, ships, unique buildings, units, status); secondary houses and ground get value steps or no ink.
  Three contrast levels: background · structure · signal. Show data as meaning, not one object per row.
  Rules (Timothy/Sana 2026-10-09): `megaron_grafikregler.md` — read it before any graphics work.
- The canvas renderer is exempt from the CSS vars (its own internal palette; culture accents live there).
- Full spec: `temenos_designprinciper.md`. Rendering principles: `megaron_terrangrendering.md`.

## Running it

- **Local:** `docker compose up` at project root (migrations run on startup; copy `.env.example` → `.env`).
- **Dev server** (CT 126, 10.0.1.92:8080) runs `air`. After pushing to master:
  `! ssh root@10.0.1.92 "cd /opt/poleia && git pull && echo done"` — `air` rebuilds and applies
  migrations by itself seconds later. **Don't restart reflexively**; only when `air` is wedged.
  ⚠️ **`air` watches `.go` only** (`include_ext = ["go"]`), so a commit whose only production
  artefact is a `.sql` migration **never deploys itself** — it needs `systemctl restart poleia`.
  Same for `base.html` edits. (Found 2026-08-02 with mig 105: pulled, but the process sat unchanged
  for 35 min and the migration never ran.)
  ⛔ **Never restart, and never kill DB sessions, while a migration is in flight.** On live data a
  migration can run for many minutes and that is normal, not a hang. Interrupting one leaves
  `schema_migrations.dirty` set and the server down. Wait it out; if you must diagnose, read only.
  Deploy is verified by commit hash + **ground state** + `healthz`, never `schema_migrations` alone.
  Timings, DB sizes and the retention debt live in `megaron_drift.md`.
- **Isolated acceptance world:** `tools/acceptance.sh` — this is where eye-checks happen, before merge.
- **`keryx` binary:** `~/go/bin/poleia` — NOT in PATH, always use the full path.
- **LLM playtest agents + live world:** `keryx_playtest.md`.

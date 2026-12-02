Registered as a new player, founded a coastal metropolis, got food and workers stable, explored by galley (lost to a storm) and by spearmen, built the Temple of Potnia and prayed Potnia's Vision. After ~33 game days I knew where silver and one incense site are, but I still had **no copper or tin location**, no way to reach another Wanax, and no feasible way to build another ship.

Test world: Firefox via Playwright, desktop 1440x900 plus a phone stretch at 390x844. Account "Kyrros" (the game calls me "Wanax Alkeus"). Shots are `0001.png` ... `0090.png` in this folder.

## 1. What I managed

| Goal | Result | Actions (rough) |
|---|---|---|
| Register, enter world, find help | Done. Codex found via "?" top right | ~8 |
| Found first city, say why | Done (Hagia Triada, 27,55). Chose it for the forecast: grain + fish cover the people, stone and timber both shown, coast, silver hex nearby | ~10 |
| Put people to work, food stable | Done. 10 of 10 placed, food +0.9 to +2.1 per game day | ~12 |
| First building | Temple of Potnia ordered at day ~16 (timber 9), built at day ~32. Nothing was affordable earlier because timber was 0 | ~6 |
| Explore (ship + land) | Galley sank in a storm on day ~8 (no way to recall). Spearman explored 10 game days, home safely | ~12 |
| Find copper and tin | NOT achieved. Local map shows only silver (28,55). Potnia's Vision (day ~33) marked **incense** at (6,39), far from home | ~10 |
| Work out what I lack / how to get it | Partly. Codex "The bronze problem" explained 3 roads (mine one + buy other, colony across the sea, caravan). All three need a ship, a contact or a deposit I do not have | ~6 |
| Open every main screen | City, War (Forces/Recruit/Marches), Diplomacy (Letters/Runners), Economy, Kult (Kharis/Prayers/Temples), Notifications, Codex, Feedback, Legend, Search: all opened. Feedback sent ("Sent. Thank you.") | ~25 |
| Phone stretch | City, Economy, Kult, War, Diplomacy opened at 390x844 | ~8 |

## 2. Where I got stuck (desktop)

| Trying to | Screen showed (exact) | Expected | Did next | Severity | Shot |
|---|---|---|---|---|---|
| Click the Host on the first screen after entering via the /join URL | Reloading `/world/.../join` gave the world card "5 Wanaxes (rulers)" (was 4) | One seat per account | Went to the map URL instead | CONFUSED (count went 4 to 5 after I only registered once and re-entered) | 5 |
| Understand my name | Top bar: "Wanax Alkeus"; I registered as "Kyrros" | Name I typed | Carried on | CONFUSED | 4 |
| See whether the founding spot is good | Host panel: "FOOD: 2 grain + 4 fish a game day, your people eat 5", "COPPER: none seen", "TIN: none seen" | Know whether "none seen" means "none here" or "not looked yet" | Founded anyway | CONFUSED ("none seen" does not say "unexplored") | 9 |
| Confirm founding | When "Found the metropolis here" is pressed, the forecast panel is cut off at "COPPER: none seen" and the rest is pushed under the confirm text | Whole forecast still readable while confirming | Pressed the red FOUND THE METROPOLIS button | ROUGH | 12 |
| Place workers on a hex | Row labels cut off: "grain 0.5 per game day on t…", "stone 1 per game day on thi…", "a Far…", "a St…" | Full sentences (phone shows them in full) | Used the +1 / FILL buttons anyway | ROUGH | 16 |
| Read the hex panel after placing workers | "Your citizens here: stone 2, timber 1" and below it "Nobody here makes stone or timber." | One consistent statement | Ignored | CONFUSED | 17 |
| Build my first building | Every row: "needs 8 timber, city has 0" (Lumbermill, Barracks, Market...). Timber income "+0.7 per game day" | A cheap first build I can afford | Waited ~14 game days for timber 9 | LOST (first building impossible for ~14 game days; the Lawagetas said "Order a building. Timber is usually what runs short." but gave no way to get timber faster) | 25 |
| Raise timber | Only two hex places make timber (0.3 each); both full. Stone kept piling up (31, 47, 35...) with no use | A hint or button to move stone workers / where timber is | Left it | CONFUSED | 21 / 66 |
| Compare food numbers | City tab "Food +0.3 per game day", Economy tab "Grain -3.4 per game day" for the same moment | One headline number | Read Warehouse tab to reconcile (fish covers grain) | CONFUSED | 31 |
| Understand "In service / People" | "In service people serving in forces 1,010" and "People everyone in the city 1,005" | One population | Ignored | CONFUSED | 22 |
| Send the galley to explore | Dialog: "Explore reachable sea nearby, then sail home." 10 game days default; "Planned expedition: 10 game days... first to (31,51), then explores around it" | Warning that the destination has a storm / can I stop it? | Clicked March | ROUGH | 37 |
| Save the galley | Notifications: "Your Harbor Light, Galley of Hagia Triada was battered by a storm at (31,51) — hull 3/5." then "hull 1/5" then "foundered in a storm at (31,50)". War tab: "On its mission — returns to port automatically, no orders reach it at sea." | A way to recall after the first storm hit | Could only watch; ship lost, my only ship | LOST (no recall; only ship gone on day ~8) | 45 / 47 / 49 |
| Replace the ship | War > Recruit: "Galley 30 timber (or cedar) · 20 crew from the city · needs a shipyard · needs 30 timber (or cedar) (have 1.9000000000000004)"; Shipyard in City: "12 stone 24 timber" | Clear cost; sane number | Gave up on a second ship | LOST (54+ timber at +0.7/day is ~77 game days; also an unrounded number in the text) | 78 |
| Match clocks | Forces tab: "arrives ≈ today 23:59"; Marches tab for the same ship: "Arrives ≈ tomorrow 00:00" and spearman "today 23:59" vs "tomorrow 00:01" | Same time on both | Ignored | CONFUSED | 47 / 48 |
| Read the date | Notifications header: "DAY 2 OF THE VINE (9), YEAR 1", later "DAY 7"; top bar says "the Ships" then "the Vine"; list items say "yesterday 23:57" | One simple game-day count | Ignored | CONFUSED | 42 / 50 |
| Find copper/tin on the map | Legend (▤) lists Copper, Tin, Cedar, Silver, Incense icons. My map only ever showed the silver diamond at (28,55) | A map filter showing what I know about deposits | Used Codex + prayers instead | ROUGH (no overview of "what I know about copper/tin") | 51 |
| Reach another Wanax | Diplomacy > Letters: "No Wanax you can reach yet." Runners: "No runners on the road, and none of anyone else's that you know of." The "Write" button area shows "LETTERS Write WRITE" (three labels) | Hint on how to get in contact | Gave up on diplomacy | LOST (no instruction on how to meet anyone; the only route is the lost ship) | 73 / 74 |
| Name the bay | Notification: "Hagia Triada lies beside places no one has named: a bay, a hills, a mountain massif and a plain. You may name them — click each on the map." Hills and mountain hexes showed no name field; the bay (27,54) did: "Your unit was the first to reach this bay. No one has named it yet. Give it a name (once, 2–30 characters):" | Know which hex | Found it by trying 4 hexes; named it "Gull Bay" | ROUGH | 76 / 77 |
| Get a copper/tin hint | Kult > Prayers: "POTNIA'S VISION ... Marks an unseen source of copper, tin, silver or incense ... Offering: 10 grain + 3 silver" | The Codex said it "reveals a deposit". I assumed copper/tin | Built temple (~32 game days), prayed | LOST (result was incense at (6,39), no copper/tin; then "Temple of Potnia rests 24 game days — paused: 0 of 2 servants") | 88 / 89 |
| Offer the prayer | "Gift: 10 grain + 3 silver. The offering takes 10 of Hagia Triada's 1098 grain." | A prayer, not a "Gift" | Clicked BRING THE OFFERING | CONFUSED | 87 |
| After the vision | Map jumped to an unrelated patch of grey land and the drawer showed nothing about where it is relative to my city | A "you are here / distance" hint | Closed the drawer | LOST (I could not tell how far (6,39) is from (27,55)) | 89 |
| Kharis after the temple | Notification: "Kharis 29.7, Suspicious: 2% chance of divine punishment each game day... Staff and feed your temples." | Temple should help, not hurt | Read the Codex hint | CONFUSED (building the temple pushed kharis under 30; the temple has "0 of 2 servants") | 86 |
| Typing in the Feedback box | My first click missed the textarea; typing then opened the global search ("No results.") | Typing goes nowhere | Clicked the textarea | ROUGH | 79 |
| The Lawagetas prompt | After the temple finished: "There are idle hands in Hagia Triada. Put them to work, food first." 3/4 (went back from 4/4) | Stays at 4/4 | Ignored | ROUGH | 86 |

## 3. Words I did not understand

- "none seen" (copper/tin in the forecast): not looked at, or looked and absent?
- "catchment" and "5 goods" on the hex wheel: I guessed it means "what this hex yields".
- "the Ships" / "the Vine": top-bar label that changes; I guessed a month name. It is not explained near the date.
- "In service people serving in forces" vs "People everyone in the city".
- "Gift" in a prayer offering.
- "paused: 0 of 2 servants" on the temple (I guessed "needs 2 people working in it").
- "memory" in "Marks ... as memory; no live activity".
- "Queue: 0/3" in Buildings, which stayed "0/3" while the temple was building.

## 4. Phone (390 x 844)

| Trying to | Screen showed (exact) | Expected | Did next | Severity | Shot |
|---|---|---|---|---|---|
| Open the main screens | Bottom nav is two rows: "CITY WAR DIPLOMACY / ECONOMY KULT FEEDBACK" | Fits | Tapped each | OK | 58 |
| Read the City drawer | Drawer covers the whole screen; the header "CITY — HAGIA TRIADA ★" wraps the star to a second line; tabs "PRODUCTION WAREHOUSE BUILDINGS GARRISON" are barely fitting | Clean header | Scrolled | ROUGH | 59 |
| Place workers on a hex | Hex tapped; the full row reads "grain 0.5 per game day on this hex ... 1 place here, 1 worked · a Farm adds 4" with +1 / FILL / -1 in full | Readable (better than desktop) | Used it | OK | 63 |
| Economy, War, Kult | Tables fit, nothing clipped. "SETTLEMENTS" sits very tight under the tab line | Fits | Read | OK | 81 / 83 / 82 |
| Diplomacy | Same "No Wanax you can reach yet." message | Same as desktop | Read | OK | 84 |
| Know the map while a drawer is open | The drawer covers the whole screen, so I cannot see the map while I place workers | A way to peek at the map | Closed the drawer each time | ROUGH | 60 |

## 5. Good — keep this

- The founding forecast ("FOOD: 2 grain + 4 fish a game day, your people eat 5", timber, stone, silver) made the choice of founding spot feel informed. "The founding is forever" is clearly stated.
- The Lawagetas guide strip ("Find us a home, Wanax...", "Put them to work, food first", "Order a building. Timber is usually what runs short.") told me what to do next every time, and told me the temple ready time.
- The Codex is excellent. "The bronze problem" explains the whole world's shape (copper and tin never on the same landmass, three roads, oracle) in one page, and every article cross-links. Search worked.
- The ship/army order dialog shows the planned expedition and time ("Arrives in 5 game days · about 10 minutes (arrives today 23:59)") before I commit.
- Hex panel with +1 / FILL / -1 and the line "To move one, press -1 where they stand, then +1 here." is easy.
- Naming the bay ("Your unit was the first to reach this bay... Name it") is a lovely touch.
- Wall-clock readiness ("if started now, ready ≈ today 00:46") helped me plan the waits.
- Phone layout works at 390 wide for every screen I tried.
- Storm notices said who/where/hull, in plain words.

## 6. Game-day log

Game start 23:41 wall clock (about day 2 on the calendar header). 1 game day = 2 minutes.

| Game days (approx.) | What changed | What the game told me |
|---|---|---|
| 0 - 1 | Registered, entered, founded Hagia Triada, placed 10 citizens, sent galley and a spearman exploring | "Your metropolis is founded... Poseidon grants a Galley (War › Ships)"; "Hagia Triada lies beside places no one has named..." |
| 1 - 5 | Waited ~5.5 min. Galley hit storm at (31,51) | "battered by a storm at (31,51) — hull 3/5. You were the first to meet this storm — click it on the map to name it."; "hull 1/5" |
| 5 - 8 | Galley sank | "Your Harbor Light, Galley of Hagia Triada foundered in a storm at (31,50)" |
| 8 - 9 | Spearman got home | "Mission complete..."; "1st Spearmen ... saw 46 hexes around (24, 58): silver at (28, 55)" |
| 9 - 15 | Read Codex, Kult, Economy. Timber crawled 4 to 9 | "needs 8 timber, city has 7" on every building |
| ~16 | Ordered Temple of Potnia | "The Temple is ready today 00:45. Come back then." |
| 16 - 32 | Waited; named Gull Bay; phone checks; feedback sent | Nothing new on screen except the stale "Mission complete" note |
| ~32 | Temple built, kharis fell under 30 | "Temple of Potnia built for Hagia Triada"; "Kharis 29.7, Suspicious: 2% chance of divine punishment each game day." |
| ~33 | Prayed Potnia's Vision | "Potnia marks a source of incense at (6,39) and the unknown ground around it as memory — no living eyes are there." Temple then "rests 24 game days". |

Final state: one city (Hagia Triada, ~1,100 people), 2 spearmen, no ships, silver 120, stone ~50, timber ~1, kharis 29.7, no contacts, no copper, no tin.

What a newcomer needs next, as far as the screen told me: a Lumbermill (8 timber), then Harbour (16 timber) and Shipyard (24 timber) and a galley (30 timber), or another vision after 24 game days. The screen never said which was the cheapest way to meet a Wanax or find copper/tin.

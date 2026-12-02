Founding your first city — the **metropolis** — is the one decision in Megaron you cannot undo. The Host dissolves forever.

## Choosing founding ground {#founding-read-the-ground-first}

The [[horde|Host]] panel shows the [[terrain|terrain]] and a short count for the hex you stand on, so two sites read differently: **Food** (grain and fish made against what your people eat, per game day), **[[timber]]** and **[[stone]]** (the most a game day, with every place worked; a new city of 10 citizens makes far less at first), **Copper**, **Tin** and **Silver** (how many known hexes in the catchment hold the deposit; *none here* when every hex is known, otherwise *none seen* with how many hexes are unexplored), **Ground** (the commonest terrain among the known hexes), and **Ships** (*yes, coast*, or *no ships ever — inland*). An inland metropolis can never build a harbour or ships ([[buildings]]). What counts is the hex you settle **on**: it must itself touch sea, [[lake|lake]] or river. Standing next to a coastal hex is not enough — walk onto it first. They use the existing forecast for known ground; unknown means the forecast is unavailable. The [[catchment]] you would claim glows on the map. Open **Details** for the full founding forecast, deposits, production, gifts, each catchment hex, and the Host’s people and supplies. It updates as you walk. In Keryx, `keryx founding status` prints the same forecast for the hex the Host stands on, including whether the ground is coastal or inland and, when it is inland, how far away coastal ground lies; `keryx founding settle` without `--yes` prints it too and stops without founding.

Under **Details**, the forecast gives the [[grain|grain]] your fields would produce against what your people would eat, and one of three verdicts:

- **It feeds itself** — the fields cover the mouths with room to spare.
- **Marginal** — positive but thin. Draft one cohort and you are eating into the food stock.
- **It does not feed itself** — you are told how many game days your carried grain buys, and whether a [[farm]] would fix it. If it says a farm will not help, there is no farmable ground in reach at all.

### Founding deposits and food risk {#founding-read-the-ground-first-2}

The gap between *marginal* and *does not feed itself* has killed more young cities than any war. See [[food]].

In **Details**, below the grain line, look for **deposits**: [[cedar|cedar]], [[copper|copper]], [[silver|silver]], [[tin|tin]]. A site with metal under it is worth walking extra game days for. A site with none is not a mistake — you can buy metal ([[trade]]) — but you will be buying it from someone who walked those game days. Read [[bronze]] before you decide.

## Where founding is forbidden {#founding-where-you-cannot-found}

Not on sea, mountain, [[rivers|river]] or [[semi-desert|semi-desert]], and **not within two hexes of another settlement** — city centres stand at least **three** hexes apart. Closer than that, the game refuses and tells you how far to move. At three or more your [[catchment]] may share ground with a neighbour's; who works a shared hex is told in [[catchment]].

## Settling the Nomadic Host {#founding-settling}

The Host panel follows its current physical position, including on the march. **Waiting** explains why the current ground cannot be settled; **Can found here** means the site is valid. If the Host has moved while you were confirming, reopen the panel before trying again.

Press **⚒ Found the metropolis here** at the bottom of the Host panel. Read the warning beside the button, then press **Found the metropolis** to confirm. **Keep travelling** closes the warning without founding. In exchange:

### A new city’s starting stores {#founding-settling-2}

- The Host's people become your city's population.
- Everything carried — grain and silver — pours into the city. A new city starts with **no timber and no stone**: its [[catchment]] needs ground that produces these materials (or a neighbour to buy from) before the first building can rise.
- Forces standing on the hex become its garrison.
- **Demeter's gift**: found where no ship could reach the Thalassa (inland, or on a closed [[lake]]), with farmable ground in your catchment, and a Farm appears, free.
- **Poseidon's gift**: found on the coast and a [[galley|galley]] is waiting in the harbour — instead of the farm. A closed [[lake]], with no waterway out to the [[sea|Thalassa]], gives the farm instead: a ship there could never leave. The harbour right stays. The sea feeds a harbour city; a gift is one or the other, never both.
- Your first [[citizens]] are placed on the best food land automatically, until the city feeds itself — and always at least one, so even a [[colonies|colony]] of 100 has someone in the fields. The rest stand idle, waiting for you.
- Your **first** city is announced to every other Wanax: your name and the message you typed in the panel (or `--message`), never where the city stands ([[a-new-wanax]]).
- **Unnamed places** in the catchment — a river, a bay, a forest — are yours to name at once. One notice lists them. See [[naming-the-land]].

Next: [[city]].

### Founding food and timber forecasts {#founding-settling-3}

The forecast lists [[fish|fish]] and grain production separately from the population's full food consumption. A production deficit uses up carried grain before hunger begins. Fish counts as food. Hunger begins only when daily meals are not fully covered, after stored grain, fish, [[oil|oil]], [[wine|wine]] and emergency [[livestock|livestock]] have been used. A production deficit warns of future hunger once reserves run out; it does not by itself mean the population is starving.

If the known catchment has no cedar or timber to cover timber costs, the forecast warns before you found. Unknown ground may still hold wood; scout it or plan deliveries. A fully known catchment without wood needs imports for building.

Place citizens on [[hills|hills]], [[maquis|maquis]], [[olive-grove|olive groves]] or river valleys for timber, or on [[cedar-forest|cedar forest]] for cedar to cover timber costs, and on stone-bearing ground for stone; idle citizens produce nothing. Hills, maquis and river valleys each have one timber place before a [[lumbermill]] is built, yielding 0.3 timber per worker per game day ([[catchment]]). The forecast says when Demeter’s farm is already included; another farm is not an extra founding gift.

### Farms on grain-bearing hills {#founding-settling-4}

On grain-bearing hills, a Farm at level 1 makes about 0.9 grain per worker per game day, with room for five workers. Plain hills give 0.5 per worker. With another grain-bearing hill in reach, six food workers can feed a new city of 1,000 people; leave the rest for stone and timber. Check the forecast for your actual site.

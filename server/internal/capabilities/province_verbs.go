package capabilities

import (
	"fmt"
	"math"
	"sort"

	"formatet/megaron/server/internal/province"
	"formatet/megaron/server/internal/unit"
)

// canBuild: constructing SOME building is (almost) always possible — most
// building types (farm, barracks, temple, ...) carry no structural gate at
// all, only a resource cost, which capabilities does not check (see craft/
// recruit for the affordance pattern this DOES apply to). The building types
// that DO carry a live structural gate (harbour: coastal; mine: a deposit on
// its own hex, silver included since silver_mine's 2026-09-28 retirement;
// winery: hills/plains/scrub_maquis terrain (mig 103 —
// vin odlas i hela Medelhavet, hills behåller övertaget), P10 soak
// 2026-07-18 — its production_rules rows are all terrain-locked with no
// NULL-terrain fallback, so off those terrains it silently produces
// nothing) are already fully surfaced by the existing
// `keryx build --list` / `GET /buildings` catalogue (requires_coastal /
// requires_deposits / requires_terrain per type), same for the build queue's
// concurrent-slot cap (`keryx build --queue` / Get's build_queue_max) — the
// anchor this capabilities layer generalizes from. Duplicating that per-type
// gate here as a single AND-computed `available` would misrepresent reality
// (build IS usable even when harbour specifically is not), so build is
// listed trivially, per F3.
func canBuild(cc checkContext) Verb {
	return verb("build", CategoryProvince,
		"Queue construction of a building in this settlement (see `keryx build --list` for per-type costs and gates such as coastal/deposit).",
		nil)
}

func canCancelBuild(cc checkContext) Verb {
	return verb("cancel-build", CategoryProvince,
		"Cancel a queued building and refund its costs.", nil)
}

// canPlace replaced canAllocate (2026-12-01): the share-of-population
// `allocate` verb was torn out with the placement model (P4), but this
// catalogue kept offering it — the AI fleet tried `keryx allocate` in its first
// hour. Labour is one citizen on one hex or building slot.
func canPlace(cc checkContext) Verb {
	return verb("place", CategoryProvince,
		"Put a free citizen to work on a hex (`keryx place`) or a building slot (`keryx staff`); -1 frees one.", nil)
}

// CanRecruit exposes the aggregate recruit affordance to action listings.
// Recruit validates its requested type concretely to name missing goods.
func CanRecruit(cc checkContext) Verb { return canRecruit(cc) }

// PopulationRequirement exposes populationRequirement to api/handlers'
// Recruit, whose own "settlement has already collapsed" 422 is the same
// population>0 gate (Fas 3 anti-drift) — split out from canRecruit's other
// (aggregate, listing-only) requirement so the handler isn't forced to also
// evaluate the full-cohort affordability scan for an unrelated check.
func PopulationRequirement(cc checkContext) Requirement { return cc.populationRequirement() }

// populationRequirement is recruit's coarse "any population at all" gate.
func (cc checkContext) populationRequirement() Requirement {
	pop := cc.population()
	popOK := pop > 0
	return req("population > 0", popOK,
		fmt.Sprintf("population %d", pop),
		"grow population (idle labor, or wait for grain surplus) before recruiting")
}

// recruitCohortMen mirrors economy.MaxUnitSize — a land recruit call always
// drafts a whole 100-man cohort (kohort-rekrytering,
// megaron_plan_rekryteringsmodell.md), never a caller-chosen smaller batch.
// Duplicated as a local constant, not an import: capabilities and economy
// are PEER tiers in G1 (neither imports the other), so this package cannot
// reach economy.MaxUnitSize directly. Keep this in sync with that constant
// by hand if it ever changes.
const recruitCohortMen = 100

// canRecruit lists types whose building and goods gates permit one unit:
// a full 100-man land cohort or one vessel's canonical crew. The concrete
// Recruit endpoint validates the selected type/count independently.
func canRecruit(cc checkContext) Verb {
	reqs := []Requirement{cc.populationRequirement()}

	// Enumerate deterministically; naval costs are per crew member, not per cohort.
	types := make([]string, 0, len(province.UnitSpecs))
	for t := range province.UnitSpecs {
		types = append(types, t)
	}
	sort.Strings(types)
	var affordable []string
	for _, t := range types {
		spec := province.UnitSpecs[t]
		if spec.RequiresBarracks && !cc.hasBuilding("barracks") {
			continue
		}
		if spec.RequiresStable && !cc.hasBuilding("stable") {
			continue
		}
		if spec.RequiresHarbour && !cc.hasBuilding("harbour") {
			continue
		}
		if spec.RequiresShipyard && !cc.hasBuilding("shipyard") {
			continue
		}
		if spec.RequiresFoundry && !cc.hasBuilding("foundry") {
			continue
		}
		men := recruitCohortMen
		if crew := unit.CrewFor(unit.Type(t)); crew > 0 {
			men = crew
		}
		afford := true
		for good, perMan := range spec.Costs {
			need := perMan * float64(men)
			have := cc.goodAmount(good)
			if good == "timber" {
				// Cedar left after the cost's own cedar covers missing timber 1:1
				// (api/handlers coverTimberWithCedar — keep the two in step).
				have += math.Max(0, cc.goodAmount("cedar")-spec.Costs["cedar"]*float64(men))
			}
			if !province.GoodsAffordable(have, need) {
				afford = false
				break
			}
		}
		if afford {
			affordable = append(affordable, t)
		}
	}
	afforded := len(affordable) > 0
	detail := "none affordable for a land cohort or ship crew right now"
	if afforded {
		detail = "affordable now: " + joinComma(affordable)
	}
	reqs = append(reqs, req("at least one unit type affordable (building + goods) for a land cohort or ship crew",
		afforded, detail, "build the required building (barracks/stable/harbour/shipyard/foundry) and stock the per-man goods cost"))

	return verb("recruit", CategoryProvince,
		"Draft population into a military unit (land units draft a full 100-man cohort and train before they can deploy).", reqs)
}

// canAbandon checks whether the player has any non-capital active settlement
// to give up — abandon never targets the capital (settlement.go Abandon).
func canAbandon(cc checkContext) Verb {
	_, nonCapital := cc.ownSettlements()
	ok := nonCapital > 0
	return verb("abandon", CategoryProvince,
		"Voluntarily give up a colony (not your capital), freeing its hex and a settlement slot.",
		[]Requirement{
			req("a non-capital settlement to give up", ok,
				fmt.Sprintf("%d/1 abandonable colonies", nonCapital),
				"found or hold a colony beyond your capital before abandoning one"),
		})
}

func boolDetail(ok bool, yes, no string) string {
	if ok {
		return yes
	}
	return no
}

func joinComma(items []string) string {
	out := ""
	for i, s := range items {
		if i > 0 {
			out += ", "
		}
		out += s
	}
	return out
}

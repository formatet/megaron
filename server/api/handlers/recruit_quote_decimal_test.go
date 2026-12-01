package handlers

import (
	"strings"
	"testing"
)

// Prov 5 (2026-12-01): a newcomer read "30 timber (have 1.9000000000000004)".
// Player text carries at most one decimal, and "have" never rounds up past what is there.
func TestRecruitReasonsShowOneDecimal(t *testing.T) {
	buildings := map[string]bool{"barracks": true, "stable": true, "harbour": true, "shipyard": true, "foundry": true}
	for stock, want := range map[float64]string{1.9000000000000004: "(have 1.9)", 29.97: "(have 29.9)"} {
		got := strings.Join(recruitReasons("galley", 1000, buildings, map[string]float64{"timber": stock}, 0), "; ")
		if !strings.Contains(got, want) {
			t.Fatalf("stock %v: reasons %q, want %q", stock, got, want)
		}
	}
}

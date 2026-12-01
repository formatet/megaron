package main

import (
	"strings"
	"testing"
)

// Every command line `keryx actions` prints must name a real Keryx command.
// The catalogue offered a torn-out verb (allocate) for months; the AI fleet
// found it in its first hour (2026-12-01).
func TestActionCommandLinesNameRealCommands(t *testing.T) {
	root := newRootCommand()
	for verb := range actionVerbCommands {
		line := actionCommandLine(verb, "Lato")
		words := strings.Fields(strings.TrimPrefix(line, "keryx "))
		var path []string
		for _, w := range words {
			if strings.HasPrefix(w, "-") || strings.HasPrefix(w, "<") || strings.HasPrefix(w, "\"") {
				break
			}
			path = append(path, w)
		}
		cmd, _, err := root.Find(path)
		if err != nil || cmd == root {
			t.Errorf("%s: %q names no keryx command (%v)", verb, line, err)
		}
	}
	if got := actionCommandLine("place", "Lato"); got != "keryx place --city Lato <good> <hex#> +1" {
		t.Errorf("place line = %q", got)
	}
}

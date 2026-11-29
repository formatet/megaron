package messenger

import (
	"testing"

	"formatet/megaron/server/internal/tick"
)

// withTickSeconds overrides the package-level tick.TickSeconds for the
// duration of a test and restores it after — a plain var (read once from
// TICK_SECONDS/TICK_MINUTES at init), safe to swap in-process.
func withTickSeconds(t *testing.T, seconds int) {
	t.Helper()
	orig := tick.TickSeconds
	tick.TickSeconds = seconds
	t.Cleanup(func() { tick.TickSeconds = orig })
}

# Prov 4 small faults: march popup and phone ticker (2026-12-01)

Firefox against the real map in the AI world (`tools/aiworld.sh`, player pheidon), red on master `23952ef`, green on `8034fe1`.

**March popup.** Measured with `probe3.py` (top of "March →" in px, 1440×900):
- before: ticking "Found a new settlement" loads the colony forecast above the button → 842 → **1469** (out of view); the arrival forecast sat below the button, 857–971 in a popup ending at 892 (cut off).
- after: the button stays at **853** through open, unit tick and colony forecast; the arrival forecast sits above it inside the frame (738–845).
Fix: fixed-size dialog, `height: min(34rem, 100vh − 16px)`; only `.mctx-body` scrolls; forecast + button are fixed rows. Phone sheet checked: button pinned at the bottom (`efter-telefon-marsch.png`).

**Phone ticker.** At 390 px the dispatch strip got 50 px and the 151 px "✕ all (+N older)" was cut to "✕ all" (`fore-telefon-topp.png`). Now the strip is hidden ≤480 px; the bell carries the count (`efter-telefon-topp.png`).

BILD: Timothy judges after merge (the empty space in a short popup is the price of a still button).

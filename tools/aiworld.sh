#!/usr/bin/env bash
# AI-flottans egen värld (Timothy 2026-12-01: "egen AI-värld lokalt").
# Samma isolerade rigg som acceptansvärlden men eget projekt, egen port och
# egna volymer, så den kan köra i dagar utan att låsa acceptansriggen.
# Dimensionerad för sex spelare: 32x26 ≈ 200 landhex (live-världen 48x48 har 566
# och tennet ~31 hex hav från kopparn — brons nåddes aldrig i glesa världar).
#   tools/aiworld.sh up|reset|status|world|psql|logs|down|player NAMN [CONFIG]
set -euo pipefail
export ACC_PROJECT=megaron-ai ACC_PORT=8096 ACC_WORLD_NAME="AI fleet"
export ACC_MAP_WIDTH=${AI_MAP_WIDTH:-32} ACC_MAP_HEIGHT=${AI_MAP_HEIGHT:-26}
export ACC_TICK_SECONDS=${AI_TICK_SECONDS:-120}
exec "$(dirname "${BASH_SOURCE[0]}")/acceptance.sh" "$@"

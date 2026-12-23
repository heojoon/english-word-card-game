# Crystal Equipment Integration Plan

**Goal:** Connect the approved seven Crystal items to the shop and Story rewards; grant +50 HP stat for a complete loadout.

**Architecture:** Extend the existing guest catalog and remote shop_items data. Keep purchases/equipment RPCs and ownership checks. Derive the six-slot set effect from actual equipped item codes in combatStats. No permanent stat writes.

**Spec:** User confirmed Rare / 3 stars, shop purchase and stage reward availability, 20% above matching Infinity prices and stats, no class restrictions, full-set HP +50.

## Decisions

- Reuse existing catalog/slot system instead of introducing new inventory tables or slots.
- Sword OR staff occupies weapon; helmet, armor, boots, cape, ring fill the other five required slots.
- Existing integer stats use Math.round(Infinity * 1.2): sword 24, boots 22, helmet/cape/ring/armor 19, staff 29. Prices: 600, staff 960.
- A set grants HP stat 50 (one max HP unit); equipping must not automatically refill current HP.
- Optional reward-placement question received no answer during implementation; proceeded with the stated default of adding Crystal to existing Unique reward chests, preserving special-world caps.
- Work in current workspace to retain newly generated, untracked artwork; preserve unrelated story-novel.js and world-eleven-content.js edits.

## Tasks

- [x] Add regression tests for catalog parity, alternative weapon full sets, missing/mixed slots, HP conversion, and reward selection.
- [x] Add seven demo catalog entries, six-slot bonus calculation, item explanation and gear progress text.
- [x] Create remote migration for matching catalog and reward pool; preserve RPC locks, ownership and one-claim rules.
- [x] Run focused regressions and npm run build. Apply and verify only the intended remote migration. No Pages publish requested.

## Execution record

- New tests failed on absent catalog/set bonus/reward helper, then all 8 Crystal + Infinity checks passed.
- Corrected current record-name stage-number parsing in the reward RPC so the existing Unique chest tier is reachable, matching guest potion/rarity calculation. Verified five record-name examples against remote Postgres.
- Supabase CLI had no access token; used connected Supabase MCP to apply this migration only. Remote history version: 20261201140154. Verified all seven active offers and updated RPC.
- Independent code review found no new defects. Existing bonus-stage record-name parsing remains outside this change.
- Build completed; pre-existing story-novel.js and world-eleven-content.js contents preserved by SHA256 comparison.

## Verification focus

Use real combatStats and reward candidate selection in Node VM tests. Check ID uniqueness, all classes, legacy equipment fallback, removal/sale and max-HP clamping. Browser checks only on user request.

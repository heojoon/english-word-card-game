# World 12 mole fever implementation

Goal: Replace World 12 post-clear fever with a mobile 3×3 mole game using the actual remaining stage time. One catch earns one crystal; existing account first-clear/replay rules remain authoritative.

Confirmed speed distribution: elapsed bonus duration 0–30% slow, 30–60% medium, 60–90% fast, 90–100% fastest. Proposed spawn intervals: 1100/800/550/350 ms; visible lifetimes: 1500/1150/850/650 ms. No catch after expiry, repeated catches, or accumulated spawns after a background gap.

Architecture: dependency-free state module, CSS character art consistent with Crystal Quest, shared fever entry/result save path. Use the game clock for pause and expiry. Other worlds retain their existing bonuses.

- [x] Add deterministic clock, catch and boundary regression tests; observe failure.
- [x] Implement state module and responsive accessible board; connect exact internal chapter 15.
- [x] Use the already deployed 44-stage World 12 from origin/main, preserving its combat.
- [x] Verify focused tests and production build; inspect/stage only intended changes.
- [ ] Inspect complete deployment diff, deploy any backend dependency first, push main and verify Pages; report Android separately.

Ruling: the original checkout was stale. Fetched origin/main at 95125fc already contains the deployed 44-stage World 12. Work in an isolated worktree on that commit. Apply mole fever to all 44 clears, including both bosses, as requested; keep their combat and first-clear base/extra rewards. Add a seven-argument boss reward overload for atomic fever payout. CLI v3 failed on IPv6 and v2 lacks a CLI access token; use the authenticated Supabase MCP fallback after reviewing migration history and exact SQL. No user balances are changed during verification.

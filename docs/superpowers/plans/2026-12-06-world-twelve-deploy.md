# World 12 implementation and deployment

Spec: docs/superpowers/specs/2026-12-05-world-twelve-design.md and approved content/world-twelve-design.json.

User approved both elementary/middle configurations and boss contract, then requested deployment. Work in this independent worktree from origin/main; preserve unrelated equipment edits in original checkout.

- [ ] Generate per-level story/content bundle; register chapter15/display12 with shared Story records and exact24 map positions.
- [ ] Connect A/B/C ordinary combat and elementary collection/middle roulette only at8/20.
- [ ] Connect contact-driven two-level boss module, common skills/pets, pause, result, recovery, and RPC.
- [ ] Produce true SD idle/attack/hit strips for all five enemy identities.
- [ ] Apply targeted World12 production migration; verify schema readback without reward mutations.
- [ ] Build production bundles; inspect diff and asset metadata; independent source review. User prohibits tests/browser testing, so do not run them.
- [ ] Commit only World12, push main without force, wait for Pages and Android workflows.

Rollback: revert World12 frontend commit. Preserve additive migration and existing earned wallet records; never delete player data for rollback.

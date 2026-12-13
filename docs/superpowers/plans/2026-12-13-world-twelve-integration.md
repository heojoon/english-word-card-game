# World 12 integration plan

**Goal:** Ship the approved 24-stage White Dust Basin world with new ordinary
monster animation, battle background, Bran/Selka combat, shared progression,
and atomic account rewards.

**Architecture:** Register display World 12 as internal chapter 15. A new
content adapter reads the approved design and existing World 11 vocabulary.
A separate boss module supplies contact-driven matching/spelling combat.
Existing ordinary combat, active skills, potions, fever and roulette are reused.

**Tech stack:** Static JavaScript/CSS, RGBA sprite strips, Supabase SQL RPCs.

**Spec:** `docs/superpowers/specs/2026-12-05-world-twelve-design.md`,
`content/world-twelve-design.json`, `assets/monsters/world-12/boss-contract.json`.
User explicitly approved all 24 stages and deployment in this conversation.

## Constraints and rulings

- Preserve all unrelated pre-existing edits; original touched files copied into
  ignored `output/world12-baseline/` before implementation.
- Work in the current authorized repository; no worktree consent is needed for
  this in-place continuation of already generated assets.
- Shared `story-ch12-N` progress; never confuse internal chapter 12 (World 9).
- Elementary 20 questions A/B; middle 30 questions A/C; 180 seconds ordinary.
- Bonuses 8/20; bosses 12/24; boss HP and skills follow the approved JSON.
- Browser checks only on explicit user request; use focused regression checks
  for new behavior, image integrity checks, and required production build.
- Production database only; apply pending intended migration before frontend.
- Commit only task changes and verify Pages plus Android separately.

## Tasks

- [x] Connect world/map coordinates, vocabulary, level-specific questions and story.
- [x] Integrate three ordinary animated monsters and new battle background.
- [x] Produce Bran/Selka animation and implement their combat/skills.
- [x] Extend server progress, first-clear rewards and bonus validation.
- [x] Verify focused regressions, asset dimensions/transparency and build.
- [ ] Review complete deployment diff; migrate linked database; push main.
- [ ] Verify Pages workflow and report Android artifact status separately.

## Review focus

Shared progress after learning-level changes; bonus stages must have no enemy;
wrong spelling retries the same question; boss pending contacts survive time
freeze and are cancelled on exit; replay cannot pay first-clear extras twice.

## Progress

Ordinary monster strips and battle background generated and checked over light
and violet backgrounds. Backend and boss animation/module tasks delegated to
independent workers under dispatching-parallel-agents; root owns integration.

Final integration review found no P1 issues. Full regression suite passed
308/308; final production build passed. The map was corrected from23 to24
waypoints and keeps1:3 aspect. Browser checks were not requested.

Deployment uses an isolated checkout of latest remote main8c9d001 because the
original local branch had diverged. Unrelated equipment and World1/2 changes
remain at remote main versions; original working-tree edits are preserved.

Production migration20261213004709 applied and verified via authenticated
Supabase connector. CLI list and dry-run were attempted but have no CLI login.
No functions/secrets changed. Pages and Android verification follow push.

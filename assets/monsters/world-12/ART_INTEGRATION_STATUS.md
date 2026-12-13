# World 12 battle art replacement — 2026-12-13

New art: depot sentry, pulley automaton, resonance wisp; each has idle, attack,
and notice → recoil → complete knockdown, three frames per state. Runtime
strips use 384 × 320 RGBA cells, bottom-center anchor (0.5, 0.975).
Attack contact is frame 2; defeated enemies hold hit frame 3.
Source masters and frame extraction are separate; review masters contain
exactly 50 px transparent gaps. Light/violet review composites are provided.

Background: `assets/environments/world-12/white-dust-depot-battle.webp`.

The user explicitly approved full 24-stage integration and deployment.
Display World 12 is internal chapter 15; internal chapter 12 remains World 9.
The older local checkout lacked World12, while current production had a
44-stage implementation. This release restores the newly confirmed 24-stage
contract on top of latest remote main, preserving unrelated equipment changes.

Bonus stages are 8/20; Bran/Selka are 12/24. Both learning versions share
progress keys. Elementary bonus collects crystals; middle bonus uses roulette.
Bosses have three-frame idle/attack/hit strips in 448×384 cells. First-clear
rewards and historical receipts are protected by the server migration.

Runtime map has 24 verified waypoints and its original 1:3 aspect ratio.
Full Node regression suite: 308 passed. Production build passed. The linked
production database correction and read-only validation passed through the
authenticated Supabase connector; CLI list/dry-run were attempted but lacked
CLI login credentials. No Edge Functions or secrets changed.

Browser playback was not run because the user did not request browser checks.
Pages and Android workflow outcomes must be verified after the release push.

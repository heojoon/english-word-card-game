# World 12 backend deployment

Applied to the existing linked production project `uobagmggryhsqlpxhfob` on 2026-12-06 (Asia/Seoul) via Supabase MCP `apply_migration`.

Migrations: `20261205234324_world_twelve.sql` and `20261205234845_world_twelve_boss_slash.sql`. Created with CLI `migration new world_twelve`, then renamed to the remote MCP-assigned migration version so repository and remote history agree.

The source checkout linked project ref and MCP project metadata agree. Project was `ACTIVE_HEALTHY`. CLI `migration list --linked --project-ref ...` and `db push --linked --project-ref ... --dry-run` could not authenticate because no CLI access token was installed. Authenticated MCP migration-history inspection and targeted application were used instead; no other migration was applied. The production `20261201140154_add_crystal_rare_equipment` migration was already present before this deployment and was left untouched.

## Frontend calls

Stage strings are shared across learning levels: `스토리 12장 N · 흰재 분지의 여섯 받침`, N=1..24. Never add a learning-level suffix.

- Ordinary/failure results: existing `award_game_result(p_character_id,p_stage,p_correct,p_total,p_cleared,p_duration_ms,p_slash_bonus,p_fever_bonus)`. Elementary total=20; middle total=30. Fever is zero except elementary stages 8 and 20. Existing slash limits/class checks remain.
- Elementary bonus stages 8/20: the same eight-argument `award_game_result` with collected `p_fever_bonus`; existing spawn bound and account-first-clear suppression remain.
- Middle bonus stages 8/20: existing `claim_story_roulette_reward(p_request_id,p_character_id,p_stage,p_correct,p_total,p_duration_ms,p_time_limit_ms,p_slash_bonus)`, with correct=total=30, base time 180000 ms, optional existing warrior time extensions. Reuse the same request ID when retrying. Existing weighted selection, receipt validation and first-clear payout are retained.
- Boss victories (12/24): `claim_story_world_twelve_boss_reward(p_character_id uuid,p_stage text,p_correct integer,p_duration_ms integer,p_boss_hp integer,p_slash_bonus integer)`. The required sixth argument has no default; send actual accumulated slash bonus (0 on replay). The compatible five-argument API delegates with slash0. Positive slash requires the Warrior class and is bounded by correct*(correct+1), is recorded as warrior_consecutive_slash, and pays only on first account clear in the same wallet transaction. Require HP=0 and positive duration. Returns the standard five-column row: `game_score_id, coins_earned, balance, personal_best, stage_record`. `coins_earned` includes actual-answer reward, class combo reward, clear bonus10, plus first-account-clear extra. Bran extra100 elementary /150 middle; Selka150 /200. Replay pays0; chest/item claims remain subject to existing Story rules. A lost-response retry may create another zero-reward score, following existing boss conventions; it cannot duplicate the first-clear payout.

Ownership, learning level and preceding clear are read server-side. Stage1 requires World11 stage44; later stages require the preceding World12 account clear. Established Admin playtest bypass remains. Boss count is bounded by twice the level-specific HP, allowing shield fractional damage; server duration conservatively assumes DMG1, with existing warrior extension allowance. The runtime uses the approved current-DMG time formula. Zero actual answers remain valid for skill victories.

## Readback

The migration history contains `20261205234324 / world_twelve`. Both dedicated boss RPC overloads exist with no default arguments, grant authenticated execution only, and have an empty search path. The six-argument implementation is SECURITY DEFINER; the five-argument compatibility wrapper is SECURITY INVOKER and calls it with slash0. Schema readback confirmed the slash bound, ledger path and compatibility delegation. Both private helpers deny anon/authenticated execution. The score trigger and both shared score validators are installed. Existing three `award_game_result` overloads remain. The roulette function includes the middle-level World12 branch. The ranking parser includes display World12 stages1..24.

Security-advisor comparison: no added anonymous execute findings, no new RLS findings. One expected authenticated SECURITY DEFINER finding identifies the new ownership-checked atomic wallet RPC, consistent with existing boss reward APIs.

No test code, browser tests, live claim simulations or user reward mutations were run. Verification was limited to schema/history/privilege readback and advisor metadata. The first migration application exposed a CASE-parser ambiguity and rolled back fully (no helper/history remained); the corrected migration applied successfully.

Rollback requires a separate reviewed migration restoring the previous shared function definitions and removing the World12-only function/trigger/helper. Preserve real score and ledger history; do not delete account progress or rewards automatically.

# World 12 mole fever

All 44 World 12 stages (including Bran and Selka) and both learning levels now enter the same 3×3 mole bonus after a successful clear. The bonus lasts exactly the remaining game-clock budget; its intro does not consume that budget. Each live mole can be caught once for one crystal. Expired moles and repeated/stale input cannot pay. Pause freezes the bonus clock; resume redraws the board. Leaving the bonus settles the already-cleared stage with catches earned so far.

Speed is based on elapsed bonus time: first 30% slow (1100 ms spawn interval), next 30% medium (800 ms), next 30% fast (550 ms), final 10% fastest (350 ms). Visible lifetimes are 1500/1150/850/650 ms. A delayed tick creates at most one mole. Reduced motion suppresses the emergence animation.

Existing account-wide first-clear rewards remain: replay awards no additional crystals. Ordinary clears use the existing atomic reward overload with the World 12 guard expanded to both levels and every ordinary stage. Boss clears use a new seven-argument overload that delegates base/boss rewards to the existing six-argument implementation, then adds mole crystals to the same wallet/score/ledger transaction. Existing client overloads remain available.

Migration `20261207054413_world_twelve_mole_fever.sql` was applied to production project `uobagmggryhsqlpxhfob` through the connected Supabase MCP. CLI v3 could not connect over the available IPv4 network; the v2 linked migration-list and dry-run commands were also attempted but lacked a CLI access token. MCP migration-history and function-definition readback were used to review the single intended migration and verify application. Its timestamp matches remote history.

Readback: standard spawn envelope 273; warrior 330-second envelope 493; zero budget cap 0. New boss overload grants authenticated execution, rejects anonymous execution and explicitly checks ownership. The private cap helper cannot be executed by authenticated/anonymous clients. Existing score ownership/progression/first-clear checks are preserved. No user scores or balances were mutated for verification.

Validation: 27 focused tests passed (mole state/runtime, ordinary and boss clear routing, boss payout arguments, existing roulette and World 12 map contracts); `npm run build` passed. Browser playtesting was not requested and was not run.

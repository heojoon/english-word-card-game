# World 11 convoy guard

User request: design and deploy ordinary World 11 monsters.

Design choice: one fortress convoy infantry enemy across all 42 ordinary stages;
exclude stages 22 and 44. Silver/lavender armor, navy tunic, teal scarf, cyan
crystal round shield and short spear distinguish it from Garel and Orden.
Use the established five-enemy matching formation and shared contact scheduler.
No vocabulary, reward, progression or backend changes.

1. Generate and archive a transparent eight-pose source sheet using the fortress
   commander faction materials and shipped chibi scout proportions as references.
2. Extract idle (2), attack (3: ready, anticipation, thrust contact), hit (3:
   notice, recoil, complete down); normalize to 320-square cells, anchor .5/.975.
   Preserve source frames, runtime frames, manifests, exact 50px review gutters,
   light/violet composites and previews separately. Record generator prompt.
3. Add a strict ordinary-stage selector and convoy flag in crystal-game.js.
   Route formation, correct/wrong contacts, pause clocks through shared machinery.
   Add scoped sprite CSS and omit working frames from Android delivery.
4. Verify stage exclusions, wave counts, delayed damage, down hold, pause,
   reduced motion and stale callbacks with targeted Node tests. Run build.
5. Review full deployment diff against origin/main, commit only intended files,
   push main, and verify Pages plus Android workflows separately.

Browser checks are outside this request. Visual checks use frame composites;
visual user approval is not inferred from technical validation.

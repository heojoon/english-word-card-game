# Selka battle animation

- Canonical identity and standing illustration were read only.
- Left facing; three 448 x 384 RGBA cells; bottom-center anchor (0.5, 0.975).
- Idle ready / breathe / ready: 300 ms per frame, loop.
- Attack anticipation / contact / follow-through: 180 ms per frame; frame 2 contact. Compact crescent remains attached to casting hand; no detached projectile layer.
- Hit notice / strongest recoil / complete knockdown: 180 ms per frame; hold frame 3 until state transition.
- Initial generator contact frame was rejected for a duplicate staff. `source/attack-generated.png` replaces the complete attack row; exactly one staff appears in each runtime frame. All three replacement drawings use the same 0.495 source normalization to match the original row's body scale, followed by one shared runtime scale for all nine poses.
- Untouched generator originals and complete prompts remain in `source/`; extracted frames are in `source-frames/`.
- Generator originals used approximate spacing and were repacked into exact 50 px transparent-gapped `source/*-spaced-master.png` and `review/*-spaced.png`; runtime strips omit gaps.
- Removed only near-invisible alpha dust <=8/255; no RGB color key or white removal.
- Reviewed every frame over white and #5751D8, including mobile composite. Complete staff, coat, hair and boots fit; no neighboring seam fragments. Full prone down pose has no recovery.
- Asset integrity assertions pass for dimensions, alpha bounds, exact gap transparency and ground line y=374.
- Browser/in-engine playback was not run because user did not request browser checks. User visual approval is not inferred from technical review.

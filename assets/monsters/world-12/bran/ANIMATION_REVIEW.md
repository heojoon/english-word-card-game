# Bran battle animation

- Canonical identity and standing illustration were read only.
- Left facing; three 448 x 384 RGBA cells; bottom-center anchor (0.5, 0.975).
- Idle ready / breathe / ready: 300 ms per frame, loop.
- Attack anticipation / contact / follow-through: 180 ms per frame; frame 2 contact.
- Hit notice / strongest recoil / complete knockdown: 180 ms per frame; hold frame 3 until state transition.
- All nine extracted poses use one shared scale, with the same ground line at y=374. No per-pose scaling.
- Untouched generator original and complete prompt remain in `source/`; normalized extracted frames are in `source-frames/`.
- Generator original used approximate spacing and was repacked into exact 50 px transparent-gapped `source/*-spaced-master.png` and `review/*-spaced.png`; runtime strips omit gaps.
- Removed only near-invisible alpha dust <=8/255; no RGB color key or white removal.
- Reviewed every frame over white and #5751D8, including mobile composite. Full hammer, cape, boots and hair fit, no neighboring seam fragments. Complete down pose retains hammer and head scale.
- Asset integrity assertions pass for dimensions, alpha bounds, exact gap transparency and ground line.
- Browser/in-engine playback was not run because user did not request browser checks. User visual approval is not inferred from technical review.

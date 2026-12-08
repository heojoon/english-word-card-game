# Mole bonus sound effects

Generated with ElevenLabs using `scripts/generate-mole-audio.py`.
Full requests and original MP3 files are preserved in `assets/audio/source/mole/`.

- `MOLE_HIT`: Korean “아이코~!” voiced by Chris (Korean, bright male), Eleven v3. Plays once on a successful catch, alongside the hit face and crystal reward.
- `MOLE_APPEAR`: isolated springy “뿅!” cartoon pop with a crystal tail, Eleven Text to Sound v2. Plays only when a new mole spawns; redraws and expiry do not retrigger it.

Runtime files are mono 48 kHz PCM WAV. FFmpeg removes leading/trailing silence, applies a 70 Hz high-pass, normalizes toward -18 LUFS / -2 dBTP and adds a 5 ms attack fade. Existing master/SFX mute and volume controls apply. Source files remain outside the native build through the existing source-directory filter.

Validation: files decoded with FFprobe; hit 0.561 s, appearance 0.250 s. Listening review is pending. No looping.

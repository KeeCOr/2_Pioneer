# 2_Pioneer BGM identity — 2026-11-04

먼 항구의 바람 — 항해·오보에와 아코디언의 6/8 뱃노래

- Replaced the exact runtime assets listed in `audio/BGM_IDENTITY_20261104.json`. Existing save data, gameplay, SFX and original source paths are preserved.
- Original MIDI hooks, game-specific lead rhythm, arrangement, instrumental colors and harmony; GeneralUser GS License v2.0 is included.
- Repeated source render + circular tail, -21 LUFS target, complete Vorbis decode, stereo 44100 Hz, peak and seam checks passed at media creation. Actual per-file measurements are in the manifest.
- Source integration only: existing executable has not been rebuilt. Native hardware listening and blind game identification remain unverified.
- Codex implemented this scope because the user directly requested the music changes. Existing unrelated dirty changes were retained.


## Resource and feedback verification — 2026-11-20

Retained existing beginnerQuest and fleetTradeFlow guidance: actual fleet/cargo/route selection, no cargo reason and next action, voyage warnings and trade result cues. Fresh npm test82/82. Offline audio8 paths decoded. Existing source and final executable preserved. No new native/runtime/UI-size verification or subjective listening this pass.

Codex implemented under the user’s direct request. Local only; no push or Drive upload. Existing concurrent dirty edits preserved. Audio metrics are offline decode/peak/RMS/seam indicators, not listening approval.

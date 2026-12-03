# Sunset Ridge Grand Prix — make.fun "Make the best racing game"

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/yingzheng126/best-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/yingzheng126/best-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

- Bounty: https://make.fun/bounty/best-racing-game-20261202-2000
- Slug: `best-racing-game-20261202-2000`
- Kit: https://make.fun/c/best-racing-game-20261202-2000/kit
- Prize: $100, top 50 paid (1st $20, 2nd $11, 3rd $7, … 15th–50th $1)
- Deadline: 2026-12-04 04:00 CST (2026-12-03 20:00 UTC)
- Entry fee: none — free, no payment. Do not submit if a fee appears.
- Status: REBUILT from scratch in a fresh session (the first build's session
  started ~90 s before the competition opened, so it cannot pass the
  thinking_in_window check). NOT submitted. No GitHub repo created, no money spent.

## What was built

A complete original top-down 2D racing game, vanilla canvas JavaScript, no
libraries, no network requests, no assets — every sound is synthesised with
WebAudio. Sunset Ridge Circuit is a ridge loop (long start straight, fast
right-hander, climbing esses, a tight hairpin, a downhill run home) around a
lake, with kerbs, a checkered start line, teal boost pads and trees.

- 3 laps, 6 cars (you + 5 AI rivals, each with its own colour, number, name
  and skill), grid start with a 3-2-1 countdown.
- Arcade physics: acceleration, braking, steering that bites with speed,
  drift with skid marks, off-track grip loss, boost pads, soft wall slides,
  car-to-car contact.
- Race rules: lap counting off the start line, live positions, race/best lap
  times, results table with gaps, 25-second wait for stragglers.
- HUD: lap counter, speed in km/h, position P1–P6, race time, best lap, boost
  meter, minimap with live dots, off-track warning, message flashes
  (GO!, LAP 2, FINAL LAP, FINISH!).
- Screens: title (whole circuit), countdown, race, paused, results.
  Keyboard (arrows/WASD, Space, P, M, R) and mouse (click to start).
- `?shot=start|race|corner|finish&seed=N` stages deterministic screenshot
  scenes with the AI driving every car, so the screenshots are real renders
  of the game's own code.

Files (the entry):

| file | job |
|---|---|
| `main.ts` | entrypoint: copies game/ + screenshots/ to /output, writes dossier.json |
| `serve.ts` | dev static server (`node serve.ts`, http://localhost:8080) |
| `LICENSE` | MIT (kit starter's, unchanged) |
| `vendor/makefun-game.ts` | kit copy, unchanged |
| `game/index.html` | page + canvas |
| `game/src/config.js` | tuning, palette, track points, drivers |
| `game/src/random.js` | seeded RNG |
| `game/src/track.js` | centreline (Catmull-Rom), nearest sample, lap line |
| `game/src/physics.js` | car motion, drift, walls, boost, contact, lap crossing |
| `game/src/drivers.js` | AI: racing line, corner speeds, rubber band |
| `game/src/race.js` | countdown, clock, laps, positions, results |
| `game/src/audio.js` | synth engine, skid, beeps, chimes |
| `game/src/input.js` | keyboard + mouse |
| `game/src/render.js` | static track layer, skid layer, cars, HUD, minimap, panels |
| `game/src/shots.js` | staged screenshot scenes |
| `game/src/main.js` | boot + fixed-step loop |
| `screenshots/1-start.jpg` | title, whole circuit, cars on the grid (cover) |
| `screenshots/2-race.jpg` | lap 2, pack two-abreast through the esses, 72 km/h |
| `screenshots/3-corner.jpg` | lap 3, P5 at 74 km/h through the hairpin approach |
| `screenshots/4-finish.jpg` | results: YOU P3, 0:47.967, gaps +0.200…+2.517 |

Dossier: 12 source files, 51,344 bytes of game/; 4 screenshots at 1280×720,
56–73 KiB each; dossier.json 387 KiB — all inside the gate's caps (game
≤993 files / 48 MiB, index.html ≤1 MiB, screenshots ≤4 × 256 KiB, dossier
≤1.5 MiB). No `http:`/`https:` references anywhere in game/; every import
is a relative `./` module.

## Test results

All tests local, 2026-12-03 ~08:00 CST. Node v24.22.1 (grading is Node 22;
same stable APIs). No Docker here, so no `grade-local --driver docker` run —
the server grades every entry anyway.

1. **Headless dynamics sim** (Node, rules only, AI driving all 6 cars):
   track 2,552 units, 312 samples. All 6 cars finish 3 laps in ~47–50 s,
   best laps ~15.3–16.2 s, field within ~2.7 s, 0 off-track samples.
2. **Shot staging** (Node): all 4 `?shot=` scenes stage correctly — start →
   title, race → lap 2 P5, corner → lap 3 P5, finish → results with YOU P3.
3. **Browser renders** (sandboxed Chromium via puppeteer-core, 1280×720):
   all 4 `?shot=` scenes render with **0 console errors, 0 page errors,
   0 failed requests**; `window.__shotReady` reached each time.
   Screenshots were viewed: title, pack racing, corner, results table all
   read clearly at a glance. (The sandboxed browser has no network, so the
   test served game files to it via request interception; the game itself
   makes no network requests.)
4. **Interactive playtest** (real loop, keyboard): Space starts the
   countdown, GO at the lights, ArrowUp drives, P pauses; status line reads
   correctly at each step; 0 errors.
5. **Entrypoint determinism**: `MAKEFUN_OUTPUT_DIR=out node main.ts` run
   twice; the two outputs are byte-identical (`diff -r` clean).

Bugs found and fixed during testing: lap counting fired on the first
start-line crossing because the grid sits behind the line (laps now start
at −1); the AI queued nose-to-tail on one racing line (each driver now
holds their own line across the road); finished cars froze in a pile on
the line (they now keep rolling on autopilot); a wide line offset pushed
cars off the asphalt (offsets clamped, 0 off-track samples after the fix).

## For the parent (submission)

- Push this directory (NOT the old `makefun-racing-game/`) to the GitHub
  repo `best-racing-game` (already created, empty) as yingzheng126, set
  About Website to the bounty URL and topic `makefun`. Note: screenshots
  are JPEG binaries — the snapshot push tool rejects binary files, so push
  with a real git push (e.g. clone, copy files in, commit, push) or upload
  the screenshots through the GitHub web UI after pushing the text files.
- Bundle transcripts with the kit CLI + `--muse-usage`, bundling ONLY this
  session (its agent id is in the final report). Every game file was written
  in this session across many separate messages with tests between writes.
- Run the kit check (`makefun check --kit <kit> --repo <repo> --transcripts
  <bundle>`) before submitting; if it flags the window, report back.
- Submit before 2026-12-04 04:00 CST. No fee. User approves in Phantom;
  save the claim code.

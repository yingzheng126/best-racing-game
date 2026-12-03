// Boot and the one loop: input is read every frame, the race advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. Screens: title, countdown, race, paused, results.
//
// ?seed=N fixes the race. ?shot=start|race|corner|finish (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createTrack } from './track.js';
import { createRace, PHASE_COUNTDOWN, PHASE_RACE, PHASE_RESULTS } from './race.js';
import { driveAI } from './drivers.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_PAUSED, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const track = createTrack();
const race = createRace(track, random);
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, race, track, driveAI);
  let painted = 0;
  function paint() {
    renderer.draw(race, track, scene.screen, random);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastCountdownShown = 3;

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.ensure();
    race.startCountdown();
    screen = SCREEN_COUNTDOWN;
    lastCountdownShown = 3;
    announce('Sunset Ridge Grand Prix. Lights out in 3, 2, 1.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_RACE || screen === SCREEN_PAUSED || screen === SCREEN_RESULTS)) {
      startRace();
      return;
    }
    if (actions & ACTION_CONFIRM) {
      audio.ensure();
      if (screen === SCREEN_TITLE || screen === SCREEN_RESULTS) startRace();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_RACE;
        announce('Racing.');
      }
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_RACE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_RACE;
        announce('Racing.');
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE)) {
        const before = race.state.phase;
        race.step(STEP, input.controls());
        if (race.state.phase === PHASE_RACE && before === PHASE_COUNTDOWN) {
          screen = SCREEN_RACE;
          audio.countdown(true);
          announce('Go!');
        } else if (race.state.phase === PHASE_COUNTDOWN && race.state.countdownShown !== lastCountdownShown) {
          lastCountdownShown = race.state.countdownShown;
          audio.countdown(false);
        }
        if (race.state.phase === PHASE_RESULTS) {
          screen = SCREEN_RESULTS;
          audio.finish();
          const player = race.cars[0];
          if (player.bestLap > 0 && (best === 0 || player.bestLap < best)) {
            best = player.bestLap;
            saveBest(best);
          }
          announce(`Race over. You finished P${player.position}. Best lap ${renderer.fmtTime(player.bestLap)}.`);
        }
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const player = race.cars[0];
    audio.update(player.speed, player.drift, screen === SCREEN_RACE);
    renderer.draw(race, track, screen, random);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunset Ridge Grand Prix. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

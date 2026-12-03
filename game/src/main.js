// Boot and the one loop: input is read every frame, the race advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens:
// title, countdown, race, paused and results.
//
// ?seed=N fixes the trackside details. ?shot=start|race|corner|finish (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.

import { BEST_KEY, CAR, DRIVERS, LAPS, STEP } from './config.js';
import { createRandom } from './random.js';
import { buildTrack } from './track.js';
import { createRace, PHASE_COUNTDOWN, PHASE_DONE, PHASE_RACE, resetRace, stepRace } from './race.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_PAUSED, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = buildTrack();
const race = createRace(DRIVERS, track, seed);
const renderer = createRenderer(canvas, track, seed);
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
  const scene = stageShot(name, race);
  let painted = 0;
  function paint() {
    renderer.draw(race, scene.screen, readBest());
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
  let lastCountdown = 4;
  let announcedFinish = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes and the lap calls.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    resetRace(race);
    renderer.clearSkids();
    screen = SCREEN_COUNTDOWN;
    lastCountdown = 4;
    announcedFinish = false;
    accumulator = 0;
    announce('Ember Coast Grand Prix. Three laps, six cars. Lights out soon.');
  }

  function showResults() {
    screen = SCREEN_RESULTS;
    if (race.player.bestLap > 0 && (best === 0 || race.player.bestLap < best)) {
      best = race.player.bestLap;
      saveBest(best);
    }
    const place = race.standings.indexOf(race.player) + 1;
    announce(`Race over. You finished ${place} of ${race.cars.length}. Best lap ${best ? best.toFixed(3) : 'none'}.`);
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
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_RESULTS)) {
      audio.unlock();
      startRace();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_RACE;
      announce('Racing.');
    }
  }

  function step() {
    if (race.phase === PHASE_COUNTDOWN) {
      const number = Math.ceil(race.countdown);
      if (number !== lastCountdown && number >= 1 && number <= 3) {
        audio.countdown(false);
        lastCountdown = number;
      }
      stepRace(race, input.drive(), STEP);
      if (race.phase === PHASE_RACE) {
        audio.countdown(true);
        screen = SCREEN_RACE;
        announce('Go!');
      }
      return;
    }
    if (race.phase === PHASE_RACE) {
      const beforeLap = race.player.lap;
      stepRace(race, input.drive(), STEP);
      if (race.player.lap > beforeLap && race.player.lap < LAPS) audio.lap();
      if (race.player.lap >= LAPS && !announcedFinish) {
        audio.finish();
        announcedFinish = true;
      }
      for (const car of race.cars) {
        if (car.drifting) renderer.addSkids(car);
      }
      if (race.phase === PHASE_DONE) showResults();
      return;
    }
    if (race.phase === PHASE_DONE && screen !== SCREEN_RESULTS) showResults();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    audio.update(race.player.speed, CAR.topSpeed, race.player.drifting, race.player.offTrack, screen === SCREEN_RACE);
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE) {
      while (accumulator >= STEP && (screen === SCREEN_COUNTDOWN || screen === SCREEN_RACE)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(race, screen, best);
  }

  // Leaving the tab pauses a running race rather than letting the field drive off unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Coast Grand Prix. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();

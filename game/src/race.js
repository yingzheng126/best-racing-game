// The race itself: grid, countdown, clock, lap times, live positions, the
// finish and the results table. The physics and the AI live elsewhere; this
// file only decides what phase the race is in and who is where.
import { BOOSTS, CAR_COUNT, DRIVERS, GRID, LAPS, STEP, TRACK_HALF } from './config.js';
import { createCar, separateCars, stepCar } from './physics.js';
import { driveAI } from './drivers.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_RESULTS = 'results';

const COUNTDOWN_SECONDS = 3;
const STRAGGLER_WAIT = 25;

export function createRace(track, random) {
  const cars = [];
  for (let i = 0; i < CAR_COUNT; i += 1) {
    const d = DRIVERS[i];
    const slot = GRID[i];
    // Grid rows sit behind the start line (sample 0): row 0 is closest to it.
    const sample = track.count - 14 - slot.row * 7;
    const lateral = slot.col === 0 ? -TRACK_HALF * 0.45 : TRACK_HALF * 0.45;
    const car = createCar(track, sample, lateral, 0, d.skill);
    car.driver = d;
    car.index = i;
    car.progress = -(track.count - sample);
    cars.push(car);
  }

  const state = {
    phase: PHASE_TITLE,
    time: 0,
    countdown: COUNTDOWN_SECONDS,
    countdownShown: 3,
    message: '',
    messageTime: 0,
    results: null,
    waitLeft: 0,
    bestLap: 0,
    flash: '',
    flashTime: 0,
  };

  function positions() {
    // Order by laps, then progress along the track. Finished cars keep their
    // finish order: they sort by finish time first.
    const sorted = [...cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      if (a.lap !== b.lap) return b.lap - a.lap;
      return b.progress - a.progress;
    });
    sorted.forEach((car, i) => { car.position = i + 1; });
    return sorted;
  }

  function reset() {
    for (let i = 0; i < cars.length; i += 1) {
      const d = DRIVERS[i];
      const slot = GRID[i];
      const sample = track.count - 14 - slot.row * 7;
      const lateral = slot.col === 0 ? -TRACK_HALF * 0.45 : TRACK_HALF * 0.45;
      const fresh = createCar(track, sample, lateral, 0, d.skill);
      fresh.driver = d;
      fresh.index = i;
      fresh.progress = -(track.count - sample);
      cars[i] = fresh;
    }
    state.phase = PHASE_TITLE;
    state.time = 0;
    state.countdown = COUNTDOWN_SECONDS;
    state.countdownShown = 3;
    state.message = '';
    state.messageTime = 0;
    state.results = null;
    state.waitLeft = 0;
    state.bestLap = 0;
    state.flash = '';
    state.flashTime = 0;
  }

  function startCountdown() {
    reset();
    state.phase = PHASE_COUNTDOWN;
    state.countdown = COUNTDOWN_SECONDS;
    state.countdownShown = 3;
    state.flash = '3';
    state.flashTime = 0;
  }

  function flash(text) {
    state.flash = text;
    state.flashTime = 1.6;
  }

  function finishRace() {
    const sorted = positions();
    state.results = sorted.map((car) => ({
      name: car.driver.name,
      colour: car.driver.colour,
      number: car.driver.number,
      time: car.finished ? car.finishTime : 0,
      finished: car.finished,
      lap: car.lap,
      bestLap: car.bestLap,
    }));
    state.phase = PHASE_RESULTS;
  }

  function step(dt, playerControls) {
    if (state.flashTime > 0) state.flashTime -= dt;
    if (state.messageTime > 0) state.messageTime -= dt;

    if (state.phase === PHASE_COUNTDOWN) {
      state.countdown -= dt;
      const shown = Math.ceil(state.countdown);
      if (shown !== state.countdownShown && shown > 0) {
        state.countdownShown = shown;
        state.flash = String(shown);
        state.flashTime = 0.9;
      }
      if (state.countdown <= 0) {
        state.phase = PHASE_RACE;
        state.time = 0;
        flash('GO!');
        for (const car of cars) car.lapStart = 0;
      }
      return;
    }
    if (state.phase !== PHASE_RACE) return;

    state.time += dt;
    const player = cars[0];

    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      // Finished cars keep rolling on autopilot so they don't freeze in a
      // pile on the line; only their finish time is already recorded.
      const controls = car.finished
        ? driveAI(car, track, cars, state.time)
        : i === 0 ? playerControls : driveAI(car, track, cars, state.time);
      const lapBefore = car.lap;
      stepCar(car, track, controls, BOOSTS, dt);
      if (car.finished) continue;
      if (car.lap > lapBefore && lapBefore >= 0) {
        const lapTime = state.time - car.lapStart;
        car.lapStart = state.time;
        car.lastLap = lapTime;
        if (car.bestLap === 0 || lapTime < car.bestLap) car.bestLap = lapTime;
        if (i === 0) {
          if (car.lap === LAPS - 1) flash('FINAL LAP');
          else flash(`LAP ${car.lap + 1}`);
        }
      }
      if (car.lap >= LAPS && !car.finished) {
        car.finished = true;
        car.finishTime = state.time;
        if (i === 0) flash(car.position === 1 ? 'YOU WIN!' : `P${car.position} — FINISH!`);
      }
    }
    // Car-to-car contact, every pair.
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) separateCars(cars[i], cars[j]);
    }
    positions();
    if (player.bestLap > 0) state.bestLap = player.bestLap;

    // The race ends when the player finishes and the stragglers have had their
    // wait, or when everyone is home.
    const finishedCount = cars.filter((c) => c.finished).length;
    if (finishedCount === cars.length) {
      finishRace();
      return;
    }
    if (player.finished) {
      if (state.waitLeft === 0) state.waitLeft = STRAGGLER_WAIT;
      state.waitLeft -= dt;
      if (state.waitLeft <= 0) finishRace();
    }
  }

  return { state, cars, positions, reset, startCountdown, step, flash };
}

export { STEP };

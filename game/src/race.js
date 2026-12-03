// The race itself: the countdown, the clock, lap times, positions and the
// finishing order. It owns no drawing and no input — the loop feeds it the
// cars' steps and asks it what to show.

import { CAR_COUNT, LAPS, STEP } from './config.js';
import { createCar, separateCars, stepCar } from './physics.js';
import { driveAI } from './drivers.js';
import { progressOf } from './track.js';

export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_DONE = 'done';

/** A fresh race: every car on the grid, the lights about to go out. */
export function createRace(drivers, track, seed) {
  const cars = drivers.map((driver, index) => createCar(driver, index, track));
  return {
    cars,
    track,
    phase: PHASE_COUNTDOWN,
    countdown: 3.2,
    time: 0,
    message: '',
    messageTimer: 0,
    standings: [],
    player: cars[0],
    finishedCount: 0,
    seed,
  };
}

/** Current position of `car`, 1-based, by laps done then distance along the loop. */
export function positionOf(race, car) {
  let place = 1;
  for (const other of race.cars) {
    if (other === car) continue;
    if (other.progress > car.progress) place += 1;
  }
  return place;
}

/** The cars in race order, best first. */
export function raceOrder(race) {
  return [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

function flash(race, text, seconds) {
  race.message = text;
  race.messageTimer = seconds;
}

/** One fixed step. `playerInput` steers the player's car; the rivals drive themselves. */
export function stepRace(race, playerInput, dt) {
  if (race.messageTimer > 0) race.messageTimer -= dt;
  if (race.phase === PHASE_COUNTDOWN) {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.phase = PHASE_RACE;
      race.time = 0;
      for (const car of race.cars) car.lapStart = 0;
      flash(race, 'GO!', 1.0);
    }
    return;
  }
  if (race.phase !== PHASE_RACE) return;
  race.time += dt;

  for (const car of race.cars) {
    const input = car === race.player ? playerInput : driveAI(car, race.track, race.player, dt);
    const held = car.finished;
    if (held) {
      // A finished car cruises on, AI-driven, out of the way of the fight.
      stepCar(car, driveAI(car, race.track, race.player, dt), dt, race.track, race.time);
      continue;
    }
    stepCar(car, input, dt, race.track, race.time);
    if (car.lapCrossed) {
      const lapTime = race.time - car.lapStart;
      car.lapStart = race.time;
      car.lastLap = lapTime;
      if (car.bestLap === 0 || lapTime < car.bestLap) car.bestLap = lapTime;
      if (car === race.player) {
        if (car.lap === LAPS) flash(race, 'FINISH!', 2.5);
        else if (car.lap === LAPS - 1) flash(race, 'FINAL LAP', 2.0);
        else flash(race, `LAP ${car.lap + 1}`, 1.6);
      }
      if (car.lap >= LAPS && !car.finished) {
        car.finished = true;
        car.finishTime = race.time;
        race.finishedCount += 1;
      }
    }
    if (car.crossings === 1 && car.lapStart === 0) car.lapStart = race.time;
  }

  // Car-to-car contact, each pair once.
  for (let a = 0; a < CAR_COUNT; a += 1) {
    for (let b = a + 1; b < CAR_COUNT; b += 1) {
      separateCars(race.cars[a], race.cars[b]);
    }
  }

  if (race.player.finished && race.finishedCount >= CAR_COUNT) {
    race.phase = PHASE_DONE;
    race.standings = raceOrder(race);
  } else if (race.player.finished && race.time - race.player.finishTime > 25) {
    // The player is home; the stragglers get 25 seconds, then the flag falls.
    race.phase = PHASE_DONE;
    race.standings = raceOrder(race);
  }
}

/** Reset the race to the grid, keeping the same drivers. */
export function resetRace(race) {
  const fresh = createRace(race.cars.map((car) => car.driver), race.track, race.seed);
  race.cars = fresh.cars;
  race.player = fresh.player;
  race.phase = fresh.phase;
  race.countdown = fresh.countdown;
  race.time = 0;
  race.message = '';
  race.messageTimer = 0;
  race.standings = [];
  race.finishedCount = 0;
}

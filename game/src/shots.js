// The screenshot scenes behind ?shot=start|race|corner|finish. Each one plays
// the real rules forward from a fresh race for a fixed number of steps, with
// the AI driving every car (the player car included, on autopilot), so the
// frame is what a real race looks like and the same seed always gives the
// same frame.
import { STEP } from './config.js';
import { PHASE_RACE, PHASE_RESULTS } from './race.js';
import { SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';

const START_SECONDS = 2;
const RACE_SECONDS = 24;
const CORNER_SECONDS = 38;
const FINISH_LIMIT = 400;

// The player car runs on autopilot in these scenes: main.js passes driveAI
// in, and the player is simply cars[0], driven like any rival.
export function stageShot(name, race, track, driveAI) {
  race.reset();
  if (name === 'start' || !name) {
    // Title screen: cars on the grid, track behind them.
    for (let i = 0; i < START_SECONDS / STEP; i += 1) race.step(STEP, { throttle: 0, brake: 0, steer: 0 });
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'race') {
    race.startCountdown();
    // Run the countdown out, then race with the AI in every seat.
    for (let i = 0; i < 4 / STEP; i += 1) race.step(STEP, { throttle: 0, brake: 0, steer: 0 });
    for (let i = 0; i < RACE_SECONDS / STEP; i += 1) {
      const controls = driveAI(race.cars[0], track, race.cars, race.state.time);
      race.step(STEP, controls);
      if (race.state.phase === PHASE_RESULTS) break;
    }
    return { screen: SCREEN_RACE, best: race.state.bestLap };
  }
  if (name === 'corner') {
    race.startCountdown();
    for (let i = 0; i < 4 / STEP; i += 1) race.step(STEP, { throttle: 0, brake: 0, steer: 0 });
    for (let i = 0; i < CORNER_SECONDS / STEP; i += 1) {
      const controls = driveAI(race.cars[0], track, race.cars, race.state.time);
      race.step(STEP, controls);
      if (race.state.phase === PHASE_RESULTS) break;
    }
    return { screen: SCREEN_RACE, best: race.state.bestLap };
  }
  // finish: run until the race ends (or the limit), then show the results.
  race.startCountdown();
  for (let i = 0; i < 4 / STEP; i += 1) race.step(STEP, { throttle: 0, brake: 0, steer: 0 });
  for (let i = 0; i < FINISH_LIMIT / STEP; i += 1) {
    const controls = driveAI(race.cars[0], track, race.cars, race.state.time);
    race.step(STEP, controls);
    if (race.state.phase === PHASE_RESULTS) break;
  }
  return { screen: race.state.phase === PHASE_RESULTS ? SCREEN_RESULTS : SCREEN_RACE, best: race.state.bestLap };
}

export { SCREEN_COUNTDOWN };

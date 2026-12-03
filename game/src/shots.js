// The screenshot scenes behind ?shot=start|race|corner|finish. Each one
// plays the real rules forward from a fresh race for a fixed amount of
// simulated time, steered by the same AI that drives the rivals, so the
// frame is what a real race looks like and the same seed always gives the
// same frame. The finish scene runs until the player's car takes the flag.

import { STEP } from './config.js';
import { driveAI } from './drivers.js';
import { stepRace } from './race.js';
import { SCREEN_COUNTDOWN, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';

const SAMPLE = STEP;
const RACE_SECONDS = 14;
const CORNER_SECONDS = 30;
const FINISH_LIMIT_SECONDS = 420;

/** Drive the player's car with the AI for `seconds` of race time. */
function simulate(race, seconds) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let index = 0; index < steps; index += 1) {
    if (race.phase === 'done') break;
    const input = driveAI(race.player, race.track, race.player, SAMPLE);
    stepRace(race, input, SAMPLE);
  }
}

/**
 * Set `race` to the named scene (start, race, corner or finish; any other
 * name is start) and return the screen to draw over it.
 */
export function stageShot(name, race) {
  if (name === 'race' || name === 'corner') {
    // Skip the countdown, then race the field with the AI at the wheel.
    race.phase = 'race';
    race.countdown = 0;
    race.time = 0;
    for (const car of race.cars) car.lapStart = 0;
    simulate(race, name === 'corner' ? CORNER_SECONDS : RACE_SECONDS);
    return { screen: SCREEN_RACE };
  }
  if (name === 'finish') {
    race.phase = 'race';
    race.countdown = 0;
    race.time = 0;
    for (const car of race.cars) car.lapStart = 0;
    simulate(race, FINISH_LIMIT_SECONDS);
    if (race.phase !== 'done') {
      // The AI had a slow day: finish the order as it stands.
      race.phase = 'done';
      race.standings = [...race.cars].sort((a, b) => b.progress - a.progress);
    }
    return { screen: SCREEN_RESULTS };
  }
  return { screen: SCREEN_TITLE };
}

export { SCREEN_COUNTDOWN };

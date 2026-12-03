// One car's motion: arcade handling with a drift model. The car has a
// heading and a velocity; steering turns the heading, the tyres pull the
// velocity toward the heading (grip), and at speed the rear steps out, so
// the car slides and leaves skid marks. Off the asphalt grip falls and drag
// rises; the walls push a car back onto the track. Nothing here draws.

import { BOOSTS, CAR, TRACK } from './config.js';
import { nearestSample, trackOffset } from './track.js';

/** A fresh car on the grid: `slot` is its grid position, 0 at the front. */
export function createCar(driver, slot, track) {
  // Two columns, a car length apart, behind the start line.
  const backSamples = Math.floor(slot / 2) * 3 + 1;
  const behind = track.samples[(track.count - backSamples + track.count) % track.count];
  const side = slot % 2 === 0 ? -30 : 30;
  const x = behind.x + -behind.ty * side;
  const y = behind.y + behind.tx * side;
  const sample = nearestSample(track, x, y, 0);
  // Face down the road ahead, not along the bend the grid sits on, so the
  // cars launch straight down the straight instead of into the grass.
  const ahead = track.samples[(sample + 10) % track.count];
  const here = track.samples[sample];
  const angle = Math.atan2(ahead.y - here.y, ahead.x - here.x);
  const car = {
    driver,
    x,
    y,
    angle,
    vx: 0,
    vy: 0,
    speed: 0,
    steer: 0,
    throttle: 0,
    brake: 0,
    sample,
    lap: 0,
    crossings: 0,
    lapStart: 0,
    lastLap: 0,
    bestLap: 0,
    finished: false,
    finishTime: 0,
    boost: 0,
    boostTimer: 0,
    offTrack: false,
    drifting: false,
    spin: 0,
    progress: 0,
    lapCrossed: false,
    // A lane of its own across the track, so the field does not run in one file.
    lane: ((((slot * 37) % 5) - 2) * 13),
  };
  car.progress = track.samples[car.sample].dist;
  return car;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * One fixed step. `input` is { steer: -1..1, throttle: 0..1, brake: 0..1 }.
 * Returns flags: 1 while drifting, 2 while off the track, 4 while boosting.
 */
export function stepCar(car, input, dt, track, time) {
  let flags = 0;
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const rightX = -forwardY;
  const rightY = forwardX;

  // Longitudinal speed along the heading, and lateral slide across it.
  let forwardSpeed = car.vx * forwardX + car.vy * forwardY;
  let lateralSpeed = car.vx * rightX + car.vy * rightY;

  const offset = trackOffset(track, car.sample, car.x, car.y);
  car.offTrack = offset.zone !== 'road';
  if (car.offTrack) flags |= 2;

  // Steering bites harder at speed, and less when crawling or reversing —
  // but a crawling car can still turn, or it could never get going again.
  const steerAuthority = clamp(0.35 + Math.abs(forwardSpeed) / 160, 0, 1) * (forwardSpeed < -1 ? -1 : 1);
  car.angle += input.steer * CAR.steer * steerAuthority * dt;
  car.steer = input.steer;
  while (car.angle > Math.PI) car.angle -= Math.PI * 2;
  while (car.angle < -Math.PI) car.angle += Math.PI * 2;

  // Throttle, brakes, drag and the boost pads.
  const top = CAR.topSpeed + (car.boostTimer > 0 ? 130 : 0);
  if (input.throttle > 0) forwardSpeed += CAR.accel * input.throttle * dt * (1 - clamp(forwardSpeed / top, 0, 0.85));
  if (input.brake > 0) {
    if (forwardSpeed > 5) forwardSpeed -= CAR.brake * input.brake * dt;
    else forwardSpeed -= CAR.accel * 0.55 * input.brake * dt;
  }
  forwardSpeed -= forwardSpeed * (car.offTrack ? CAR.offTrackDrag : 0.12) * dt;
  forwardSpeed -= forwardSpeed * 0.02 * dt;
  if (forwardSpeed > top) forwardSpeed = Math.max(top, forwardSpeed - 320 * dt);
  if (forwardSpeed < -CAR.reverseTop) forwardSpeed = -CAR.reverseTop;
  if (car.boostTimer > 0) {
    car.boostTimer -= dt;
    flags |= 4;
  }

  // The tyres: grip pulls the slide back toward the heading. Less grip off
  // the track, and much less when the car is sliding hard — that is a drift.
  const grip = car.offTrack ? CAR.offTrackGrip : Math.abs(lateralSpeed) > 130 ? CAR.driftGrip : CAR.grip;
  lateralSpeed -= lateralSpeed * Math.min(1, grip * dt);
  car.drifting = Math.abs(lateralSpeed) > 95 && Math.abs(forwardSpeed) > 140;
  if (car.drifting) flags |= 1;

  const nx = Math.cos(car.angle);
  const ny = Math.sin(car.angle);
  car.vx = nx * forwardSpeed + -ny * lateralSpeed;
  car.vy = ny * forwardSpeed + nx * lateralSpeed;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);

  // Walls: past the runoff the car is pushed back onto the track. The push
  // takes the speed headed into the wall out of the car and leaves the rest,
  // so a car slides along the wall instead of stopping against it.
  const prevSample = car.sample;
  car.sample = nearestSample(track, car.x, car.y, car.sample);
  const after = trackOffset(track, car.sample, car.x, car.y);
  const limit = TRACK.halfWidth + TRACK.runoff;
  if (after.lateral > limit) {
    const push = after.lateral - limit;
    const sample = track.samples[car.sample];
    const sign = after.side >= 0 ? 1 : -1;
    car.x -= -sample.ty * sign * push;
    car.y -= sample.tx * sign * push;
    const intoWall = car.vx * -sample.ty * sign + car.vy * sample.tx * sign;
    if (intoWall > 0) {
      car.vx -= -sample.ty * sign * intoWall * (1 + CAR.wallBounce);
      car.vy -= sample.tx * sign * intoWall * (1 + CAR.wallBounce);
    }
    car.speed = Math.hypot(car.vx, car.vy);
  }

  // Boost pads: crossing one fires a short burst and a flash.
  for (let index = 0; index < BOOSTS.length; index += 1) {
    const pad = BOOSTS[index];
    const at = pad.at * track.length;
    const was = car.progress;
    const now = car.lap * track.length + track.samples[car.sample].dist;
    if (was < at && now >= at && car.boostTimer <= 0) {
      car.boostTimer = 1.1;
      car.boost = time;
    }
  }

  // Lap line: the sample index wraps from the end of the loop to the start.
  // Only the wrap itself counts — a car sitting near the line must not
  // keep crossing it. The first crossing starts lap 1; each later one
  // completes a lap.
  car.lapCrossed = false;
  if (!car.finished && prevSample > (track.count * 3) / 4 && car.sample < track.count / 4) {
    car.crossings += 1;
    car.lap = Math.max(0, car.crossings - 1);
    car.lapCrossed = car.crossings > 1;
  } else if (!car.finished && prevSample < track.count / 4 && car.sample > (track.count * 3) / 4) {
    // Crossed backwards over the line: undo the crossing.
    car.crossings = Math.max(0, car.crossings - 1);
    car.lap = Math.max(0, car.crossings - 1);
  }
  car.progress = car.lap * track.length + track.samples[car.sample].dist;
  return flags;
}

/**
 * Push two overlapping cars apart and take the closing speed out of them
 * along the line between them, so a touch costs a little momentum but never
 * drags both cars to a stop.
 */
export function separateCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = CAR.length * 0.82;
  if (dist === 0 || dist >= min) return;
  const push = (min - dist) / 2;
  const nx = dx / dist;
  const ny = dy / dist;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const closing = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (closing >= 0) return;
  const impulse = -closing * 0.65;
  a.vx -= nx * impulse;
  a.vy -= ny * impulse;
  b.vx += nx * impulse;
  b.vy += ny * impulse;
}

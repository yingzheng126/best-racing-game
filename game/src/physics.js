// One car's motion: arcade physics with steering that bites harder with speed,
// drift when the wheel is hard over, off-track grip loss, boost pads, wall
// slides and soft car-to-car contact. No allocations in step().
import { CAR, STEP, TRACK_HALF } from './config.js';

export function createCar(track, sampleIndex, lateralOffset, heading, skill) {
  const p = track.pointAt(sampleIndex);
  const t = track.tangentAt(sampleIndex);
  // Place the car beside the centreline: left is (-ty, tx).
  const x = p[0] - t[1] * lateralOffset;
  const y = p[1] + t[0] * lateralOffset;
  return {
    x, y,
    angle: Math.atan2(t[1], t[0]) + (heading || 0),
    speed: 0,
    sample: sampleIndex,
    lateral: lateralOffset,
    offTrack: false,
    boost: 0,
    drift: 0,
    skill,
    // Lap -1 until the car crosses the start line for the first time: the
    // grid sits behind the line, so that first crossing starts lap 0.
    lap: -1,
    lapStart: 0,
    lastLap: 0,
    bestLap: 0,
    finished: false,
    finishTime: 0,
    progress: 0, // laps * count + sample, for positions
    skid: 0,
  };
}

// Wrap a sample delta into [-count/2, count/2] so crossing the line reads as +1.
function wrapDelta(delta, count) {
  if (delta > count / 2) return delta - count;
  if (delta < -count / 2) return delta + count;
  return delta;
}

/**
 * Advance one car one fixed step.
 * controls: { throttle: 0..1, brake: 0..1, steer: -1..1 }
 * boosts: array of {at, span} sample fractions; returns true when a pad fired.
 */
export function stepCar(car, track, controls, boosts, dt) {
  const count = track.count;
  const grip = car.offTrack ? CAR.offTrackGrip : CAR.grip;
  const drag = car.offTrack ? CAR.offTrackDrag : CAR.drag;

  // Steering: full lock at low speed, less as speed rises; drift builds when
  // steering hard at speed, and drift bleeds speed but lets the nose rotate.
  const speedFactor = Math.min(1, Math.abs(car.speed) / 180);
  const steerRate = grip * (1 - 0.55 * speedFactor);
  car.angle += controls.steer * steerRate * dt * (car.speed >= 0 ? 1 : -1);
  const hardTurn = Math.abs(controls.steer) > 0.85 && Math.abs(car.speed) > 200;
  car.drift = hardTurn ? Math.min(1, car.drift + dt * 2.2) : Math.max(0, car.drift - dt * 3);
  car.skid = hardTurn ? 1 : 0;

  // Longitudinal: throttle, brake, reverse, drag, boost.
  if (car.boost > 0) car.boost = Math.max(0, car.boost - dt);
  const boostAccel = car.boost > 0 ? 260 : 0;
  if (controls.throttle > 0) car.speed += (CAR.accel * car.skill + boostAccel) * controls.throttle * dt;
  if (controls.brake > 0) {
    if (car.speed > 5) car.speed -= CAR.brake * controls.brake * dt;
    else car.speed -= CAR.reverse * controls.brake * dt;
  }
  car.speed -= car.speed * drag * 0.0016 * Math.abs(car.speed) * dt * 0.06;
  car.speed -= car.speed * 0.12 * dt;
  if (car.drift > 0) car.speed -= car.speed * car.drift * 0.25 * dt;
  const top = CAR.maxSpeed * car.skill + (car.boost > 0 ? 90 : 0);
  if (car.speed > top) car.speed = top;
  if (car.speed < -CAR.reverse) car.speed = -CAR.reverse;

  // Move along the heading, with a touch of drift sideways.
  const driftAngle = car.angle + controls.steer * car.drift * 0.35;
  car.x += Math.cos(driftAngle) * car.speed * dt;
  car.y += Math.sin(driftAngle) * car.speed * dt;

  // Where are we on the track now?
  const near = track.nearest(car.x, car.y, car.sample);
  const prevSample = car.sample;
  const moved = wrapDelta(near.index - prevSample, count);
  car.sample = near.index;
  car.lateral = track.lateral(car.x, car.y, near.index);
  car.offTrack = near.dist > TRACK_HALF;
  car.progress += moved;

  // Lap counting: crossing sample 0 forward. Detect the wrap directly: the
  // sample index jumps from near the end of the ring to near the start.
  if (prevSample > count * 0.75 && near.index < count * 0.25 && moved > 0) {
    car.lap += 1;
  }

  // Wall: if too far off the asphalt, slide back toward the centreline instead
  // of stopping dead. The wall is soft — it scrubs speed and pushes inward.
  const over = near.dist - TRACK_HALF;
  if (over > 26) {
    const p = track.pointAt(near.index);
    const nx = p[0] - car.x;
    const ny = p[1] - car.y;
    const len = Math.hypot(nx, ny) || 1;
    car.x += (nx / len) * (over - 26) * 0.6;
    car.y += (ny / len) * (over - 26) * 0.6;
    car.speed *= 1 - Math.min(0.5, dt * 2.2);
  }

  // Boost pads: a strip across the road at a sample fraction.
  let fired = false;
  for (let i = 0; i < boosts.length; i += 1) {
    const b = boosts[i];
    const centre = Math.floor(b.at * count);
    const d = Math.abs(wrapDelta(near.index - centre, count));
    if (d <= b.span && Math.abs(car.lateral) < TRACK_HALF && car.speed > 60 && car.boost === 0) {
      car.boost = 1.1;
      fired = true;
    }
  }
  return fired;
}

// Soft push between two cars that overlap: separate them and trade a little speed.
export function separateCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = 30;
  if (dist >= min || dist === 0) return;
  const push = (min - dist) / 2;
  const nx = dx / dist;
  const ny = dy / dist;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const swap = a.speed;
  a.speed = a.speed * 0.94 + b.speed * 0.06;
  b.speed = b.speed * 0.94 + swap * 0.06;
}

export { STEP };

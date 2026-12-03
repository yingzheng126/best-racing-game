// The AI drivers: each one steers toward a point a little way ahead on the
// centreline, brakes for the corner after it, and holds a racing line a touch
// off the centre so the cars do not all run in one file. Skill sets the top
// speed and how late they brake; a small rubber band keeps the field close.
// The same driver steers the player's car in the screenshot scenes.

import { CAR } from './config.js';

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** The steering and pedals for `car` this step, chasing the line ahead. */
export function driveAI(car, track, player, dt) {
  const n = track.count;
  const ahead = track.samples[(car.sample + Math.floor(n / 18)) % n];
  const far = track.samples[(car.sample + Math.floor(n / 10)) % n];
  // Aim close in a sharp corner so the car turns in on time; far ahead on
  // a straight so it holds a steady line.
  const sharp = Math.abs(ahead.curve) > 0.2;
  const look = sharp ? 8 : Math.floor(6 + Math.abs(car.speed) * 0.055);
  const target = track.samples[(car.sample + look) % n];
  // The racing line: inside on the approach, drifting out to the centre,
  // each car holding its own lane across the track.
  const line = clamp(clamp(-ahead.curve * 260, -34, 34) + (car.lane || 0), -44, 44);
  const tx = target.x + -target.ty * line - car.x;
  const ty = target.y + target.tx * line - car.y;
  const want = Math.atan2(ty, tx);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = clamp(diff * 2.4, -1, 1);

  // Target speed from the corners ahead: the centreline's turn over a short
  // stretch gives a radius, and the speed that radius allows. The nearer
  // corner sets the pace, the farther one starts the braking. Never below
  // a crawl, so the car always has a reason to move.
  function cornerSpeed(sample) {
    const radius = 137 / Math.max(Math.abs(sample.curve), 0.02);
    return Math.sqrt(radius * 500);
  }
  let targetSpeed = Math.min(CAR.topSpeed * car.driver.skill, cornerSpeed(ahead), cornerSpeed(far));
  targetSpeed = Math.max(targetSpeed, 150);
  // Rubber band: a car a long way behind the player gains a little pace.
  if (player && car !== player) {
    const gap = player.progress - car.progress;
    if (gap > 500) targetSpeed *= 1.06;
    else if (gap < -700) targetSpeed *= 0.96;
  }
  const forward = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
  const throttle = forward < targetSpeed ? 1 : 0;
  const brake = forward > targetSpeed + 25 ? 1 : 0;
  return { steer, throttle, brake };
}

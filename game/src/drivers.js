// The AI rivals: each one chases a point ahead on the racing line, brakes for
// corners by the curvature ahead, and eases off when a slower car is right in
// front. A touch of rubber-banding keeps the field close for a whole race.
import { CAR } from './config.js';

// Corner speed from curvature: the sharper the bend ahead, the slower the target.
function cornerSpeed(track, sample, lookAhead) {
  let worst = 0;
  for (let i = 0; i < lookAhead; i += 4) {
    const c = track.curvatureAt(sample + i);
    if (c > worst) worst = c;
  }
  // curvature is radians per sample step; a gentle bend allows full speed.
  const target = 400 - worst * 2600;
  return Math.max(120, Math.min(CAR.maxSpeed, target));
}

export function driveAI(car, track, cars, raceTime) {
  const count = track.count;
  // Look ahead along the line: further when fast, nearer when slow.
  const ahead = 10 + Math.floor(Math.abs(car.speed) / 14);
  const targetSample = (car.sample + ahead) % count;
  const tp = track.pointAt(targetSample);
  const tt = track.tangentAt(targetSample);

  // Aim at the racing line: cut toward the inside of the next corner. The
  // inside is the side the tangent is turning toward. Each driver also holds
  // their own line across the road, so the field spreads out instead of
  // queueing nose-to-tail on one line.
  const aheadFar = track.pointAt((car.sample + ahead + 26) % count);
  const turn = (tt[0] * (aheadFar[1] - tp[1]) - tt[1] * (aheadFar[0] - tp[0])) > 0 ? 1 : -1;
  const ownLine = (car.index % 3 - 1) * 10;
  const lineOffset = Math.max(-30, Math.min(30, -turn * 12 + ownLine));
  const aimX = tp[0] - tt[1] * lineOffset;
  const aimY = tp[1] + tt[0] * lineOffset;

  // Steering: angle to the aim point, relative to the car's heading.
  const dx = aimX - car.x;
  const dy = aimY - car.y;
  const wantAngle = Math.atan2(dy, dx);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  let steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Speed: brake for the corner ahead, and for a car directly ahead.
  let targetSpeed = cornerSpeed(track, car.sample, ahead + 30) * car.skill;
  // Rubber band: a car far behind the leader gets a little more pace, a car
  // far ahead a little less, so the pack stays together.
  const leader = cars[0];
  if (leader && leader !== car) {
    const gap = leader.progress - car.progress;
    if (gap > count * 0.6) targetSpeed *= 1.07;
    else if (gap < -count * 0.6) targetSpeed *= 0.95;
  }
  // Follow: if the car ahead is close and slower, lift off instead of ramming.
  for (let i = 0; i < cars.length; i += 1) {
    const other = cars[i];
    if (other === car) continue;
    const gap = other.progress - car.progress;
    if (gap > 0 && gap < 55) {
      const d = Math.hypot(other.x - car.x, other.y - car.y);
      if (d < 46 && other.speed < car.speed) targetSpeed = Math.min(targetSpeed, other.speed * 0.96);
    }
  }

  const throttle = car.speed < targetSpeed ? 1 : 0;
  const brake = car.speed > targetSpeed + 24 ? 1 : 0;
  // Wobble: a small skill-based steering error so rivals feel human.
  const wobble = (1 - car.skill) * 0.12 * Math.sin(raceTime * 1.7 + car.sample);
  return { throttle, brake, steer: Math.max(-1, Math.min(1, steer + wobble)) };
}

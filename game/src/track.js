// The track: a smooth closed loop through the control points, sampled into a
// centreline, with the lookups the cars, the race and the renderer need —
// nearest sample, tangent, curvature ahead, and whether a point is on the
// asphalt. Nothing here draws or knows about screens.

import { TRACK, TRACK_POINTS } from './config.js';

/** Catmull-Rom through one segment, t from 0 to 1. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function distance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/**
 * Build the sampled centreline: points every few world units, each with its
 * tangent, its distance along the loop, and the curvature a short way ahead.
 */
export function buildTrack() {
  const points = [];
  const count = TRACK_POINTS.length;
  for (let index = 0; index < count; index += 1) {
    const p0 = TRACK_POINTS[(index - 1 + count) % count];
    const p1 = TRACK_POINTS[index];
    const p2 = TRACK_POINTS[(index + 1) % count];
    const p3 = TRACK_POINTS[(index + 2) % count];
    for (let step = 0; step < TRACK.samplesPerSegment; step += 1) {
      points.push(catmullRom(p0, p1, p2, p3, step / TRACK.samplesPerSegment));
    }
  }
  const samples = [];
  let total = 0;
  for (let index = 0; index < points.length; index += 1) {
    const next = points[(index + 1) % points.length];
    const length = distance(points[index], next);
    samples.push({ x: points[index][0], y: points[index][1], dist: total, tx: 0, ty: 0, curve: 0 });
    total += length;
  }
  const n = samples.length;
  for (let index = 0; index < n; index += 1) {
    const prev = samples[(index - 1 + n) % n];
    const next = samples[(index + 1) % n];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    samples[index].tx = dx / len;
    samples[index].ty = dy / len;
  }
  // Curvature ahead: how sharply the tangent turns over the next stretch.
  for (let index = 0; index < n; index += 1) {
    const ahead = samples[(index + Math.floor(n / 40)) % n];
    const turn = Math.atan2(
      samples[index].tx * ahead.ty - samples[index].ty * ahead.tx,
      samples[index].tx * ahead.tx + samples[index].ty * ahead.ty,
    );
    samples[index].curve = turn;
  }
  return { samples, length: total, count: n };
}

/** Index of the sample nearest (x, y), searching outward from `hint`. */
export function nearestSample(track, x, y, hint) {
  const n = track.count;
  let best = hint % n;
  let bestDist = Infinity;
  // Walk both ways from the hint until the distance starts growing again;
  // the centreline never doubles back on itself within a short stretch.
  for (let dir = -1; dir <= 1; dir += 2) {
    let index = hint % n;
    let prev = Infinity;
    for (let step = 0; step < n; step += 1) {
      const sample = track.samples[index];
      const d = (sample.x - x) * (sample.x - x) + (sample.y - y) * (sample.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = index;
      }
      if (d > prev && step > 4) break;
      prev = d;
      index = (index + dir + n) % n;
    }
  }
  return best;
}

/** Distance along the loop of sample `index`, in world units. */
export function sampleDistance(track, index) {
  return track.samples[((index % track.count) + track.count) % track.count].dist;
}

/** How far along the loop a car at sample `index` has travelled, counting laps. */
export function progressOf(track, lap, index) {
  return lap * track.length + sampleDistance(track, index);
}

/**
 * Where a point sits against the track: its signed distance from the
 * centreline (negative is left of the driving direction), and whether it is
 * on the asphalt, on the runoff, or off the track entirely.
 */
export function trackOffset(track, index, x, y) {
  const sample = track.samples[((index % track.count) + track.count) % track.count];
  const dx = x - sample.x;
  const dy = y - sample.y;
  const along = dx * sample.tx + dy * sample.ty;
  const side = dx * -sample.ty + dy * sample.tx;
  const lateral = Math.abs(side);
  const zone = lateral <= TRACK.halfWidth ? 'road' : lateral <= TRACK.halfWidth + TRACK.runoff ? 'runoff' : 'off';
  return { side, along, lateral, zone };
}

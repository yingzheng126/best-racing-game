// The ridge circuit as a closed Catmull-Rom spline through TRACK_POINTS, sampled
// into a dense centreline. Everything else — cars, AI, laps, rendering — works
// in sample indices, so a lap is just a walk around the sample ring.
import { TRACK_HALF, TRACK_POINTS } from './config.js';

// Samples per segment between two control points. 13 points x 24 = 312 samples.
const PER_SEGMENT = 24;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (p2[0] - p0[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (p2[1] - p0[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < PER_SEGMENT; s += 1) {
      samples.push(catmullRom(p0, p1, p2, p3, s / PER_SEGMENT));
    }
  }
  // Tangent per sample, from neighbours; curvature from the turn of the tangent.
  const count = samples.length;
  const tangents = [];
  const curvature = [];
  for (let i = 0; i < count; i += 1) {
    const a = samples[(i - 1 + count) % count];
    const b = samples[(i + 1) % count];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    tangents.push([dx / len, dy / len]);
  }
  for (let i = 0; i < count; i += 1) {
    const t0 = tangents[(i - 1 + count) % count];
    const t1 = tangents[(i + 1) % count];
    const cross = t0[0] * t1[1] - t0[1] * t1[0];
    const dot = Math.max(-1, Math.min(1, t0[0] * t1[0] + t0[1] * t1[1]));
    curvature.push(Math.abs(Math.atan2(cross, dot)));
  }
  // Total centreline length, by walking the samples.
  let length = 0;
  for (let i = 0; i < count; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    length += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return { samples, tangents, curvature, count, length };
}

export function createTrack() {
  const { samples, tangents, curvature, count, length } = buildSamples();

  // The start line sits at sample 0, which is the first control point on the
  // bottom straight. Cars face along the tangent there.
  function pointAt(index) {
    return samples[((index % count) + count) % count];
  }
  function tangentAt(index) {
    return tangents[((index % count) + count) % count];
  }
  function curvatureAt(index) {
    return curvature[((index % count) + count) % count];
  }

  // Nearest sample to a point, searching outward from a hint index. The hint
  // keeps this cheap: a car only moves a few samples a frame.
  function nearest(x, y, hint) {
    let best = hint;
    let bestDist = Infinity;
    const span = 24;
    for (let d = -span; d <= span; d += 1) {
      const i = ((hint + d) % count + count) % count;
      const p = samples[i];
      const dist = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    }
    // If the hint was stale (a teleport or a fresh spawn), fall back to a full scan.
    if (bestDist > TRACK_HALF * TRACK_HALF * 4) {
      for (let i = 0; i < count; i += 1) {
        const p = samples[i];
        const dist = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
        if (dist < bestDist) {
          bestDist = dist;
          best = i;
        }
      }
    }
    return { index: best, dist: Math.sqrt(bestDist) };
  }

  // Signed distance from the centreline: positive is to the left of travel.
  function lateral(x, y, index) {
    const p = samples[index];
    const t = tangents[index];
    return (x - p[0]) * -t[1] + (y - p[1]) * t[0];
  }

  return { samples, tangents, curvature, count, length, pointAt, tangentAt, curvatureAt, nearest, lateral };
}

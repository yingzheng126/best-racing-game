// Drawing only: the race state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred. The track is
// painted once to an offscreen layer (grass, asphalt, kerbs, start line,
// boost pads, trees); skid marks live on a second layer that fades slowly;
// cars, HUD and panels are painted fresh every frame.
import { BOOSTS, FIELD, FONT, LAPS, PALETTE, TRACK_HALF } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

const MINIMAP = { x: 1030, y: 560, w: 220, h: 130 };

function fmtTime(t) {
  if (!t || t <= 0) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(3)}`;
}

function fmtSpeed(v) {
  // Field units per second to km/h, roughly: top speed reads ~215 km/h.
  return `${Math.round(Math.abs(v) * 0.54)}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const trackLayer = document.createElement('canvas');
  trackLayer.width = FIELD.width;
  trackLayer.height = FIELD.height;
  const skidLayer = document.createElement('canvas');
  skidLayer.width = FIELD.width;
  skidLayer.height = FIELD.height;
  let trackBuilt = false;
  let skidFade = 0;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${size}|${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? weight + ' ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.fillText(value, x, y);
  }

  function buildTrack(track, random) {
    const c = trackLayer.getContext('2d');
    // Grass, with a mown checker of slightly darker patches.
    c.fillStyle = PALETTE.grass;
    c.fillRect(0, 0, FIELD.width, FIELD.height);
    c.fillStyle = PALETTE.grassDark;
    for (let i = 0; i < 40; i += 1) {
      const x = (i * 173) % FIELD.width;
      const y = (i * 97) % FIELD.height;
      c.fillRect(x, y, 90, 60);
    }
    // A lake in the infield, top right.
    c.fillStyle = PALETTE.sea;
    c.beginPath();
    c.ellipse(930, 300, 120, 70, 0.4, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = PALETTE.sand;
    c.beginPath();
    c.ellipse(930, 300, 132, 80, 0.4, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = PALETTE.sea;
    c.beginPath();
    c.ellipse(930, 300, 118, 68, 0.4, 0, Math.PI * 2);
    c.fill();

    // Asphalt: a thick polyline through the centreline samples.
    const path = (width) => {
      c.beginPath();
      c.moveTo(track.samples[0][0], track.samples[0][1]);
      for (let i = 1; i < track.samples.length; i += 1) c.lineTo(track.samples[i][0], track.samples[i][1]);
      c.closePath();
      c.lineWidth = width;
      c.lineJoin = 'round';
      c.lineCap = 'round';
    };
    path(TRACK_HALF * 2 + 14);
    c.strokeStyle = PALETTE.asphaltDark;
    c.stroke();
    path(TRACK_HALF * 2);
    c.strokeStyle = PALETTE.asphalt;
    c.stroke();
    // Centre dashed line.
    c.setLineDash([26, 30]);
    path(3);
    c.strokeStyle = 'rgba(242,237,226,0.5)';
    c.stroke();
    c.setLineDash([]);

    // Kerbs: red/white blocks on the outside of the sharpest corners.
    for (let i = 0; i < track.count; i += 8) {
      if (track.curvatureAt(i) < 0.045) continue;
      const p = track.pointAt(i);
      const t = track.tangentAt(i);
      const side = track.curvatureAt(i + 4) > track.curvatureAt(i - 4) ? 1 : -1;
      c.fillStyle = (Math.floor(i / 8) % 2 === 0) ? PALETTE.kerbRed : PALETTE.kerbWhite;
      c.save();
      c.translate(p[0] + -t[1] * side * (TRACK_HALF + 5), p[1] + t[0] * side * (TRACK_HALF + 5));
      c.rotate(Math.atan2(t[1], t[0]));
      c.fillRect(-7, -5, 14, 10);
      c.restore();
    }

    // Start line: checkers across the road at sample 0.
    const s0 = track.pointAt(0);
    const t0 = track.tangentAt(0);
    c.save();
    c.translate(s0[0], s0[1]);
    c.rotate(Math.atan2(t0[1], t0[0]));
    for (let r = 0; r < 2; r += 1) {
      for (let col = -4; col < 4; col += 1) {
        c.fillStyle = (r + col) % 2 === 0 ? '#111' : '#fff';
        c.fillRect(col * 12, -TRACK_HALF + r * 12 + 36, 12, 12);
      }
    }
    c.restore();

    // Boost pads: teal chevrons across the road.
    for (const b of BOOSTS) {
      const centre = Math.floor(b.at * track.count);
      const p = track.pointAt(centre);
      const t = track.tangentAt(centre);
      c.save();
      c.translate(p[0], p[1]);
      c.rotate(Math.atan2(t[1], t[0]));
      c.fillStyle = PALETTE.boost;
      for (let k = -2; k <= 2; k += 1) {
        c.beginPath();
        c.moveTo(k * 16 - 8, -TRACK_HALF + 12);
        c.lineTo(k * 16 + 8, -TRACK_HALF + 12);
        c.lineTo(k * 16, -TRACK_HALF + 34);
        c.closePath();
        c.fill();
      }
      c.restore();
    }

    // Trees scattered outside the track, kept off the asphalt.
    for (let i = 0; i < 90; i += 1) {
      const x = random() * FIELD.width;
      const y = random() * FIELD.height;
      const near = track.nearest(x, y, 0);
      if (near.dist < TRACK_HALF + 26) continue;
      c.fillStyle = '#1d3320';
      c.beginPath();
      c.arc(x, y, 13, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#3f7a3a';
      c.beginPath();
      c.arc(x - 3, y - 3, 9, 0, Math.PI * 2);
      c.fill();
    }
    trackBuilt = true;
  }

  function drawCar(c, car, isPlayer) {
    // Skid marks while drifting.
    if (car.skid) {
      const sc = skidLayer.getContext('2d');
      sc.fillStyle = PALETTE.skid;
      const back = -14;
      const bx = car.x + Math.cos(car.angle) * back;
      const by = car.y + Math.sin(car.angle) * back;
      const px = -Math.sin(car.angle);
      const py = Math.cos(car.angle);
      sc.fillRect(bx + px * 6 - 2, by + py * 6 - 2, 4, 4);
      sc.fillRect(bx - px * 6 - 2, by - py * 6 - 2, 4, 4);
    }
    c.save();
    c.translate(car.x, car.y);
    c.rotate(car.angle);
    // Body: a rounded rectangle with a nose, a cockpit and a rear wing.
    c.fillStyle = car.driver.colour;
    c.beginPath();
    c.roundRect(-17, -9, 34, 18, 5);
    c.fill();
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.fillRect(2, -7, 10, 14);
    c.fillStyle = '#101018';
    c.beginPath();
    c.roundRect(-4, -6, 12, 12, 3);
    c.fill();
    c.fillStyle = car.driver.colour;
    c.fillRect(-19, -11, 5, 4);
    c.fillRect(-19, 7, 5, 4);
    // Wheels.
    c.fillStyle = '#0c0c10';
    c.fillRect(-12, -11, 7, 4);
    c.fillRect(-12, 7, 7, 4);
    c.fillRect(8, -11, 7, 4);
    c.fillRect(8, 7, 7, 4);
    // Number on the nose.
    c.fillStyle = '#fff';
    c.font = 'bold 11px ' + FONT;
    c.textAlign = 'center';
    c.fillText(String(car.driver.number), -11, 4);
    c.restore();
    if (isPlayer) {
      // A small marker above the player's car so it is easy to find.
      c.fillStyle = '#fff';
      c.beginPath();
      c.moveTo(car.x, car.y - 24);
      c.lineTo(car.x - 6, car.y - 32);
      c.lineTo(car.x + 6, car.y - 32);
      c.closePath();
      c.fill();
    }
    if (car.boost > 0) {
      c.fillStyle = 'rgba(55,224,200,0.5)';
      c.beginPath();
      c.arc(car.x - Math.cos(car.angle) * 20, car.y - Math.sin(car.angle) * 20, 10, 0, Math.PI * 2);
      c.fill();
    }
  }

  function drawHud(race, cars) {
    const player = cars[0];
    const lap = Math.min(LAPS, Math.max(1, player.lap + 1));
    context.textBaseline = 'top';
    // Top-left: lap and position, big.
    text(`LAP ${lap}/${LAPS}`, 24, 16, 30, PALETTE.text, 'left', '700');
    text(`P${player.position || 6}`, 24, 52, 44, player.position === 1 ? PALETTE.accent : PALETTE.text, 'left', '800');
    // Top-centre: race time and best lap.
    text(fmtTime(race.state.time), FIELD.width / 2, 16, 28, PALETTE.text, 'center', '700');
    text(`BEST ${fmtTime(race.state.bestLap)}`, FIELD.width / 2, 50, 18, PALETTE.muted, 'center');
    // Top-right: speed, big, with km/h.
    text(fmtSpeed(player.speed), FIELD.width - 24, 14, 52, PALETTE.text, 'right', '800');
    text('km/h', FIELD.width - 24, 70, 16, PALETTE.muted, 'right');
    // Off-track warning.
    if (player.offTrack) {
      text('OFF TRACK!', FIELD.width / 2, 96, 26, '#ff5a4d', 'center', '800');
    }
    // Boost meter, bottom-left.
    context.fillStyle = 'rgba(20,16,32,0.6)';
    context.fillRect(24, FIELD.height - 44, 180, 16);
    context.fillStyle = PALETTE.boost;
    context.fillRect(24, FIELD.height - 44, 180 * Math.min(1, player.boost > 0 ? 1 : 0.15), 16);
    text('BOOST', 24, FIELD.height - 66, 14, PALETTE.muted, 'left', '700');
    drawMinimap(cars);
  }

  function drawMinimap(cars) {
    const c = context;
    c.fillStyle = 'rgba(20,16,32,0.72)';
    c.fillRect(MINIMAP.x, MINIMAP.y, MINIMAP.w, MINIMAP.h);
    c.strokeStyle = PALETTE.panelEdge;
    c.strokeRect(MINIMAP.x, MINIMAP.y, MINIMAP.w, MINIMAP.h);
    // Fit the whole field into the minimap box.
    const sx = MINIMAP.w / FIELD.width;
    const sy = MINIMAP.h / FIELD.height;
    const s = Math.min(sx, sy);
    const ox = MINIMAP.x + (MINIMAP.w - FIELD.width * s) / 2;
    const oy = MINIMAP.y + (MINIMAP.h - FIELD.height * s) / 2;
    c.strokeStyle = PALETTE.text;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(ox + 640 * s, oy + 612 * s);
    // The minimap draws the track from the live samples via a stored track.
    if (drawMinimap.track) {
      const tr = drawMinimap.track;
      c.beginPath();
      c.moveTo(ox + tr.samples[0][0] * s, oy + tr.samples[0][1] * s);
      for (let i = 1; i < tr.samples.length; i += 1) c.lineTo(ox + tr.samples[i][0] * s, oy + tr.samples[i][1] * s);
      c.closePath();
      c.stroke();
    }
    for (const car of cars) {
      c.fillStyle = car.driver.colour;
      c.beginPath();
      c.arc(ox + car.x * s, oy + car.y * s, car.index === 0 ? 5 : 3.5, 0, Math.PI * 2);
      c.fill();
    }
  }

  function drawPanel(title, lines, prompt) {
    const width = 640;
    const height = 150 + lines.length * 36;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 72, 46, PALETTE.text, 'center', '800');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 128 + i * 36, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 30, 22, PALETTE.accent, 'center', '700');
  }

  function drawResults(race) {
    const results = race.state.results || [];
    const width = 680;
    const height = 190 + results.length * 38;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
    context.textBaseline = 'alphabetic';
    text('RESULTS', FIELD.width / 2, y + 64, 40, PALETTE.text, 'center', '800');
    text('Sunset Ridge Grand Prix — 3 laps', FIELD.width / 2, y + 98, 18, PALETTE.muted, 'center');
    for (let i = 0; i < results.length; i += 1) {
      const r = results[i];
      const ry = y + 146 + i * 38;
      context.fillStyle = r.colour;
      context.fillRect(x + 40, ry - 16, 18, 18);
      text(`${i + 1}.  ${r.name}`, x + 72, ry, 20, i === 0 ? PALETTE.accent : PALETTE.text, 'left', i === 0 ? '800' : '400');
      const right = r.finished ? fmtTime(r.time) : `LAP ${Math.max(1, r.lap + 1)}`;
      text(right, x + width - 40, ry, 20, PALETTE.text, 'right');
      if (i > 0 && results[0].finished && r.finished) {
        text(`+${(r.time - results[0].time).toFixed(3)}`, x + width - 150, ry, 16, PALETTE.muted, 'right');
      }
    }
    text('Press Space to race again', FIELD.width / 2, y + height - 26, 20, PALETTE.accent, 'center', '700');
  }

  function drawFlash(race) {
    if (!race.state.flash || race.state.flashTime <= 0) return;
    const alpha = Math.min(1, race.state.flashTime);
    context.save();
    context.globalAlpha = alpha;
    context.textBaseline = 'middle';
    text(race.state.flash, FIELD.width / 2, 300, 84, '#fff', 'center', '800');
    context.restore();
  }

  /** Paint one frame. `screen` is one of the SCREEN_* constants. */
  function draw(race, track, screen, random) {
    if (!trackBuilt) buildTrack(track, random);
    // Fade the skid layer very slowly so marks linger then vanish.
    skidFade += 1;
    if (skidFade % 240 === 0) {
      const sc = skidLayer.getContext('2d');
      sc.fillStyle = 'rgba(0,0,0,0.06)';
      sc.fillRect(0, 0, FIELD.width, FIELD.height);
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.drawImage(trackLayer, 0, 0);
    context.drawImage(skidLayer, 0, 0);
    drawMinimap.track = track;

    const cars = race.cars;
    if (screen === SCREEN_TITLE) {
      // Title: the whole circuit with the cars on the grid behind it.
      for (const car of cars) drawCar(context, car, false);
      drawPanel('SUNSET RIDGE', ['Grand Prix — 3 laps, 6 cars, one ridge road.', 'Arrows or WASD to drive. Space to start. P to pause. M to mute.', 'Brake early for the hairpin. Boost pads are teal.'], 'Press Space or click to start');
      return;
    }
    // Race, countdown, paused: cars in position order (leaders last, on top).
    const ordered = [...cars].sort((a, b) => (a.position || 6) - (b.position || 6));
    for (const car of ordered) drawCar(context, car, car.index === 0);
    drawHud(race, cars);
    drawFlash(race);
    if (screen === SCREEN_COUNTDOWN) {
      const shown = race.state.countdownShown;
      context.textBaseline = 'middle';
      text(String(shown), FIELD.width / 2, 300, 120, '#fff', 'center', '800');
      text('Get ready…', FIELD.width / 2, 380, 24, PALETTE.muted, 'center');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The ridge will wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_RESULTS) {
      drawResults(race);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, fmtTime };
}

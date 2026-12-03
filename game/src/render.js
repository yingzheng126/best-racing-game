// Drawing only: the race state in, pixels out. The track, trees, sea and
// stands are painted once onto a static layer; skid marks accumulate on
// their own layer; each frame draws the layers, the cars, then the HUD in
// screen space. The camera follows the player's car in a race and shows
// the whole circuit on the title screen.

import { BEST_KEY, BOOSTS, CAR, FIELD, FONT, LAPS, PALETTE, TRACK } from './config.js';
import { createRandom } from './random.js';
import { positionOf } from './race.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

const TREE_COUNT = 90;
const GRASS_PATCHES = 260;

function roundRect(context, x, y, width, height, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
}

function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.---';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(3).padStart(6, '0')}`;
}

function kmh(speed) {
  return Math.round(speed * 0.55);
}

export function createRenderer(canvas, track, seed) {
  const context = canvas.getContext('2d');
  const random = createRandom(seed);
  let width = 0;
  let height = 0;
  let dpr = 1;

  // ---- static layer: grass, sea, asphalt, curbs, lines, trees, stands ----
  const staticLayer = document.createElement('canvas');
  staticLayer.width = FIELD.width;
  staticLayer.height = FIELD.height;
  const layer = staticLayer.getContext('2d');
  const path = new (window.Path2D || Object)();
  const trace = track.samples.map((s) => [s.x, s.y]);

  function tracePath(ctx) {
    ctx.beginPath();
    ctx.moveTo(trace[0][0], trace[0][1]);
    for (let i = 1; i < trace.length; i += 1) ctx.lineTo(trace[i][0], trace[i][1]);
    ctx.closePath();
  }

  function paintStatic() {
    layer.fillStyle = PALETTE.grass;
    layer.fillRect(0, 0, FIELD.width, FIELD.height);
    // Mown patches for texture.
    for (let i = 0; i < GRASS_PATCHES; i += 1) {
      layer.fillStyle = random() < 0.5 ? PALETTE.grassDark : '#33763a';
      const x = random() * FIELD.width;
      const y = random() * FIELD.height;
      layer.beginPath();
      layer.ellipse(x, y, 40 + random() * 90, 26 + random() * 60, random() * Math.PI, 0, Math.PI * 2);
      layer.fill();
    }
    // The coast: sea along the top edge with a sand beach beneath it.
    layer.fillStyle = PALETTE.sea;
    layer.fillRect(0, 0, FIELD.width, 190);
    layer.fillStyle = PALETTE.sand;
    layer.fillRect(0, 190, FIELD.width, 52);
    layer.strokeStyle = 'rgba(255,255,255,0.35)';
    layer.lineWidth = 3;
    for (let y = 36; y < 180; y += 34) {
      layer.beginPath();
      for (let x = 0; x <= FIELD.width; x += 60) {
        layer.lineTo(x, y + Math.sin(x / 140 + y) * 7);
      }
      layer.stroke();
    }
    // Curbs: alternating red and white dashes ringing the asphalt.
    layer.lineJoin = 'round';
    layer.lineCap = 'round';
    layer.setLineDash([52, 52]);
    layer.lineDashOffset = 0;
    layer.strokeStyle = PALETTE.curbRed;
    layer.lineWidth = (TRACK.halfWidth + 9) * 2;
    tracePath(layer);
    layer.stroke();
    layer.lineDashOffset = 52;
    layer.strokeStyle = PALETTE.curbWhite;
    tracePath(layer);
    layer.stroke();
    layer.setLineDash([]);
    // Asphalt, with a darker inner band for depth.
    layer.strokeStyle = PALETTE.asphalt;
    layer.lineWidth = TRACK.halfWidth * 2;
    tracePath(layer);
    layer.stroke();
    layer.strokeStyle = PALETTE.asphaltDark;
    layer.lineWidth = TRACK.halfWidth * 2 - 18;
    tracePath(layer);
    layer.stroke();
    // Centre dashes.
    layer.setLineDash([34, 44]);
    layer.strokeStyle = PALETTE.centreDash;
    layer.lineWidth = 4;
    layer.globalAlpha = 0.75;
    tracePath(layer);
    layer.stroke();
    layer.globalAlpha = 1;
    layer.setLineDash([]);
    // Start/finish: a checkered band across the track at sample 0.
    const s0 = track.samples[0];
    const nx = -s0.ty;
    const ny = s0.tx;
    for (let row = -2; row < 2; row += 1) {
      for (let col = 0; col < 12; col += 1) {
        const across = -TRACK.halfWidth + col * (TRACK.halfWidth * 2 / 12);
        const along = row * 9;
        layer.fillStyle = (row + col) % 2 === 0 ? '#f5f5f0' : '#151515';
        layer.fillRect(s0.x + s0.tx * along + nx * across, s0.y + s0.ty * along + ny * across, 11, 9);
      }
    }
    // Boost pads: cyan chevrons across the track.
    for (const pad of BOOSTS) {
      const index = Math.floor(pad.at * track.count) % track.count;
      const sample = track.samples[index];
      layer.save();
      layer.translate(sample.x, sample.y);
      layer.rotate(Math.atan2(sample.ty, sample.tx));
      layer.fillStyle = PALETTE.boost;
      for (let chevron = -1; chevron <= 1; chevron += 1) {
        layer.beginPath();
        layer.moveTo(chevron * 26 - 12, -TRACK.halfWidth + 12);
        layer.lineTo(chevron * 26 + 12, 0);
        layer.lineTo(chevron * 26 - 12, TRACK.halfWidth - 12);
        layer.lineTo(chevron * 26 - 2, 0);
        layer.closePath();
        layer.globalAlpha = 0.85;
        layer.fill();
      }
      layer.restore();
      layer.globalAlpha = 1;
    }
    // Trees: kept off the asphalt and the beach, seeded so they never move.
    for (let i = 0; i < TREE_COUNT; i += 1) {
      const x = 40 + random() * (FIELD.width - 80);
      const y = 280 + random() * (FIELD.height - 320);
      let clear = true;
      for (let s = 0; s < track.count; s += 7) {
        const sample = track.samples[s];
        if (Math.hypot(sample.x - x, sample.y - y) < TRACK.halfWidth + 34) {
          clear = false;
          break;
        }
      }
      if (!clear) continue;
      const r = 13 + random() * 12;
      layer.fillStyle = '#1d4d24';
      layer.beginPath();
      layer.arc(x + 3, y + 4, r, 0, Math.PI * 2);
      layer.fill();
      layer.fillStyle = '#2f7a37';
      layer.beginPath();
      layer.arc(x, y, r, 0, Math.PI * 2);
      layer.fill();
      layer.fillStyle = '#3f9a4b';
      layer.beginPath();
      layer.arc(x - r * 0.25, y - r * 0.25, r * 0.55, 0, Math.PI * 2);
      layer.fill();
    }
    // Grandstand beside the start straight.
    layer.fillStyle = '#222a38';
    layer.fillRect(560, 1440, 420, 60);
    layer.fillStyle = '#3a4a63';
    for (let row = 0; row < 3; row += 1) layer.fillRect(570, 1448 + row * 18, 400, 12);
    layer.fillStyle = PALETTE.text;
    layer.font = 'bold 26px ' + FONT;
    layer.textAlign = 'center';
    layer.fillText('EMBER COAST', 770, 1530);
  }

  // ---- skid layer: rear-wheel trails, kept between frames ----
  const skidLayer = document.createElement('canvas');
  skidLayer.width = FIELD.width;
  skidLayer.height = FIELD.height;
  const skid = skidLayer.getContext('2d');

  function resize() {
    dpr = window.devicePixelRatio || 1;
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = size + (weight || '');
    if (!fonts.has(key)) fonts.set(key, `${weight || ''} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawCar(car, isPlayer) {
    const cos = Math.cos(car.angle);
    const sin = Math.sin(car.angle);
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.angle);
    // Shadow.
    context.fillStyle = 'rgba(0,0,0,0.35)';
    context.beginPath();
    context.ellipse(2, 4, CAR.length / 2 + 3, CAR.width / 2 + 4, 0, 0, Math.PI * 2);
    context.fill();
    // Wheels.
    context.fillStyle = '#0c0e11';
    const wheelY = [-CAR.width / 2 - 2, CAR.width / 2 - 2];
    for (const wy of wheelY) {
      context.fillRect(-CAR.length / 2 + 5, wy, 12, 6);
      context.fillRect(CAR.length / 2 - 17, wy, 12, 6);
    }
    // Body.
    roundRect(context, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 7);
    context.fillStyle = car.driver.color;
    context.fill();
    context.strokeStyle = car.driver.dark;
    context.lineWidth = 2;
    context.stroke();
    // Cockpit and nose stripe.
    roundRect(context, -6, -CAR.width / 2 + 4, 16, CAR.width - 8, 4);
    context.fillStyle = '#10151d';
    context.fill();
    context.fillStyle = car.driver.dark;
    context.fillRect(CAR.length / 2 - 8, -3, 8, 6);
    // Rear wing.
    context.fillStyle = car.driver.dark;
    context.fillRect(-CAR.length / 2 - 2, -CAR.width / 2 - 3, 5, CAR.width + 6);
    // Number.
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(-13, 0, 6.5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#111111';
    context.font = 'bold 9px ' + FONT;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(String(car.driver.number), -13, 0.5);
    context.restore();
    if (isPlayer) {
      context.strokeStyle = 'rgba(255,255,255,0.9)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(car.x, car.y, 34, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.moveTo(car.x, car.y - 46);
      context.lineTo(car.x - 7, car.y - 58);
      context.lineTo(car.x + 7, car.y - 58);
      context.closePath();
      context.fill();
    }
  }

  function drawMinimap(race) {
    const boxW = 230;
    const boxH = 150;
    const x0 = width - boxW - 18;
    const y0 = height - boxH - 18;
    const scale = Math.min(boxW / FIELD.width, boxH / FIELD.height);
    const ox = x0 + (boxW - FIELD.width * scale) / 2;
    const oy = y0 + (boxH - FIELD.height * scale) / 2;
    context.fillStyle = 'rgba(10,14,22,0.72)';
    roundRect(context, x0, y0, boxW, boxH, 10);
    context.fill();
    context.strokeStyle = 'rgba(255,255,255,0.25)';
    context.lineWidth = 1;
    context.stroke();
    context.strokeStyle = '#8b93a3';
    context.lineWidth = 5;
    context.lineJoin = 'round';
    context.beginPath();
    track.samples.forEach((sample, index) => {
      if (index === 0) context.moveTo(ox + sample.x * scale, oy + sample.y * scale);
      else context.lineTo(ox + sample.x * scale, oy + sample.y * scale);
    });
    context.closePath();
    context.stroke();
    for (const car of race.cars) {
      context.fillStyle = car.driver.color;
      context.beginPath();
      context.arc(ox + car.x * scale, oy + car.y * scale, car === race.player ? 5 : 3.5, 0, Math.PI * 2);
      context.fill();
      if (car === race.player) {
        context.strokeStyle = '#ffffff';
        context.lineWidth = 1.5;
        context.stroke();
      }
    }
  }

  function drawHud(race, best) {
    const player = race.player;
    const place = positionOf(race, player);
    const ui = Math.min(width / 1280, height / 720);
    // Lap and times, top left.
    text(`LAP ${Math.min(player.lap + 1, LAPS)}/${LAPS}`, 20, 44 * ui + 8, 34 * ui, PALETTE.text, 'left', 'bold');
    text(formatTime(race.time), 20, 76 * ui + 8, 20 * ui, PALETTE.muted, 'left');
    text(`BEST ${formatTime(player.bestLap || best)}`, 20, 102 * ui + 8, 20 * ui, PALETTE.muted, 'left');
    // Position, top centre.
    text(`P${place}`, width / 2, 52 * ui + 8, 44 * ui, place === 1 ? PALETTE.gold : PALETTE.text, 'center', 'bold');
    text(`OF ${race.cars.length}`, width / 2, 82 * ui + 8, 18 * ui, PALETTE.muted, 'center');
    // Speed, top right.
    text(String(kmh(player.speed)), width - 20, 58 * ui + 8, 52 * ui, PALETTE.text, 'right', 'bold');
    text('km/h', width - 20, 88 * ui + 8, 18 * ui, PALETTE.muted, 'right');
    // Boost meter.
    const boostLeft = player.boostTimer > 0 ? player.boostTimer / 1.1 : 0;
    context.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(context, width - 170, 100 * ui + 8, 150, 10, 5);
    context.fill();
    if (boostLeft > 0) {
      context.fillStyle = PALETTE.boost;
      roundRect(context, width - 170, 100 * ui + 8, 150 * boostLeft, 10, 5);
      context.fill();
    }
    text('BOOST', width - 20, 128 * ui + 8, 14 * ui, PALETTE.boost, 'right');
    // Message flash.
    if (race.messageTimer > 0) {
      const alpha = Math.min(1, race.messageTimer);
      context.globalAlpha = alpha;
      text(race.message, width / 2, height * 0.3, 54 * ui, PALETTE.gold, 'center', 'bold');
      context.globalAlpha = 1;
    }
    if (player.offTrack && race.phase === 'race') {
      text('OFF TRACK', width / 2, height * 0.38, 26 * ui, PALETTE.offTrack, 'center', 'bold');
    }
    drawMinimap(race);
    text('Arrows / WASD drive · P pause · M mute · R restart', 20, height - 20, 15, 'rgba(244,246,248,0.6)', 'left');
  }

  function drawPanel(title, lines, prompt) {
    const panelW = 620;
    const lineH = 34;
    const panelH = 150 + lines.length * lineH + 70;
    const x = (width - panelW) / 2;
    const y = (height - panelH) / 2;
    context.fillStyle = 'rgba(20,27,40,0.94)';
    roundRect(context, x, y, panelW, panelH, 14);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.stroke();
    text(title, width / 2, y + 74, 46, PALETTE.text, 'center', 'bold');
    lines.forEach((line, index) => {
      text(line, width / 2, y + 130 + index * lineH, 21, PALETTE.muted, 'center');
    });
    text(prompt, width / 2, y + panelH - 34, 22, PALETTE.gold, 'center');
  }

  function drawResults(race, best) {
    const order = race.standings.length ? race.standings : [...race.cars];
    const panelW = 640;
    const rowH = 36;
    const panelH = 190 + order.length * rowH + 60;
    const x = (width - panelW) / 2;
    const y = (height - panelH) / 2;
    context.fillStyle = 'rgba(20,27,40,0.94)';
    roundRect(context, x, y, panelW, panelH, 14);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.stroke();
    const winner = order[0];
    text(winner === race.player ? 'YOU WIN!' : `${winner.driver.name.toUpperCase()} WINS`, width / 2, y + 66, 40, PALETTE.gold, 'center', 'bold');
    text(`Ember Coast Circuit · ${LAPS} laps`, width / 2, y + 104, 19, PALETTE.muted, 'center');
    order.forEach((car, index) => {
      const rowY = y + 140 + index * rowH;
      const gap = index === 0 ? formatTime(car.finishTime) : car.finished ? `+${(car.finishTime - order[0].finishTime).toFixed(3)}` : 'DNF';
      context.fillStyle = car === race.player ? 'rgba(255,201,63,0.16)' : 'transparent';
      roundRect(context, x + 16, rowY - 24, panelW - 32, 32, 8);
      context.fill();
      context.fillStyle = car.driver.color;
      context.beginPath();
      context.arc(x + 44, rowY - 8, 9, 0, Math.PI * 2);
      context.fill();
      text(`${index + 1}`, x + 44, rowY - 1, 15, '#111111', 'center', 'bold');
      text(car.driver.name, x + 66, rowY - 1, 20, PALETTE.text, 'left');
      text(car.bestLap ? formatTime(car.bestLap) : '--:--.---', x + panelW - 250, rowY - 1, 18, PALETTE.muted, 'left');
      text(gap, x + panelW - 30, rowY - 1, 18, PALETTE.text, 'right');
    });
    text('Press Space or click to race again', width / 2, y + panelH - 26, 20, PALETTE.gold, 'center');
  }

  /** Paint one frame: world layers, cars, then the HUD or a panel. */
  function draw(race, screen, best) {
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, width, height);
    const player = race.player;
    let scale;
    let cx;
    let cy;
    if (screen === SCREEN_TITLE || screen === SCREEN_RESULTS) {
      scale = Math.min(width / (FIELD.width + 120), height / (FIELD.height + 120));
      cx = FIELD.width / 2;
      cy = FIELD.height / 2;
    } else {
      scale = Math.min(width / 1900, height / 1150);
      scale = Math.max(scale, 0.42);
      cx = player.x;
      cy = player.y;
      // Keep the view over the world where it fits, so the frame is grass
      // and track rather than the dark beyond the map's edge.
      const halfW = width / 2 / scale;
      const halfH = height / 2 / scale;
      cx = halfW * 2 >= FIELD.width ? FIELD.width / 2 : Math.min(Math.max(cx, halfW), FIELD.width - halfW);
      cy = halfH * 2 >= FIELD.height ? FIELD.height / 2 : Math.min(Math.max(cy, halfH), FIELD.height - halfH);
    }
    const viewX = width / 2 - cx * scale;
    const viewY = height / 2 - cy * scale;
    context.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * viewX, dpr * viewY);
    context.drawImage(staticLayer, 0, 0);
    context.drawImage(skidLayer, 0, 0);
    for (const car of race.cars) drawCar(car, car === player);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (screen === SCREEN_TITLE) {
      text('EMBER COAST', width / 2, 92, 64, PALETTE.text, 'center', 'bold');
      text('GRAND PRIX', width / 2, 152, 30, PALETTE.gold, 'center', 'bold');
      text('3 laps · 6 cars · one coastal circuit', width / 2, 190, 20, PALETTE.muted, 'center');
      const lines = [
        'Drive with ← ↑ ↓ → or W A S D. Brake early, drift the hairpin,',
        'ride the cyan boost pads, and mind the sand past the curbs.',
        best ? `Best lap here: ${formatTime(best)}` : 'No lap set on this circuit yet.',
      ];
      drawPanel(' ', lines, 'Press Space or click to start');
    } else if (screen === SCREEN_COUNTDOWN) {
      drawHud(race, best);
      const number = Math.ceil(race.countdown);
      if (number >= 1 && number <= 3) {
        text(String(number), width / 2, height / 2 + 40, 150, '#ff5347', 'center', 'bold');
      }
      text('Lights out in…', width / 2, height / 2 - 70, 26, PALETTE.text, 'center');
    } else if (screen === SCREEN_RACE || screen === SCREEN_PAUSED) {
      drawHud(race, best);
      if (screen === SCREEN_PAUSED) {
        drawPanel('Paused', ['The field waits for you.'], 'Press P to resume');
      }
    } else if (screen === SCREEN_RESULTS) {
      drawResults(race, best);
    }
  }

  /** Leave two rear-wheel skid marks while a car drifts. */
  function addSkids(car) {
    const cos = Math.cos(car.angle);
    const sin = Math.sin(car.angle);
    const rearX = car.x - cos * (CAR.length / 2 - 8);
    const rearY = car.y - sin * (CAR.length / 2 - 8);
    skid.strokeStyle = 'rgba(12,12,14,0.5)';
    skid.lineWidth = 5;
    skid.lineCap = 'round';
    for (const side of [-1, 1]) {
      const wx = rearX + -sin * side * (CAR.width / 2 - 2);
      const wy = rearY + cos * side * (CAR.width / 2 - 2);
      skid.beginPath();
      skid.moveTo(wx - car.vx * 0.016, wy - car.vy * 0.016);
      skid.lineTo(wx, wy);
      skid.stroke();
    }
  }

  function clearSkids() {
    skid.clearRect(0, 0, FIELD.width, FIELD.height);
  }

  paintStatic();
  resize();
  window.addEventListener('resize', resize);
  return { draw, addSkids, clearSkids };
}

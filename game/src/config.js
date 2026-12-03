// Every tuning number, colour and name in one place. The world is a fixed
// 2600x1700 logical area; the renderer scales it to the window, so no rule
// below depends on the screen size. Ember Coast Circuit is an original
// coastal circuit: a long start straight, a fast sweeper, an infield hairpin
// and a tight final corner back onto the straight.

export const FIELD = { width: 2600, height: 1700 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in a race, and cars on the grid (player + rivals). */
export const LAPS = 3;
export const CAR_COUNT = 6;

/** Control points of the track centreline, in order, closing back to the first. */
export const TRACK_POINTS = [
  [500, 1350],
  [1200, 1380],
  [1900, 1330],
  [2300, 1150],
  [2400, 800],
  [2250, 500],
  [1900, 350],
  [1400, 320],
  [1000, 380],
  [800, 650],
  [950, 950],
  [700, 1150],
  [400, 1100],
];

/** Half the drivable width of the asphalt, and how far past it a car may run. */
export const TRACK = { halfWidth: 62, runoff: 46, samplesPerSegment: 24 };

/** A car's body, in world units. Length runs along its heading. */
export const CAR = {
  length: 44,
  width: 22,
  topSpeed: 430,
  accel: 300,
  brake: 520,
  reverseTop: 120,
  steer: 2.6,
  grip: 8.5,
  driftGrip: 3.2,
  offTrackGrip: 4.5,
  offTrackDrag: 0.55,
  wallBounce: 0.35,
};

/** Boost pads: world positions on the centreline and the speed they add. */
export const BOOSTS = [
  { at: 0.16, width: 90, power: 190 },
  { at: 0.55, width: 90, power: 190 },
];

/** The six cars: the player first, then the rivals, each with its own colour, number and style. */
export const DRIVERS = [
  { name: 'You', car: 'Ember', color: '#ffc93f', dark: '#c78f0a', number: 1, skill: 1.0 },
  { name: 'Mara Voss', car: 'Comet', color: '#e5484d', dark: '#8f1d20', number: 7, skill: 0.97 },
  { name: 'Kenji Sato', car: 'Vortex', color: '#3f8cff', dark: '#17457f', number: 12, skill: 0.95 },
  { name: 'Lena Fischer', car: 'Juniper', color: '#37c978', dark: '#14663a', number: 23, skill: 0.93 },
  { name: 'Diego Ramos', car: 'Nova', color: '#b26bff', dark: '#5c2a99', number: 44, skill: 0.91 },
  { name: 'Aisha Bello', car: 'Blitz', color: '#ff7ab8', dark: '#a32e63', number: 88, skill: 0.89 },
];

export const PALETTE = {
  backdrop: '#0d1420',
  grass: '#2e6b34',
  grassDark: '#26592c',
  sand: '#c9a86a',
  sea: '#1d5f7a',
  asphalt: '#3a3f47',
  asphaltDark: '#33373f',
  curbRed: '#d84040',
  curbWhite: '#f2f2e8',
  line: '#f5f5e6',
  centreDash: '#e8c33c',
  tyre: '#15181d',
  text: '#f4f6f8',
  muted: '#9aa7b5',
  panel: '#141b28',
  panelEdge: '#2a3547',
  gold: '#f2c94c',
  boost: '#39d0ff',
  offTrack: '#ff9d45',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'ember-coast.best-lap';

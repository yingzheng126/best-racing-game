// Sunset Ridge Grand Prix — every tuning number, colour and driver in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

// Fixed simulation step: 60 updates a second whatever the display's rate.
export const STEP = 1 / 60;

// How many laps make a race, and how many cars share the grid.
export const LAPS = 3;
export const CAR_COUNT = 6;

// The ridge circuit, as control points for the centreline spline. The loop runs
// clockwise: a long start straight along the bottom, a fast right-hander, a
// climbing esses section, a tight hairpin at the top, then a downhill run home.
export const TRACK_POINTS = [
  [640, 612], [940, 612], [1110, 540], [1160, 380], [1080, 210],
  [880, 130], [660, 160], [470, 110], [270, 160], [150, 320],
  [180, 470], [350, 560], [500, 596],
];
export const TRACK_WIDTH = 96;
export const TRACK_HALF = TRACK_WIDTH / 2;

// A car is 34 long, 18 wide. Top speed is in field units per second.
export const CAR = { length: 34, width: 18, accel: 430, brake: 720, reverse: 160, maxSpeed: 400, grip: 3.4, drag: 0.55, offTrackGrip: 1.4, offTrackDrag: 1.9 };

// Boost pads: [centreline sample fraction, length in samples]. Hitting one at
// speed adds a burst for a short while.
export const BOOSTS = [
  { at: 0.06, span: 6 },
  { at: 0.52, span: 6 },
];

export const DRIVERS = [
  { name: 'YOU', colour: '#ffd23e', number: 7, skill: 1.0, aggression: 0.5 },
  { name: 'MARA VOSS', colour: '#e5484d', number: 12, skill: 0.97, aggression: 0.7 },
  { name: 'KIP TANAKA', colour: '#3e9bff', number: 23, skill: 0.95, aggression: 0.55 },
  { name: 'LENA ORTIZ', colour: '#2fd47a', number: 31, skill: 0.93, aggression: 0.6 },
  { name: 'RAVI CHEN', colour: '#ff8a3d', number: 44, skill: 0.9, aggression: 0.45 },
  { name: 'SOFIA MAREK', colour: '#b06bff', number: 58, skill: 0.88, aggression: 0.65 },
];

// Grid slots: two columns, rows behind the start line, player at the back.
export const GRID = [
  { row: 2, col: 0 }, { row: 2, col: 1 }, { row: 1, col: 0 },
  { row: 1, col: 1 }, { row: 0, col: 0 }, { row: 0, col: 1 },
];

export const PALETTE = {
  backdrop: '#171224',
  grass: '#2c4632',
  grassDark: '#243a2a',
  sand: '#c9a86a',
  asphalt: '#3a3a44',
  asphaltDark: '#32323c',
  kerbRed: '#d8443c',
  kerbWhite: '#f2ede2',
  line: '#f2ede2',
  sea: '#274b63',
  text: '#f5f0e6',
  muted: '#a89ec4',
  accent: '#ff9a3d',
  panel: '#221d33',
  panelEdge: '#4a3f6b',
  boost: '#37e0c8',
  skid: 'rgba(20,16,28,0.45)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const BEST_KEY = 'sunset-ridge.best';

// Sunset Cup — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The pitch rect inside the stadium surround (stands + ad boards). */
export const PITCH = { x: 70, y: 92, width: 1140, height: 536 };
/** Goal mouth, centred on the pitch's vertical middle. */
export const GOAL = { mouth: 150, depth: 26 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One match lasts two minutes of play. */
export const MATCH_SECONDS = 120;

export const TEAM = {
  home: {
    name: 'AZURE',
    full: 'Azure FC',
    short: 'AZU',
    shirt: '#2f7fe0',
    shirtDark: '#1c56a8',
    shorts: '#f2f5f8',
    sock: '#2f7fe0',
    names: ['A. Rivera', 'J. Park', 'T. Mensah', 'D. Costa', 'L. Novak'],
    numbers: [1, 4, 5, 9, 10],
  },
  away: {
    name: 'CRIMSON',
    full: 'Crimson Rovers',
    short: 'CRI',
    shirt: '#e5484d',
    shirtDark: '#a52a30',
    shorts: '#20242e',
    sock: '#e5484d',
    names: ['V. Sokolov', 'E. Lindqvist', 'O. Diallo', 'F. Marchetti', 'H. Berg'],
    numbers: [1, 2, 3, 7, 11],
  },
};

/** Formation anchors, as fractions of the pitch from the team's own goal line. */
export const FORMATION = [
  { role: 'gk', x: 0.045, y: 0.5 },
  { role: 'df', x: 0.24, y: 0.28 },
  { role: 'df', x: 0.24, y: 0.72 },
  { role: 'fw', x: 0.47, y: 0.3 },
  { role: 'fw', x: 0.47, y: 0.7 },
];

export const PLAYER = {
  radius: 13,
  speed: 300,
  sprint: 392,
  aiSpeed: 264,
  gkSpeed: 335,
  dribbleFactor: 1.0,
  tackleRange: 26,
  tackleCooldown: 1.2,
};

export const BALL = {
  radius: 8,
  friction: 0.9,
  maxSpeed: 980,
  collectSpeed: 520,
  passSpeed: 540,
  shotMin: 640,
  shotMax: 1150,
  wallBounce: 0.72,
};

export const SHOOT = {
  /** Seconds of holding Space to reach full power. */
  chargeTime: 0.85,
  /** How far from the goal a shot is worth trying, in pixels. */
  range: 360,
};

export const PASS = { speed: 540, receiveWindow: 1.3 };

/** How many particles can exist at once; the pool is allocated once, at boot. */
export const POOL_SIZE = 160;

export const PALETTE = {
  backdrop: '#0d1020',
  stand: '#171a2e',
  standDark: '#10132a',
  crowdA: '#e8b64c',
  crowdB: '#4fc3f7',
  crowdC: '#e5534b',
  crowdD: '#f2f5f8',
  crowdE: '#9b7ede',
  pitchA: '#2fa055',
  pitchB: '#2a9249',
  line: 'rgba(255,255,255,0.92)',
  lineSoft: 'rgba(255,255,255,0.55)',
  board: '#10132a',
  boardText: '#ffd166',
  boardText2: '#7dd3fc',
  ball: '#f8fafc',
  gold: '#ffd166',
  panel: 'rgba(13,16,32,0.92)',
  panelEdge: '#2a3040',
  text: '#eef1f5',
  muted: '#aab2c2',
  home: '#2f7fe0',
  away: '#e5484d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-cup.best';
export const MUTE_KEY = 'sunset-cup.muted';

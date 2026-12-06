// Bunker Strike — Web Edition (1P vs AI & 2P Split-Screen)
// Same spec, visual style (Neon Night Ops <-> 90s Classic Tactical) & audio as the Android edition.

const VEHICLES = {
  HELI: { speed: 7.4, maxHp: 85, fuelBurn: 2.6, fireCd: 0.24, projSpd: 18.0, dmg: 24, range: 10.5, airborne: true, flag: false, mines: false },
  TANK: { speed: 4.5, maxHp: 180, fuelBurn: 1.6, fireCd: 0.48, projSpd: 16.5, dmg: 48, range: 11.0, airborne: false, flag: false, mines: false },
  ASV:  { speed: 6.2, maxHp: 125, fuelBurn: 1.8, fireCd: 0.16, projSpd: 15.0, dmg: 18, range: 8.5, airborne: false, flag: false, mines: true },
  JEEP: { speed: 8.6, maxHp: 65, fuelBurn: 1.2, fireCd: 0.14, projSpd: 16.0, dmg: 11, range: 7.2, airborne: false, flag: true, mines: false }
};
const VEHICLE_ORDER = ['HELI', 'TANK', 'ASV', 'JEEP'];

const PALETTES = {
  neon: {
    retro: false,
    waterBg: '#040C1D', waterLine: '#0A2447', landFill: '#0B1628', landGrid: '#152A4A',
    bridgeFill: '#1D2D44', bridgeStripe: 'rgba(0,245,255,0.45)',
    p1Base: '#06283B', p1Accent: '#00F5FF', p2Base: '#2D0A22', p2Accent: '#FF2E97',
    p1Primary: '#00F5FF', p1Secondary: '#FFD600', p2Primary: '#FF2E97', p2Secondary: '#FF3B5C',
    turret: '#FF7A00', aa: '#A855F7', flag: '#FFD600', fuel: '#39FF14',
    wallFill: '#223452', wallStroke: '#4C6A99', p1Tracer: '#FFD600', p2Tracer: '#FF3B5C',
    minimapBg: 'rgba(4,9,20,0.84)', minimapBorder: '#00F5FF'
  },
  retro: {
    retro: true,
    waterBg: '#164A7A', waterLine: '#25649C', landFill: '#4A6B38', landGrid: '#3E5B2E',
    bridgeFill: '#7D7B74', bridgeStripe: '#D6C78A',
    p1Base: '#2F5B88', p1Accent: '#72C4FF', p2Base: '#7A2828', p2Accent: '#FF6B57',
    p1Primary: '#3E8EDE', p1Secondary: '#E8D88A', p2Primary: '#C93838', p2Secondary: '#FFAA33',
    turret: '#8C3B2B', aa: '#B5651D', flag: '#FFE135', fuel: '#52B755',
    wallFill: '#696D70', wallStroke: '#A0A6AB', p1Tracer: '#FFEE55', p2Tracer: '#FF5533',
    minimapBg: 'rgba(13,31,18,0.84)', minimapBorder: '#52E052'
  }
};

// ---------------- WEB AUDIO SYNTH ----------------
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.soundEnabled = true;
    this.musicEnabled = true;
  }
  ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }
  playMelody(notes, vol = 0.14) {
    if (!this.musicEnabled) return;
    this.ensureCtx();
    if (!this.ctx) return;
    let t = this.ctx.currentTime + 0.02;
    for (const [freq, ms] of notes) {
      const dur = ms / 1000;
      if (freq > 0) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(vol, t + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(gain).connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + dur + 0.01);
      }
      t += dur;
    }
  }
  playValkyries() {
    this.playMelody([
      [246.94, 110], [369.99, 220], [293.66, 110], [246.94, 220], [369.99, 280], [0, 55],
      [369.99, 110], [493.88, 220], [369.99, 110], [293.66, 220], [493.88, 280], [0, 55],
      [493.88, 110], [587.33, 240], [493.88, 120], [369.99, 180], [587.33, 360]
    ], 0.12);
  }
  playFlagStinger() {
    this.playMelody([
      [659.25, 65], [622.25, 65], [587.33, 65], [554.37, 65],
      [587.33, 65], [659.25, 65], [698.46, 65], [783.99, 65], [880, 90], [1046.5, 180]
    ], 0.13);
  }
  playVictory() {
    this.playMelody([
      [392, 100], [523.25, 100], [659.25, 100], [783.99, 220], [659.25, 100], [1046.5, 360]
    ], 0.14);
  }
  playShot(type) {
    if (!this.soundEnabled) return;
    this.ensureCtx();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    if (type === 'TANK') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(160, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.17);
      gain.gain.setValueAtTime(0.24, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t); osc.stop(t + 0.19);
    } else if (type === 'HELI') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(480, t);
      osc.frequency.exponentialRampToValueAtTime(140, t + 0.11);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t); osc.stop(t + 0.13);
    } else {
      osc.type = 'square';
      osc.frequency.setValueAtTime(320, t);
      osc.frequency.exponentialRampToValueAtTime(110, t + 0.05);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t); osc.stop(t + 0.065);
    }
  }
  playExplosion(large = false) {
    if (!this.soundEnabled) return;
    this.ensureCtx();
    if (!this.ctx) return;
    const dur = large ? 0.38 : 0.2;
    const bufSize = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < bufSize; i++) {
      const p = i / bufSize;
      const w = Math.random() * 2 - 1;
      lp += (0.25 - p * 0.18) * (w - lp);
      data[i] = lp * Math.exp(-p * (large ? 3.0 : 4.5));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const gain = this.ctx.createGain();
    gain.gain.value = large ? 0.35 : 0.22;
    src.connect(gain).connect(this.ctx.destination);
    src.start();
  }
  playBeep(f1 = 520, f2 = 760) {
    if (!this.soundEnabled) return;
    this.ensureCtx();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f1, t);
    osc.frequency.setValueAtTime(f2, t + 0.05);
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t); osc.stop(t + 0.14);
  }
}

// ---------------- STORAGE & SETTINGS ----------------
const SETTINGS_KEY = 'neon_returnfire_web_settings';
const SCORES_KEY = 'neon_returnfire_web_scores';

const settings = Object.assign({
  retro: false,
  sound: true,
  music: true,
  callsign: 'CMD-95',
  best: 0
}, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'));

function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function getScores() {
  const local = JSON.parse(localStorage.getItem(SCORES_KEY) || '[]');
  const seeds = [
    { callsign: 'VALKYRIE-1', score: 12450, island: 5 },
    { callsign: 'APACHE-95', score: 9320, island: 4 },
    { callsign: 'IRON-TANK', score: 6840, island: 3 },
    { callsign: 'FLAGRUNNER', score: 4510, island: 2 },
    { callsign: 'BUNKER-X', score: 2790, island: 2 },
    { callsign: 'RECON-01', score: 1350, island: 1 }
  ];
  const all = [...local, ...(local.length < 6 ? seeds : [])];
  all.sort((a, b) => b.score - a.score || b.island - a.island);
  return all.slice(0, 15);
}

function submitScore(score, island) {
  if (score <= 0) return false;
  let isNew = false;
  if (score > settings.best) {
    settings.best = score;
    saveSettings();
    isNew = true;
  }
  const local = JSON.parse(localStorage.getItem(SCORES_KEY) || '[]');
  local.push({ callsign: (settings.callsign || 'CMD-95').trim(), score, island });
  local.sort((a, b) => b.score - a.score);
  localStorage.setItem(SCORES_KEY, JSON.stringify(local.slice(0, 20)));
  return isNew;
}

// ---------------- SIMULATION ----------------
const sound = new SoundEngine();
sound.soundEnabled = settings.sound;
sound.musicEnabled = settings.sound && settings.music;

let nextId = 1;
let state = null;
let retroStyle = settings.retro;
const keys = new Set();
const isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
const touchInput = { p1x: 0, p1y: 0, p1f: false, p2x: 0, p2y: 0, p2f: false };

function makePlayer(type, x, y, angle) {
  const spec = VEHICLES[type];
  return {
    type, x, y, angle,
    hp: spec.maxHp, maxHp: spec.maxHp, fuel: 100,
    fireTimer: 0, mineTimer: 0, rotor: 0, invuln: 1.5
  };
}

function buildIsland(mode, island, score = 0, score2 = 0, p1Wins = 0, p2Wins = 0, reserves = 4, reserves2 = 4, revivesUsed = 0) {
  const cols = 36, rows = 28;
  const tiles = new Array(cols * rows).fill('WATER');
  const setTile = (c, r, t) => { if (c >= 0 && c < cols && r >= 0 && r < rows) tiles[r * cols + c] = t; };

  for (let r = 2; r < rows - 2; r++) for (let c = 2; c < cols - 2; c++) setTile(c, r, 'LAND');

  const riverStyle = (island - 1) % 3;
  for (let c = 2; c < cols - 2; c++) {
    let rr = riverStyle === 0 ? 13 + Math.trunc((c - 18) / 6)
      : riverStyle === 1 ? 14 - Math.trunc((c - 18) / 7)
      : 13 + (c >= 12 && c <= 24 ? 1 : 0);
    rr = Math.max(9, Math.min(18, rr));
    setTile(c, rr, 'WATER');
    setTile(c, rr + 1, 'WATER');
  }

  const bridgeCols = [8, 18, 27];
  for (const bc of bridgeCols) {
    for (let r = 8; r <= 19; r++) {
      if (tiles[r * cols + bc] === 'WATER') {
        setTile(bc, r, 'BRIDGE');
        setTile(bc + 1, r, 'BRIDGE');
      }
    }
  }

  const p1BaseX = 5.5, p1BaseY = 22.5;
  for (let r = 21; r <= 24; r++) for (let c = 4; c <= 7; c++) setTile(c, r, 'P1_BASE');

  const p2BaseX = 30.5, p2BaseY = 5.5;
  for (let r = 4; r <= 7; r++) for (let c = 28; c <= 31; c++) setTile(c, r, 'P2_BASE');

  const structures = [];
  const towerHp = 190 + (island - 1) * 45;
  const redFlagX = mode === 'TWO_PLAYER' ? p2BaseX + 1.8 : p2BaseX;
  const redFlagY = mode === 'TWO_PLAYER' ? p2BaseY - 1.2 : p2BaseY;
  structures.push({ id: nextId++, kind: 'FLAG_TOWER', team: 2, x: redFlagX, y: redFlagY, hp: towerHp, maxHp: towerHp, angle: 0, fireTimer: 0 });

  for (const [wx, wy] of [[26.5,4.5],[26.5,6.5],[26.5,8.5],[28.5,9.5],[30.5,9.5]]) {
    structures.push({ id: nextId++, kind: 'WALL', team: 2, x: wx, y: wy, hp: 85, maxHp: 85, angle: 0, fireTimer: 0 });
  }
  const redGuns = [[9.5,11.5],[19.5,11.5],[28.5,11.5],[25.5,5.5],[29.5,10.5]];
  if (mode === 'SINGLE_AI' && island >= 2) redGuns.push([14.5,8.5],[23.5,17.5]);
  for (const [gx, gy] of redGuns) {
    structures.push({ id: nextId++, kind: 'GUN', team: 2, x: gx, y: gy, hp: 70 + island * 10, maxHp: 70 + island * 10, angle: 0, fireTimer: 0 });
  }
  for (const [ax, ay] of [[18.5,7.5],[27.5,3.5],[32.5,8.5]]) {
    structures.push({ id: nextId++, kind: 'AA', team: 2, x: ax, y: ay, hp: 65 + island * 10, maxHp: 65 + island * 10, angle: 0, fireTimer: 0 });
  }

  if (mode === 'TWO_PLAYER') {
    structures.push({ id: nextId++, kind: 'FLAG_TOWER', team: 1, x: p1BaseX - 1.8, y: p1BaseY + 1.2, hp: towerHp, maxHp: towerHp, angle: 0, fireTimer: 0 });
    for (const [wx, wy] of [[9.5,19.5],[9.5,21.5],[9.5,23.5],[5.5,18.5],[7.5,18.5]]) {
      structures.push({ id: nextId++, kind: 'WALL', team: 1, x: wx, y: wy, hp: 85, maxHp: 85, angle: 0, fireTimer: 0 });
    }
    for (const [gx, gy] of [[8.5,16.5],[18.5,16.5],[27.5,16.5],[10.5,22.5]]) {
      structures.push({ id: nextId++, kind: 'GUN', team: 1, x: gx, y: gy, hp: 70 + island * 10, maxHp: 70 + island * 10, angle: 0, fireTimer: 0 });
    }
    for (const [ax, ay] of [[17.5,20.5],[8.5,24.5],[3.5,19.5]]) {
      structures.push({ id: nextId++, kind: 'AA', team: 1, x: ax, y: ay, hp: 65 + island * 10, maxHp: 65 + island * 10, angle: 0, fireTimer: 0 });
    }
  }

  for (const [fx, fy] of [[14.5,20.5],[23.5,16.5],[17.5,4.5],[12.5,7.5]]) {
    structures.push({ id: nextId++, kind: 'FUEL', team: 0, x: fx, y: fy, hp: 40, maxHp: 40, angle: 0, fireTimer: 0 });
  }

  const enemies = [];
  if (mode === 'SINGLE_AI') {
    const tanks = Math.min(6, 2 + island);
    for (let i = 0; i < tanks; i++) {
      const ex = 15 + ((i * 3.2) % 14), ey = 6 + ((i * 2.1) % 7);
      enemies.push({ id: nextId++, kind: 'TANK', x: ex, y: ey, angle: Math.PI, hp: 95 + island * 12, maxHp: 95 + island * 12, fireTimer: 0, tx: ex - 3, ty: ey + 2, rotor: 0 });
    }
    const helis = Math.min(3, 1 + Math.floor(island / 2));
    for (let i = 0; i < helis; i++) {
      enemies.push({ id: nextId++, kind: 'HELI', x: 26 - i * 4, y: 8 + i * 3, angle: 2.4, hp: 65 + island * 10, maxHp: 65 + island * 10, fireTimer: 0, tx: 16, ty: 14, rotor: 0 });
    }
  }

  const mines = [];
  if (mode === 'SINGLE_AI' && island >= 2) {
    for (const bc of bridgeCols) mines.push({ id: nextId++, team: 2, x: bc + 0.5, y: 10.2, arm: 0 });
  }

  return {
    mode, phase: 'PLAYING', island, score, score2, p1Wins, p2Wins, lastWinner: 0,
    reserves, reserves2, revivesUsed, maxRevives: 3,
    cols, rows, tiles,
    p1BaseX, p1BaseY, p2BaseX, p2BaseY,
    p1: makePlayer('HELI', p1BaseX, p1BaseY, -0.78),
    p2: mode === 'TWO_PLAYER' ? makePlayer('HELI', p2BaseX, p2BaseY, 2.35) : null,
    inBase1: true, inBase2: true,
    flagStatus: 'LOCKED', flagX: redFlagX, flagY: redFlagY,
    blueFlagStatus: 'LOCKED', blueFlagX: p1BaseX - 1.8, blueFlagY: p1BaseY + 1.2,
    structures, enemies, projectiles: [], mines, particles: [],
    alertText: '', alertTimer: 0, shake: 0, clearTimer: 0, elapsed: 0
  };
}

function tileAt(x, y) {
  const c = Math.max(0, Math.min(state.cols - 1, Math.floor(x)));
  const r = Math.max(0, Math.min(state.rows - 1, Math.floor(y)));
  return state.tiles[r * state.cols + c] || 'WATER';
}

function canOccupy(x, y, airborne) {
  if (airborne) return true;
  const t = tileAt(x, y);
  if (t === 'WATER') return false;
  for (const st of state.structures) {
    if (st.kind === 'FUEL') continue;
    if (Math.hypot(x - st.x, y - st.y) < 0.92) return false;
  }
  return true;
}

function lerpAngle(cur, target, factor) {
  let diff = (target - cur) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return cur + diff * factor;
}

function spawnBurst(x, y, count, color) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const spd = 1.2 + Math.random() * 5.5;
    const life = 0.25 + Math.random() * 0.45;
    state.particles.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life, maxLife: life, size: 0.12 + Math.random() * 0.22, color });
  }
}

function selectVehicle(playerIdx, type) {
  if (!state || state.phase !== 'PLAYING') return;
  if (playerIdx === 1 && state.inBase1 && state.p1.type !== type) {
    const ang = state.p1.angle;
    state.p1 = makePlayer(type, state.p1BaseX, state.p1BaseY, ang);
    sound.playBeep(440, 660);
    updateDockHighlight();
  } else if (playerIdx === 2 && state.p2 && state.inBase2 && state.p2.type !== type) {
    const ang = state.p2.angle;
    state.p2 = makePlayer(type, state.p2BaseX, state.p2BaseY, ang);
    sound.playBeep(440, 660);
    updateDockHighlight();
  }
}

function cycleVehicle(playerIdx) {
  const cur = playerIdx === 1 ? state.p1.type : state.p2?.type;
  if (!cur) return;
  const next = VEHICLE_ORDER[(VEHICLE_ORDER.indexOf(cur) + 1) % VEHICLE_ORDER.length];
  selectVehicle(playerIdx, next);
}

function dropMine(playerIdx) {
  if (!state || state.phase !== 'PLAYING') return;
  const pv = playerIdx === 1 ? state.p1 : state.p2;
  if (!pv || !VEHICLES[pv.type].mines || pv.mineTimer > 0) return;
  pv.mineTimer = 1.6;
  state.mines.push({ id: nextId++, team: playerIdx, x: pv.x, y: pv.y, arm: 0.6 });
  if (state.mines.length > 18) state.mines.shift();
  sound.playBeep(660, 440);
}

function readInputs() {
  const is2P = state.mode === 'TWO_PLAYER';
  let p1x = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
  let p1y = (keys.has('KeyS') ? 1 : 0) - (keys.has('KeyW') ? 1 : 0);
  let p1f = keys.has('Space') || keys.has('KeyF');

  let p2x = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
  let p2y = (keys.has('ArrowDown') ? 1 : 0) - (keys.has('ArrowUp') ? 1 : 0);
  let p2f = keys.has('Enter') || keys.has('ShiftRight');

  // Gamepad API support for 1P & 2P!
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  if (pads[0]) {
    const gp = pads[0];
    if (Math.abs(gp.axes[0]) > 0.2) p1x = gp.axes[0];
    if (Math.abs(gp.axes[1]) > 0.2) p1y = gp.axes[1];
    if (gp.buttons[0]?.pressed || gp.buttons[7]?.pressed) p1f = true;
  }
  if (is2P && pads[1]) {
    const gp = pads[1];
    if (Math.abs(gp.axes[0]) > 0.2) p2x = gp.axes[0];
    if (Math.abs(gp.axes[1]) > 0.2) p2y = gp.axes[1];
    if (gp.buttons[0]?.pressed || gp.buttons[7]?.pressed) p2f = true;
  }

  if (!is2P) {
    if (p1x === 0 && p1y === 0) { p1x = p2x; p1y = p2y; }
    p1f = p1f || p2f;
  }
  if (Math.hypot(touchInput.p1x, touchInput.p1y) > 0.1) { p1x = touchInput.p1x; p1y = touchInput.p1y; }
  if (touchInput.p1f) p1f = true;
  if (is2P) {
    if (Math.hypot(touchInput.p2x, touchInput.p2y) > 0.1) { p2x = touchInput.p2x; p2y = touchInput.p2y; }
    if (touchInput.p2f) p2f = true;
  }
  return { p1x, p1y, p1f, p2x, p2y, p2f };
}

function stepPlayer(pv, team, baseX, baseY, mx, my, firing, dt) {
  const spec = VEHICLES[pv.type];
  const mag = Math.min(1, Math.hypot(mx, my));
  if (mag > 0.12) {
    const targetAng = Math.atan2(my, mx);
    pv.angle = lerpAngle(pv.angle, targetAng, Math.min(1, dt * 11));
    const spd = spec.speed * mag;
    const cx = Math.max(1.2, Math.min(state.cols - 1.2, pv.x + Math.cos(targetAng) * spd * dt));
    const cy = Math.max(1.2, Math.min(state.rows - 1.2, pv.y + Math.sin(targetAng) * spd * dt));
    if (canOccupy(cx, pv.y, spec.airborne)) pv.x = cx;
    if (canOccupy(pv.x, cy, spec.airborne)) pv.y = cy;
  }

  const inBase = Math.hypot(pv.x - baseX, pv.y - baseY) < 2.25;
  if (inBase) {
    pv.fuel = Math.min(100, pv.fuel + dt * 38);
    pv.hp = Math.min(pv.maxHp, pv.hp + dt * 45);
  } else {
    const burn = spec.airborne ? 1 : (0.35 + 0.65 * mag);
    pv.fuel = Math.max(0, pv.fuel - spec.fuelBurn * burn * dt);
  }

  // Fuel depot pickup
  for (let i = state.structures.length - 1; i >= 0; i--) {
    const st = state.structures[i];
    if (st.kind === 'FUEL' && Math.hypot(pv.x - st.x, pv.y - st.y) < 1.2) {
      pv.fuel = Math.min(100, pv.fuel + 45);
      pv.hp = Math.min(pv.maxHp, pv.hp + 35);
      if (team === 1) state.score += 75; else state.score2 += 75;
      sound.playBeep(587, 880);
      spawnBurst(st.x, st.y, 12, '#39FF14');
      state.structures.splice(i, 1);
    }
  }

  pv.fireTimer = Math.max(0, pv.fireTimer - dt);
  pv.mineTimer = Math.max(0, pv.mineTimer - dt);
  pv.invuln = Math.max(0, pv.invuln - dt);
  pv.rotor = (pv.rotor + dt * 18) % (Math.PI * 2);

  if (firing && pv.fireTimer <= 0) {
    pv.fireTimer = spec.fireCd;
    const mxp = pv.x + Math.cos(pv.angle) * 0.68;
    const myp = pv.y + Math.sin(pv.angle) * 0.68;
    if (pv.type === 'HELI') {
      const px = -Math.sin(pv.angle) * 0.22, py = Math.cos(pv.angle) * 0.22;
      for (const s of [-1, 1]) {
        state.projectiles.push({
          team, x: mxp + px * s, y: myp + py * s,
          vx: Math.cos(pv.angle) * spec.projSpd, vy: Math.sin(pv.angle) * spec.projSpd,
          dmg: spec.dmg / 2 + 4, life: spec.range / spec.projSpd, heavy: false
        });
      }
      sound.playShot('HELI');
    } else if (pv.type === 'TANK') {
      state.projectiles.push({
        team, x: mxp, y: myp,
        vx: Math.cos(pv.angle) * spec.projSpd, vy: Math.sin(pv.angle) * spec.projSpd,
        dmg: spec.dmg, life: spec.range / spec.projSpd, heavy: true
      });
      state.shake = Math.max(state.shake, 0.22);
      sound.playShot('TANK');
    } else {
      const a = pv.angle + (Math.random() - 0.5) * 0.08;
      state.projectiles.push({
        team, x: mxp, y: myp,
        vx: Math.cos(a) * spec.projSpd, vy: Math.sin(a) * spec.projSpd,
        dmg: spec.dmg, life: spec.range / spec.projSpd, heavy: pv.type === 'ASV'
      });
      sound.playShot('MG');
    }
  }
  return inBase;
}

function updateGame(dt) {
  if (!state || state.phase === 'PAUSED' || state.phase === 'GAME_OVER') return;
  state.elapsed += dt;

  // Particles
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.life -= dt;
    if (pt.life <= 0) state.particles.splice(i, 1);
    else { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vx *= 0.94; pt.vy *= 0.94; }
  }

  if (state.phase === 'ISLAND_CLEARED') {
    state.clearTimer -= dt;
    if (state.clearTimer <= 0) {
      hideOverlay('clearOverlay');
      state = buildIsland(
        state.mode, state.island + 1, state.score, state.score2,
        state.p1Wins, state.p2Wins,
        state.mode === 'TWO_PLAYER' ? 4 : Math.min(6, state.reserves + 1),
        4, state.revivesUsed
      );
      sound.playValkyries();
      updateDockHighlight();
    }
    return;
  }

  state.shake = Math.max(0, state.shake - dt * 2.4);
  state.alertTimer = Math.max(0, state.alertTimer - dt);
  if (state.alertTimer <= 0) state.alertText = '';

  const inp = readInputs();
  state.inBase1 = stepPlayer(state.p1, 1, state.p1BaseX, state.p1BaseY, inp.p1x, inp.p1y, inp.p1f, dt);
  if (state.mode === 'TWO_PLAYER' && state.p2) {
    state.inBase2 = stepPlayer(state.p2, 2, state.p2BaseX, state.p2BaseY, inp.p2x, inp.p2y, inp.p2f, dt);
  }

  // Flag pickup P1
  if (state.flagStatus === 'EXPOSED' && Math.hypot(state.p1.x - state.flagX, state.p1.y - state.flagY) < 1.15) {
    if (VEHICLES[state.p1.type].flag) {
      state.flagStatus = 'CARRIED';
      state.score += 400;
      sound.playFlagStinger();
      spawnBurst(state.flagX, state.flagY, 24, '#FFD600');
    } else {
      state.alertText = 'KUN JEEP KAN BÆRE FLAGGET!';
      state.alertTimer = 2.0;
    }
  }
  if (state.flagStatus === 'CARRIED') {
    state.flagX = state.p1.x;
    state.flagY = state.p1.y;
    if (state.inBase1) {
      triggerRoundWin(1);
      return;
    }
  }

  // Flag pickup P2
  if (state.mode === 'TWO_PLAYER' && state.p2) {
    if (state.blueFlagStatus === 'EXPOSED' && Math.hypot(state.p2.x - state.blueFlagX, state.p2.y - state.blueFlagY) < 1.15) {
      if (VEHICLES[state.p2.type].flag) {
        state.blueFlagStatus = 'CARRIED';
        state.score2 += 400;
        sound.playFlagStinger();
        spawnBurst(state.blueFlagX, state.blueFlagY, 24, '#00F5FF');
      }
    }
    if (state.blueFlagStatus === 'CARRIED') {
      state.blueFlagX = state.p2.x;
      state.blueFlagY = state.p2.y;
      if (state.inBase2) {
        triggerRoundWin(2);
        return;
      }
    }
  }

  // Structures firing
  for (const st of state.structures) {
    if (st.kind !== 'GUN' && st.kind !== 'AA') continue;
    const target = st.team === 2 ? (!state.inBase1 ? state.p1 : null)
      : (state.mode === 'TWO_PLAYER' && state.p2 && !state.inBase2 ? state.p2 : null);
    st.fireTimer = Math.max(0, st.fireTimer - dt);
    if (!target) continue;
    const dist = Math.hypot(target.x - st.x, target.y - st.y);
    const range = st.kind === 'AA' ? 11.5 : 9.5;
    if (dist < range) {
      st.angle = Math.atan2(target.y - st.y, target.x - st.x);
      const air = VEHICLES[target.type].airborne;
      const shouldFire = st.kind === 'AA' ? (air || dist < 6.5) : (!air || dist < 6.0);
      if (shouldFire && st.fireTimer <= 0) {
        st.fireTimer = Math.max(0.32, (st.kind === 'AA' ? 0.55 : 0.95) - state.island * 0.05);
        const spd = st.kind === 'AA' ? 14.5 : 11.5;
        state.projectiles.push({
          team: st.team,
          x: st.x + Math.cos(st.angle) * 0.65,
          y: st.y + Math.sin(st.angle) * 0.65,
          vx: Math.cos(st.angle) * spd,
          vy: Math.sin(st.angle) * spd,
          dmg: (st.kind === 'AA' && air) ? 18 : 12,
          life: range / spd,
          heavy: false
        });
      }
    }
  }

  // AI enemies (SINGLE_AI)
  if (state.mode === 'SINGLE_AI') {
    const boost = state.flagStatus === 'CARRIED' ? 1.25 : 1.0;
    for (const e of state.enemies) {
      const dist = Math.hypot(state.p1.x - e.x, state.p1.y - e.y);
      const aggro = state.flagStatus === 'CARRIED' ? 24 : 12;
      const chasing = dist < aggro && !state.inBase1;
      if (chasing) { e.tx = state.p1.x; e.ty = state.p1.y; }
      else if (Math.hypot(e.tx - e.x, e.ty - e.y) < 1.2) {
        e.tx = Math.max(3, Math.min(state.cols - 3, state.p2BaseX + Math.random() * 14 - 10));
        e.ty = Math.max(3, Math.min(state.rows - 3, state.p2BaseY + Math.random() * 14 - 4));
      }
      const desired = Math.atan2(e.ty - e.y, e.tx - e.x);
      e.angle = lerpAngle(e.angle, desired, Math.min(1, dt * 6));
      const spd = (e.kind === 'HELI' ? 4.8 : 2.8) * boost * Math.min(1.35, 1 + (state.island - 1) * 0.06);
      if (!chasing || dist > 3.4) {
        const cx = Math.max(1.5, Math.min(state.cols - 1.5, e.x + Math.cos(e.angle) * spd * dt));
        const cy = Math.max(1.5, Math.min(state.rows - 1.5, e.y + Math.sin(e.angle) * spd * dt));
        const air = e.kind === 'HELI';
        if (canOccupy(cx, e.y, air)) e.x = cx;
        if (canOccupy(e.x, cy, air)) e.y = cy;
      }
      e.fireTimer = Math.max(0, e.fireTimer - dt);
      e.rotor = (e.rotor + dt * 16) % (Math.PI * 2);
      if (chasing && dist < 9.5 && e.fireTimer <= 0) {
        e.fireTimer = e.kind === 'TANK' ? 1.15 : 0.72;
        const sa = Math.atan2(state.p1.y - e.y, state.p1.x - e.x);
        const pspd = e.kind === 'TANK' ? 11.5 : 13.0;
        state.projectiles.push({
          team: 2, x: e.x + Math.cos(sa) * 0.65, y: e.y + Math.sin(sa) * 0.65,
          vx: Math.cos(sa) * pspd, vy: Math.sin(sa) * pspd,
          dmg: e.kind === 'TANK' ? 18 : 10, life: 10 / pspd, heavy: e.kind === 'TANK'
        });
      }
    }
  }

  // Mines
  for (let i = state.mines.length - 1; i >= 0; i--) {
    const m = state.mines[i];
    if (m.arm > 0) { m.arm -= dt; continue; }
    let boom = false;
    if (m.team === 1) {
      for (let j = state.enemies.length - 1; j >= 0; j--) {
        const e = state.enemies[j];
        if (e.kind !== 'HELI' && Math.hypot(e.x - m.x, e.y - m.y) < 0.95) {
          boom = true; e.hp -= 70;
          if (e.hp <= 0) { state.enemies.splice(j, 1); state.score += 220; }
          break;
        }
      }
      if (!boom && state.p2 && !VEHICLES[state.p2.type].airborne && state.p2.invuln <= 0 && Math.hypot(state.p2.x - m.x, state.p2.y - m.y) < 0.85) {
        boom = true; state.p2.hp -= 48;
      }
    } else if (!VEHICLES[state.p1.type].airborne && state.p1.invuln <= 0 && Math.hypot(state.p1.x - m.x, state.p1.y - m.y) < 0.85) {
      boom = true; state.p1.hp -= 40;
    }
    if (boom) {
      sound.playExplosion(true);
      spawnBurst(m.x, m.y, 24, '#FF7A00');
      state.shake = Math.max(state.shake, 0.35);
      state.mines.splice(i, 1);
    }
  }

  // Projectiles
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const pr = state.projectiles[i];
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    pr.life -= dt;
    if (pr.life <= 0 || pr.x < 0.5 || pr.y < 0.5 || pr.x > state.cols - 0.5 || pr.y > state.rows - 0.5) {
      state.projectiles.splice(i, 1);
      continue;
    }
    let hit = false;

    for (let j = state.structures.length - 1; j >= 0; j--) {
      const st = state.structures[j];
      if (st.team === pr.team || st.kind === 'FUEL') continue;
      const rad = st.kind === 'FLAG_TOWER' ? 1.05 : 0.78;
      if (Math.hypot(pr.x - st.x, pr.y - st.y) < rad) {
        hit = true;
        st.hp -= pr.dmg;
        spawnBurst(pr.x, pr.y, 6, '#FFD600');
        if (st.hp <= 0) {
          state.structures.splice(j, 1);
          const isTower = st.kind === 'FLAG_TOWER';
          sound.playExplosion(isTower || st.kind === 'AA');
          spawnBurst(st.x, st.y, isTower ? 40 : 20, '#FF7A00');
          state.shake = Math.max(state.shake, isTower ? 0.55 : 0.25);
          const pts = isTower ? 600 : st.kind === 'AA' ? 250 : st.kind === 'GUN' ? 180 : 40;
          if (pr.team === 1) state.score += pts; else state.score2 += pts;
          if (isTower && st.team === 2 && state.flagStatus === 'LOCKED') {
            state.flagStatus = 'EXPOSED'; state.flagX = st.x; state.flagY = st.y;
            spawnBurst(st.x, st.y, 26, '#FF2E97');
          } else if (isTower && st.team === 1 && state.blueFlagStatus === 'LOCKED') {
            state.blueFlagStatus = 'EXPOSED'; state.blueFlagX = st.x; state.blueFlagY = st.y;
            spawnBurst(st.x, st.y, 26, '#00F5FF');
          }
        }
        break;
      }
    }

    if (!hit && pr.team === 1) {
      for (let j = state.enemies.length - 1; j >= 0; j--) {
        const e = state.enemies[j];
        if (Math.hypot(pr.x - e.x, pr.y - e.y) < 0.78) {
          hit = true;
          e.hp -= pr.dmg;
          spawnBurst(pr.x, pr.y, 8, '#FF2E97');
          if (e.hp <= 0) {
            state.enemies.splice(j, 1);
            sound.playExplosion(e.kind === 'TANK');
            spawnBurst(e.x, e.y, 24, '#FF7A00');
            state.score += e.kind === 'HELI' ? 300 : 260;
          }
          break;
        }
      }
    }

    if (!hit && pr.team === 2 && state.p1.invuln <= 0 && Math.hypot(pr.x - state.p1.x, pr.y - state.p1.y) < 0.72) {
      hit = true;
      state.p1.hp = Math.max(0, state.p1.hp - pr.dmg);
      spawnBurst(pr.x, pr.y, 10, '#FF3B5C');
      state.shake = Math.max(state.shake, 0.22);
    }

    if (!hit && pr.team === 1 && state.p2 && state.p2.invuln <= 0 && Math.hypot(pr.x - state.p2.x, pr.y - state.p2.y) < 0.72) {
      hit = true;
      state.p2.hp = Math.max(0, state.p2.hp - pr.dmg);
      spawnBurst(pr.x, pr.y, 10, '#00F5FF');
      state.shake = Math.max(state.shake, 0.22);
    }

    if (hit) state.projectiles.splice(i, 1);
  }

  // Death checks
  if (state.p1.hp <= 0 || state.p1.fuel <= 0) {
    sound.playExplosion(true);
    spawnBurst(state.p1.x, state.p1.y, 38, '#FF3B5C');
    state.shake = 0.65;
    if (state.flagStatus === 'CARRIED') { state.flagStatus = 'EXPOSED'; state.flagX = state.p1.x; state.flagY = state.p1.y; }
    state.reserves--;
    if (state.reserves <= 0) {
      if (state.mode === 'TWO_PLAYER') { triggerRoundWin(2); return; }
      triggerGameOver();
      return;
    } else {
      const t = state.flagStatus === 'EXPOSED' ? 'JEEP' : state.p1.type;
      state.p1 = makePlayer(t, state.p1BaseX, state.p1BaseY, -0.78);
      updateDockHighlight();
    }
  }

  if (state.mode === 'TWO_PLAYER' && state.p2 && (state.p2.hp <= 0 || state.p2.fuel <= 0)) {
    sound.playExplosion(true);
    spawnBurst(state.p2.x, state.p2.y, 38, '#00F5FF');
    state.shake = 0.65;
    if (state.blueFlagStatus === 'CARRIED') { state.blueFlagStatus = 'EXPOSED'; state.blueFlagX = state.p2.x; state.blueFlagY = state.p2.y; }
    state.reserves2--;
    if (state.reserves2 <= 0) {
      triggerRoundWin(1);
      return;
    } else {
      const t = state.blueFlagStatus === 'EXPOSED' ? 'JEEP' : state.p2.type;
      state.p2 = makePlayer(t, state.p2BaseX, state.p2BaseY, 2.35);
      updateDockHighlight();
    }
  }
}

function triggerRoundWin(winner) {
  state.phase = 'ISLAND_CLEARED';
  state.lastWinner = winner;
  state.clearTimer = 2.6;
  const bonus = 1000 + state.island * 500;
  if (winner === 1) { state.score += bonus; state.p1Wins++; }
  else { state.score2 += bonus; state.p2Wins++; }
  sound.playVictory();
  document.getElementById('clearTitle').textContent = state.mode === 'TWO_PLAYER'
    ? `SPILLER ${winner} EROBRER ØY ${state.island}!`
    : `ØY ${state.island} EROBRET!`;
  document.getElementById('clearSub').textContent = state.mode === 'TWO_PLAYER'
    ? `P1 ${state.p1Wins} — ${state.p2Wins} P2`
    : `POENG: ${state.score}`;
  showOverlay('clearOverlay');
}

function triggerGameOver() {
  state.phase = 'GAME_OVER';
  const isNew = submitScore(state.score, state.island);
  document.getElementById('newBestBadge').classList.toggle('hidden', !isNew);
  document.getElementById('goScore').textContent = `POENG: ${state.score}`;
  document.getElementById('goIsland').textContent = `ØY ${state.island}`;
  const left = Math.max(0, state.maxRevives - state.revivesUsed);
  const revBtn = document.getElementById('btnRevive');
  revBtn.classList.toggle('hidden', left <= 0);
  revBtn.textContent = `⚡ GJENOPPLIV • ${left} IGJEN`;
  showOverlay('gameOverOverlay');
}

// ---------------- CANVAS RENDERING ----------------
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

function resizeCanvas() {
  canvas.width = canvas.clientWidth || window.innerWidth;
  canvas.height = canvas.clientHeight || window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
  new ResizeObserver(resizeCanvas).observe(canvas.parentElement);
}
resizeCanvas();

function render() {
  const pal = retroStyle ? PALETTES.retro : PALETTES.neon;
  ctx.fillStyle = pal.waterBg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (!state) {
    renderMenuBackdrop();
    return;
  }

  if (state.mode === 'TWO_PLAYER' && state.p2) {
    const hw = canvas.width * 0.5;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, hw, canvas.height); ctx.clip();
    renderViewport(pal, state.p1.x, state.p1.y, 0, hw, canvas.height, 1);
    ctx.restore();

    ctx.save(); ctx.beginPath(); ctx.rect(hw, 0, hw, canvas.height); ctx.clip();
    renderViewport(pal, state.p2.x, state.p2.y, hw, hw, canvas.height, 2);
    ctx.restore();

    ctx.strokeStyle = pal.minimapBorder;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(hw, 0); ctx.lineTo(hw, canvas.height); ctx.stroke();

    drawMinimap(pal, true);
  } else {
    renderViewport(pal, state.p1.x, state.p1.y, 0, canvas.width, canvas.height, 1);
    drawMinimap(pal, false);
  }
}

function renderMenuBackdrop() {
  const cx = canvas.width * 0.5, cy = canvas.height * 0.5;
  const maxR = Math.min(canvas.width, canvas.height) * 0.44;
  ctx.strokeStyle = 'rgba(0,245,255,0.12)';
  ctx.lineWidth = 2;
  for (const f of [0.35, 0.65, 0.95]) {
    ctx.beginPath(); ctx.arc(cx, cy, maxR * f, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(cx - maxR, cy); ctx.lineTo(cx + maxR, cy); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx, cy - maxR); ctx.lineTo(cx, cy + maxR); ctx.stroke();
}

function renderViewport(pal, fx, fy, vpLeft, vpW, vpH, forTeam) {
  const tilePx = Math.max(24, Math.min(60, Math.min(vpW, vpH) / 13));
  const sx = state.shake > 0 ? (Math.random() - 0.5) * 16 * state.shake : 0;
  const sy = state.shake > 0 ? (Math.random() - 0.5) * 16 * state.shake : 0;
  // Center the island with symmetric letterboxing when it is smaller than the viewport (tablets/desktop)
  const worldW = state.cols * tilePx, worldH = state.rows * tilePx;
  const camX = (worldW <= vpW ? -(vpW - worldW) * 0.5 : Math.max(0, Math.min(worldW - vpW, fx * tilePx - vpW * 0.5))) + sx;
  const camY = (worldH <= vpH ? -(vpH - worldH) * 0.5 : Math.max(0, Math.min(worldH - vpH, fy * tilePx - vpH * 0.5))) + sy;
  const toX = (wx) => vpLeft + wx * tilePx - camX;
  const toY = (wy) => wy * tilePx - camY;

  const minC = Math.max(0, Math.floor(camX / tilePx) - 1);
  const maxC = Math.min(state.cols - 1, Math.floor((camX + vpW) / tilePx) + 1);
  const minR = Math.max(0, Math.floor(camY / tilePx) - 1);
  const maxR = Math.min(state.rows - 1, Math.floor((camY + vpH) / tilePx) + 1);

  for (let r = minR; r <= maxR; r++) {
    for (let c = minC; c <= maxC; c++) {
      const t = state.tiles[r * state.cols + c];
      const x = vpLeft + c * tilePx - camX, y = r * tilePx - camY;
      if (t === 'WATER') {
        if ((r + c) % 3 === 0) {
          const w = Math.sin(state.elapsed * 2.2 + c * 0.7) * 4;
          ctx.strokeStyle = pal.waterLine; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(x + 6 + w, y + tilePx * 0.5); ctx.lineTo(x + tilePx - 6 + w, y + tilePx * 0.5); ctx.stroke();
        }
      } else if (t === 'LAND') {
        ctx.fillStyle = pal.landFill; ctx.fillRect(x, y, tilePx + 1, tilePx + 1);
        ctx.strokeStyle = pal.landGrid; ctx.lineWidth = 1; ctx.strokeRect(x, y, tilePx, tilePx);
      } else if (t === 'BRIDGE') {
        ctx.fillStyle = pal.bridgeFill; ctx.fillRect(x, y, tilePx + 1, tilePx + 1);
        ctx.strokeStyle = pal.bridgeStripe; ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x + 3, y + tilePx * 0.25); ctx.lineTo(x + tilePx - 3, y + tilePx * 0.25);
        ctx.moveTo(x + 3, y + tilePx * 0.75); ctx.lineTo(x + tilePx - 3, y + tilePx * 0.75);
        ctx.stroke();
      } else if (t === 'P1_BASE' || t === 'P2_BASE') {
        ctx.fillStyle = t === 'P1_BASE' ? pal.p1Base : pal.p2Base;
        ctx.fillRect(x, y, tilePx + 1, tilePx + 1);
        ctx.strokeStyle = t === 'P1_BASE' ? pal.p1Accent : pal.p2Accent;
        ctx.globalAlpha = 0.28; ctx.strokeRect(x, y, tilePx, tilePx); ctx.globalAlpha = 1;
      }
    }
  }

  // Helipads
  drawHelipad(toX(state.p1BaseX), toY(state.p1BaseY), tilePx, pal.p1Accent);
  if (state.mode === 'TWO_PLAYER') drawHelipad(toX(state.p2BaseX), toY(state.p2BaseY), tilePx, pal.p2Accent);

  // Mines
  for (const m of state.mines) {
    const mx = toX(m.x), my = toY(m.y);
    ctx.fillStyle = '#1A1F2C'; ctx.beginPath(); ctx.arc(mx, my, tilePx * 0.22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = m.team === 1 ? pal.p1Accent : pal.p2Secondary;
    ctx.globalAlpha = Math.sin(state.elapsed * 9 + m.id) > 0 ? 1 : 0.35;
    ctx.beginPath(); ctx.arc(mx, my, tilePx * 0.11, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Structures
  for (const st of state.structures) {
    drawStructure(st, toX(st.x), toY(st.y), tilePx, pal);
  }

  // Exposed flags
  if (state.flagStatus === 'EXPOSED') drawFlag(toX(state.flagX), toY(state.flagY), tilePx * 0.65, pal.flag);
  if (state.mode === 'TWO_PLAYER' && state.blueFlagStatus === 'EXPOSED') drawFlag(toX(state.blueFlagX), toY(state.blueFlagY), tilePx * 0.65, pal.p1Accent);

  // AI enemies
  for (const e of state.enemies) {
    drawVehicleSprite(e.kind, toX(e.x), toY(e.y), e.angle, e.rotor, tilePx, pal.p2Primary, pal.p2Secondary, 1);
    if (e.hp < e.maxHp) drawHpBar(toX(e.x), toY(e.y) - tilePx * 0.6, tilePx * 0.85, e.hp / e.maxHp, pal.p2Primary);
  }

  // Players
  drawVehicleSprite(state.p1.type, toX(state.p1.x), toY(state.p1.y), state.p1.angle, state.p1.rotor, tilePx, pal.p1Primary, pal.p1Secondary, state.p1.invuln > 0 && Math.floor(state.elapsed * 16) % 2 === 0 ? 0.45 : 1);
  if (state.flagStatus === 'CARRIED') drawFlag(toX(state.p1.x), toY(state.p1.y) - tilePx * 0.55, tilePx * 0.45, pal.flag);

  if (state.mode === 'TWO_PLAYER' && state.p2) {
    drawVehicleSprite(state.p2.type, toX(state.p2.x), toY(state.p2.y), state.p2.angle, state.p2.rotor, tilePx, pal.p2Primary, pal.p2Secondary, state.p2.invuln > 0 && Math.floor(state.elapsed * 16) % 2 === 0 ? 0.45 : 1);
    if (state.blueFlagStatus === 'CARRIED') drawFlag(toX(state.p2.x), toY(state.p2.y) - tilePx * 0.55, tilePx * 0.45, pal.p1Accent);
  }

  // Projectiles
  for (const pr of state.projectiles) {
    const px = toX(pr.x), py = toY(pr.y);
    ctx.strokeStyle = pr.team === 1 ? pal.p1Tracer : pal.p2Tracer;
    ctx.lineWidth = pr.heavy ? 5 : 3;
    ctx.beginPath(); ctx.moveTo(px - pr.vx * 0.024 * tilePx, py - pr.vy * 0.024 * tilePx); ctx.lineTo(px, py); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px, py, pr.heavy ? 3 : 2, 0, Math.PI * 2); ctx.fill();
  }

  // Particles
  for (const pt of state.particles) {
    const a = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.globalAlpha = a;
    ctx.beginPath(); ctx.arc(toX(pt.x), toY(pt.y), pt.size * tilePx * (0.6 + (1 - a) * 0.8), 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Objective arrow
  const pv = forTeam === 1 ? state.p1 : state.p2;
  let tx, ty, col;
  if (forTeam === 1) {
    if (state.flagStatus === 'CARRIED') { tx = state.p1BaseX; ty = state.p1BaseY; col = pal.p1Accent; }
    else { tx = state.flagX; ty = state.flagY; col = state.flagStatus === 'EXPOSED' ? pal.flag : pal.p2Accent; }
  } else {
    if (state.blueFlagStatus === 'CARRIED') { tx = state.p2BaseX; ty = state.p2BaseY; col = pal.p2Accent; }
    else { tx = state.blueFlagX; ty = state.blueFlagY; col = pal.p1Accent; }
  }
  const dx = tx - pv.x, dy = ty - pv.y;
  if (dx * dx + dy * dy > 16) {
    const ang = Math.atan2(dy, dx);
    const px = toX(pv.x) + Math.cos(ang) * tilePx * 1.45;
    const py = toY(pv.y) + Math.sin(ang) * tilePx * 1.45;
    ctx.save(); ctx.translate(px, py); ctx.rotate(ang + Math.PI / 2);
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(-7, 7); ctx.lineTo(7, 7); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

function drawHelipad(x, y, tilePx, accent) {
  ctx.strokeStyle = accent; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, tilePx * 1.45, 0, Math.PI * 2); ctx.stroke();
  const h = tilePx * 0.45;
  ctx.beginPath();
  ctx.moveTo(x - h, y - h); ctx.lineTo(x - h, y + h);
  ctx.moveTo(x + h, y - h); ctx.lineTo(x + h, y + h);
  ctx.moveTo(x - h, y); ctx.lineTo(x + h, y);
  ctx.stroke();
}

function drawStructure(st, x, y, tilePx, pal) {
  const accent = st.team === 1 ? pal.p1Accent : pal.p2Accent;
  const fill = st.team === 1 ? pal.p1Base : pal.p2Base;
  if (st.kind === 'FLAG_TOWER') {
    const r = tilePx * 0.9;
    ctx.fillStyle = fill; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.strokeStyle = accent; ctx.lineWidth = 3.5; ctx.strokeRect(x - r, y - r, r * 2, r * 2);
    drawFlag(x, y, tilePx * 0.55, st.team === 1 ? pal.p1Accent : pal.flag);
    drawHpBar(x, y - r - 9, tilePx * 1.4, st.hp / st.maxHp, accent);
  } else if (st.kind === 'GUN') {
    const r = tilePx * 0.5;
    const col = st.team === 1 ? pal.p1Primary : pal.turret;
    ctx.fillStyle = '#1E293B'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.stroke();
    ctx.save(); ctx.translate(x, y); ctx.rotate(st.angle);
    ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(r * 1.35, 0); ctx.stroke();
    ctx.restore();
  } else if (st.kind === 'AA') {
    const r = tilePx * 0.52;
    const col = st.team === 1 ? pal.p1Accent : pal.aa;
    ctx.fillStyle = '#1F1633'; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.strokeStyle = col; ctx.lineWidth = 2.8; ctx.strokeRect(x - r, y - r, r * 2, r * 2);
    ctx.save(); ctx.translate(x, y); ctx.rotate(st.angle);
    ctx.lineWidth = 3; ctx.beginPath();
    ctx.moveTo(0, -5); ctx.lineTo(r * 1.3, -5);
    ctx.moveTo(0, 5); ctx.lineTo(r * 1.3, 5);
    ctx.stroke(); ctx.restore();
  } else if (st.kind === 'WALL') {
    const s = tilePx * 0.45;
    ctx.fillStyle = pal.wallFill; ctx.fillRect(x - s, y - s, s * 2, s * 2);
    ctx.strokeStyle = pal.wallStroke; ctx.lineWidth = 2; ctx.strokeRect(x - s, y - s, s * 2, s * 2);
  } else if (st.kind === 'FUEL') {
    const s = tilePx * 0.42;
    ctx.strokeStyle = pal.fuel; ctx.lineWidth = 2.5; ctx.strokeRect(x - s, y - s, s * 2, s * 2);
    ctx.beginPath(); ctx.moveTo(x - s * 0.45, y); ctx.lineTo(x + s * 0.45, y); ctx.moveTo(x, y - s * 0.45); ctx.lineTo(x, y + s * 0.45); ctx.stroke();
  }
}

function drawVehicleSprite(type, x, y, angle, rotor, tilePx, primary, secondary, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (type === 'HELI') {
    const len = tilePx * 0.72, wid = tilePx * 0.32;
    ctx.strokeStyle = primary; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-len * 0.95, 0); ctx.lineTo(0, 0); ctx.stroke();
    ctx.strokeStyle = secondary; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(len * 0.05, -wid * 1.15); ctx.lineTo(len * 0.05, wid * 1.15); ctx.stroke();
    ctx.fillStyle = primary; ctx.fillRect(-len * 0.45, -wid * 0.55, len * 1.15, wid * 1.1);
    ctx.rotate(rotor);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 3;
    const rl = tilePx * 0.82;
    ctx.beginPath(); ctx.moveTo(-rl, 0); ctx.lineTo(rl, 0); ctx.moveTo(0, -rl); ctx.lineTo(0, rl); ctx.stroke();
  } else if (type === 'TANK') {
    const len = tilePx * 0.76, wid = tilePx * 0.58;
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(-len * 0.55, -wid * 0.62, len * 1.1, wid * 0.28);
    ctx.fillRect(-len * 0.55, wid * 0.34, len * 1.1, wid * 0.28);
    ctx.fillStyle = primary; ctx.fillRect(-len * 0.5, -wid * 0.45, len, wid * 0.9);
    ctx.fillStyle = secondary; ctx.beginPath(); ctx.arc(0, 0, tilePx * 0.24, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = secondary; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len * 0.85, 0); ctx.stroke();
  } else if (type === 'ASV') {
    const len = tilePx * 0.68, wid = tilePx * 0.48;
    ctx.fillStyle = primary; ctx.fillRect(-len * 0.5, -wid * 0.5, len, wid);
    ctx.fillStyle = secondary; ctx.fillRect(-len * 0.2, -wid * 0.32, len * 0.45, wid * 0.64);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(len * 0.1, -4); ctx.lineTo(len * 0.72, -4); ctx.moveTo(len * 0.1, 4); ctx.lineTo(len * 0.72, 4); ctx.stroke();
  } else {
    const len = tilePx * 0.56, wid = tilePx * 0.36;
    ctx.fillStyle = primary; ctx.fillRect(-len * 0.5, -wid * 0.5, len, wid);
    ctx.fillStyle = '#fff'; ctx.fillRect(len * 0.08, -wid * 0.35, len * 0.16, wid * 0.7);
    ctx.strokeStyle = secondary; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len * 0.72, 0); ctx.stroke();
  }
  ctx.restore();
}

function drawFlag(x, y, s, color) {
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(x - s * 0.25, y - s * 0.55); ctx.lineTo(x - s * 0.25, y + s * 0.55); ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - s * 0.25, y - s * 0.55);
  ctx.lineTo(x + s * 0.6, y - s * 0.3);
  ctx.lineTo(x - s * 0.25, y - s * 0.05);
  ctx.closePath(); ctx.fill();
}

function drawHpBar(cx, y, w, frac, col) {
  ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(cx - w * 0.5, y, w, 5);
  ctx.fillStyle = col; ctx.fillRect(cx - w * 0.5, y, w * Math.max(0, Math.min(1, frac)), 5);
}

function drawMinimap(pal, centered) {
  const mapW = Math.max(118, Math.min(180, canvas.width * (centered ? 0.15 : 0.2)));
  const mapH = mapW * (state.rows / state.cols);
  const left = centered ? (canvas.width - mapW) * 0.5 : (canvas.width - mapW - 14);
  const top = 64;

  ctx.fillStyle = pal.minimapBg; ctx.fillRect(left, top, mapW, mapH);
  ctx.strokeStyle = pal.minimapBorder; ctx.lineWidth = 2; ctx.strokeRect(left, top, mapW, mapH);

  const sx = mapW / state.cols, sy = mapH / state.rows;
  for (let r = 0; r < state.rows; r += 2) {
    for (let c = 0; c < state.cols; c += 2) {
      const t = state.tiles[r * state.cols + c];
      if (t !== 'WATER') {
        ctx.fillStyle = t === 'P1_BASE' ? pal.p1Accent : t === 'P2_BASE' ? pal.p2Accent : t === 'BRIDGE' ? pal.bridgeStripe : pal.landFill;
        ctx.fillRect(left + c * sx, top + r * sy, sx * 2.1, sy * 2.1);
      }
    }
  }
  for (const st of state.structures) {
    if (st.kind === 'WALL') continue;
    ctx.fillStyle = st.kind === 'FLAG_TOWER' ? (st.team === 1 ? pal.p1Accent : pal.flag) : st.kind === 'FUEL' ? pal.fuel : pal.p2Secondary;
    ctx.beginPath(); ctx.arc(left + st.x * sx, top + st.y * sy, st.kind === 'FLAG_TOWER' ? 4 : 2, 0, Math.PI * 2); ctx.fill();
  }
  for (const e of state.enemies) {
    ctx.fillStyle = pal.p2Primary; ctx.beginPath(); ctx.arc(left + e.x * sx, top + e.y * sy, 2.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(left + state.p1.x * sx, top + state.p1.y * sy, 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = pal.p1Primary; ctx.beginPath(); ctx.arc(left + state.p1.x * sx, top + state.p1.y * sy, 2.5, 0, Math.PI * 2); ctx.fill();
  if (state.mode === 'TWO_PLAYER' && state.p2) {
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(left + state.p2.x * sx, top + state.p2.y * sy, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = pal.p2Primary; ctx.beginPath(); ctx.arc(left + state.p2.x * sx, top + state.p2.y * sy, 2.5, 0, Math.PI * 2); ctx.fill();
  }
}

// ---------------- UI SYNC ----------------
function showOverlay(id) { document.getElementById(id).classList.add('active'); }
function hideOverlay(id) { document.getElementById(id).classList.remove('active'); }

function updateDockHighlight() {
  if (!state) return;
  document.querySelectorAll('#dockP1 .v-btn').forEach(b => b.classList.toggle('active', b.dataset.v === state.p1.type));
  if (state.p2) {
    document.querySelectorAll('#dockP2 .v-btn').forEach(b => b.classList.toggle('active', b.dataset.v === state.p2.type));
  }
}

function updateHud() {
  if (!state) return;
  const is2P = state.mode === 'TWO_PLAYER';
  document.getElementById('hudP1Score').textContent = is2P ? `P1 ★${state.reserves} (${state.p1Wins})` : `POENG ${state.score}`;
  document.getElementById('hudIsland').textContent = `ØY ${state.island}`;
  document.getElementById('hudP1Reserves').classList.toggle('hidden', is2P);
  document.getElementById('hudP1Reserves').textContent = `★ ${state.reserves}`;
  document.getElementById('p1HpBar').style.width = `${(state.p1.hp / state.p1.maxHp) * 100}%`;
  document.getElementById('p1FuelBar').style.width = `${state.p1.fuel}%`;

  const p2Group = document.getElementById('hudP2Group');
  p2Group.classList.toggle('hidden', !is2P);
  if (is2P && state.p2) {
    document.getElementById('hudP2Score').textContent = `P2 ★${state.reserves2} (${state.p2Wins})`;
    document.getElementById('p2HpBar').style.width = `${(state.p2.hp / state.p2.maxHp) * 100}%`;
    document.getElementById('p2FuelBar').style.width = `${state.p2.fuel}%`;
  }

  const obj = document.getElementById('hudObjective');
  obj.classList.toggle('hidden', is2P);
  if (!is2P) {
    if (state.alertText) obj.textContent = state.alertText;
    else if (state.flagStatus === 'CARRIED') obj.textContent = 'FLAGG KAPRET! RÆS TILBAKE TIL BASEN!';
    else if (state.flagStatus === 'EXPOSED') obj.textContent = 'FLAGGET ER FRITT! HENT DET MED JEEP!';
    else if (state.inBase1) obj.textContent = 'I BASEN • BYTT KJØRETØY (1-4)';
    else obj.textContent = 'SPRENG FIENDENS FLAGGTÅRN FØRST';
  }

  const d1 = document.getElementById('dockP1');
  d1.classList.toggle('hidden', !(state.phase === 'PLAYING' && state.inBase1));
  d1.classList.toggle('split', is2P);

  const d2 = document.getElementById('dockP2');
  d2.classList.toggle('hidden', !(state.phase === 'PLAYING' && is2P && state.inBase2));

  // Touch controls visibility on tablets/phones
  const showTouch = isTouchDevice && state.phase === 'PLAYING';
  document.getElementById('touchP1').classList.toggle('hidden', !showTouch);
  document.querySelector('.act-p1').classList.toggle('split', is2P);
  document.getElementById('mineBtnP1').classList.toggle('hidden', !VEHICLES[state.p1.type].mines);
  document.getElementById('touchP2').classList.toggle('hidden', !(showTouch && is2P));
  if (is2P && state.p2) {
    document.getElementById('mineBtnP2').classList.toggle('hidden', !VEHICLES[state.p2.type].mines);
  }
}

function startGame(mode) {
  hideOverlay('menuOverlay');
  hideOverlay('pauseOverlay');
  hideOverlay('gameOverOverlay');
  hideOverlay('clearOverlay');
  document.getElementById('hud').classList.remove('hidden');
  state = buildIsland(mode, 1);
  sound.playValkyries();
  updateDockHighlight();
  updateHud();
}

function exitToMenu() {
  state = null;
  document.getElementById('hud').classList.add('hidden');
  document.getElementById('dockP1').classList.add('hidden');
  document.getElementById('dockP2').classList.add('hidden');
  document.getElementById('touchP1').classList.add('hidden');
  document.getElementById('touchP2').classList.add('hidden');
  hideOverlay('pauseOverlay');
  hideOverlay('gameOverOverlay');
  hideOverlay('clearOverlay');
  document.getElementById('menuBestPill').textContent = `REKORD: ${settings.best}`;
  document.getElementById('menuStylePill').textContent = retroStyle ? '90s RETRO' : 'NEON NIGHT OPS';
  showOverlay('menuOverlay');
}

// ---------------- EVENT LISTENERS ----------------
document.getElementById('btnPlay1P').onclick = () => startGame('SINGLE_AI');
document.getElementById('btnPlay2P').onclick = () => startGame('TWO_PLAYER');
document.getElementById('btnPause').onclick = () => {
  if (!state) return;
  state.phase = state.phase === 'PAUSED' ? 'PLAYING' : 'PAUSED';
  if (state.phase === 'PAUSED') showOverlay('pauseOverlay'); else hideOverlay('pauseOverlay');
};
document.getElementById('btnResume').onclick = () => { if (state) { state.phase = 'PLAYING'; hideOverlay('pauseOverlay'); } };
document.getElementById('btnRestart').onclick = () => { if (state) startGame(state.mode); };
document.getElementById('btnRestartGO').onclick = () => { if (state) startGame(state.mode); };
document.getElementById('btnMenuFromPause').onclick = exitToMenu;
document.getElementById('btnMenuFromGO').onclick = exitToMenu;
document.getElementById('btnRevive').onclick = () => {
  if (!state || state.revivesUsed >= state.maxRevives) return;
  state.revivesUsed++;
  state.reserves = 2;
  state.phase = 'PLAYING';
  state.p1 = makePlayer(state.flagStatus === 'EXPOSED' ? 'JEEP' : 'TANK', state.p1BaseX, state.p1BaseY, -0.78);
  state.projectiles = [];
  hideOverlay('gameOverOverlay');
  sound.playBeep(440, 880);
  updateDockHighlight();
};

document.querySelectorAll('#dockP1 .v-btn').forEach(b => b.onclick = () => selectVehicle(1, b.dataset.v));
document.querySelectorAll('#dockP2 .v-btn').forEach(b => b.onclick = () => selectVehicle(2, b.dataset.v));

document.getElementById('btnLeaderboard').onclick = () => {
  const list = document.getElementById('leaderboardList');
  list.innerHTML = '';
  getScores().forEach((e, i) => {
    const row = document.createElement('div');
    row.className = 'lb-row' + (e.callsign.toUpperCase() === (settings.callsign || '').toUpperCase() ? ' me' : '');
    row.innerHTML = `<div><strong>#${i + 1} ${e.callsign}</strong> <span style="color:#94a3b8;font-size:12px">• ØY ${e.island}</span></div><strong class="gold">${e.score}</strong>`;
    list.appendChild(row);
  });
  showOverlay('leaderboardOverlay');
};
document.getElementById('btnCloseLeaderboard').onclick = () => hideOverlay('leaderboardOverlay');

document.getElementById('btnSettings').onclick = () => {
  document.getElementById('optRetro').checked = settings.retro;
  document.getElementById('optSound').checked = settings.sound;
  document.getElementById('optMusic').checked = settings.music;
  document.getElementById('optCallsign').value = settings.callsign;
  showOverlay('settingsOverlay');
};
document.getElementById('btnCloseSettings').onclick = () => {
  settings.retro = document.getElementById('optRetro').checked;
  settings.sound = document.getElementById('optSound').checked;
  settings.music = document.getElementById('optMusic').checked;
  settings.callsign = (document.getElementById('optCallsign').value || 'CMD-95').trim().slice(0, 14);
  retroStyle = settings.retro;
  sound.soundEnabled = settings.sound;
  sound.musicEnabled = settings.sound && settings.music;
  // Sound off is a master mute: also silence any melody/effects already scheduled
  if (sound.ctx) {
    if (!settings.sound && sound.ctx.state === 'running') sound.ctx.suspend();
    else if (settings.sound && sound.ctx.state === 'suspended') sound.ctx.resume();
  }
  saveSettings();
  document.getElementById('menuStylePill').textContent = retroStyle ? '90s RETRO' : 'NEON NIGHT OPS';
  hideOverlay('settingsOverlay');
};

window.addEventListener('keydown', (e) => {
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (!state) return;
  if (e.code === 'Digit1') selectVehicle(1, 'HELI');
  if (e.code === 'Digit2') selectVehicle(1, 'TANK');
  if (e.code === 'Digit3') selectVehicle(1, 'ASV');
  if (e.code === 'Digit4') selectVehicle(1, 'JEEP');
  if (e.code === 'KeyQ') cycleVehicle(1);
  if (e.code === 'KeyG') dropMine(1);
  if (state.mode === 'TWO_PLAYER') {
    if (e.code === 'Digit7') selectVehicle(2, 'HELI');
    if (e.code === 'Digit8') selectVehicle(2, 'TANK');
    if (e.code === 'Digit9') selectVehicle(2, 'ASV');
    if (e.code === 'Digit0') selectVehicle(2, 'JEEP');
    if (e.code === 'Tab') { e.preventDefault(); cycleVehicle(2); }
    if (e.code === 'Period' || e.code === 'Slash') dropMine(2);
  } else if (e.code === 'KeyM') {
    dropMine(1);
  }
  if ((e.code === 'KeyP' || e.code === 'Escape') && (state.phase === 'PLAYING' || state.phase === 'PAUSED')) {
    state.phase = state.phase === 'PAUSED' ? 'PLAYING' : 'PAUSED';
    if (state.phase === 'PAUSED') showOverlay('pauseOverlay'); else hideOverlay('pauseOverlay');
  }
});

window.addEventListener('keyup', (e) => keys.delete(e.code));

// Multi-touch virtual joystick & fire/mine bindings for tablets & phones
function bindJoystick(joyId, knobId, onChange) {
  const joy = document.getElementById(joyId);
  const knob = document.getElementById(knobId);
  let activePid = null;
  const update = (e) => {
    const r = joy.getBoundingClientRect();
    const cx = r.left + r.width * 0.5, cy = r.top + r.height * 0.5;
    const maxR = r.width * 0.42;
    let dx = e.clientX - cx, dy = e.clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > maxR && d > 0) { dx = (dx / d) * maxR; dy = (dy / d) * maxR; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    onChange(dx / maxR, dy / maxR);
  };
  joy.addEventListener('pointerdown', (e) => {
    e.preventDefault(); activePid = e.pointerId; joy.setPointerCapture(activePid); update(e);
  });
  joy.addEventListener('pointermove', (e) => { if (e.pointerId === activePid) update(e); });
  const end = (e) => {
    if (e.pointerId === activePid) {
      activePid = null; knob.style.transform = 'translate(0px, 0px)'; onChange(0, 0);
    }
  };
  joy.addEventListener('pointerup', end);
  joy.addEventListener('pointercancel', end);
}

function bindHoldButton(btnId, onHold) {
  const el = document.getElementById(btnId);
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); onHold(true); });
  el.addEventListener('pointerup', () => onHold(false));
  el.addEventListener('pointercancel', () => onHold(false));
}

bindJoystick('joyP1', 'knobP1', (x, y) => { touchInput.p1x = x; touchInput.p1y = y; });
bindJoystick('joyP2', 'knobP2', (x, y) => { touchInput.p2x = x; touchInput.p2y = y; });
bindHoldButton('fireBtnP1', (v) => { touchInput.p1f = v; });
bindHoldButton('fireBtnP2', (v) => { touchInput.p2f = v; });
document.getElementById('mineBtnP1').addEventListener('pointerdown', (e) => { e.preventDefault(); dropMine(1); });
document.getElementById('mineBtnP2').addEventListener('pointerdown', (e) => { e.preventDefault(); dropMine(2); });

// Init menu stats
document.getElementById('menuBestPill').textContent = `REKORD: ${settings.best}`;
document.getElementById('menuStylePill').textContent = retroStyle ? '90s RETRO' : 'NEON NIGHT OPS';

// Main RAF Loop
let lastTs = 0;
function loop(ts) {
  if (lastTs > 0) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    updateGame(dt);
    updateHud();
  }
  lastTs = ts;
  render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

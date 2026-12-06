(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const stage = document.getElementById("stage");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovDesc = document.getElementById("ovDesc");
  const btnStart = document.getElementById("btnStart");
  const btnMute = document.getElementById("btnMute");
  const hudScore = document.getElementById("hudScore");
  const hudBest = document.getElementById("hudBest");
  const hudLvl = document.getElementById("hudLvl");
  const hudLives = document.getElementById("hudLives");

  // Fixed portrait playfield; CSS scaling keeps the aspect, the stage centers it (symmetric letterbox).
  const W = 720, H = 980;
  const U = W; // pixels per field unit (field is 1 unit wide)
  canvas.width = W; canvas.height = H;

  function fitCanvas() {
    const pad = 10;
    const aw = Math.max(240, stage.clientWidth - pad);
    const ah = Math.max(240, stage.clientHeight - pad);
    const scale = Math.min(aw / W, ah / H);
    canvas.style.width = `${Math.floor(W * scale)}px`;
    canvas.style.height = `${Math.floor(H * scale)}px`;
    updateLift();
  }

  // ---------------------------------------------------------------- audio
  const MUTE_KEY = "tapps_starswarm_muted";
  let muted = false;
  try { muted = localStorage.getItem(MUTE_KEY) === "1"; } catch (_) {}
  let actx = null;
  function ac() {
    try {
      if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume();
      return actx;
    } catch (_) {
      return null; // no WebAudio: play silently
    }
  }
  function sfx(freq, dur = 0.06, type = "square", vol = 0.05, endFreq = null, delay = 0) {
    if (muted) return;
    const a = ac();
    if (!a) return;
    const t = a.currentTime + delay;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function noise(dur = 0.2, vol = 0.12, delay = 0) {
    if (muted) return;
    const a = ac();
    if (!a) return;
    const len = Math.floor(a.sampleRate * dur);
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    let lp = 0;
    for (let i = 0; i < len; i++) { lp += ((Math.random() * 2 - 1) - lp) * 0.45; const e = 1 - i / len; d[i] = lp * e * e; }
    const src = a.createBufferSource(), g = a.createGain();
    src.buffer = buf; g.gain.value = vol;
    src.connect(g); g.connect(a.destination);
    src.start(a.currentTime + delay);
  }
  const S = {
    shoot: () => sfx(1500, 0.055, "triangle", 0.035, 620),
    alienShoot: () => sfx(300, 0.07, "square", 0.02, 180),
    alienHit: k => { sfx(520 + k * 90, 0.07, "square", 0.045, 240); noise(0.06, 0.05); },
    clang: () => sfx(980, 0.06, "square", 0.03, 760),
    shield: () => noise(0.035, 0.035),
    step: () => sfx(95, 0.09, "triangle", 0.08, 70),
    ufo: () => { if (muted) return; const a = ac(); if (!a) return; const t = a.currentTime; const o = a.createOscillator(), l = a.createOscillator(), lg = a.createGain(), g = a.createGain();
      o.type = "sine"; o.frequency.value = 700; l.frequency.value = 14; lg.gain.value = 60; l.connect(lg); lg.connect(o.frequency);
      g.gain.setValueAtTime(0.025, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26); o.connect(g); g.connect(a.destination);
      o.start(t); l.start(t); o.stop(t + 0.28); l.stop(t + 0.28); },
    ufoHit: () => { sfx(300, 0.12, "sawtooth", 0.05, 1400); sfx(1400, 0.22, "square", 0.04, 200, 0.12); },
    playerHit: () => { noise(0.3, 0.2); sfx(220, 0.28, "sawtooth", 0.06, 60); },
    power: () => { sfx(587, 0.05, "triangle", 0.06); sfx(880, 0.05, "triangle", 0.06, null, 0.05); sfx(1175, 0.12, "triangle", 0.06, 1760, 0.1); },
    bossShoot: () => sfx(240, 0.14, "sawtooth", 0.04, 120),
    bossAlarm: () => { for (let i = 0; i < 3; i++) { sfx(330, 0.16, "square", 0.04, 495, i * 0.32); sfx(495, 0.16, "square", 0.04, 330, i * 0.32 + 0.16); } },
    bossDown: () => { noise(0.4, 0.22); sfx(160, 0.42, "sawtooth", 0.06, 40); },
    waveClear: () => [523, 659, 784, 988, 1047].forEach((n, i) => sfx(n, 0.09, "square", 0.04, null, i * 0.09)),
    gameOver: () => [440, 370, 311, 233].forEach((n, i) => sfx(n, 0.17, "triangle", 0.06, n * 0.96, i * 0.17))
  };
  function renderMute() {
    btnMute.textContent = muted ? "🔇" : "🔊";
    btnMute.setAttribute("aria-label", muted ? "Sound off" : "Sound on");
    btnMute.title = muted ? "Sound off" : "Sound on";
  }
  renderMute();
  btnMute.addEventListener("click", () => {
    muted = !muted;
    try { localStorage.setItem(MUTE_KEY, muted ? "1" : "0"); } catch (_) {}
    if (muted && actx && actx.state === "running") actx.suspend();
    else if (!muted && actx && actx.state === "suspended") actx.resume();
    renderMute();
    btnMute.blur();
  });

  // ---------------------------------------------------------------- constants (field units)
  const FH = H / U;
  const COLS = 9, ROWS = 5, COL_DX = 0.088, ROW_DY = 0.072;
  const AHW = 0.033, AHH = 0.027, EDGE = 0.025, STEP = 0.022;
  const PHW = 0.045, PLAYER_BOTTOM = 0.10, PBS = 1.45, KEY_SPEED = 0.85;
  const CELL = 0.013, SHIELD_OFFSET = 0.20, UFO_Y = 0.10;
  const BHW = 0.13, BHH = 0.065;
  const SHAPE = ["..XXXXX..", ".XXXXXXX.", "XXXXXXXXX", "XXXXXXXXX", "XXX...XXX", "XX.....XX"];
  const KINDS = {
    orbiter: { pts: 30, color: "#22d3ee", hp: 1, idx: 0 },
    jelly: { pts: 20, color: "#f472b6", hp: 1, idx: 1 },
    hexbug: { pts: 10, color: "#34d399", hp: 1, idx: 2 },
    prism: { pts: 40, color: "#fbbf24", hp: 2, idx: 3 }
  };
  const POWER = {
    TWIN: { code: "2X", color: "#22d3ee" },
    SHIELD: { code: "SH", color: "#34d399" },
    SLOW: { code: "SL", color: "#c084fc" },
    LIFE: { code: "+1", color: "#f472b6" }
  };

  // ---------------------------------------------------------------- state
  let state = "menu";
  let score = 0, wave = 1, lives = 3, time = 0;
  let bestScore = 0;
  try { bestScore = Number(localStorage.getItem("tapps_starswarm_best") || 0); } catch (_) {}
  let playerX = 0.5, targetX = null, playerAlive = true, deathTimer = 0, invuln = 0, fireCd = 0;
  let twin = 0, slow = 0, banner = 0, clearT = 0, shake = 0;
  let aliens = [], fx = 0, fy = 0, fyStart = 0, fdir = 1, ftotal = 1, animT = 0, frame = 0, alienFireT = 2;
  let ufo = null, ufoT = 18, ufoSnd = 0;
  let boss = null;
  let cells = [], bullets = [], capsules = [], sparks = [], popups = [];
  const stars = Array.from({ length: 80 }, () => ({ x: Math.random(), y: Math.random(), sp: 0.01 + Math.random() * 0.05, sz: 0.6 + Math.random() * 1.8, tw: Math.random() * 6.28 }));
  const keys = {};
  let pointerDown = false;

  // Touch layout: lift the ship ~80 CSS px above the finger (touch only).
  let touchMode = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  let lift = 0;
  function updateLift() {
    let l = 0;
    if (touchMode) {
      const cssW = canvas.getBoundingClientRect().width || W;
      l = Math.min(0.28, (80 / Math.max(1, cssW)));
    }
    lift = l;
  }
  const playerY = () => FH - PLAYER_BOTTOM - lift;
  const shieldTop = () => playerY() - SHIELD_OFFSET;
  const invasionY = () => playerY() - 0.05;
  const isBossWave = () => wave % 5 === 0;
  const ax = a => fx + a.col * COL_DX;
  const ay = a => fy + a.row * ROW_DY;
  const cellX = c => (c.s + 1) / 5 - (SHAPE[0].length * CELL) / 2 + c.col * CELL;
  const cellY = c => shieldTop() + c.row * CELL;

  function updateHud() {
    if (score > bestScore) {
      bestScore = score;
      try { localStorage.setItem("tapps_starswarm_best", String(bestScore)); } catch (_) {}
    }
    hudScore.textContent = `SCORE ${score}`;
    hudBest.textContent = `BEST ${bestScore}`;
    hudLvl.textContent = `WAVE ${wave}`;
    hudLives.textContent = `♥ ${Math.max(0, lives)}`;
  }

  function buildShields() {
    cells = [];
    for (let s = 0; s < 4; s++) SHAPE.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c] === "X") cells.push({ s, col: c, row: r, hp: 3 }); });
  }

  function startWave(n) {
    wave = n;
    aliens = []; bullets = []; capsules = [];
    banner = 1.8; clearT = 0; ufo = null; ufoT = 14 + Math.random() * 10; boss = null;
    if (isBossWave()) {
      const no = n / 5;
      boss = { x: 0.5, y: -0.2, hp: 55 + (no - 1) * 30, max: 55 + (no - 1) * 30, t: 0, fireT: 2.4, pat: 0, flash: 0 };
      for (let c = 1; c < COLS - 1; c += 2) aliens.push({ col: c, row: 4, kind: "hexbug", hp: 1, flash: 0 });
      fyStart = 0.42;
      S.bossAlarm();
    } else {
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const kind = r === 0 ? "orbiter" : r === 1 ? ((n >= 6 || (n >= 3 && c % 2 === 0)) ? "prism" : "jelly") : r === 2 ? "jelly" : "hexbug";
        aliens.push({ col: c, row: r, kind, hp: KINDS[kind].hp, flash: 0 });
      }
      const loop = Math.min(4, (n - 1) % 5) + Math.min(3, Math.floor((n - 1) / 5));
      fyStart = 0.19 + loop * 0.025;
    }
    ftotal = Math.max(1, aliens.length);
    fx = (1 - (COLS - 1) * COL_DX) / 2; fy = fyStart; fdir = n % 2 === 0 ? -1 : 1;
    alienFireT = 2.2;
    updateHud();
  }

  function startGame() {
    score = 0; lives = 3; time = 0;
    playerX = 0.5; targetX = null; playerAlive = true; deathTimer = 0; invuln = 0;
    twin = 0; slow = 0; shake = 0; sparks = []; popups = [];
    buildShields();
    startWave(1);
    state = "playing";
    overlay.classList.add("hidden");
    sfx(392, 0.08, "triangle", 0.05); sfx(523, 0.08, "triangle", 0.05, null, 0.08); sfx(659, 0.1, "triangle", 0.05, null, 0.16);
  }

  function burst(x, y, color, n, sp = 0.35, sz = 0.006) {
    for (let i = 0; i < n && sparks.length < 240; i++) {
      const a = Math.random() * 6.283, s = sp * (0.3 + Math.random()), l = 0.35 + Math.random() * 0.35;
      sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: l, max: l, color, sz: sz * (0.6 + Math.random() * 0.8) });
    }
  }
  function popup(x, y, text, color) { if (popups.length > 12) popups.shift(); popups.push({ x, y, text, color, life: 1 }); }

  function dropCapsule(x, y, force = false) {
    if (!force && (capsules.length >= 2 || Math.random() > 0.055)) return;
    const r = Math.random() * 100;
    const type = r < 36 ? "TWIN" : r < 62 ? "SHIELD" : r < 88 ? "SLOW" : (lives < 7 ? "LIFE" : "TWIN");
    capsules.push({ x, y, type });
  }
  function applyPower(type) {
    score += 50; S.power();
    burst(playerX, playerY(), POWER[type].color, 18);
    if (type === "TWIN") twin = 10;
    else if (type === "SLOW") slow = 7;
    else if (type === "SHIELD") { buildShields(); invuln = Math.max(invuln, 1); }
    else if (type === "LIFE") lives = Math.min(7, lives + 1);
    popup(playerX, playerY() - 0.07, POWER[type].code, POWER[type].color);
    updateHud();
  }

  function killPlayer() {
    if (!playerAlive || invuln > 0) return;
    playerAlive = false; lives--; deathTimer = 1.3; twin = 0; shake = 1;
    burst(playerX, playerY(), "#22d3ee", 40, 0.5, 0.008);
    burst(playerX, playerY(), "#ffffff", 16, 0.3);
    S.playerHit();
    updateHud();
  }

  function gameOver() {
    state = "gameover";
    S.gameOver();
    updateHud();
    ovTitle.textContent = "GAME OVER";
    ovDesc.textContent = `Wave ${wave} • Final Score: ${score} (Best: ${bestScore})`;
    btnStart.textContent = "▶ PLAY AGAIN";
    overlay.classList.remove("hidden");
  }

  function damageCell(cell, splash) {
    cell.hp--;
    burst(cellX(cell) + CELL / 2, cellY(cell) + CELL / 2, "#34d399", 4, 0.15, 0.004);
    if (splash) for (const o of cells) if (o !== cell && o.s === cell.s && o.hp > 0 && Math.abs(o.col - cell.col) <= 1 && Math.abs(o.row - cell.row) <= 1 && Math.random() < 0.35) o.hp--;
    S.shield();
  }

  function hitAlien(a) {
    a.hp--; a.flash = 1;
    const x = ax(a), y = ay(a), k = KINDS[a.kind];
    if (a.hp > 0) { S.clang(); burst(x, y, "#ffffff", 6, 0.2); return; }
    aliens.splice(aliens.indexOf(a), 1);
    score += k.pts;
    burst(x, y, k.color, 16);
    popup(x, y, `+${k.pts}`, k.color);
    S.alienHit(k.idx);
    dropCapsule(x, y);
    updateHud();
  }

  function hitBoss(x, y) {
    boss.hp--; boss.flash = 1; score += 5;
    burst(x, y, "#f472b6", 5, 0.25);
    if (boss.hp > 0) { S.clang(); updateHud(); return; }
    const bonus = 1500 * (wave / 5);
    score += bonus; shake = 1.2;
    for (let i = 0; i < 4; i++) burst(boss.x + (Math.random() - 0.5) * 0.2, boss.y + (Math.random() - 0.5) * 0.1, "#f472b6", 24, 0.55, 0.009);
    burst(boss.x, boss.y, "#fbbf24", 30, 0.6, 0.01);
    popup(boss.x, boss.y, `+${bonus}`, "#fbbf24");
    dropCapsule(boss.x - 0.05, boss.y, true); dropCapsule(boss.x + 0.05, boss.y, true);
    S.bossDown();
    boss = null;
    updateHud();
  }

  function firePlayer() {
    if (bullets.filter(b => b.p).length >= 8) return;
    const y = playerY() - 0.035;
    if (twin > 0) { bullets.push({ x: playerX - 0.022, y, vx: 0, vy: -PBS, p: true }, { x: playerX + 0.022, y, vx: 0, vy: -PBS, p: true }); }
    else bullets.push({ x: playerX, y, vx: 0, vy: -PBS, p: true });
    fireCd = 0.4;
    S.shoot();
  }

  function update(dt) {
    for (const s of stars) { s.y += s.sp * dt * (state === "playing" ? 1 : 0.25); if (s.y > 1) s.y -= 1; }
    if (state !== "playing") return;
    time += dt;
    const wdt = dt * (slow > 0 ? 0.5 : 1);
    shake = Math.max(0, shake - dt * 2.5);
    twin = Math.max(0, twin - dt); slow = Math.max(0, slow - dt); invuln = Math.max(0, invuln - dt); banner = Math.max(0, banner - dt);
    aliens.forEach(a => { a.flash = Math.max(0, a.flash - dt * 6); });
    if (boss) boss.flash = Math.max(0, boss.flash - dt * 6);

    sparks.forEach(s => { s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.985; s.vy *= 0.985; s.life -= dt; });
    sparks = sparks.filter(s => s.life > 0);
    popups.forEach(p => { p.y -= 0.07 * dt; p.life -= dt * 0.9; });
    popups = popups.filter(p => p.life > 0);

    // Player
    if (!playerAlive) {
      deathTimer -= dt;
      if (deathTimer <= 0) {
        if (lives <= 0) { gameOver(); return; }
        playerAlive = true; invuln = 2; bullets = bullets.filter(b => b.p);
      }
    } else {
      const dir = (keys.ArrowRight || keys.d || keys.D ? 1 : 0) - (keys.ArrowLeft || keys.a || keys.A ? 1 : 0);
      if (dir) { targetX = null; playerX += dir * KEY_SPEED * dt; }
      else if (targetX !== null) playerX += (targetX - playerX) * Math.min(1, dt * 22);
      playerX = Math.max(PHW + 0.01, Math.min(1 - PHW - 0.01, playerX));
      fireCd -= dt;
      const firing = touchMode || pointerDown || keys[" "] || keys.Spacebar || keys.ArrowUp || keys.w || keys.W;
      if (firing && fireCd <= 0 && banner < 1.2) firePlayer();
    }

    // Bullets
    for (const b of bullets) {
      if (b.dead) continue;
      const bdt = b.p ? dt : wdt;
      b.x += b.vx * bdt; b.y += b.vy * bdt;
      if (b.y < -0.05 || b.y > FH + 0.05 || b.x < -0.05 || b.x > 1.05) { b.dead = true; continue; }
      const cell = cells.find(c => c.hp > 0 && b.x >= cellX(c) - 0.003 && b.x <= cellX(c) + CELL + 0.003 && b.y >= cellY(c) && b.y <= cellY(c) + CELL);
      if (cell) { damageCell(cell, !b.p); b.dead = true; continue; }
      if (b.p) {
        const o = bullets.find(e => !e.dead && !e.p && Math.abs(e.x - b.x) < 0.014 && Math.abs(e.y - b.y) < 0.025);
        if (o && Math.random() < 0.5) { o.dead = b.dead = true; burst(b.x, b.y, "#ffffff", 6, 0.2, 0.004); continue; }
        const a = aliens.find(a => Math.abs(ax(a) - b.x) < AHW && Math.abs(ay(a) - b.y) < AHH);
        if (a) { b.dead = true; hitAlien(a); continue; }
        if (ufo && Math.abs(ufo.x - b.x) < 0.055 && Math.abs(UFO_Y - b.y) < 0.025) {
          b.dead = true;
          const pts = [100, 150, 200, 300][Math.floor(Math.random() * 4)];
          score += pts; burst(ufo.x, UFO_Y, "#fb923c", 26, 0.45, 0.008); popup(ufo.x, UFO_Y + 0.02, `+${pts}`, "#fb923c");
          dropCapsule(ufo.x, UFO_Y, true); S.ufoHit(); ufo = null; ufoT = 16 + Math.random() * 10; updateHud();
          continue;
        }
        if (boss && Math.abs(boss.x - b.x) < BHW && Math.abs(boss.y - b.y) < BHH) { b.dead = true; hitBoss(b.x, b.y); continue; }
      } else if (playerAlive && invuln <= 0 && Math.abs(b.x - playerX) < PHW * 0.85 && Math.abs(b.y - playerY()) < 0.025) {
        b.dead = true; killPlayer();
      }
    }
    bullets = bullets.filter(b => !b.dead);

    // Capsules
    for (let i = capsules.length - 1; i >= 0; i--) {
      const c = capsules[i];
      c.y += 0.26 * dt;
      if (c.y > FH + 0.05) { capsules.splice(i, 1); continue; }
      if (playerAlive && Math.abs(c.x - playerX) < PHW + 0.025 && Math.abs(c.y - playerY()) < 0.04) { capsules.splice(i, 1); applyPower(c.type); }
    }

    if (clearT > 0) { clearT -= dt; if (clearT <= 0) startWave(wave + 1); return; }

    // Formation
    if (aliens.length) {
      const base = Math.min(0.13, 0.045 + (wave - 1) * 0.009);
      let sp = base * (1 + 2.0 * (1 - aliens.length / ftotal));
      if (aliens.length === 1) sp *= 1.5;
      if (banner > 0) sp *= 0.4;
      animT += wdt * (sp / base);
      if (animT > 0.45) { animT = 0; frame = 1 - frame; }
      fx += fdir * sp * wdt;
      let minC = 99, maxC = -1;
      aliens.forEach(a => { minC = Math.min(minC, a.col); maxC = Math.max(maxC, a.col); });
      const left = fx + minC * COL_DX - AHW, right = fx + maxC * COL_DX + AHW;
      if (right > 1 - EDGE && fdir > 0) { fx -= right - (1 - EDGE); fdir = -1; fy += STEP; S.step(); }
      else if (left < EDGE && fdir < 0) { fx += EDGE - left; fdir = 1; fy += STEP; S.step(); }
      const low = Math.max(...aliens.map(ay)) + AHH;
      if (low > shieldTop()) {
        for (const a of aliens) for (const c of cells) if (c.hp > 0 && Math.abs(cellX(c) + CELL / 2 - ax(a)) < AHW && Math.abs(cellY(c) + CELL / 2 - ay(a)) < AHH) c.hp = 0;
      }
      if (low >= invasionY()) { lives = 0; if (playerAlive) { invuln = 0; killPlayer(); } lives = 0; }
    }

    // Boss
    if (boss) {
      boss.t += wdt;
      const ty = 0.25 + 0.035 * Math.sin(boss.t * 1.3);
      boss.y = boss.y < ty - 0.002 ? Math.min(ty, boss.y + 0.25 * wdt) : ty;
      const rage = 1 - boss.hp / boss.max;
      boss.x = 0.5 + 0.30 * Math.sin(boss.t * (0.55 + rage * 0.45));
      if (banner <= 0.2 && playerAlive) {
        boss.fireT -= wdt;
        if (boss.fireT <= 0) {
          boss.fireT = Math.max(0.55, 1.25 - rage * 0.5 - (wave / 5 - 1) * 0.08);
          const sp = 0.4 + rage * 0.12;
          const p = boss.pat % 3;
          if (p === 0) for (let i = -2; i <= 2; i++) { const a = Math.PI / 2 + i * 0.22; bullets.push({ x: boss.x, y: boss.y + BHH, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, p: false, st: 1 }); }
          else if (p === 1) { const dx = playerX - boss.x, dy = playerY() - boss.y, l = Math.max(0.01, Math.hypot(dx, dy)); [-0.07, 0.07].forEach(o => bullets.push({ x: boss.x + o, y: boss.y + BHH, vx: dx / l * sp * 1.1, vy: dy / l * sp * 1.1, p: false, st: 1 })); }
          else [-0.11, 0, 0.11].forEach(o => bullets.push({ x: boss.x + o, y: boss.y + BHH * 0.6, vx: 0, vy: sp * 0.95, p: false, st: 0 }));
          boss.pat++;
          S.bossShoot();
        }
      }
    }

    // UFO
    if (!isBossWave()) {
      if (!ufo) {
        if (banner <= 0) { ufoT -= wdt; if (ufoT <= 0) { const d = Math.random() < 0.5 ? 1 : -1; ufo = { x: d > 0 ? -0.08 : 1.08, dir: d }; ufoSnd = 0; } }
      } else {
        ufo.x += ufo.dir * 0.22 * wdt;
        ufoSnd -= wdt; if (ufoSnd <= 0) { ufoSnd = 0.55; S.ufo(); }
        if ((ufo.dir > 0 && ufo.x > 1.1) || (ufo.dir < 0 && ufo.x < -0.1)) { ufo = null; ufoT = 16 + Math.random() * 10; }
      }
    }

    // Alien fire
    if (banner <= 0.4 && playerAlive && aliens.length) {
      alienFireT -= wdt;
      if (alienFireT <= 0) {
        alienFireT = Math.max(0.38, 1.25 - (wave - 1) * 0.07) * (0.6 + Math.random() * 0.8);
        if (bullets.filter(b => !b.p).length < Math.min(8, 3 + Math.floor(wave / 2))) {
          const cols = [...new Set(aliens.map(a => a.col))];
          let col = cols[Math.floor(Math.random() * cols.length)];
          if (Math.random() < 0.35) col = cols.reduce((best, c) => Math.abs(fx + c * COL_DX - playerX) < Math.abs(fx + best * COL_DX - playerX) ? c : best, cols[0]);
          const shooter = aliens.filter(a => a.col === col).reduce((m, a) => (!m || a.row > m.row ? a : m), null);
          if (shooter) { bullets.push({ x: ax(shooter), y: ay(shooter) + AHH, vx: 0, vy: Math.min(0.72, 0.42 + (wave - 1) * 0.02), p: false, st: 0 }); S.alienShoot(); }
        }
      }
    }

    if (!aliens.length && !boss && clearT <= 0) {
      const bonus = 100 * wave;
      score += bonus;
      popup(0.5, FH * 0.42, `WAVE CLEAR +${bonus}`, "#fbbf24");
      if (isBossWave()) buildShields();
      clearT = 1.6;
      bullets = bullets.filter(b => b.p);
      S.waveClear();
      updateHud();
    }
  }

  // ---------------------------------------------------------------- drawing
  function glow(color, blur) { ctx.shadowColor = color; ctx.shadowBlur = blur; }
  function strokeFill(color, lw, fillAlpha = 0.35) {
    ctx.save(); glow(color, 14);
    ctx.globalAlpha = fillAlpha; ctx.fillStyle = color; ctx.fill();
    ctx.globalAlpha = 1; ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke();
    ctx.restore();
  }

  function drawAlien(a) {
    const k = KINDS[a.kind];
    const cx = ax(a) * U, cy = ay(a) * U, r = 0.028 * U;
    const col = a.flash > 0.3 ? "#ffffff" : k.color;
    const lw = 0.0035 * U;
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    if (a.kind === "orbiter") {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(frame ? Math.PI / 4 : 0);
      ctx.beginPath();
      for (let i = 0; i < 8; i++) { const ang = i * Math.PI / 4 - Math.PI / 2, rr = i % 2 ? r * 0.42 : r; ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr); }
      ctx.closePath(); strokeFill(col, lw); ctx.restore();
      ctx.fillStyle = "#03050f"; ctx.beginPath(); ctx.arc(cx, cy, r * 0.34, 0, 7); ctx.fill();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx, cy, r * 0.22, 0, 7); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(cx + r * 0.06, cy - r * 0.06, r * 0.09, 0, 7); ctx.fill();
    } else if (a.kind === "jelly") {
      ctx.beginPath(); ctx.moveTo(cx - r, cy + r * 0.1);
      ctx.bezierCurveTo(cx - r, cy - r * 1.1, cx + r, cy - r * 1.1, cx + r, cy + r * 0.1); ctx.closePath();
      strokeFill(col, lw);
      const sw = frame ? -1 : 1;
      ctx.save(); glow(col, 8); ctx.strokeStyle = col; ctx.lineWidth = lw;
      for (let i = -1; i <= 1; i++) {
        const tx = cx + i * r * 0.62;
        ctx.beginPath(); ctx.moveTo(tx, cy + r * 0.12);
        ctx.quadraticCurveTo(tx + sw * r * 0.35, cy + r * 0.5, tx, cy + r * 0.75);
        ctx.quadraticCurveTo(tx - sw * r * 0.35, cy + r * 0.95, tx + sw * r * 0.1, cy + r * 1.1);
        ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(cx - r * 0.35, cy - r * 0.28, r * 0.15, 0, 7); ctx.arc(cx + r * 0.35, cy - r * 0.28, r * 0.15, 0, 7); ctx.fill();
    } else if (a.kind === "hexbug") {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) { const ang = i * Math.PI / 3; ctx.lineTo(cx + Math.cos(ang) * r * 0.85, cy + Math.sin(ang) * r * 0.7); }
      ctx.closePath(); strokeFill(col, lw);
      ctx.save(); glow(col, 6); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.fillStyle = col;
      const ly = frame ? r * 0.75 : r * 0.95, lx = frame ? r * 0.9 : r * 1.05;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.3, cy - r * 0.6); ctx.lineTo(cx - r * 0.55, cy - r);
      ctx.moveTo(cx + r * 0.3, cy - r * 0.6); ctx.lineTo(cx + r * 0.55, cy - r);
      ctx.moveTo(cx - r * 0.7, cy + r * 0.3); ctx.lineTo(cx - lx, cy + ly);
      ctx.moveTo(cx + r * 0.7, cy + r * 0.3); ctx.lineTo(cx + lx, cy + ly);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(cx - r * 0.55, cy - r, r * 0.1, 0, 7); ctx.arc(cx + r * 0.55, cy - r, r * 0.1, 0, 7); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = "#fff"; ctx.lineWidth = lw * 1.4;
      ctx.beginPath(); ctx.moveTo(cx - r * 0.35, cy); ctx.lineTo(cx + r * 0.35, cy); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(cx - r, cy - r * 0.75); ctx.lineTo(cx + r, cy - r * 0.75); ctx.lineTo(cx, cy + r * 0.95); ctx.closePath();
      strokeFill(col, lw * 1.3);
      const s = frame ? 0.38 : 0.45;
      ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(cx - r * s, cy - r * 0.45); ctx.lineTo(cx + r * s, cy - r * 0.45); ctx.lineTo(cx, cy + r * 0.35); ctx.closePath(); ctx.stroke();
      if (a.hp < k.hp) {
        ctx.strokeStyle = "#03050f"; ctx.lineWidth = lw * 1.5;
        ctx.beginPath(); ctx.moveTo(cx - r * 0.5, cy - r * 0.7); ctx.lineTo(cx + r * 0.1, cy); ctx.lineTo(cx - r * 0.05, cy + r * 0.5); ctx.stroke();
      }
    }
  }

  function drawUfo() {
    const cx = ufo.x * U, cy = UFO_Y * U, lw = 0.0035 * U;
    ctx.beginPath();
    ctx.moveTo(cx - 0.06 * U, cy + 0.004 * U);
    ctx.bezierCurveTo(cx - 0.03 * U, cy - 0.02 * U, cx + 0.03 * U, cy - 0.02 * U, cx + 0.06 * U, cy + 0.004 * U);
    ctx.bezierCurveTo(cx + 0.03 * U, cy + 0.022 * U, cx - 0.03 * U, cy + 0.022 * U, cx - 0.06 * U, cy + 0.004 * U);
    strokeFill("#fb923c", lw, 0.45);
    ctx.beginPath();
    ctx.moveTo(cx - 0.022 * U, cy - 0.008 * U);
    ctx.bezierCurveTo(cx - 0.02 * U, cy - 0.036 * U, cx + 0.02 * U, cy - 0.036 * U, cx + 0.022 * U, cy - 0.008 * U);
    ctx.closePath(); strokeFill("#22d3ee", lw * 0.8, 0.6);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = (Math.floor(time * 10) + i) % 3 === 0 ? "#fff" : "rgba(251,146,60,0.6)";
      ctx.beginPath(); ctx.arc(cx + (i - 2) * 0.022 * U, cy + 0.006 * U, 0.004 * U, 0, 7); ctx.fill();
    }
  }

  function drawBoss() {
    const cx = boss.x * U, cy = boss.y * U, hw = BHW * U, hh = BHH * U, lw = 0.005 * U;
    const col = boss.flash > 0.3 ? "#ffffff" : "#f472b6";
    ctx.lineJoin = "round";
    ctx.beginPath();
    [[-1, -0.2], [-0.7, -1], [-0.35, -0.45], [0, -1.15], [0.35, -0.45], [0.7, -1], [1, -0.2], [0.6, 1], [-0.6, 1]].forEach(([x, y]) => ctx.lineTo(cx + x * hw, cy + y * hh));
    ctx.closePath(); strokeFill(col, lw, 0.3);
    const open = 0.5 + 0.5 * Math.sin(boss.t * 4);
    ctx.save(); glow(col, 10); ctx.strokeStyle = col; ctx.lineWidth = lw;
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(cx + s * hw * 0.55, cy + hh * 0.8); ctx.lineTo(cx + s * hw * (0.75 + 0.1 * open), cy + hh * 1.5); ctx.lineTo(cx + s * hw * 0.5, cy + hh * 1.3); ctx.stroke();
    }
    ctx.restore();
    const look = Math.max(-0.4, Math.min(0.4, (playerX - boss.x) * 0.5)) * hw * 0.3;
    ctx.fillStyle = "#03050f"; ctx.beginPath(); ctx.arc(cx, cy, hh * 0.5, 0, 7); ctx.fill();
    ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = lw; ctx.stroke();
    ctx.fillStyle = "#fbbf24"; ctx.beginPath(); ctx.arc(cx + look, cy + hh * 0.05, hh * 0.22, 0, 7); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(cx + look + hh * 0.06, cy - hh * 0.05, hh * 0.08, 0, 7); ctx.fill();
    const bw = 0.5 * U, bx = 0.25 * U, by = cy - hh * 1.6, f = Math.max(0, boss.hp / boss.max);
    ctx.fillStyle = "rgba(0,0,0,0.4)"; ctx.beginPath(); ctx.roundRect(bx, by, bw, 0.012 * U, 6); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(bx, by, bw * f, 0.012 * U, 6); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(bx, by, bw, 0.012 * U, 6); ctx.stroke();
  }

  function drawPlayer() {
    const px = playerX * U, py = playerY() * U, hw = PHW * U, hh = 0.03 * U, lw = 0.004 * U;
    const accent = twin > 0 ? "#fbbf24" : "#f472b6";
    const fl = 0.7 + 0.3 * Math.sin(time * 40);
    ctx.fillStyle = accent; ctx.globalAlpha = 0.85;
    ctx.beginPath(); ctx.moveTo(px - hw * 0.25, py + hh * 0.6); ctx.lineTo(px, py + hh * (0.95 + 0.6 * fl)); ctx.lineTo(px + hw * 0.25, py + hh * 0.6); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    [[0, -1.15], [0.28, -0.2], [1, 0.55], [0.35, 0.6], [0, 0.35], [-0.35, 0.6], [-1, 0.55], [-0.28, -0.2]].forEach(([x, y]) => ctx.lineTo(px + x * hw, py + y * hh));
    ctx.closePath(); ctx.lineJoin = "round"; strokeFill("#22d3ee", lw, 0.3);
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(px, py - hh * 0.2, hh * 0.18, 0, 7); ctx.fill();
    ctx.strokeStyle = accent; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.moveTo(px - hw * 0.5, py + hh * 0.2); ctx.lineTo(px - hw * 0.5, py - hh * 0.35); ctx.moveTo(px + hw * 0.5, py + hh * 0.2); ctx.lineTo(px + hw * 0.5, py - hh * 0.35); ctx.stroke();
  }

  function draw() {
    ctx.save();
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#03050f"); grad.addColorStop(0.55, "#0a0f2a"); grad.addColorStop(1, "#05071a");
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    for (const s of stars) {
      const tw = 0.55 + 0.45 * Math.sin(time * 2.2 + s.tw);
      ctx.fillStyle = `rgba(207,232,255,${0.25 + 0.5 * tw * (s.sz / 2.4)})`;
      ctx.beginPath(); ctx.arc(s.x * W, s.y * H, s.sz, 0, 7); ctx.fill();
    }
    if (shake > 0) ctx.translate((Math.random() - 0.5) * 0.018 * U * shake, (Math.random() - 0.5) * 0.018 * U * shake);

    // Perspective floor grid
    const gt = (playerY() - 0.05) * U;
    ctx.strokeStyle = "rgba(34,211,238,0.08)"; ctx.lineWidth = 1;
    for (let y = gt, st = 0.02 * U; y < H; y += st, st *= 1.25) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    for (let i = -6; i <= 6; i++) { ctx.beginPath(); ctx.moveTo(W / 2 + i * 0.09 * U, gt); ctx.lineTo(W / 2 + i * 0.22 * U, H); ctx.stroke(); }

    // Shields
    for (const c of cells) {
      if (c.hp <= 0) continue;
      ctx.fillStyle = `rgba(52,211,153,${0.35 + 0.65 * c.hp / 3})`;
      ctx.fillRect(cellX(c) * U, cellY(c) * U, CELL * U + 0.6, CELL * U + 0.6);
    }

    aliens.forEach(drawAlien);
    if (ufo) drawUfo();
    if (boss) drawBoss();

    // Capsules
    ctx.font = `900 ${Math.round(0.026 * U)}px monospace`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (const c of capsules) {
      const p = POWER[c.type], cw = 0.062 * U, ch = 0.032 * U;
      ctx.save(); glow(p.color, 14);
      ctx.fillStyle = p.color; ctx.beginPath(); ctx.roundRect(c.x * U - cw / 2, c.y * U - ch / 2, cw, ch, ch / 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = "#03050f"; ctx.fillText(p.code, c.x * U, c.y * U + 1);
    }

    // Bullets
    for (const b of bullets) {
      const bx = b.x * U, by = b.y * U;
      if (b.p) {
        ctx.save(); glow("#22d3ee", 12);
        ctx.strokeStyle = "#22d3ee"; ctx.lineWidth = 0.0045 * U;
        ctx.beginPath(); ctx.moveTo(bx, by - 0.024 * U); ctx.lineTo(bx, by + 0.01 * U); ctx.stroke();
        ctx.restore();
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 0.002 * U;
        ctx.beginPath(); ctx.moveTo(bx, by - 0.02 * U); ctx.lineTo(bx, by + 0.002 * U); ctx.stroke();
      } else if (b.st === 1) {
        ctx.save(); glow("#f472b6", 14);
        ctx.fillStyle = "#f472b6"; ctx.beginPath(); ctx.arc(bx, by, 0.009 * U, 0, 7); ctx.fill();
        ctx.restore();
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(bx, by, 0.004 * U, 0, 7); ctx.fill();
      } else {
        const seg = 0.008 * U, amp = 0.006 * U, wob = Math.floor(time * 12) % 2 ? -1 : 1;
        ctx.save(); glow("#fb7185", 10);
        ctx.strokeStyle = "#fb7185"; ctx.lineWidth = 0.0035 * U;
        ctx.beginPath(); ctx.moveTo(bx, by - seg * 2); ctx.lineTo(bx + amp * wob, by - seg); ctx.lineTo(bx - amp * wob, by); ctx.lineTo(bx + amp * wob, by + seg); ctx.lineTo(bx, by + seg * 1.6); ctx.stroke();
        ctx.restore();
      }
    }

    if (playerAlive && !(invuln > 0 && Math.floor(time * 12) % 2 === 0)) drawPlayer();

    for (const s of sparks) {
      ctx.globalAlpha = Math.max(0, s.life / s.max);
      ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(s.x * U, s.y * U, s.sz * U, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.font = `900 ${Math.round(0.034 * U)}px system-ui`; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    for (const p of popups) { ctx.globalAlpha = Math.max(0, Math.min(1, p.life)); ctx.fillStyle = p.color; ctx.fillText(p.text, p.x * U, p.y * U); }
    ctx.globalAlpha = 1;

    if (slow > 0) { ctx.fillStyle = "rgba(192,132,252,0.08)"; ctx.fillRect(0, 0, W, H); }

    if (state === "playing" && banner > 0) {
      const boss = isBossWave();
      ctx.save();
      ctx.globalAlpha = Math.min(1, banner / 0.4);
      ctx.font = `900 ${Math.round(0.085 * U)}px system-ui`;
      glow(boss ? "#f472b6" : "#22d3ee", 22);
      ctx.fillStyle = boss ? "#f472b6" : "#22d3ee";
      ctx.fillText(boss ? "BOSS WAVE" : `WAVE ${wave}`, W / 2, H * 0.5);
      ctx.restore();
    }
    if (state === "paused") {
      ctx.fillStyle = "rgba(3,5,15,0.7)"; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#22d3ee"; ctx.font = "900 44px system-ui"; ctx.fillText("PAUSED", W / 2, H / 2);
      ctx.font = "700 18px system-ui"; ctx.fillStyle = "#cbd5e1"; ctx.fillText(touchMode ? "Tap to resume" : "Press P to resume", W / 2, H / 2 + 36);
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------- controls
  function toFieldX(clientX) {
    const r = canvas.getBoundingClientRect();
    return Math.max(PHW + 0.01, Math.min(1 - PHW - 0.01, (clientX - r.left) / r.width));
  }
  canvas.addEventListener("pointermove", e => {
    if (state !== "playing") return;
    if (e.pointerType === "mouse" || pointerDown) targetX = toFieldX(e.clientX);
  });
  canvas.addEventListener("pointerdown", e => {
    if (e.pointerType === "touch" && !touchMode) { touchMode = true; updateLift(); }
    if (state === "paused") { state = "playing"; return; }
    if (state !== "playing") return;
    pointerDown = true;
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    targetX = toFieldX(e.clientX);
  });
  const release = () => { pointerDown = false; };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  window.addEventListener("touchstart", () => { if (!touchMode) { touchMode = true; updateLift(); } }, { once: true, passive: true });

  document.addEventListener("keydown", e => {
    keys[e.key] = true;
    if (e.key === "p" || e.key === "P" || e.key === "Escape") {
      if (state === "playing") state = "paused";
      else if (state === "paused") state = "playing";
      return;
    }
    if (e.code === "Space" || e.key === " " || e.key === "Enter" || e.key.startsWith("Arrow")) e.preventDefault();
    if ((e.key === " " || e.key === "Enter") && (state === "menu" || state === "gameover")) startGame();
  }, { passive: false });
  document.addEventListener("keyup", e => { keys[e.key] = false; });
  window.addEventListener("blur", () => { for (const k in keys) keys[k] = false; pointerDown = false; if (state === "playing") state = "paused"; });
  document.addEventListener("visibilitychange", () => { if (document.hidden && state === "playing") state = "paused"; });

  btnStart.addEventListener("click", startGame);

  window.addEventListener("resize", fitCanvas);
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(fitCanvas).observe(stage);
  fitCanvas();

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.04, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }
  buildShields();
  startWave(1);
  requestAnimationFrame(loop);
})();

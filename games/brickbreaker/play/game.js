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

  const W = 1280, H = 680;
  canvas.width = W; canvas.height = H;

  function fitCanvas() {
    const pad = 10;
    const aw = Math.max(280, stage.clientWidth - pad);
    const ah = Math.max(200, stage.clientHeight - pad);
    const scale = Math.min(aw / W, ah / H);
    canvas.style.width = `${Math.floor(W * scale)}px`;
    canvas.style.height = `${Math.floor(H * scale)}px`;
  }
  window.addEventListener("resize", fitCanvas);
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(fitCanvas).observe(stage);
  fitCanvas();
  window.addEventListener("resize", () => updatePaddleLift());
  window.addEventListener("touchstart", () => {
    if (!touchMode) { touchMode = true; updatePaddleLift(); }
  }, { once: true, passive: true });

  // Audio
  const MUTE_KEY = "tapps_brickbreaker_muted";
  let muted = localStorage.getItem(MUTE_KEY) === "1";
  let actx = null;
  function sfx(freq, dur = 0.06, type = "square", vol = 0.06, endFreq = null) {
    if (muted) return;
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === "suspended") actx.resume();
    const t = actx.currentTime;
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(actx.destination);
    o.start(t); o.stop(t + dur);
  }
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

  const PALETTE = ["#ff2e93", "#00e5ff", "#ffd600", "#39ff14", "#a855f7", "#ff6d00"];
  const LEVELS = [
    { name: "CLASSIC WALL", rows: ["1111111111", "2222222222", "3333N33333", "4444444444", "5555555555", "6666666666"] },
    { name: "NEON PYRAMID", rows: ["....11....", "...2222...", "..33NN33..", ".44444444.", "555SSSS555", "6666666666"] },
    { name: "DIAMOND CORE", rows: ["....SS....", "...1221...", "..23NN32..", ".34555543.", "..23NN32..", "...1221...", "....SS...."] },
    { name: "TWIN FORTRESS", rows: ["1111..1111", "2SS2..2SS2", "3NN3..3NN3", "4444..4444", "5555..5555", "T..6666..T"] },
    { name: "TUNNEL RUN", rows: ["SSSSSSSSSS", "1111NN1111", "2222222222", "TT..33..TT", "4444444444", "55.N55N.55"] },
    { name: "SHIELDED VAULT", rows: ["6666666666", "5.11NN11.5", "5.223322.5", "5.44NN44.5", "SSSSSSSSSS", "..TT..TT.."] },
    { name: "CHECKERBOARD", rows: ["1.2.3.4.5.", ".2.3.4.5.6", "3.N.5.N.1.", ".4.S.6.S.2", "5.6.1.2.3.", ".6.1.2.3.4"] },
    { name: "LASER GRID", rows: ["11.SSSS.11", "22.3NN3.22", "TT.4444.TT", "55.3NN3.55", "66.SSSS.66", "1234565432"] },
    { name: "ARCADE INVADER", rows: ["..1....1..", "...2..2...", "..333333..", ".44N44N44.", "5555555555", "6.6SSSS6.6", "..T....T.."] },
    { name: "SPIRAL MATRIX", rows: ["1111111111", ".........2", ".3333333.2", ".3.NNNN3.2", ".3.44443.2", ".3SSSSSS.2", ".555555555"] },
    { name: "PRISM CITADEL", rows: ["T.SSSSSS.T", "1122NN2211", "3344554433", "5566NN6655", "SS.1221.SS", "T..3443..T"] },
    { name: "FINAL REACTOR", rows: ["SSSSSSSSSS", "1N2S33S2N1", "2234NN4322", "TT45NN54TT", "5566336655", "S12344321S", "..TT..TT.."] }
  ];

  const POWERUPS = [
    { type: "EXPAND", code: "E", color: "#00e5ff" },
    { type: "MULTIBALL", code: "M", color: "#ff2e93" },
    { type: "LASER", code: "L", color: "#ff6d00" },
    { type: "FIREBALL", code: "F", color: "#ffd600" },
    { type: "CATCH", code: "C", color: "#39ff14" },
    { type: "SLOW", code: "S", color: "#a855f7" },
    { type: "LIFE", code: "+1", color: "#34d399" }
  ];

  let state = "menu";
  let score = 0;
  let bestScore = Number(localStorage.getItem("tapps_brickbreaker_best") || 0);
  let level = 1;
  let lives = 3;
  let combo = 0;
  const PADDLE_Y_BASE = H - 46;
  let paddle = { x: W / 2, y: PADDLE_Y_BASE, w: 185, h: 18 };

  // Touch layout: lift the paddle about one finger height above the bottom so it stays
  // visible above the steering finger. Only when touch is detected. The ball loss line stays
  // at the bottom edge (a ball below the paddle can never come back anyway).
  let touchMode = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  function updatePaddleLift() {
    let lift = 0;
    if (touchMode) {
      const cssW = canvas.getBoundingClientRect().width || W;
      const scale = cssW / W; // CSS px per canvas unit
      lift = Math.max(70, Math.min(150, 80 / Math.max(0.05, scale)));
    }
    paddle.y = PADDLE_Y_BASE - lift;
  }
  let timers = { expand: 0, laser: 0, laserCd: 0, catch: 0, fireball: 0, slow: 0, banner: 0, shake: 0 };
  let bricks = [], balls = [], capsules = [], lasers = [], sparks = [], popups = [];
  const keys = {};

  function baseSpeed() {
    const s = Math.min(760, 480 + (level - 1) * 28);
    return timers.slow > 0 ? s * 0.7 : s;
  }

  function updateHud() {
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem("tapps_brickbreaker_best", String(bestScore));
    }
    hudScore.textContent = `SCORE ${score}`;
    hudBest.textContent = `BEST ${bestScore}`;
    hudLvl.textContent = `LVL ${level}`;
    hudLives.textContent = `♥ ${lives}`;
  }

  function loadLevel(lvl) {
    level = lvl;
    const bp = LEVELS[(lvl - 1) % LEVELS.length];
    const loop = Math.floor((lvl - 1) / LEVELS.length);
    bricks = [];
    capsules = [];
    lasers = [];
    timers = { expand: 0, laser: 0, laserCd: 0, catch: 0, fireball: 0, slow: 0, banner: 0, shake: 0 };
    paddle.w = 185;
    paddle.x = W / 2;

    const cols = 10, padX = 32, gapX = 10, gapY = 8, topY = 52;
    const bw = (W - padX * 2 - gapX * (cols - 1)) / cols;
    const bh = 32;
    bp.rows.forEach((rowStr, r) => {
      for (let c = 0; c < rowStr.length; c++) {
        const ch = rowStr[c];
        if (ch === "." || ch === " ") continue;
        let kind = "normal", hp = 1, color = PALETTE[(r + c) % PALETTE.length];
        if (ch === "S") { kind = "steel"; hp = 2 + Math.min(2, loop); color = "#94a3b8"; }
        else if (ch === "N") { kind = "nova"; hp = 1; color = "#ff4d6d"; }
        else if (ch === "T") { kind = "titanium"; hp = 999; color = "#ffd600"; }
        else if (ch >= "1" && ch <= "6") { color = PALETTE[Number(ch) - 1]; }
        bricks.push({ row: r, col: c, x: padX + c * (bw + gapX), y: topY + r * (bh + gapY), w: bw, h: bh, kind, hp, maxHp: hp, color, flash: 0 });
      }
    });
    spawnStuckBall();
    updateHud();
  }

  function spawnStuckBall() {
    balls = [{ x: paddle.x, y: paddle.y - 18, vx: 0, vy: 0, r: 9, stuck: true, offset: 0, fire: timers.fireball > 0, trail: [] }];
  }

  function startGame() {
    score = 0; lives = 3; combo = 0;
    loadLevel(1);
    state = "playing";
    overlay.classList.add("hidden");
    sfx(520, 0.08, "triangle", 0.07, 780);
  }

  function launchOrFire() {
    if (state !== "playing") return;
    let launched = false;
    for (const b of balls) {
      if (b.stuck) {
        b.stuck = false;
        const spd = baseSpeed();
        const a = -Math.PI / 2 + Math.max(-0.85, Math.min(0.85, b.offset / (paddle.w / 2))) * 0.65;
        b.vx = Math.cos(a) * spd;
        b.vy = Math.sin(a) * spd;
        launched = true;
      }
    }
    if (launched) { sfx(460, 0.05, "sine", 0.07); return; }
    if (timers.laser > 0 && timers.laserCd <= 0) fireLasers();
  }

  function fireLasers() {
    const off = paddle.w * 0.42;
    lasers.push({ x: paddle.x - off, y: paddle.y - 12 }, { x: paddle.x + off, y: paddle.y - 12 });
    timers.laserCd = 0.24;
    sfx(1100, 0.05, "square", 0.04, 420);
  }

  function burst(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      if (sparks.length > 160) break;
      const a = Math.random() * Math.PI * 2;
      const s = 60 + Math.random() * 210;
      sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.45, color, sz: 2.5 + Math.random() * 3 });
    }
  }

  function damageBrick(br, fromFire = false) {
    if (br.kind === "titanium") {
      br.flash = 1;
      sfx(760, 0.06, "square", 0.05, 500);
      burst(br.x + br.w / 2, br.y + br.h / 2, "#ffd600", 6);
      return;
    }
    br.hp -= fromFire ? 99 : 1;
    br.flash = 1;
    if (br.hp > 0) {
      sfx(680, 0.06, "square", 0.05, 460);
      burst(br.x + br.w / 2, br.y + br.h / 2, "#e2e8f0", 7);
      return;
    }
    destroyBrick(br);
  }

  function destroyBrick(br) {
    const idx = bricks.indexOf(br);
    if (idx === -1) return;
    bricks.splice(idx, 1);
    combo++;
    const pts = (br.kind === "steel" ? 100 : br.kind === "nova" ? 150 : 50) + Math.min(10, combo - 1) * 10;
    score += pts;
    const cx = br.x + br.w / 2, cy = br.y + br.h / 2;
    burst(cx, cy, br.color, br.kind === "nova" ? 24 : 12);
    if (combo >= 4 || br.kind === "nova") popups.push({ x: cx, y: cy, text: `+${pts}`, life: 0.75, color: br.color });

    if (br.kind === "nova") {
      timers.shake = 0.5;
      sfx(140, 0.18, "sawtooth", 0.09, 60);
      const near = bricks.filter(n => n.kind !== "titanium" && Math.abs(n.row - br.row) <= 1 && Math.abs(n.col - br.col) <= 1);
      near.forEach(n => destroyBrick(n));
    } else {
      sfx(360 + Math.min(14, combo) * 48, 0.055, "square", 0.05);
    }

    if (capsules.length < 4 && Math.random() < 0.22) {
      const p = POWERUPS[Math.floor(Math.random() * POWERUPS.length)];
      capsules.push({ x: cx, y: cy, ...p });
    }
    updateHud();
  }

  function applyPowerUp(cap) {
    sfx(540, 0.09, "triangle", 0.08, 980);
    score += 100;
    popups.push({ x: paddle.x, y: paddle.y - 26, text: cap.type, life: 1.0, color: cap.color });
    burst(paddle.x, paddle.y, cap.color, 16);
    if (cap.type === "EXPAND") { timers.expand = 14; paddle.w = 275; }
    else if (cap.type === "LASER") { timers.laser = 12; }
    else if (cap.type === "CATCH") { timers.catch = 14; }
    else if (cap.type === "SLOW") { timers.slow = 10; }
    else if (cap.type === "LIFE") { lives = Math.min(6, lives + 1); }
    else if (cap.type === "FIREBALL") { timers.fireball = 9; balls.forEach(b => b.fire = true); }
    else if (cap.type === "MULTIBALL") {
      const src = balls[0];
      if (!src) return;
      if (src.stuck) launchOrFire();
      const spd = baseSpeed();
      [-1.25, -1.89].forEach(a => {
        if (balls.length < 8) balls.push({ x: src.x, y: src.y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r: 8, stuck: false, offset: 0, fire: timers.fireball > 0, trail: [] });
      });
    }
    updateHud();
  }

  function update(dt) {
    if (state !== "playing") return;
    if (timers.shake > 0) timers.shake = Math.max(0, timers.shake - dt * 3);

    if (keys["ArrowLeft"] || keys["a"] || keys["A"]) paddle.x -= 780 * dt;
    if (keys["ArrowRight"] || keys["d"] || keys["D"]) paddle.x += 780 * dt;
    paddle.x = Math.max(paddle.w / 2 + 10, Math.min(W - paddle.w / 2 - 10, paddle.x));

    if (timers.expand > 0) {
      timers.expand = Math.max(0, timers.expand - dt);
      if (timers.expand === 0) paddle.w = 185;
    }
    if (timers.laser > 0) {
      timers.laser = Math.max(0, timers.laser - dt);
      timers.laserCd = Math.max(0, timers.laserCd - dt);
      if (timers.laserCd <= 0 && balls.every(b => !b.stuck)) fireLasers();
    }
    if (timers.catch > 0) timers.catch = Math.max(0, timers.catch - dt);
    if (timers.slow > 0) timers.slow = Math.max(0, timers.slow - dt);
    if (timers.fireball > 0) {
      timers.fireball = Math.max(0, timers.fireball - dt);
      if (timers.fireball === 0) balls.forEach(b => b.fire = false);
    }

    bricks.forEach(b => { if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 5); });
    sparks.forEach(s => { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 240 * dt; s.life -= dt; });
    sparks = sparks.filter(s => s.life > 0);
    popups.forEach(p => { p.y -= 48 * dt; p.life -= dt; });
    popups = popups.filter(p => p.life > 0);

    if (timers.banner > 0) {
      timers.banner -= dt;
      if (timers.banner <= 0) loadLevel(level + 1);
      return;
    }

    // Lasers
    for (let i = lasers.length - 1; i >= 0; i--) {
      const l = lasers[i];
      l.y -= 860 * dt;
      if (l.y < 10) { lasers.splice(i, 1); continue; }
      const hit = bricks.find(br => l.x >= br.x && l.x <= br.x + br.w && l.y >= br.y && l.y <= br.y + br.h);
      if (hit) { lasers.splice(i, 1); damageBrick(hit); }
    }

    // Capsules
    for (let i = capsules.length - 1; i >= 0; i--) {
      const c = capsules[i];
      c.y += 195 * dt;
      if (c.y > H + 20) { capsules.splice(i, 1); continue; }
      if (Math.abs(c.y - paddle.y) < 18 && Math.abs(c.x - paddle.x) < paddle.w * 0.55) {
        capsules.splice(i, 1);
        applyPowerUp(c);
      }
    }

    // Balls (3 sub-steps)
    const targetSpd = baseSpeed();
    const sub = 3, sdt = dt / sub;
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i];
      if (b.stuck) {
        b.x = Math.max(b.r + 10, Math.min(W - b.r - 10, paddle.x + b.offset));
        b.y = paddle.y - 16;
        b.trail.length = 0; // resting on paddle: no ghost trail left where the ball landed
        continue;
      }
      const spd = Math.hypot(b.vx, b.vy);
      if (spd > 1) {
        const blend = spd + (targetSpd - spd) * Math.min(1, dt * 6);
        b.vx = (b.vx / spd) * blend;
        b.vy = (b.vy / spd) * blend;
      }
      b.trail.push([b.x, b.y]);
      if (b.trail.length > 10) b.trail.shift();

      let lost = false;
      for (let s = 0; s < sub; s++) {
        b.x += b.vx * sdt; b.y += b.vy * sdt;
        if (b.x - b.r < 8) { b.x = 8 + b.r; b.vx = Math.abs(b.vx); sfx(260, 0.04, "sine", 0.04); }
        else if (b.x + b.r > W - 8) { b.x = W - 8 - b.r; b.vx = -Math.abs(b.vx); sfx(260, 0.04, "sine", 0.04); }
        if (b.y - b.r < 8) { b.y = 8 + b.r; b.vy = Math.abs(b.vy); sfx(260, 0.04, "sine", 0.04); }
        if (b.y - b.r > H + 10) { lost = true; break; }

        // Paddle bounce
        if (b.vy > 0 && b.y + b.r >= paddle.y - paddle.h / 2 && b.y - b.r <= paddle.y + paddle.h / 2 &&
            b.x + b.r >= paddle.x - paddle.w / 2 && b.x - b.r <= paddle.x + paddle.w / 2) {
          combo = 0;
          const ratio = Math.max(-1, Math.min(1, (b.x - paddle.x) / (paddle.w / 2)));
          if (timers.catch > 0) {
            b.stuck = true; b.offset = b.x - paddle.x; b.vx = 0; b.vy = 0;
            b.y = paddle.y - 16; b.trail.length = 0;
            sfx(440, 0.05, "sine", 0.06);
            break;
          }
          const a = -Math.PI / 2 + ratio * 1.06;
          b.vx = Math.cos(a) * targetSpd;
          b.vy = Math.sin(a) * targetSpd;
          b.y = paddle.y - paddle.h / 2 - b.r - 1;
          sfx(460, 0.05, "sine", 0.06);
          burst(b.x, paddle.y - paddle.h / 2, "#00e5ff", 6);
        }

        // Bricks
        for (const br of bricks) {
          const cx = Math.max(br.x, Math.min(b.x, br.x + br.w));
          const cy = Math.max(br.y, Math.min(b.y, br.y + br.h));
          const dx = b.x - cx, dy = b.y - cy;
          if (dx * dx + dy * dy <= b.r * b.r) {
            const pierce = b.fire && br.kind !== "titanium";
            if (!pierce) {
              const ox = Math.min(b.x + b.r - br.x, br.x + br.w - (b.x - b.r));
              const oy = Math.min(b.y + b.r - br.y, br.y + br.h - (b.y - b.r));
              if (ox < oy) b.vx = -b.vx; else b.vy = -b.vy;
            }
            damageBrick(br, b.fire);
            break;
          }
        }
      }
      if (lost) balls.splice(i, 1);
    }

    if (balls.length === 0) {
      lives--;
      combo = 0;
      timers.shake = 0.6;
      updateHud();
      if (lives <= 0) {
        state = "gameover";
        sfx(190, 0.28, "sawtooth", 0.09, 80);
        ovTitle.textContent = "GAME OVER";
        ovDesc.textContent = `Level ${level} • Final Score: ${score} (Best: ${bestScore})`;
        btnStart.textContent = "▶ PLAY AGAIN";
        overlay.classList.remove("hidden");
      } else {
        sfx(240, 0.2, "square", 0.08, 100);
        timers.expand = timers.laser = timers.catch = timers.fireball = timers.slow = 0;
        paddle.w = 185;
        spawnStuckBall();
      }
    }

    if (bricks.every(b => b.kind === "titanium")) {
      score += 500 * level;
      timers.banner = 1.5;
      sfx(523, 0.14, "triangle", 0.08, 1046);
      burst(W / 2, H * 0.4, "#ffd600", 30);
      popups.push({ x: W / 2, y: H * 0.42, text: `LEVEL ${level} CLEAR! +${500 * level}`, life: 1.4, color: "#ffd600" });
      updateHud();
    }
  }

  function draw() {
    ctx.save();
    if (timers.shake > 0) {
      ctx.translate((Math.random() - 0.5) * 10 * timers.shake, (Math.random() - 0.5) * 10 * timers.shake);
    }

    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#040814"); grad.addColorStop(0.55, "#0a142e"); grad.addColorStop(1, "#060b1c");
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);

    // Subtle arcade grid
    ctx.strokeStyle = "rgba(0, 229, 255, 0.07)"; ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 45) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y <= H; y += 45) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    // Arena frame
    ctx.strokeStyle = "#00e5ff"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(8, H); ctx.lineTo(8, 8); ctx.lineTo(W - 8, 8); ctx.lineTo(W - 8, H); ctx.stroke();

    // Bricks
    for (const br of bricks) {
      const col = br.flash > 0.2 ? "#ffffff" : br.color;
      ctx.save();
      ctx.shadowColor = col; ctx.shadowBlur = 10;
      ctx.fillStyle = col;
      ctx.globalAlpha = br.kind === "steel" ? 0.6 : 0.84;
      ctx.beginPath(); ctx.roundRect(br.x, br.y, br.w, br.h, 5); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = br.kind === "titanium" ? "#fff099" : col; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(br.x + 3, br.y + 2, br.w - 6, 5);
      if (br.kind === "steel" && br.hp < br.maxHp) {
        ctx.strokeStyle = "#040814"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(br.x + br.w * 0.25, br.y + 2); ctx.lineTo(br.x + br.w * 0.55, br.y + br.h * 0.6); ctx.lineTo(br.x + br.w * 0.72, br.y + br.h - 2); ctx.stroke();
      } else if (br.kind === "nova") {
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.arc(br.x + br.w / 2, br.y + br.h / 2, 5, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // Capsules
    ctx.font = "900 13px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (const c of capsules) {
      ctx.save();
      ctx.shadowColor = c.color; ctx.shadowBlur = 12;
      ctx.fillStyle = c.color;
      ctx.beginPath(); ctx.roundRect(c.x - 20, c.y - 10, 40, 20, 10); ctx.fill();
      ctx.fillStyle = "#040814";
      ctx.fillText(c.code, c.x, c.y + 0.5);
      ctx.restore();
    }

    // Lasers
    for (const l of lasers) {
      ctx.strokeStyle = "#ffd600"; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(l.x, l.y - 14); ctx.lineTo(l.x, l.y + 6); ctx.stroke();
    }

    // Paddle
    const pCol = timers.laser > 0 ? "#ff6d00" : timers.catch > 0 ? "#39ff14" : timers.fireball > 0 ? "#ffd600" : "#00e5ff";
    ctx.save();
    ctx.shadowColor = pCol; ctx.shadowBlur = 16;
    ctx.fillStyle = "#0f1e3d"; ctx.strokeStyle = pCol; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(paddle.x - paddle.w / 2, paddle.y - paddle.h / 2, paddle.w, paddle.h, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(paddle.x - paddle.w * 0.32, paddle.y - 2.5, paddle.w * 0.64, 5);
    if (timers.laser > 0) {
      ctx.fillStyle = "#ff6d00";
      ctx.fillRect(paddle.x - paddle.w * 0.42 - 3, paddle.y - 14, 6, 8);
      ctx.fillRect(paddle.x + paddle.w * 0.42 - 3, paddle.y - 14, 6, 8);
    }
    ctx.restore();

    // Balls
    for (const b of balls) {
      const col = b.fire ? "#ff6d00" : "#00e5ff";
      b.trail.forEach(([tx, ty], i) => {
        ctx.fillStyle = col;
        ctx.globalAlpha = ((i + 1) / (b.trail.length + 1)) * 0.4;
        ctx.beginPath(); ctx.arc(tx, ty, b.r * (0.4 + 0.5 * (i / b.trail.length)), 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.shadowColor = col; ctx.shadowBlur = 14;
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.55, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Sparks & popups
    for (const s of sparks) {
      ctx.globalAlpha = Math.max(0, s.life * 2);
      ctx.fillStyle = s.color;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.sz, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.font = "900 17px system-ui"; ctx.textAlign = "center";
    for (const p of popups) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;

    if (state === "playing" && balls.some(b => b.stuck)) {
      ctx.fillStyle = "rgba(0, 229, 255, 0.85)";
      ctx.font = "800 14px system-ui";
      ctx.fillText(touchMode ? "TAP TO LAUNCH" : "CLICK OR PRESS SPACE TO LAUNCH", W / 2, paddle.y - 62);
    }
    ctx.restore();
  }

  // Controls
  function moveToClientX(clientX) {
    const r = canvas.getBoundingClientRect();
    const x = ((clientX - r.left) / r.width) * W;
    paddle.x = Math.max(paddle.w / 2 + 10, Math.min(W - paddle.w / 2 - 10, x));
  }
  canvas.addEventListener("pointermove", e => { if (state === "playing") moveToClientX(e.clientX); });
  canvas.addEventListener("pointerdown", e => {
    if (e.pointerType === "touch" && !touchMode) { touchMode = true; updatePaddleLift(); }
    if (state === "playing") {
      moveToClientX(e.clientX);
      launchOrFire();
    }
  });

  document.addEventListener("keydown", e => {
    keys[e.key] = true;
    if (e.code === "Space" || e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (state === "playing") launchOrFire();
      else startGame();
    }
  }, { passive: false });
  document.addEventListener("keyup", e => { keys[e.key] = false; });

  btnStart.addEventListener("click", startGame);

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.04, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }
  updatePaddleLift();
  loadLevel(1);
  requestAnimationFrame(loop);
})();

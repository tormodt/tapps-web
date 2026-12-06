(() => {
  const W = 320, H = 180;
  const AIR = 0, DIRT = 1, STEEL = 2, BRIDGE = 3, HAZARD = 4;
  const SKILLS = ["CLIMBER","FLOATER","BOMBER","BLOCKER","BUILDER","BASHER","MINER","DIGGER"];
  const RELEASE_SKILLS = ["BOMBER","BUILDER","BASHER","MINER","DIGGER"];
  const LABELS = { CLIMBER:"CLIMB", FLOATER:"FLOAT", BOMBER:"BOMB", BLOCKER:"BLOCK", BUILDER:"BUILD", BASHER:"BASH", MINER:"MINE", DIGGER:"DIG" };
  const COLORS = { CLIMBER:"#c084fc", FLOATER:"#f472b6", BOMBER:"#fb7185", BLOCKER:"#f472b6", BUILDER:"#fbbf24", BASHER:"#22d3ee", MINER:"#fbbf24", DIGGER:"#34d399" };
  const ICONS = {
    CLIMBER: `<svg viewBox="0 0 24 24"><path d="M12 19V5"/><path d="M6 11l6-6 6 6"/><path d="M19 4v16"/></svg>`,
    FLOATER: `<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 0 1 16 0Z"/><path d="M6 12l6 8 6-8"/><circle cx="12" cy="20" r="1.5"/></svg>`,
    BOMBER: `<svg viewBox="0 0 24 24"><circle cx="11" cy="14" r="6"/><path d="M15 9l3-3"/><path d="M19 4l1 1M20 7h1M17 3v1"/></svg>`,
    BLOCKER: `<svg viewBox="0 0 24 24"><circle cx="12" cy="6" r="2.5"/><path d="M4 12h16"/><path d="M12 9v7"/><path d="M9 20l3-4 3 4"/></svg>`,
    BUILDER: `<svg viewBox="0 0 24 24"><path d="M3 19h5v-4h5v-4h5V7h3"/></svg>`,
    BASHER: `<svg viewBox="0 0 24 24"><path d="M4 12h15"/><path d="M13 6l6 6-6 6"/></svg>`,
    MINER: `<svg viewBox="0 0 24 24"><path d="M5 5l14 14"/><path d="M19 11v8h-8"/></svg>`,
    DIGGER: `<svg viewBox="0 0 24 24"><path d="M12 4v15"/><path d="M6 13l6 6 6-6"/></svg>`
  };

  const LEVELS = [
    { title:"JUST DIG!", total:12, req:8, time:150, sx:95, sy:26, ex:220, ey:148, rate:1.6,
      skills:{DIGGER:10,BUILDER:4,BLOCKER:2,FLOATER:4},
      boxes:[[30,68,260,20,DIRT],[20,148,280,26,DIRT],[20,68,12,80,STEEL],[288,68,12,80,STEEL]] },
    { title:"NEON DROP", total:14, req:10, time:160, sx:64, sy:22, ex:250, ey:152, rate:1.5,
      skills:{FLOATER:14,BLOCKER:3,BUILDER:4,DIGGER:2},
      boxes:[[32,54,96,16,DIRT],[128,152,170,24,DIRT],[20,54,12,120,STEEL],[294,40,12,136,STEEL]] },
    { title:"BRIDGE GAP", total:15, req:11, time:180, sx:56, sy:34, ex:268, ey:126, rate:1.5,
      skills:{BUILDER:10,BLOCKER:4,BOMBER:2,FLOATER:4},
      boxes:[[20,126,98,26,DIRT],[182,126,118,26,DIRT],[118,162,64,18,HAZARD],[14,40,12,112,STEEL],[294,40,12,112,STEEL]] },
    { title:"WALL BREAKER", total:16, req:12, time:180, sx:56, sy:44, ex:268, ey:142, rate:1.4,
      skills:{BASHER:8,BLOCKER:4,BOMBER:3,BUILDER:4},
      boxes:[[20,142,280,28,DIRT],[132,64,34,78,DIRT],[206,78,28,64,DIRT],[14,44,12,126,STEEL],[294,44,12,126,STEEL]] },
    { title:"MINE SHAFT", total:16, req:12, time:190, sx:62, sy:24, ex:256, ey:152, rate:1.4,
      skills:{MINER:8,DIGGER:4,BASHER:4,BUILDER:5,BLOCKER:4},
      boxes:[[24,62,140,32,DIRT],[120,94,120,28,DIRT],[24,152,272,24,DIRT],[16,40,10,136,STEEL],[294,40,10,136,STEEL]] },
    { title:"NEON CITADEL", total:20, req:15, time:240, sx:50, sy:22, ex:272, ey:148, rate:1.25,
      skills:{CLIMBER:6,FLOATER:6,BOMBER:4,BLOCKER:5,BUILDER:14,BASHER:6,MINER:5,DIGGER:5},
      boxes:[[22,62,92,16,DIRT],[148,86,68,18,DIRT],[22,148,106,26,DIRT],[182,148,116,26,DIRT],[128,164,54,16,HAZARD],[212,96,24,52,DIRT],[14,22,10,152,STEEL],[296,22,10,152,STEEL]] },
  ];

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovDesc = document.getElementById("ovDesc");
  const btnStart = document.getElementById("btnStart");
  const hudLvl = document.getElementById("hudLvl");
  const hudSaved = document.getElementById("hudSaved");
  const hudTime = document.getElementById("hudTime");
  const hudScore = document.getElementById("hudScore");
  const btnFF = document.getElementById("btnFF");
  const btnRestart = document.getElementById("btnRestart");
  const btnMute = document.getElementById("btnMute");
  const skillbar = document.getElementById("skillbar");

  let terrain = new Uint8Array(W * H);
  let crew = [], particles = [];
  let levelIdx = 0, score = 0, spawned = 0, saved = 0, spawnTimer = 0.5, timeLeft = 150;
  let state = "menu", fastForward = false, muted = loadMuted(), selectedSkill = "DIGGER";
  let counts = {}, tick = 0, nextId = 1, audioCtx = null;

  function loadMuted() {
    try { return localStorage.getItem("buildercrew_muted") === "1"; } catch (_) { return false; }
  }
  function saveMuted(v) {
    try { localStorage.setItem("buildercrew_muted", v ? "1" : "0"); } catch (_) {}
  }

  function beep(freq, dur = 0.06, type = "square", vol = 0.07) {
    if (muted) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(vol, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + dur);
    } catch (_) {}
  }

  function matAt(x, y) {
    x |= 0; y |= 0;
    if (x < 0 || x >= W || y < 0 || y >= H) return AIR;
    return terrain[y * W + x];
  }
  function setMat(x, y, m) {
    x |= 0; y |= 0;
    if (x >= 0 && x < W && y >= 0 && y < H) terrain[y * W + x] = m;
  }
  function isSolid(x, y) { const m = matAt(x, y); return m === DIRT || m === STEEL || m === BRIDGE; }

  function loadLevel(idx) {
    levelIdx = idx % LEVELS.length;
    const lvl = LEVELS[levelIdx];
    terrain.fill(AIR);
    for (const [bx, by, bw, bh, mat] of lvl.boxes) {
      for (let y = Math.max(0, by); y < Math.min(H, by + bh); y++) {
        for (let x = Math.max(0, bx); x < Math.min(W, bx + bw); x++) terrain[y * W + x] = mat;
      }
    }
    crew = []; particles = []; counts = {};
    for (const s of SKILLS) counts[s] = lvl.skills[s] || 0;
    selectedSkill = SKILLS.find(s => counts[s] > 0) || "BUILDER";
    spawned = 0; saved = 0; spawnTimer = 0.5; timeLeft = lvl.time; nextId = 1;
    fastForward = false; btnFF.classList.remove("active");
    state = "playing";
    overlay.classList.add("hidden");
    renderSkillbar(); updateHud();
  }

  function renderSkillbar() {
    skillbar.innerHTML = "";
    for (const s of SKILLS) {
      const b = document.createElement("button");
      b.className = "skill-btn" + (selectedSkill === s ? " selected" : "");
      b.style.setProperty("--accent", COLORS[s]);
      b.innerHTML = `${ICONS[s]}<span class="name">${LABELS[s]}</span><span class="cnt">${counts[s] || 0}</span>`;
      b.onclick = () => { selectedSkill = s; renderSkillbar(); };
      skillbar.appendChild(b);
    }
  }

  function updateHud() {
    const lvl = LEVELS[levelIdx];
    hudLvl.textContent = `LVL ${levelIdx + 1}: ${lvl.title}`;
    hudSaved.textContent = `SAVED ${saved}/${lvl.req}`;
    hudTime.textContent = `${Math.ceil(timeLeft)}s`;
    hudScore.textContent = `SCORE ${score}`;
  }

  function burst(x, y, color, n = 10) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 18 + Math.random() * 50;
      particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 15, life: 0.45, color });
    }
  }

  function assignAt(wx, wy) {
    if (state !== "playing" || (counts[selectedSkill] || 0) <= 0) return;
    let best = null, bestD = 22;
    for (const c of crew) {
      if (c.act === "SAVED" || c.act === "DEAD") continue;
      const d = Math.hypot(c.x - wx, (c.y - 6) - wy);
      if (d < bestD) { bestD = d; best = c; }
    }
    if (!best) return;
    let ok = false;
    if (selectedSkill === "CLIMBER" && !best.climber) { best.climber = true; ok = true; }
    else if (selectedSkill === "FLOATER" && !best.floater) { best.floater = true; ok = true; }
    else if (selectedSkill === "BOMBER" && best.bomb < 0) { best.bomb = 3.0; ok = true; }
    else if (selectedSkill === "BLOCKER" && best.act !== "BLOCKING" && best.act !== "FALLING") { best.act = "BLOCKING"; ok = true; }
    else if (selectedSkill === "BUILDER" && best.act !== "BUILDING" && best.act !== "FALLING") { best.act = "BUILDING"; best.steps = 12; best.t = 0; ok = true; }
    else if (selectedSkill === "BASHER" && best.act !== "BASHING" && best.act !== "FALLING") { best.act = "BASHING"; best.t = 0; ok = true; }
    else if (selectedSkill === "MINER" && best.act !== "MINING" && best.act !== "FALLING") { best.act = "MINING"; best.t = 0; ok = true; }
    else if (selectedSkill === "DIGGER" && best.act !== "DIGGING" && best.act !== "FALLING") { best.act = "DIGGING"; best.t = 0; ok = true; }
    if (ok) {
      counts[selectedSkill]--;
      beep(780, 0.06);
      burst(best.x, best.y - 6, "#22d3ee", 8);
      renderSkillbar();
    }
  }

  function step(rawDt) {
    if (state !== "playing") return;
    const dt = Math.min(0.05, rawDt) * (fastForward ? 2.2 : 1);
    tick++;
    timeLeft = Math.max(0, timeLeft - dt);
    const lvl = LEVELS[levelIdx];

    if (spawned < lvl.total) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnTimer = lvl.rate;
        spawned++;
        crew.push({ id: nextId++, x: lvl.sx, y: lvl.sy, dir: 1, act: "FALLING", fallY: lvl.sy, climber: false, floater: false, bomb: -1, steps: 0, t: 0, anim: 0 });
      }
    }

    for (const c of crew) {
      if (c.act === "SAVED" || c.act === "DEAD") continue;
      c.anim += dt * 8;
      if (c.bomb >= 0) {
        c.bomb -= dt;
        if (c.bomb <= 0) {
          for (let dy = -13; dy <= 13; dy++) for (let dx = -13; dx <= 13; dx++) {
            if (dx * dx + dy * dy <= 169) {
              const m = matAt(c.x + dx, c.y - 4 + dy);
              if (m === DIRT || m === BRIDGE) setMat(c.x + dx, c.y - 4 + dy, AIR);
            }
          }
          c.act = "DEAD"; beep(120, 0.16); burst(c.x, c.y - 4, "#f472b6", 18); continue;
        }
      }
      if (Math.hypot(c.x - lvl.ex, c.y - lvl.ey) < 10 && c.act !== "FALLING") {
        c.act = "SAVED"; saved++; score += 100; beep(880, 0.09); burst(c.x, c.y - 6, "#34d399", 12); continue;
      }
      if (c.x < 2 || c.x >= W - 2 || c.y >= H - 2 || matAt(c.x, c.y) === HAZARD) {
        c.act = "DEAD"; beep(180, 0.12); burst(c.x, c.y - 4, "#fb7185", 10); continue;
      }

      if (c.act === "FALLING" || c.act === "FLOATING") {
        if (c.floater && c.y - c.fallY > 10) c.act = "FLOATING";
        c.y += (c.act === "FLOATING" ? 24 : 72) * dt;
        if (isSolid(c.x, c.y)) {
          while (c.y > 4 && isSolid(c.x, c.y - 1)) c.y -= 1;
          if (c.act === "FALLING" && c.y - c.fallY > 48) { c.act = "DEAD"; beep(160, 0.12); burst(c.x, c.y - 4, "#fb7185", 10); }
          else c.act = "WALKING";
        }
      } else if (c.act === "WALKING") {
        for (const o of crew) {
          if (o.id !== c.id && o.act === "BLOCKING" && Math.abs(o.x - c.x) < 7 && Math.abs(o.y - c.y) < 10) {
            if ((c.dir > 0 && o.x > c.x) || (c.dir < 0 && o.x < c.x)) c.dir = -c.dir;
          }
        }
        const nx = c.x + c.dir * 22 * dt;
        if (!isSolid(nx, c.y) && !isSolid(nx, c.y + 1)) {
          c.x = nx;
          let drop = false;
          for (let d = 1; d <= 4; d++) if (isSolid(nx, c.y + d)) { c.y = (c.y | 0) + d; drop = true; break; }
          if (!drop) { c.act = "FALLING"; c.fallY = c.y; }
        } else {
          let up = false;
          for (let s = 1; s <= 5; s++) if (!isSolid(nx, c.y - s) && !isSolid(nx, c.y - s - 4)) { c.x = nx; c.y -= s; up = true; break; }
          if (!up) { if (c.climber) c.act = "CLIMBING"; else c.dir = -c.dir; }
        }
      } else if (c.act === "CLIMBING") {
        c.y -= 24 * dt;
        if (isSolid(c.x, c.y - 9)) { c.dir = -c.dir; c.act = "FALLING"; c.fallY = c.y; }
        else if (!isSolid(c.x + c.dir * 3, c.y - 2)) { c.x += c.dir * 4; c.act = "WALKING"; }
      } else if (c.act === "BLOCKING") {
        if (!isSolid(c.x, c.y + 1)) { c.act = "FALLING"; c.fallY = c.y; }
      } else if (c.act === "BUILDING") {
        c.t += dt;
        if (c.t >= 0.34) {
          c.t = 0;
          const bx = (c.x + c.dir * 2) | 0, by = (c.y | 0) - 1;
          for (let dx = 0; dx <= 6; dx++) {
            const px = bx + dx * c.dir;
            if (matAt(px, by) === AIR) setMat(px, by, BRIDGE);
            if (matAt(px, by - 1) === AIR) setMat(px, by - 1, BRIDGE);
          }
          beep(480, 0.04, "sine");
          c.x += c.dir * 4; c.y -= 2; c.steps--;
          if (c.steps <= 0 || isSolid(c.x, c.y - 8)) { if (isSolid(c.x, c.y - 8)) c.dir = -c.dir; c.act = "WALKING"; }
        }
      } else if (c.act === "BASHING") {
        c.t += dt;
        if (c.t >= 0.14) {
          c.t = 0; let dug = false, steel = false;
          for (let dx = 0; dx <= 4; dx++) for (let dy = 0; dy <= 10; dy++) {
            const px = (c.x + c.dir * (2 + dx)) | 0, py = (c.y | 0) - dy;
            const m = matAt(px, py);
            if (m === STEEL) steel = true;
            else if (m === DIRT || m === BRIDGE) { setMat(px, py, AIR); dug = true; }
          }
          if (steel) { c.dir = -c.dir; c.act = "WALKING"; }
          else if (dug) { c.x += c.dir * 2.5; beep(180, 0.04); }
          else c.act = "WALKING";
          if (!isSolid(c.x, c.y + 1)) { c.act = "FALLING"; c.fallY = c.y; }
        }
      } else if (c.act === "MINING") {
        c.t += dt;
        if (c.t >= 0.16) {
          c.t = 0; let dug = false, steel = false;
          for (let dx = -1; dx <= 4; dx++) for (let dy = -9; dy <= 2; dy++) {
            const px = (c.x + c.dir * (2 + dx)) | 0, py = (c.y | 0) + 1 + dy;
            const m = matAt(px, py);
            if (m === STEEL) steel = true;
            else if (m === DIRT || m === BRIDGE) { setMat(px, py, AIR); dug = true; }
          }
          if (steel) { c.dir = -c.dir; c.act = "WALKING"; }
          else if (dug) { c.x += c.dir * 2.2; c.y += 1.6; beep(170, 0.04); }
          else c.act = "WALKING";
        }
      } else if (c.act === "DIGGING") {
        c.t += dt;
        if (c.t >= 0.14) {
          c.t = 0; let dug = false, steel = false;
          for (let dx = -5; dx <= 5; dx++) for (let dy = 0; dy <= 2; dy++) {
            const m = matAt(c.x + dx, c.y + dy);
            if (m === STEEL) steel = true;
            else if (m === DIRT || m === BRIDGE) { setMat(c.x + dx, c.y + dy, AIR); dug = true; }
          }
          if (steel) c.act = "WALKING";
          else if (dug) { c.y += 2; beep(160, 0.04); }
          else { c.act = "FALLING"; c.fallY = c.y; }
        }
      }
    }

    particles = particles.filter(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt; p.life -= dt; return p.life > 0; });

    const alive = crew.filter(c => c.act !== "SAVED" && c.act !== "DEAD");
    const active = alive.length;
    // Only blockers left and no skill that could release them (bomb/build/bash/mine/dig) -> level ends
    const stuckBlockers = spawned >= lvl.total && active > 0 &&
      alive.every(c => c.act === "BLOCKING" && c.bomb < 0) &&
      !RELEASE_SKILLS.some(s => (counts[s] || 0) > 0);
    if ((spawned >= lvl.total && active === 0) || stuckBlockers || timeLeft <= 0) {
      if (saved >= lvl.req) {
        score += Math.ceil(timeLeft) * 5 + saved * 50;
        state = "cleared";
        ovTitle.textContent = levelIdx + 1 < LEVELS.length ? "LEVEL CLEARED!" : "ALL LEVELS CLEARED!";
        ovDesc.textContent = `Saved ${saved}/${lvl.req} crew • Score: ${score}`;
        btnStart.textContent = levelIdx + 1 < LEVELS.length ? `▶ NEXT LEVEL (${levelIdx + 2})` : "▶ PLAY AGAIN";
        overlay.classList.remove("hidden");
      } else {
        state = "failed";
        ovTitle.textContent = "MISSION FAILED";
        ovDesc.textContent = `Saved ${saved}/${lvl.req} crew. Try a different skill combination!`;
        btnStart.textContent = "↻ RETRY LEVEL";
        overlay.classList.remove("hidden");
      }
    }
    updateHud();
  }

  const terrainCanvas = document.createElement("canvas");
  terrainCanvas.width = W;
  terrainCanvas.height = H;
  const tctx = terrainCanvas.getContext("2d");
  const imgData = tctx.createImageData(W, H);

  let viewRect = { ox: 0, oy: 0, sw: W, sh: H, sx: 1, sy: 1 };
  function resizeHiDpi() {
    const stage = document.getElementById("stage");
    const cw = Math.max(320, stage ? stage.clientWidth : window.innerWidth);
    const ch = Math.max(180, stage ? stage.clientHeight : window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const scale = Math.min(cw / W, ch / H);
    const sw = W * scale, sh = H * scale;
    viewRect = { ox: (cw - sw) / 2, oy: (ch - sh) / 2, sw, sh, sx: scale, sy: scale };
  }
  resizeHiDpi();
  window.addEventListener("resize", resizeHiDpi);
  if (typeof ResizeObserver !== "undefined" && document.getElementById("stage")) {
    new ResizeObserver(resizeHiDpi).observe(document.getElementById("stage"));
  }

  function starCount(cw, ch, sw, sh) {
    return Math.max(46, Math.min(160, Math.round(46 * (cw * ch) / Math.max(1, sw * sh))));
  }
  const SKYLINE = [
    [0.02, 0.08, 0.24], [0.11, 0.07, 0.34], [0.19, 0.09, 0.20], [0.30, 0.06, 0.38],
    [0.38, 0.10, 0.26], [0.51, 0.07, 0.42], [0.60, 0.09, 0.28], [0.71, 0.08, 0.36],
    [0.81, 0.07, 0.25], [0.90, 0.08, 0.32]
  ];
  let hoverWorld = null;

  function draw() {
    const cw = canvas.width / Math.min(window.devicePixelRatio || 1, 2);
    const ch = canvas.height / Math.min(window.devicePixelRatio || 1, 2);
    const { ox, oy, sw, sh, sx, sy } = viewRect;

    // 1. Rich Cyberpunk Starfield + Distant Skyline + Neon Grid
    const bg = ctx.createLinearGradient(0, 0, 0, ch);
    bg.addColorStop(0, "#030712"); bg.addColorStop(0.55, "#0a1328"); bg.addColorStop(1, "#0d081d");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, cw, ch);

    // Background spans the whole stage (no empty bands on wide/tall screens); sized in world units
    for (let i = 0; i < starCount(cw, ch, sw, sh); i++) {
      const hx = ((i * 7349 + 113) % 1000) / 1000, hy = ((i * 4271 + 577) % 1000) / 1000;
      const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(tick * 0.05 + i * 0.7));
      ctx.fillStyle = `rgba(226, 232, 240, ${a})`;
      ctx.beginPath(); ctx.arc(hx * cw, hy * (oy + sh * 0.62), (0.45 + (i % 3) * 0.22) * sx, 0, Math.PI * 2); ctx.fill();
    }

    // Distant neon skyline, tiled across the full width and anchored to the world floor
    const floorY = oy + sh;
    for (let tileX = ox - sw * Math.ceil(ox / sw); tileX < cw; tileX += sw) {
      for (const [bx, bw, bh] of SKYLINE) {
        const rx = tileX + bx * sw, rw = bw * sw, rh = bh * sh, ry = floorY - rh;
        if (rx > cw || rx + rw < 0) continue;
        ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeStyle = "rgba(34, 211, 238, 0.14)";
        ctx.lineWidth = 1;
        ctx.strokeRect(rx, ry, rw, rh);
      }
    }
    if (floorY < ch) {
      const gg = ctx.createLinearGradient(0, floorY, 0, ch);
      gg.addColorStop(0, "#0b1222"); gg.addColorStop(1, "#05080f");
      ctx.fillStyle = gg; ctx.fillRect(0, floorY, cw, ch - floorY);
    }

    // Subtle cyber grid aligned to the world origin
    ctx.strokeStyle = "rgba(34, 211, 238, 0.05)";
    ctx.lineWidth = 1;
    const gstep = 20 * sx;
    for (let gx = ox % gstep; gx < cw; gx += gstep) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, ch); ctx.stroke(); }
    for (let gy = oy % gstep; gy < ch; gy += gstep) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(cw, gy); ctx.stroke(); }

    ctx.save();
    ctx.translate(ox, oy);

    // 2. Stratified Destructible Terrain
    const data = imgData.data;
    for (let y = 0; y < H; y++) {
      const gridY = (y % 10 === 0);
      const strata = ((y >> 2) & 1) === 0;
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const m = terrain[y * W + x];
        if (m === AIR) {
          data[i] = 0; data[i + 1] = 0; data[i + 2] = 0; data[i + 3] = 0;
        } else if (m === DIRT) {
          const top = y > 0 && terrain[(y - 1) * W + x] === AIR;
          const subTop = y > 1 && terrain[(y - 2) * W + x] === AIR;
          if (top) { data[i] = 56; data[i + 1] = 232; data[i + 2] = 250; data[i + 3] = 255; }
          else if (subTop) { data[i] = 14; data[i + 1] = 116; data[i + 2] = 144; data[i + 3] = 255; }
          else if (gridY || x % 14 === 0) { data[i] = 30; data[i + 1] = 58; data[i + 2] = 95; data[i + 3] = 255; }
          else if (strata) { data[i] = 18; data[i + 1] = 38; data[i + 2] = 68; data[i + 3] = 255; }
          else { data[i] = 12; data[i + 1] = 28; data[i + 2] = 52; data[i + 3] = 255; }
        } else if (m === STEEL) {
          const b = (x % 8 === 0 || y % 8 === 0);
          const rivet = (x % 8 === 4 && y % 8 === 4);
          if (rivet) { data[i] = 148; data[i + 1] = 163; data[i + 2] = 184; data[i + 3] = 255; }
          else if (b) { data[i] = 100; data[i + 1] = 116; data[i + 2] = 139; data[i + 3] = 255; }
          else { data[i] = 30; data[i + 1] = 41; data[i + 2] = 59; data[i + 3] = 255; }
        } else if (m === BRIDGE) {
          const hi = (y & 1) === 0;
          data[i] = 251; data[i + 1] = hi ? 210 : 165; data[i + 2] = hi ? 60 : 20; data[i + 3] = 255;
        } else if (m === HAZARD) {
          const w = ((x + tick) >> 2) & 1;
          data[i] = 251; data[i + 1] = w ? 113 : 160; data[i + 2] = w ? 133 : 60; data[i + 3] = 255;
        }
      }
    }
    tctx.putImageData(imgData, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(terrainCanvas, 0, 0, sw, sh);
    ctx.imageSmoothingEnabled = true;

    const lvl = LEVELS[levelIdx];
    // 3. Glowing Drop-Pod Spawn Hatch + Tractor Beam
    const hx = lvl.sx * sx, hy = (lvl.sy - 6) * sy, hw = 26 * sx, hh = 8 * sy;
    const beamGrad = ctx.createLinearGradient(0, hy + hh, 0, hy + hh + 24 * sy);
    beamGrad.addColorStop(0, "rgba(34, 211, 238, 0.28)");
    beamGrad.addColorStop(1, "rgba(34, 211, 238, 0)");
    ctx.fillStyle = beamGrad;
    ctx.fillRect(hx - hw * 0.34, hy + hh, hw * 0.68, 24 * sy);
    ctx.fillStyle = "#0f172a";
    ctx.strokeStyle = "#22d3ee"; ctx.lineWidth = Math.max(1.8, 1.8 * sx);
    ctx.beginPath(); ctx.roundRect(hx - hw / 2, hy, hw, hh, 3 * sx); ctx.fill(); ctx.stroke();

    // 4. Swirling Neon Vortex Exit Portal
    const ex = lvl.ex * sx, ey = lvl.ey * sy, pw = 18 * sx, ph = 22 * sy;
    const pulse = 0.75 + 0.25 * Math.sin(tick * 0.14);
    ctx.fillStyle = `rgba(52, 211, 153, ${0.22 * pulse})`;
    ctx.beginPath(); ctx.arc(ex, ey - ph * 0.5, 22 * sx, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = `rgba(52, 211, 153, ${0.38 * pulse})`;
    ctx.beginPath(); ctx.roundRect(ex - pw * 0.38, ey - ph * 0.86, pw * 0.76, ph * 0.86, pw * 0.38); ctx.fill();
    ctx.strokeStyle = "#34d399"; ctx.lineWidth = Math.max(2, 2.2 * sx);
    ctx.beginPath(); ctx.roundRect(ex - pw / 2, ey - ph, pw, ph, pw / 2); ctx.stroke();
    ctx.strokeStyle = "rgba(167, 243, 208, 0.8)"; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(ex, ey - ph * 0.45, (4 + 2 * pulse) * sx, tick * 0.1, tick * 0.1 + 4.4); ctx.stroke();

    // 5. Hover target reticle on closest crew trooper
    let hovered = null;
    if (hoverWorld && state === "playing") {
      let bestD = 22;
      for (const c of crew) {
        if (c.act === "SAVED" || c.act === "DEAD") continue;
        const d = Math.hypot(c.x - hoverWorld.x, (c.y - 6) - hoverWorld.y);
        if (d < bestD) { bestD = d; hovered = c; }
      }
    }
    if (hovered) {
      ctx.strokeStyle = COLORS[selectedSkill] || "#fbbf24";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hovered.x * sx, (hovered.y - 6) * sy, 10 * sx, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 5. Crisp High-DPI Neon Crew Troopers (identical to Android mobile!)
    ctx.lineCap = "round";
    for (const c of crew) {
      if (c.act === "SAVED" || c.act === "DEAD") continue;
      const px = c.x * sx, py = c.y * sy;
      const col = c.bomb >= 0 ? "#fb7185" : c.act === "BLOCKING" ? "#f472b6" : c.act === "BUILDING" ? "#fbbf24" : (c.act === "DIGGING" || c.act === "BASHING" || c.act === "MINING") ? "#34d399" : c.climber ? "#c084fc" : "#22d3ee";

      // Soft neon aura
      ctx.fillStyle = col + "33";
      ctx.beginPath(); ctx.arc(px, py - 5 * sy, 7 * sx, 0, Math.PI * 2); ctx.fill();

      // Glowing magenta parachute + cyan shroud lines 
      if (c.act === "FLOATING") {
        const cy = py - 14 * sy, cr = 6.8 * sx;
        ctx.fillStyle = "rgba(244, 114, 182, 0.32)";
        ctx.beginPath(); ctx.ellipse(px, cy, cr, cr * 0.72, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = "#f472b6"; ctx.lineWidth = Math.max(1.6, 1.3 * sx);
        ctx.beginPath(); ctx.ellipse(px, cy, cr, cr * 0.72, 0, Math.PI, 0); ctx.stroke();
        ctx.strokeStyle = "rgba(34, 211, 238, 0.8)"; ctx.lineWidth = Math.max(1, 0.8 * sx);
        ctx.beginPath();
        ctx.moveTo(px - cr * 0.75, cy); ctx.lineTo(px, py - 7.5 * sy);
        ctx.moveTo(px + cr * 0.75, cy); ctx.lineTo(px, py - 7.5 * sy);
        ctx.stroke();
      }

      const stride = (c.act === "WALKING" || c.act === "CLIMBING") ? Math.sin(c.anim) * 2.2 * sx : 0;
      const hipY = py - 3.5 * sy, shY = py - 7.5 * sy;

      // Legs
      ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.5, 1.5 * sx);
      ctx.beginPath();
      ctx.moveTo(px, hipY); ctx.lineTo(px - stride, py);
      ctx.moveTo(px, hipY); ctx.lineTo(px + stride, py);
      ctx.stroke();

      // Torso
      ctx.lineWidth = Math.max(2, 2.0 * sx);
      ctx.beginPath(); ctx.moveTo(px, shY); ctx.lineTo(px, hipY); ctx.stroke();

      // Arms
      if (c.act === "BLOCKING") {
        ctx.strokeStyle = "#f472b6"; ctx.lineWidth = Math.max(1.6, 1.7 * sx);
        ctx.beginPath(); ctx.moveTo(px - 4.5 * sx, shY + sy); ctx.lineTo(px + 4.5 * sx, shY + sy); ctx.stroke();
      } else if (c.act === "BUILDING" || c.act === "BASHING" || c.act === "MINING" || c.act === "DIGGING") {
        const swing = Math.sin(c.anim * 2) * 2 * sy;
        ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = Math.max(1.5, 1.4 * sx);
        ctx.beginPath(); ctx.moveTo(px, shY + sy); ctx.lineTo(px + c.dir * 4 * sx, shY + sy + swing); ctx.stroke();
      } else {
        ctx.strokeStyle = col; ctx.lineWidth = Math.max(1.3, 1.3 * sx);
        ctx.beginPath(); ctx.moveTo(px, shY + sy); ctx.lineTo(px + c.dir * 2.6 * sx, shY + 2.5 * sy); ctx.stroke();
      }

      // Glowing helmet head
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath(); ctx.arc(px, py - 9.8 * sy, 2.3 * sx, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, 0.9 * sx);
      ctx.stroke();

      // Bomber countdown ring
      if (c.bomb >= 0) {
        const pr = (3.5 + Math.sin(c.anim * 3) * 1.2) * sx;
        ctx.strokeStyle = "#fb7185"; ctx.lineWidth = Math.max(1.2, 1.3 * sx);
        ctx.beginPath(); ctx.arc(px, py - 15 * sy, pr, 0, Math.PI * 2); ctx.stroke();
      }
    }

    // 6. Particles
    for (const p of particles) {
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x * sx, p.y * sy, 1.8 * sx, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  canvas.addEventListener("pointermove", e => {
    const r = canvas.getBoundingClientRect();
    hoverWorld = {
      x: (e.clientX - r.left - viewRect.ox) / viewRect.sx,
      y: (e.clientY - r.top - viewRect.oy) / viewRect.sy
    };
  });
  canvas.addEventListener("pointerleave", () => { hoverWorld = null; });
  canvas.addEventListener("pointerdown", e => {
    const r = canvas.getBoundingClientRect();
    const wx = (e.clientX - r.left - viewRect.ox) / viewRect.sx;
    const wy = (e.clientY - r.top - viewRect.oy) / viewRect.sy;
    assignAt(wx, wy);
  });

  btnStart.onclick = () => {
    if (state === "cleared") loadLevel(levelIdx + 1 < LEVELS.length ? levelIdx + 1 : 0);
    else loadLevel(levelIdx);
  };
  btnFF.onclick = () => { fastForward = !fastForward; btnFF.classList.toggle("active", fastForward); };
  btnRestart.onclick = () => loadLevel(levelIdx);
  function syncMuteButton() {
    btnMute.textContent = muted ? "🔇" : "🔊";
    btnMute.setAttribute("aria-label", muted ? "Sound off" : "Sound on");
    btnMute.title = muted ? "Sound off" : "Sound on";
  }
  btnMute.onclick = () => {
    muted = !muted;
    saveMuted(muted);
    if (muted && audioCtx && audioCtx.state === "running") { try { audioCtx.suspend(); } catch (_) {} }
    syncMuteButton();
  };
  syncMuteButton();

  let last = 0;
  function loop(ts) {
    if (last > 0) step((ts - last) / 1000);
    last = ts;
    draw();
    requestAnimationFrame(loop);
  }
  renderSkillbar();
  requestAnimationFrame(loop);
})();

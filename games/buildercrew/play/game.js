(() => {
  const W = 320, H = 180;
  const AIR = 0, DIRT = 1, STEEL = 2, BRIDGE = 3, HAZARD = 4;
  const SKILLS = ["CLIMBER","FLOATER","BOMBER","BLOCKER","BUILDER","BASHER","MINER","DIGGER"];
  const LABELS = { CLIMBER:"CLIMB", FLOATER:"FLOAT", BOMBER:"BOMB", BLOCKER:"BLOCK", BUILDER:"BUILD", BASHER:"BASH", MINER:"MINE", DIGGER:"DIG" };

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
  let state = "menu", fastForward = false, muted = false, selectedSkill = "DIGGER";
  let counts = {}, tick = 0, nextId = 1, audioCtx = null;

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
      b.innerHTML = `<span class="name">${LABELS[s]}</span><span class="cnt">${counts[s] || 0}</span>`;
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
    else if (selectedSkill === "BUILDER" && best.act !== "BUILDING" && best.act !== "FALLING" && best.act !== "BLOCKING") { best.act = "BUILDING"; best.steps = 12; best.t = 0; ok = true; }
    else if (selectedSkill === "BASHER" && best.act !== "BASHING" && best.act !== "FALLING" && best.act !== "BLOCKING") { best.act = "BASHING"; best.t = 0; ok = true; }
    else if (selectedSkill === "MINER" && best.act !== "MINING" && best.act !== "FALLING" && best.act !== "BLOCKING") { best.act = "MINING"; best.t = 0; ok = true; }
    else if (selectedSkill === "DIGGER" && best.act !== "DIGGING" && best.act !== "FALLING" && best.act !== "BLOCKING") { best.act = "DIGGING"; best.t = 0; ok = true; }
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

    const active = crew.filter(c => c.act !== "SAVED" && c.act !== "DEAD").length;
    if ((spawned >= lvl.total && active === 0) || timeLeft <= 0) {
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

  const imgData = ctx.createImageData(W, H);
  function draw() {
    const data = imgData.data;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const m = terrain[y * W + x];
        if (m === AIR) {
          const grid = (x % 20 === 0 || y % 20 === 0);
          data[i] = grid ? 12 : 6; data[i + 1] = grid ? 28 : 11; data[i + 2] = grid ? 50 : 24; data[i + 3] = 255;
        } else if (m === DIRT) {
          const top = y > 0 && terrain[(y - 1) * W + x] === AIR;
          if (top) { data[i] = 34; data[i + 1] = 211; data[i + 2] = 238; data[i + 3] = 255; }
          else { data[i] = 15; data[i + 1] = 33; data[i + 2] = 59; data[i + 3] = 255; }
        } else if (m === STEEL) {
          const b = (x % 8 === 0 || y % 8 === 0);
          data[i] = b ? 100 : 30; data[i + 1] = b ? 116 : 41; data[i + 2] = b ? 139 : 59; data[i + 3] = 255;
        } else if (m === BRIDGE) {
          data[i] = 251; data[i + 1] = 191; data[i + 2] = 36; data[i + 3] = 255;
        } else if (m === HAZARD) {
          const w = ((x + tick) >> 2) & 1;
          data[i] = 251; data[i + 1] = w ? 113 : 146; data[i + 2] = w ? 133 : 60; data[i + 3] = 255;
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);

    const lvl = LEVELS[levelIdx];
    // Spawn hatch
    ctx.fillStyle = "#22d3ee";
    ctx.fillRect(lvl.sx - 12, lvl.sy - 6, 24, 6);
    // Exit portal
    ctx.strokeStyle = "#34d399"; ctx.lineWidth = 2;
    ctx.strokeRect(lvl.ex - 7, lvl.ey - 18, 14, 18);
    ctx.fillStyle = "rgba(52,211,153,0.3)";
    ctx.fillRect(lvl.ex - 5, lvl.ey - 16, 10, 16);

    // Neon crew troopers
    for (const c of crew) {
      if (c.act === "SAVED" || c.act === "DEAD") continue;
      const col = c.bomb >= 0 ? "#fb7185" : c.act === "BLOCKING" ? "#f472b6" : c.act === "BUILDING" ? "#fbbf24" : (c.act === "DIGGING" || c.act === "BASHING" || c.act === "MINING") ? "#34d399" : "#22d3ee";
      if (c.act === "FLOATING") {
        ctx.fillStyle = "#f472b6";
        ctx.beginPath(); ctx.arc(c.x, c.y - 14, 6, Math.PI, 0); ctx.fill();
      }
      ctx.strokeStyle = col; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(c.x, c.y - 7); ctx.lineTo(c.x, c.y - 3); ctx.stroke();
      const s = c.act === "WALKING" ? Math.sin(c.anim) * 2 : 1;
      ctx.beginPath(); ctx.moveTo(c.x, c.y - 3); ctx.lineTo(c.x - s, c.y); ctx.moveTo(c.x, c.y - 3); ctx.lineTo(c.x + s, c.y); ctx.stroke();
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath(); ctx.arc(c.x, c.y - 9.5, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    for (const p of particles) {
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
    }
  }

  canvas.addEventListener("pointerdown", e => {
    const r = canvas.getBoundingClientRect();
    const scale = Math.min(r.width / W, r.height / H);
    const ox = (r.width - W * scale) / 2, oy = (r.height - H * scale) / 2;
    const wx = (e.clientX - r.left - ox) / scale;
    const wy = (e.clientY - r.top - oy) / scale;
    assignAt(wx, wy);
  });

  btnStart.onclick = () => {
    if (state === "cleared") loadLevel(levelIdx + 1 < LEVELS.length ? levelIdx + 1 : 0);
    else loadLevel(levelIdx);
  };
  btnFF.onclick = () => { fastForward = !fastForward; btnFF.classList.toggle("active", fastForward); };
  btnRestart.onclick = () => loadLevel(levelIdx);
  btnMute.onclick = () => { muted = !muted; btnMute.textContent = muted ? "🔇" : "🔊"; };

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

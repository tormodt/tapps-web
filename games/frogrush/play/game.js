(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovDesc = document.getElementById("ovDesc");
  const btnStart = document.getElementById("btnStart");
  const btnMute = document.getElementById("btnMute");
  const hudScore = document.getElementById("hudScore");
  const hudBest = document.getElementById("hudBest");
  const hudLvl = document.getElementById("hudLvl");

  const stage = document.getElementById("stage") || canvas.parentElement;
  const COLS = 19, ROWS = 14, CELL = 40;
  const W = COLS * CELL, H = ROWS * CELL;
  let renderScale = 1;

  function resizeCanvas() {
    const pad = 20;
    const availW = Math.max(260, stage.clientWidth - pad);
    const availH = Math.max(280, stage.clientHeight - pad);
    const scale = Math.min(availW / W, availH / H);
    const displayW = Math.floor(W * scale);
    const displayH = Math.floor(H * scale);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = `${displayW}px`;
    canvas.style.height = `${displayH}px`;
    canvas.width = Math.round(displayW * dpr);
    canvas.height = Math.round(displayH * dpr);
    renderScale = scale * dpr;
  }

  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(resizeCanvas).observe(stage);
  }

  let retroMode = false;
  // Persisted Sound on/off (mutes all WebAudio sound effects and melodies)
  const MUTE_KEY = "tapps_frogrush_muted";
  let muted = localStorage.getItem(MUTE_KEY) === "1";
  let audioCtx = null;

  function beep(freq, dur = 0.08, type = "square", vol = 0.08, delay = 0) {
    if (muted) return;
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const t = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(t); osc.stop(t + dur);
  }

  function playIntro() {
    [262, 330, 392, 523, 392, 523].forEach((f, i) => beep(f, 0.09, "square", 0.07, i * 0.08));
  }

  let bestScore = Number(localStorage.getItem("tapps_frogger_best") || 0);
  let state = "menu";
  let score = 0, lives = 3, level = 1, timeLeft = 45, maxRowReached = 12;
  let frog = { x: 9 * CELL + CELL / 2, y: 12 * CELL + CELL / 2, row: 12, dir: 0 };
  let homes = [false, false, false, false, false];
  let frogsSavedTotal = 0;
  let flyHome = -1, flyTimer = 0;
  let lanes = [];
  let changers = []; // lane-changing motorcycles (road) and speedboats (river)
  let particles = [];
  let flashMsg = "", flashTimer = 0;

  const HOME_COLS = [1.5, 5.25, 9, 12.75, 16.5];

  const FROGS_PER_SPEED_STEP = 5;
  const SPEED_STEP = 1.10;

  function buildLanes() {
    // +10% cumulative speed on all moving parts for every 5 frogs brought across
    const spd = Math.pow(SPEED_STEP, Math.floor(frogsSavedTotal / FROGS_PER_SPEED_STEP));
    // 14 rows: 0 HUD, 1 Homes, 2..6 River (5 lanes), 7 Safe Median, 8..12 Highway (5 lanes), 13 Start bank
    lanes = [
      { row: 2, type: "log", dir: 1, speed: 74 * spd, items: makeItems(4, 138, 210) },
      { row: 3, type: "turtle", dir: -1, speed: 88 * spd, items: makeItems(5, 96, 165, true) },
      { row: 4, type: "log", dir: 1, speed: 112 * spd, items: makeItems(3, 175, 275) },
      { row: 5, type: "croc", dir: -1, speed: 82 * spd, items: makeItems(4, 122, 215) },
      { row: 6, type: "turtle", dir: 1, speed: 70 * spd, items: makeItems(5, 100, 165, true) },
      { row: 8, type: "truck", dir: -1, speed: 76 * spd, items: makeItems(3, 114, 265), color: "#f97316" },
      { row: 9, type: "racer", dir: 1, speed: 152 * spd, items: makeItems(3, 60, 265), color: "#fb7185" },
      { row: 10, type: "car", dir: -1, speed: 98 * spd, items: makeItems(4, 64, 195), color: "#38bdf8" },
      { row: 11, type: "dozer", dir: 1, speed: 66 * spd, items: makeItems(4, 76, 195), color: "#fbbf24" },
      { row: 12, type: "car", dir: -1, speed: 90 * spd, items: makeItems(4, 58, 190), color: "#c084fc" },
    ];
    // Motorcycles (road rows 8..12) and dangerous speedboats (river rows 2..6) swerve to an
    // adjacent lane of the same kind when they reach the middle of the screen.
    changers = [
      makeChanger("moto", 10, 1, 128 * spd, 30, 8, 12),
      makeChanger("boat", 4, -1, 122 * spd, 52, 2, 6),
    ];
    if (level >= 2) changers.push(makeChanger("boat", 3, 1, 136 * spd, 52, 2, 6));
    if (level >= 3) changers.push(makeChanger("moto", 9, -1, 140 * spd, 30, 8, 12));
  }

  function makeChanger(kind, row, dir, speed, w, minRow, maxRow) {
    const x = dir > 0 ? -w - Math.random() * 160 : W + Math.random() * 160;
    return { kind, row, homeRow: row, y: row, targetRow: -1, switched: false, dir, speed, w, x, minRow, maxRow };
  }

  function updateChangers(dt) {
    const LANE_SPEED = 2.4; // rows per second while swerving
    for (const c of changers) {
      c.x += c.dir * c.speed * dt;
      const wrapped = (c.dir > 0 && c.x > W + 60) || (c.dir < 0 && c.x + c.w < -60);
      if (wrapped) {
        c.x = c.dir > 0 ? -c.w - 60 : W + 60;
        c.row = c.homeRow; c.y = c.homeRow; c.targetRow = -1; c.switched = false;
        continue;
      }
      const center = c.x + c.w / 2;
      const passedMid = c.dir > 0 ? center >= W / 2 : center <= W / 2;
      if (!c.switched && passedMid) {
        c.switched = true;
        const opts = [c.row - 1, c.row + 1].filter(r => r >= c.minRow && r <= c.maxRow);
        c.targetRow = opts.length ? opts[Math.floor(Math.random() * opts.length)] : c.row;
      }
      if (c.targetRow >= 0) {
        const d = c.targetRow > c.y ? 1 : -1;
        c.y += d * LANE_SPEED * dt;
        if ((d > 0 && c.y >= c.targetRow) || (d < 0 && c.y <= c.targetRow)) {
          c.y = c.targetRow; c.row = c.targetRow; c.targetRow = -1;
        } else {
          c.row = Math.round(c.y);
        }
      }
    }
  }

  function makeItems(count, width, spacing, canDive = false) {
    const arr = [];
    for (let i = 0; i < count; i++) {
      arr.push({ x: i * spacing + Math.random() * 25, w: width, divePhase: i * 1.9, canDive: canDive && (i % 2 === 0) });
    }
    return arr;
  }

  function resetFrog() {
    frog = { x: 9 * CELL + CELL / 2, y: 13 * CELL + CELL / 2, row: 13, dir: 0 };
    maxRowReached = 13;
    timeLeft = 45;
  }

  function startGame() {
    score = 0; lives = 3; level = 1; frogsSavedTotal = 0;
    homes = [false, false, false, false, false];
    buildLanes();
    resetFrog();
    state = "playing";
    overlay.classList.add("hidden");
    playIntro();
    updateHud();
  }

  function updateHud() {
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem("tapps_frogger_best", String(bestScore));
    }
    hudScore.textContent = `SCORE ${score}`;
    hudBest.textContent = `BEST ${bestScore}`;
    hudLvl.textContent = `LVL ${level}`;
  }

  function spawnBurst(x, y, color, count = 16) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 50 + Math.random() * 140;
      particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.45, color });
    }
  }

  function killFrog(reason) {
    beep(150, 0.25, "sawtooth", 0.12);
    beep(90, 0.3, "square", 0.1, 0.12);
    spawnBurst(frog.x, frog.y, "#fb7185", 22);
    lives--;
    flashMsg = reason; flashTimer = 1.4;
    if (lives <= 0) {
      state = "gameover";
      ovTitle.textContent = "GAME OVER";
      ovDesc.textContent = `${reason} • Final Score: ${score} (Best: ${bestScore})`;
      btnStart.textContent = "▶ PLAY AGAIN";
      overlay.classList.remove("hidden");
    } else {
      resetFrog();
    }
    updateHud();
  }

  function moveFrog(dx, dy) {
    if (state !== "playing") return;
    const nx = frog.x + dx * CELL;
    const ny = frog.y + dy * CELL;
    const nRow = Math.round((ny - CELL / 2) / CELL);
    if (nx < CELL / 2 || nx > W - CELL / 2 || nRow < 1 || nRow > 13) return;
    frog.x = nx; frog.y = nRow * CELL + CELL / 2; frog.row = nRow;
    frog.dir = dx > 0 ? 1 : dx < 0 ? 3 : dy > 0 ? 2 : 0;
    beep(520 + (13 - nRow) * 28, 0.055, "square", 0.06);
    if (nRow < maxRowReached) {
      score += 10;
      maxRowReached = nRow;
    }
    if (nRow === 1) {
      let landed = -1;
      HOME_COLS.forEach((col, i) => {
        const cx = col * CELL + CELL / 2;
        if (Math.abs(frog.x - cx) < CELL * 0.72) landed = i;
      });
      if (landed === -1 || homes[landed]) {
        killFrog("MISSED HOME BAY!");
      } else {
        homes[landed] = true;
        frogsSavedTotal++;
        // Every 5 frogs saved (5, 10, 15 ...): +10% speed on all moving parts
        if (frogsSavedTotal % FROGS_PER_SPEED_STEP === 0) {
          for (const lane of lanes) lane.speed *= SPEED_STEP;
          for (const c of changers) c.speed *= SPEED_STEP;
        }
        const bonus = Math.round(timeLeft) * 10 + (flyHome === landed ? 200 : 0);
        score += 100 + bonus;
        if (flyHome === landed) { flashMsg = "FLY BONUS +200!"; flashTimer = 1.5; flyHome = -1; }
        beep(660, 0.09, "square", 0.09);
        beep(880, 0.14, "square", 0.09, 0.09);
        spawnBurst(frog.x, frog.y, "#34d399", 24);
        if (homes.every(Boolean)) {
          score += 1000;
          level++;
          homes = [false, false, false, false, false];
          flashMsg = `LEVEL ${level - 1} CLEARED! +1000`;
          flashTimer = 2.0;
          playIntro();
          buildLanes();
        }
        resetFrog();
      }
    }
    updateHud();
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  function update(dt) {
    if (flashTimer > 0) flashTimer -= dt;
    particles.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; });
    particles = particles.filter(p => p.life > 0);

    if (state !== "playing") return;
    timeLeft -= dt;
    if (timeLeft <= 0) { killFrog("TIME UP!"); return; }

    flyTimer -= dt;
    if (flyTimer <= 0) {
      const open = homes.map((v, i) => v ? -1 : i).filter(i => i >= 0);
      flyHome = open.length ? open[Math.floor(Math.random() * open.length)] : -1;
      flyTimer = 5.5;
    }

    updateChangers(dt);
    // Motorcycles and speedboats are dangerous (speedboats also hit a frog riding a log/turtle)
    for (const c of changers) {
      if (Math.abs(c.y - frog.row) > 0.6) continue;
      if (frog.x + 12 > c.x && frog.x - 12 < c.x + c.w) {
        killFrog(c.kind === "moto" ? "HIT BY A MOTORCYCLE!" : "RUN OVER BY A SPEEDBOAT!");
        return;
      }
    }

    let ridingSpeed = 0;
    let onWaterSafe = false;

    for (const lane of lanes) {
      for (const it of lane.items) {
        it.x += lane.dir * lane.speed * dt;
        if (lane.dir > 0 && it.x > W + 40) it.x = -it.w - 40;
        if (lane.dir < 0 && it.x + it.w < -40) it.x = W + 40;
        if (it.canDive) it.divePhase += dt * (1.2 + level * 0.12);

        if (frog.row === lane.row) {
          const hit = frog.x + 12 > it.x && frog.x - 12 < it.x + it.w;
          if (lane.row >= 8 && hit) {
            killFrog("SQUASHED BY TRAFFIC!");
            return;
          }
          if (lane.row >= 2 && lane.row <= 6 && hit) {
            const submerged = it.canDive && Math.sin(it.divePhase) < -0.68;
            const crocMouth = lane.type === "croc" && (lane.dir < 0 ? frog.x < it.x + 26 : frog.x > it.x + it.w - 26);
            if (!submerged && !crocMouth) {
              onWaterSafe = true;
              ridingSpeed = lane.dir * lane.speed;
            }
          }
        }
      }
    }

    if (frog.row >= 2 && frog.row <= 6) {
      if (!onWaterSafe) { killFrog("SPLASHED INTO RIVER!"); return; }
      frog.x += ridingSpeed * dt;
      if (frog.x < 10 || frog.x > W - 10) { killFrog("CARRIED OFFSCREEN!"); return; }
    }
  }

  function draw() {
    ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const nowSec = performance.now() / 1000;
    // Background bands (rich neon river, median, highway, start bank)
    const riverGrad = ctx.createLinearGradient(0, CELL, 0, 7 * CELL);
    riverGrad.addColorStop(0, "#041624"); riverGrad.addColorStop(1, "#08293b");
    ctx.fillStyle = riverGrad;
    ctx.fillRect(0, 0, W, 7 * CELL);

    // Animated shimmering river wave lines
    ctx.strokeStyle = "rgba(34, 211, 238, 0.14)";
    ctx.lineWidth = 1.4;
    for (let r = 2; r <= 6; r++) {
      const wy = r * CELL + CELL * 0.5;
      const shift = ((nowSec * 22 * (r % 2 === 0 ? 1 : -1)) % 48);
      for (let wx = -48; wx < W + 48; wx += 48) {
        ctx.beginPath();
        ctx.moveTo(wx + shift, wy);
        ctx.quadraticCurveTo(wx + shift + 12, wy - 3, wx + shift + 24, wy);
        ctx.stroke();
      }
    }

    // Top green bank (row 1)
    ctx.fillStyle = "#0a2a1e";
    ctx.fillRect(0, 0, W, 2 * CELL);

    // Safe median strip (row 7) with neon cyan rails
    ctx.fillStyle = "#102136";
    ctx.fillRect(0, 7 * CELL, W, CELL);
    ctx.strokeStyle = "rgba(34, 211, 238, 0.55)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 7 * CELL); ctx.lineTo(W, 7 * CELL); ctx.moveTo(0, 8 * CELL); ctx.lineTo(W, 8 * CELL); ctx.stroke();

    // Dark neon highway (rows 8..12)
    ctx.fillStyle = "#0b101d";
    ctx.fillRect(0, 8 * CELL, W, 5 * CELL);

    // Start bank (row 13) with neon green border
    ctx.fillStyle = "#0d2620";
    ctx.fillRect(0, 13 * CELL, W, CELL);
    ctx.strokeStyle = "rgba(52, 211, 153, 0.55)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 13 * CELL); ctx.lineTo(W, 13 * CELL); ctx.stroke();

    // Road dashed lane dividers
    ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([14, 14]);
    for (let r = 9; r <= 12; r++) {
      ctx.beginPath(); ctx.moveTo(0, r * CELL); ctx.lineTo(W, r * CELL); ctx.stroke();
    }
    ctx.setLineDash([]);

    // Top HUD strip (lives as mini neon frogs + glowing timer bar)
    ctx.fillStyle = "#050b14";
    ctx.fillRect(0, 0, W, CELL);
    for (let i = 0; i < lives; i++) {
      drawFrogAt(22 + i * 26, 20, 0.48);
    }
    const pct = Math.max(0, timeLeft / 45);
    ctx.fillStyle = "#1e293b";
    ctx.beginPath(); ctx.roundRect(W - 190, 12, 174, 16, 8); ctx.fill();
    ctx.fillStyle = pct < 0.25 ? "#fb7185" : pct < 0.5 ? "#fbbf24" : "#34d399";
    ctx.beginPath(); ctx.roundRect(W - 190, 12, Math.max(4, 174 * pct), 16, 8); ctx.fill();

    // Home bays (row 1) — glowing arched emerald alcoves
    HOME_COLS.forEach((col, i) => {
      const bx = col * CELL;
      ctx.fillStyle = "#06202a";
      ctx.strokeStyle = homes[i] ? "#34d399" : "rgba(52, 211, 153, 0.5)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(bx + 2, CELL + 4, CELL - 4, CELL - 8, 10); ctx.fill(); ctx.stroke();
      if (homes[i]) {
        drawFrogAt(bx + CELL / 2, CELL + CELL / 2, 0.78);
      } else if (flyHome === i) {
        const fx = bx + CELL / 2 + Math.sin(nowSec * 12) * 3;
        const fy = CELL + CELL / 2 + Math.cos(nowSec * 14) * 2;
        ctx.fillStyle = "rgba(255,255,255,0.6)";
        ctx.beginPath(); ctx.ellipse(fx - 5, fy - 3, 4, 2, -0.4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(fx + 5, fy - 3, 4, 2, 0.4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fbbf24";
        ctx.beginPath(); ctx.arc(fx, fy, 4.5, 0, Math.PI * 2); ctx.fill();
      }
    });

    // Lanes (Detailed Android Neon Logs, Turtles, Crocs & 5 Vehicle Types)
    for (const lane of lanes) {
      const y = lane.row * CELL;
      for (const it of lane.items) {
        if (lane.type === "log") {
          ctx.save();
          ctx.fillStyle = "#451a03";
          ctx.strokeStyle = "#f59e0b"; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.roundRect(it.x, y + 6, it.w, CELL - 12, 12); ctx.fill(); ctx.stroke();
          // Bark grain streaks
          ctx.strokeStyle = "rgba(251, 191, 36, 0.35)"; ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(it.x + 14, y + 14); ctx.lineTo(it.x + it.w * 0.45, y + 14);
          ctx.moveTo(it.x + it.w * 0.55, y + CELL - 14); ctx.lineTo(it.x + it.w - 14, y + CELL - 14);
          ctx.stroke();
          ctx.restore();
        } else if (lane.type === "turtle") {
          const diveVal = it.canDive ? Math.sin(it.divePhase) : 1;
          const sub = it.canDive && diveVal < -0.68;
          const warn = it.canDive && diveVal < -0.3 && !sub;
          const shells = Math.max(2, Math.floor(it.w / 32));
          for (let s = 0; s < shells; s++) {
            const tx = it.x + 16 + s * 32, ty = y + CELL / 2;
            if (sub || warn) {
              ctx.strokeStyle = "rgba(34, 211, 238, 0.55)"; ctx.lineWidth = 1.4;
              ctx.beginPath(); ctx.arc(tx, ty, 13 + Math.sin(nowSec * 8 + s) * 2, 0, Math.PI * 2); ctx.stroke();
            }
            ctx.save();
            ctx.globalAlpha = sub ? 0.18 : warn ? 0.58 : 1;
            // Flippers + head
            ctx.fillStyle = "#34d399";
            ctx.beginPath(); ctx.arc(tx + lane.dir * 12, ty, 4, 0, Math.PI * 2); ctx.fill();
            ctx.fillRect(tx - 8, ty - 13, 5, 4); ctx.fillRect(tx + 3, ty - 13, 5, 4);
            ctx.fillRect(tx - 8, ty + 9, 5, 4); ctx.fillRect(tx + 3, ty + 9, 5, 4);
            // Shell
            ctx.fillStyle = "#065f46"; ctx.strokeStyle = "#34d399"; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.ellipse(tx, ty, 11, 9.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.fillStyle = "rgba(34, 211, 238, 0.35)";
            ctx.beginPath(); ctx.ellipse(tx, ty, 5, 4, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
          }
        } else if (lane.type === "croc") {
          ctx.save();
          // Armored neon crocodile body
          ctx.fillStyle = "#064e3b"; ctx.strokeStyle = "#22c55e"; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.roundRect(it.x + 2, y + 8, it.w - 4, CELL - 16, 10); ctx.fill(); ctx.stroke();
          // Back ridges
          ctx.fillStyle = "#34d399";
          for (let rx = it.x + 14; rx < it.x + it.w - 28; rx += 14) {
            ctx.fillRect(rx, y + CELL / 2 - 3, 6, 6);
          }
          // Snapping head & teeth
          const headX = lane.dir < 0 ? it.x : it.x + it.w - 24;
          ctx.fillStyle = "#be123c";
          ctx.beginPath(); ctx.roundRect(headX, y + 10, 24, CELL - 20, 6); ctx.fill();
          ctx.fillStyle = "#fef08a";
          const eyeX = lane.dir < 0 ? headX + 16 : headX + 6;
          ctx.beginPath(); ctx.arc(eyeX, y + 13, 2.5, 0, Math.PI * 2); ctx.arc(eyeX, y + CELL - 13, 2.5, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        } else {
          // Detailed Neon Vehicles (truck, racer, dozer, car)
          ctx.save();
          const padY = 6, vh = CELL - padY * 2;
          const movingRight = lane.dir > 0;
          ctx.shadowColor = lane.color; ctx.shadowBlur = 8;
          ctx.fillStyle = "#0f172a";
          ctx.strokeStyle = lane.color; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.roundRect(it.x, y + padY, it.w, vh, lane.type === "racer" ? 10 : 6); ctx.fill(); ctx.stroke();
          ctx.shadowBlur = 0;

          if (lane.type === "truck") {
            const cabX = movingRight ? it.x + it.w - 24 : it.x + 2;
            const trX = movingRight ? it.x + 4 : it.x + 28;
            ctx.fillStyle = "rgba(249, 115, 22, 0.28)";
            ctx.fillRect(trX, y + padY + 3, it.w - 32, vh - 6);
            ctx.fillStyle = "#22d3ee";
            ctx.fillRect(cabX + (movingRight ? 10 : 4), y + padY + 5, 10, vh - 10);
          } else if (lane.type === "dozer") {
            const bladeX = movingRight ? it.x + it.w - 7 : it.x;
            ctx.fillStyle = "#fbbf24";
            ctx.fillRect(bladeX, y + padY - 2, 7, vh + 4);
            ctx.fillStyle = "rgba(251, 191, 36, 0.3)";
            ctx.fillRect(it.x + 14, y + padY + 4, it.w - 28, vh - 8);
          } else if (lane.type === "racer") {
            ctx.fillStyle = "rgba(251, 113, 133, 0.35)";
            ctx.fillRect(it.x + 6, y + CELL / 2 - 2, it.w - 12, 4);
            ctx.fillStyle = "#e2e8f0";
            ctx.beginPath(); ctx.ellipse(it.x + it.w * (movingRight ? 0.55 : 0.45), y + CELL / 2, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
          } else {
            // Sedan / street car windshield
            ctx.fillStyle = "rgba(34, 211, 238, 0.45)";
            const wx = movingRight ? it.x + it.w * 0.52 : it.x + it.w * 0.22;
            ctx.beginPath(); ctx.roundRect(wx, y + padY + 4, it.w * 0.26, vh - 8, 3); ctx.fill();
          }

          // Headlights (front) & taillights (rear)
          const hx = movingRight ? it.x + it.w - 4 : it.x;
          const tx = movingRight ? it.x : it.x + it.w - 4;
          ctx.fillStyle = "#fef08a";
          ctx.fillRect(hx, y + padY + 3, 4, 5); ctx.fillRect(hx, y + CELL - padY - 8, 4, 5);
          ctx.fillStyle = "#fb7185";
          ctx.fillRect(tx, y + padY + 4, 4, 4); ctx.fillRect(tx, y + CELL - padY - 8, 4, 4);
          ctx.restore();
        }
      }
    }

    for (const c of changers) {
      if (c.kind === "boat") drawSpeedboat(c, nowSec); else drawMotorcycle(c);
    }

    if (state === "playing") drawFrogAt(frog.x, frog.y, 1, frog.dir);

    // Particles
    particles.forEach(p => {
      ctx.globalAlpha = Math.max(0, p.life * 2);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
    });
    ctx.globalAlpha = 1;

    if (flashTimer > 0) {
      ctx.fillStyle = "rgba(0,0,0,0.65)";
      ctx.fillRect(60, H / 2 - 26, W - 120, 52);
      ctx.fillStyle = "#fde68a";
      ctx.font = "900 18px system-ui";
      ctx.textAlign = "center";
      ctx.fillText(flashMsg, W / 2, H / 2 + 6);
    }
  }

  function drawSpeedboat(c, nowSec) {
    const y = c.y * CELL, cy = y + CELL / 2;
    const right = c.dir > 0;
    const stern = right ? c.x : c.x + c.w;
    const bow = right ? c.x + c.w : c.x;
    const shoulder = right ? c.x + c.w * 0.62 : c.x + c.w * 0.38;
    ctx.save();
    // Wake
    for (let i = 1; i <= 3; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.32 / i})`;
      ctx.beginPath();
      ctx.arc(stern - c.dir * i * 10, cy + Math.sin(nowSec * 18 + i) * 2, 5 + i * 2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Pointed hull
    ctx.shadowColor = "#fb7185"; ctx.shadowBlur = 8;
    ctx.fillStyle = "#2a0a0a"; ctx.strokeStyle = "#fb7185"; ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(stern, y + 8); ctx.lineTo(shoulder, y + 8); ctx.lineTo(bow, cy);
    ctx.lineTo(shoulder, y + CELL - 8); ctx.lineTo(stern, y + CELL - 8); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(stern, cy); ctx.lineTo(shoulder, cy); ctx.stroke();
    ctx.fillStyle = "rgba(34, 211, 238, 0.75)";
    ctx.beginPath(); ctx.arc((stern + shoulder) / 2, cy, 6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawMotorcycle(c) {
    const cy = c.y * CELL + CELL / 2;
    const right = c.dir > 0;
    ctx.save();
    ctx.shadowColor = "#fb923c"; ctx.shadowBlur = 8;
    // Wheels
    ctx.fillStyle = "#111"; ctx.strokeStyle = "#fb923c"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(c.x + 5, cy, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(c.x + c.w - 5, cy, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;
    // Slim body
    ctx.fillStyle = "#fb923c";
    ctx.beginPath(); ctx.roundRect(c.x + 3, cy - 3.5, c.w - 6, 7, 3); ctx.fill();
    // Rider helmet
    const rx = c.x + c.w * (right ? 0.42 : 0.58);
    ctx.fillStyle = "#f0abfc";
    ctx.beginPath(); ctx.arc(rx, cy, 5.5, 0, Math.PI * 2); ctx.fill();
    // Headlight
    ctx.fillStyle = "#fef08a";
    ctx.fillRect(right ? c.x + c.w : c.x - 3, cy - 2, 3, 4);
    ctx.restore();
  }

  function drawFrogAt(x, y, s, dir = 0) {
    const r = 13.5 * s;
    const rad = (dir || 0) * Math.PI / 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rad);

    // Soft neon green aura (Android FroggerRendererNeon style)
    ctx.fillStyle = "rgba(52, 211, 153, 0.24)";
    ctx.beginPath(); ctx.arc(0, 0, r * 1.32, 0, Math.PI * 2); ctx.fill();

    // 4 rounded neon green legs
    ctx.fillStyle = "#34d399";
    ctx.beginPath(); ctx.roundRect(-r * 1.12, r * 0.12, r * 0.52, r * 0.72, 5); ctx.fill();
    ctx.beginPath(); ctx.roundRect(r * 0.60, r * 0.12, r * 0.52, r * 0.72, 5); ctx.fill();
    ctx.beginPath(); ctx.roundRect(-r * 1.05, -r * 0.62, r * 0.46, r * 0.52, 4); ctx.fill();
    ctx.beginPath(); ctx.roundRect(r * 0.59, -r * 0.62, r * 0.46, r * 0.52, 4); ctx.fill();

    // Main emerald body + glowing neon green outline
    ctx.fillStyle = "#0e4d16";
    ctx.beginPath(); ctx.ellipse(0, 0, r * 0.78, r * 0.88, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#34d399"; ctx.lineWidth = 2.4;
    ctx.stroke();

    // Inner cyan spine stripe
    ctx.fillStyle = "rgba(34, 211, 238, 0.45)";
    ctx.beginPath(); ctx.ellipse(0, r * 0.08, r * 0.34, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();

    // Golden eyes + dark pupils
    ctx.fillStyle = "#fbbf24";
    ctx.beginPath(); ctx.arc(-r * 0.42, -r * 0.62, r * 0.26, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(r * 0.42, -r * 0.62, r * 0.26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#060b18";
    ctx.beginPath(); ctx.arc(-r * 0.42, -r * 0.68, r * 0.11, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(r * 0.42, -r * 0.68, r * 0.11, 0, Math.PI * 2); ctx.fill();

    ctx.restore();
  }

  window.addEventListener("keydown", e => {
    if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") { e.preventDefault(); moveFrog(0, -1); }
    else if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") { e.preventDefault(); moveFrog(0, 1); }
    else if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") { e.preventDefault(); moveFrog(-1, 0); }
    else if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") { e.preventDefault(); moveFrog(1, 0); }
    else if (e.key === "Enter" && state !== "playing") startGame();
  });

  // Swipe support
  let tx = 0, ty = 0;
  canvas.addEventListener("pointerdown", e => { tx = e.clientX; ty = e.clientY; });
  canvas.addEventListener("pointerup", e => {
    const dx = e.clientX - tx, dy = e.clientY - ty;
    if (Math.hypot(dx, dy) < 18) return;
    if (Math.abs(dx) > Math.abs(dy)) moveFrog(dx > 0 ? 1 : -1, 0);
    else moveFrog(0, dy > 0 ? 1 : -1);
  });

  document.querySelectorAll(".dpad button").forEach(b => {
    b.addEventListener("click", () => {
      const d = b.dataset.dir;
      if (d === "up") moveFrog(0, -1);
      if (d === "down") moveFrog(0, 1);
      if (d === "left") moveFrog(-1, 0);
      if (d === "right") moveFrog(1, 0);
    });
  });

  btnStart.addEventListener("click", startGame);
  function syncMuteButton() {
    btnMute.textContent = muted ? "🔇" : "🔊";
    btnMute.setAttribute("aria-label", muted ? "Sound off" : "Sound on");
  }
  btnMute.addEventListener("click", () => {
    muted = !muted;
    localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
    if (muted && audioCtx && audioCtx.state === "running") audioCtx.suspend();
    else if (!muted && audioCtx && audioCtx.state === "suspended") audioCtx.resume();
    syncMuteButton();
  });
  syncMuteButton();

  buildLanes();
  updateHud();
  requestAnimationFrame(loop);
})();

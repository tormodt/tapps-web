(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const menuOverlay = document.getElementById("menuOverlay");
  const cpOverlay = document.getElementById("checkpointOverlay");
  const resOverlay = document.getElementById("resultOverlay");
  const cityInput = document.getElementById("cityInput");
  const hudZone = document.getElementById("hudZone");
  const hudScore = document.getElementById("hudScore");
  const hudMult = document.getElementById("hudMult");
  const hudSpeed = document.getElementById("hudSpeed");
  const cpText = document.getElementById("cpText");
  const btnPush = document.getElementById("btnPush");
  const btnCashOut = document.getElementById("btnCashOut");
  const resTitle = document.getElementById("resTitle");
  const resStats = document.getElementById("resStats");
  const diplomaPreview = document.getElementById("diplomaPreview");
  const btnMute = document.getElementById("btnMute");

  const PRESETS = {
    "Askøy": ["Kleppestø Kaia", "Strusshamn", "Florvåg 1194", "Hetlevik", "Dronningen", "Herdla Fort"],
    "Bergen": ["Bryggen", "Torgallmenningen", "Nordnes", "Ulriken", "Sandviken", "Fløyen"],
    "Oslo": ["Aker Brygge", "Karl Johan", "Grünerløkka", "Ekeberg", "Bygdøy", "Holmenkollen"],
    "Trondheim": ["Solsiden", "Bakklandet", "Nidarosdomen", "Festningen", "Byåsen", "Gråkallen"],
    "London": ["Tower Bridge", "Soho", "Camden", "Hyde Park", "Greenwich", "Big Ben"],
    "Tokyo": ["Shibuya", "Shinjuku", "Akihabara", "Harajuku", "Asakusa", "Tokyo Tower"],
    "New York": ["Brooklyn Bridge", "SoHo", "Central Park", "Midtown", "Harlem", "Times Square"]
  };

  function getZones(city) {
    const clean = (city || "Askøy").trim();
    if (PRESETS[clean]) return PRESETS[clean];
    return [
      `${clean} Center`, `${clean} Harbor`, `${clean} Old Town`,
      `${clean} Heights`, `${clean} Ridge`, `${clean} Peak`
    ];
  }

  const MUTE_KEY = "tapps_localrush_muted";
  let muted = false;
  try { muted = localStorage.getItem(MUTE_KEY) === "1"; } catch (_) {}
  let audioCtx = null;
  let beatTimer = 0;
  function tone(freq, dur = 0.08, type = "sine", vol = 0.07) {
    if (muted) return;
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const t = audioCtx.currentTime;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(t); o.stop(t + dur);
  }

  let W = 900, H = 560;
  function resize() {
    W = canvas.clientWidth || window.innerWidth;
    H = canvas.clientHeight || (window.innerHeight - 54);
    canvas.width = W; canvas.height = H;
  }
  window.addEventListener("resize", resize);
  if (typeof ResizeObserver !== "undefined" && canvas.parentElement) new ResizeObserver(resize).observe(canvas.parentElement);
  resize();

  let city = "Askøy", zones = getZones("Askøy");
  let state = "menu";
  let holding = false;
  let player = { x: 0, y: 0, vx: 260, vy: 0, rot: 0, airTime: 0, maxAir: 0, flips: 0, flipAcc: 0, grounded: true, maxKmh: 0, coyoteTimer: 0, airJumpAvailable: true };
  let boostCharge = 1.0, boostGlowTimer = 0, lastTapTime = 0;
  let score = 0, banked = 0, unbanked = 0, mult = 1, zoneIdx = 0;
  let nextCheckpointX = 2600;
  const CHECKPOINT_BAR_HEIGHT = 110;
  let coins = [], particles = [], popups = [];
  let lastDiplomaUrl = "";

  function terrainY(x) {
    const base = H * 0.64;
    const amp = Math.min(H * 0.16, 95) + zoneIdx * 8;
    return base + Math.sin(x * 0.0042) * amp + Math.cos(x * 0.0018) * (amp * 0.45);
  }
  function terrainSlope(x) {
    const amp = Math.min(H * 0.16, 95) + zoneIdx * 8;
    return Math.cos(x * 0.0042) * amp * 0.0042 - Math.sin(x * 0.0018) * (amp * 0.45) * 0.0018;
  }

  const JUMP_VEL = 480;
  const JUMP_GRAV = 900;
  const JUMP_PEAK_H = (JUMP_VEL * JUMP_VEL) / (2 * JUMP_GRAV); // ~128px exact parabola peak

  function spawnCoinsAhead(fromX, toX) {
    const arcSpan = 320; // Matches horizontal distance of a standard jump
    const samples = [0.14, 0.32, 0.5, 0.68, 0.86];
    for (let cx = fromX; cx < toX; cx += 520) {
      for (const u of samples) {
        const px = cx + u * arcSpan;
        const arcOffset = 4 * (JUMP_PEAK_H - 4) * u * (1 - u);
        coins.push({ x: px, y: terrainY(px) - 18 - arcOffset, taken: false });
      }
    }
  }

  function startRun() {
    city = cityInput.value.trim() || "Askøy";
    zones = getZones(city);
    zoneIdx = 0; score = 0; banked = 0; unbanked = 0; mult = 1;
    boostCharge = 1.0; boostGlowTimer = 0; lastTapTime = 0;
    nextCheckpointX = 2600;
    coins = []; particles = []; popups = [];
    player = { x: 100, y: terrainY(100) - 18, vx: 290, vy: 0, rot: 0, airTime: 0, maxAir: 0, flips: 0, flipAcc: 0, grounded: true, maxKmh: 0, coyoteTimer: 0.14, airJumpAvailable: true };
    spawnCoinsAhead(500, 4000);
    state = "playing";
    menuOverlay.classList.add("hidden");
    cpOverlay.classList.add("hidden");
    resOverlay.classList.add("hidden");
    updateHud();
  }

  function updateHud() {
    const kmh = Math.round(player.vx * 0.36);
    if (kmh > player.maxKmh) player.maxKmh = kmh;
    hudZone.textContent = `${city.toUpperCase()} • ${zones[Math.min(zoneIdx, zones.length - 1)].toUpperCase()}`;
    hudScore.textContent = `SCORE ${Math.floor(banked + unbanked * mult)}`;
    hudMult.textContent = `${mult}x`;
    hudSpeed.textContent = `${kmh} KM/H`;
  }

  function addPopup(x, y, text, color = "#fde68a") {
    popups.push({ x, y, text, color, life: 1.0 });
  }

  function emitBurst(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 210;
      particles.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: 0.55, color });
    }
  }

  function finishRun(outcome) {
    state = "result";
    const finalScore = outcome === "crashed" ? Math.floor(banked) : Math.floor(banked + unbanked * mult);
    const bestKey = `tapps_localrush_best_${city.toLowerCase()}`;
    const prevBest = Number(localStorage.getItem(bestKey) || 0);
    const isNew = finalScore > prevBest;
    if (isNew) localStorage.setItem(bestKey, String(finalScore));

    resTitle.textContent = outcome === "crashed" ? "COOKED ON IMPACT 💀" : outcome === "finished" ? "CITY CONQUERED 👑" : "CASHED OUT 💰";
    resStats.textContent = `${city} • Score: ${finalScore} • Top Speed: ${player.maxKmh} km/h • Flips: ${player.flips} • Best in ${city}: ${Math.max(finalScore, prevBest)}`;

    lastDiplomaUrl = buildDiploma(finalScore, outcome);
    diplomaPreview.src = lastDiplomaUrl;
    diplomaPreview.style.display = "block";
    resOverlay.classList.remove("hidden");
  }

  function buildDiploma(finalScore, outcome) {
    const dc = document.createElement("canvas");
    dc.width = 540; dc.height = 960;
    const g = dc.getContext("2d");
    const grad = g.createLinearGradient(0, 0, 540, 960);
    grad.addColorStop(0, "#0b1124"); grad.addColorStop(0.5, "#152647"); grad.addColorStop(1, "#091820");
    g.fillStyle = grad; g.fillRect(0, 0, 540, 960);

    g.strokeStyle = "#2dd4bf"; g.lineWidth = 6; g.strokeRect(20, 20, 500, 920);
    g.fillStyle = "#2dd4bf"; g.font = "900 22px system-ui"; g.textAlign = "center";
    g.fillText(`${city.toUpperCase()} RUSH • OFFICIAL DIPLOMA`, 270, 86);

    const landmark = zones[Math.min(zoneIdx, zones.length - 1)].toUpperCase();
    let title = `100% UNLIMITED RIZZ IN ${city.toUpperCase()} 🔥`;
    if (outcome === "crashed") title = `TOTALT COOKED AT ${landmark} 🍳💀`;
    else if (outcome === "cashed" && mult <= 1) title = `NO RISK NO SKIBIDI – PLAYED SAFE 💀`;
    else if (finalScore >= 2500) title = `ABSOLUTE G.O.A.T OF ${city.toUpperCase()} 🐐`;

    g.fillStyle = "#fde68a"; g.font = "900 26px system-ui";
    wrapText(g, title, 270, 175, 440, 34);

    g.fillStyle = "#ffffff"; g.font = "900 78px system-ui";
    g.fillText(String(finalScore), 270, 340);
    g.fillStyle = "#94a3b8"; g.font = "700 20px system-ui";
    g.fillText("TOTAL SCORE", 270, 376);

    const stats = [
      ["TOP SPEED", `${player.maxKmh} KM/H`],
      ["MAX AIRTIME", `${player.maxAir.toFixed(1)}s`],
      ["360° FLIPS", `${player.flips}`],
      ["MULTIPLIER", `${mult}x`]
    ];
    stats.forEach((s, i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const bx = 54 + col * 224, by = 435 + row * 126;
      g.fillStyle = "rgba(255,255,255,0.06)";
      g.fillRect(bx, by, 208, 106);
      g.strokeStyle = "rgba(45,212,191,0.4)"; g.lineWidth = 2; g.strokeRect(bx, by, 208, 106);
      g.fillStyle = "#94a3b8"; g.font = "700 16px system-ui"; g.fillText(s[0], bx + 104, by + 36);
      g.fillStyle = "#2dd4bf"; g.font = "900 30px system-ui"; g.fillText(s[1], bx + 104, by + 80);
    });

    g.fillStyle = "#f472b6"; g.font = "800 22px system-ui";
    g.fillText(`@ me if you can beat this in ${city} 👇`, 270, 825);
    g.fillStyle = "#64748b"; g.font = "700 16px system-ui";
    g.fillText("LOCAL RUSH • Tapps", 270, 885);
    return dc.toDataURL("image/png");
  }

  function wrapText(g, text, x, y, maxW, lh) {
    const words = text.split(" ");
    let line = "";
    for (const w of words) {
      const test = line ? line + " " + w : w;
      if (g.measureText(test).width > maxW && line) {
        g.fillText(line, x, y); line = w; y += lh;
      } else line = test;
    }
    if (line) g.fillText(line, x, y);
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.04, (now - last) / 1000);
    last = now;
    if (state === "playing") update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  function update(dt) {
    beatTimer -= dt;
    if (beatTimer <= 0) {
      tone(62 + zoneIdx * 4, 0.09, "triangle", 0.06);
      beatTimer = Math.max(0.26, 0.47 - player.vx * 0.00025);
    }

    // Continuous Rocket Boost recharge & timers (same as Android app)
    boostCharge = Math.min(1.0, boostCharge + 0.40 * dt);
    if (boostGlowTimer > 0) boostGlowTimer = Math.max(0, boostGlowTimer - dt);
    if (player.coyoteTimer > 0) player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);

    // Consistent jump gravity so the jump parabola matches the coin arcs cleanly
    player.vy += JUMP_GRAV * dt;
    player.x += player.vx * dt;
    player.y += player.vy * dt;

    const ty = terrainY(player.x) - 16;
    const slope = terrainSlope(player.x);

    if (player.y >= ty) {
      const wasAir = !player.grounded && player.airTime > 0.35;
      player.y = ty;
      if (wasAir && slope > 0.04) {
        player.vx = Math.min(960, player.vx + 130);
        unbanked += 120;
        boostGlowTimer = Math.max(boostGlowTimer, 0.7);
        boostCharge = Math.min(1.0, boostCharge + 0.2);
        emitBurst(player.x, player.y + 16, "#2dd4bf", 12);
        addPopup(player.x, player.y - 35, "SLOPE BOOST! 🔥", "#2dd4bf");
        tone(660, 0.12, "sawtooth", 0.08);
      }
      // Never crash on landing — only crashing into the checkpoint bar/pole ends the run!
      player.grounded = true;
      player.coyoteTimer = 0.14;
      player.airJumpAvailable = true;
      player.airTime = 0;
      player.flipAcc = 0;
      player.rot = Math.atan(slope);
      const accel = holding ? (slope > 0 ? slope * 1200 + 220 : slope * 650) : slope * 480;
      player.vx = Math.max(240, Math.min(960, player.vx + accel * dt - (boostGlowTimer > 0 ? 0 : 18 * dt)));
      player.vy = slope * player.vx;
      unbanked += player.vx * dt * 0.08;
    } else {
      player.grounded = false;
      player.airTime += dt;
      if (player.airTime > player.maxAir) player.maxAir = player.airTime;
      if (holding) {
        const spin = 7.4 * dt;
        player.rot += spin;
        player.flipAcc += spin;
        if (player.flipAcc >= Math.PI * 2) {
          player.flipAcc -= Math.PI * 2;
          player.flips++;
          unbanked += 150;
          boostCharge = Math.min(1.0, boostCharge + 0.25);
          boostGlowTimer = Math.max(boostGlowTimer, 0.55);
          emitBurst(player.x, player.y, "#f472b6", 12);
          addPopup(player.x, player.y - 40, "360° FLIP +150!", "#f472b6");
          tone(880, 0.1, "square", 0.07);
        }
      }
    }

    // Coins
    for (const c of coins) {
      if (!c.taken && Math.hypot(player.x - c.x, player.y - c.y) < 38) {
        c.taken = true;
        unbanked += 25;
        tone(760, 0.06, "sine", 0.06);
      }
    }
    if (coins.length < 30 || coins[coins.length - 1].x < player.x + 1800) {
      spawnCoinsAhead(player.x + 1200, player.x + 3600);
    }

    // Checkpoint bar/pole collision: MUST jump over the bar — crashing into it is the ONLY death!
    if (player.x + 16 >= nextCheckpointX - 6) {
      const cpGroundY = terrainY(nextCheckpointX);
      const barTopY = cpGroundY - CHECKPOINT_BAR_HEIGHT;
      const clearedBar = (player.y + 16) <= (barTopY + 16);

      if (!clearedBar) {
        emitBurst(nextCheckpointX, cpGroundY - CHECKPOINT_BAR_HEIGHT * 0.5, "#ff6b57", 28);
        tone(110, 0.28, "sawtooth", 0.13);
        finishRun("crashed");
        return;
      }

      emitBurst(nextCheckpointX, barTopY, "#fbbf24", 24);
      tone(780, 0.14, "triangle", 0.1);
      boostCharge = 1.0;
      boostGlowTimer = Math.max(boostGlowTimer, 0.8);

      if (zoneIdx >= zones.length - 1) {
        finishRun("finished");
        return;
      }
      // Seamless checkpoint breakthrough — never stop gameplay for popups!
      zoneIdx++;
      mult++;
      unbanked += 200;
      nextCheckpointX += 2700;
      addPopup(player.x, player.y - 46, `CLEAR! ${zones[zoneIdx].toUpperCase()} • ${mult}x 🔥`, "#fbbf24");
    }

    particles.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; });
    particles = particles.filter(p => p.life > 0);
    popups.forEach(p => { p.y -= 42 * dt; p.life -= dt; });
    popups = popups.filter(p => p.life > 0);
    updateHud();
  }

  function draw() {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#0a1024"); grad.addColorStop(1, "#18304d");
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);

    const camX = player.x - W * 0.28;

    // Terrain fill
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let sx = 0; sx <= W + 16; sx += 16) {
      ctx.lineTo(sx, terrainY(camX + sx));
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fillStyle = "#101b33";
    ctx.fill();

    // Neon ridge line
    ctx.beginPath();
    for (let sx = 0; sx <= W + 16; sx += 16) {
      const y = terrainY(camX + sx);
      if (sx === 0) ctx.moveTo(sx, y); else ctx.lineTo(sx, y);
    }
    ctx.strokeStyle = "#2dd4bf"; ctx.lineWidth = 5; ctx.stroke();

    // Checkpoint bar / pole (jump over it!)
    const gsx = nextCheckpointX - camX;
    if (gsx > -50 && gsx < W + 60) {
      const gy = terrainY(nextCheckpointX);
      const topY = gy - CHECKPOINT_BAR_HEIGHT;
      ctx.save();
      ctx.shadowColor = "#ff6b57"; ctx.shadowBlur = 14;
      ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(gsx, gy); ctx.lineTo(gsx, topY); ctx.stroke();
      ctx.fillStyle = "#ff6b57";
      ctx.beginPath(); ctx.arc(gsx, topY, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fde68a"; ctx.font = "900 13px system-ui"; ctx.textAlign = "center";
      ctx.fillText("JUMP OVER!", gsx, topY - 20);
      ctx.restore();
    }

    // Particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life * 1.8);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x - camX, p.y, 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Coins
    ctx.fillStyle = "#fbbf24";
    for (const c of coins) {
      if (c.taken) continue;
      const sx = c.x - camX;
      if (sx < -20 || sx > W + 20) continue;
      ctx.beginPath(); ctx.arc(sx, c.y, 10, 0, Math.PI * 2); ctx.fill();
    }

    // Player orb
    const px = player.x - camX;
    ctx.save();
    ctx.translate(px, player.y);
    ctx.rotate(player.rot);
    const orbColor = boostGlowTimer > 0 ? "#ff6b57" : holding ? "#f59e0b" : "#2dd4bf";
    ctx.shadowColor = orbColor;
    ctx.shadowBlur = boostGlowTimer > 0 ? 28 : 18;
    ctx.fillStyle = orbColor;
    ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillRect(4, -4, 9, 5);
    ctx.restore();

    // Boost charge bar (top-left of canvas)
    if (state === "playing") {
      const bx = 18, by = 18, bw = 156, bh = 14;
      ctx.fillStyle = "rgba(9, 16, 33, 0.78)";
      ctx.strokeStyle = boostCharge >= 0.99 ? "#ff6b57" : "rgba(45, 212, 191, 0.45)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = boostCharge >= 0.99 ? "#ff6b57" : "#2dd4bf";
      ctx.beginPath(); ctx.roundRect(bx + 2, by + 2, (bw - 4) * boostCharge, bh - 4, 5); ctx.fill();
      ctx.fillStyle = "#e2e8f0"; ctx.font = "800 11px system-ui"; ctx.textAlign = "left";
      ctx.fillText(boostCharge >= 0.99 ? "🚀 BOOST READY (SHIFT / 2x TAP)" : "BOOST CHARGING...", bx, by + 29);
    }

    // Popups
    ctx.textAlign = "center"; ctx.font = "900 18px system-ui";
    for (const p of popups) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x - camX, p.y);
    }
    ctx.globalAlpha = 1;
  }

  // Controls: single press = Jump / Double Jump (Air Hop), double-tap or Shift/B = Rocket Boost!
  function triggerRocketBoost() {
    if (state !== "playing" || boostCharge < 0.99) return false;
    boostCharge = 0;
    boostGlowTimer = 1.05;
    player.vx = Math.min(960, player.vx + 310);
    if (player.grounded) {
      player.grounded = false;
      player.vy = -270;
    } else {
      player.vy = Math.min(player.vy, -195);
    }
    unbanked += 120;
    emitBurst(player.x - 12, player.y, "#ff6b57", 20);
    emitBurst(player.x - 12, player.y, "#fbbf24", 12);
    addPopup(player.x, player.y - 42, "ROCKET BOOST! 🚀", "#ff6b57");
    tone(520, 0.14, "sawtooth", 0.1);
    return true;
  }

  function triggerJump() {
    if (state !== "playing") return;
    const now = performance.now();
    const isDoubleTap = (now - lastTapTime) < 280;
    lastTapTime = now;

    if (player.grounded || player.coyoteTimer > 0) {
      const slope = terrainSlope(player.x);
      player.vy = Math.min(0, slope * player.vx * 0.45) - JUMP_VEL;
      player.grounded = false;
      player.coyoteTimer = 0;
      player.airJumpAvailable = true;
      player.y -= 2;
      emitBurst(player.x, player.y + 16, "#2dd4bf", 8);
      tone(440, 0.08, "triangle", 0.06);
    } else if (player.airJumpAvailable) {
      player.airJumpAvailable = false;
      player.vy = Math.min(player.vy * 0.2, 0) - 430;
      emitBurst(player.x, player.y + 16, "#ffffff", 12);
      addPopup(player.x, player.y - 34, "AIR HOP!", "#2dd4bf");
      tone(620, 0.09, "triangle", 0.07);
      if (isDoubleTap && boostCharge >= 0.99) {
        triggerRocketBoost();
      }
    } else if (isDoubleTap) {
      triggerRocketBoost();
    }
  }

  canvas.addEventListener("pointerdown", () => {
    if (state === "playing") {
      triggerJump();
      holding = true;
    }
  });
  window.addEventListener("pointerup", () => { holding = false; });
  window.addEventListener("blur", () => { holding = false; });

  function isActionKey(e) {
    return e.code === "Space" || e.key === " " || e.key === "Spacebar" || e.key === "ArrowDown" || e.key === "ArrowUp" || e.code === "KeyW" || e.code === "KeyS";
  }

  function isBoostKey(e) {
    return e.code === "ShiftLeft" || e.code === "ShiftRight" || e.code === "KeyB" || e.key === "ArrowRight";
  }

  document.addEventListener("keydown", e => {
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (isBoostKey(e)) {
      e.preventDefault();
      if (state === "playing" && !e.repeat) triggerRocketBoost();
      return;
    }
    if (isActionKey(e)) {
      e.preventDefault();
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      if (state === "playing") {
        if (!e.repeat) triggerJump();
        holding = true;
      } else if (state === "menu" && (e.code === "Space" || e.key === " ")) {
        startRun();
      }
    }
  }, { passive: false });

  document.addEventListener("keyup", e => {
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (isActionKey(e)) {
      e.preventDefault();
      holding = false;
    }
  }, { passive: false });

  document.querySelectorAll("#cityChips .chip").forEach(ch => {
    ch.addEventListener("click", () => {
      document.querySelectorAll("#cityChips .chip").forEach(x => x.classList.remove("active"));
      ch.classList.add("active");
      cityInput.value = ch.textContent;
    });
  });

  document.getElementById("btnStart").addEventListener("click", startRun);
  document.getElementById("btnAgain").addEventListener("click", startRun);
  btnCashOut.addEventListener("click", () => { cpOverlay.classList.add("hidden"); finishRun("cashed"); });
  btnPush.addEventListener("click", () => {
    zoneIdx++;
    mult++;
    nextCheckpointX += 2700;
    cpOverlay.classList.add("hidden");
    state = "playing";
    updateHud();
  });
  document.getElementById("btnDownloadDiploma").addEventListener("click", () => {
    if (!lastDiplomaUrl) return;
    const a = document.createElement("a");
    a.href = lastDiplomaUrl;
    a.download = `local-rush-${city.toLowerCase()}.png`;
    a.click();
  });
  function renderMute() {
    btnMute.textContent = muted ? "🔇" : "🔊";
    btnMute.setAttribute("aria-label", muted ? "Sound off" : "Sound on");
  }
  btnMute.addEventListener("click", () => {
    muted = !muted;
    try { localStorage.setItem(MUTE_KEY, muted ? "1" : "0"); } catch (_) {}
    if (muted && audioCtx && audioCtx.state === "running") audioCtx.suspend();
    renderMute();
  });
  renderMute();

  requestAnimationFrame(loop);
})();

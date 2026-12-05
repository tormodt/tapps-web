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

  let muted = false;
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
  resize();

  let city = "Askøy", zones = getZones("Askøy");
  let state = "menu";
  let holding = false;
  let player = { x: 0, y: 0, vx: 260, vy: 0, rot: 0, airTime: 0, maxAir: 0, flips: 0, flipAcc: 0, grounded: true, maxKmh: 0 };
  let score = 0, banked = 0, unbanked = 0, mult = 1, zoneIdx = 0;
  let nextCheckpointX = 2600;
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
    nextCheckpointX = 2600;
    coins = []; particles = []; popups = [];
    player = { x: 100, y: terrainY(100) - 18, vx: 290, vy: 0, rot: 0, airTime: 0, maxAir: 0, flips: 0, flipAcc: 0, grounded: true, maxKmh: 0 };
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

    // Consistent jump gravity so the jump parabola matches the coin arcs cleanly
    player.vy += JUMP_GRAV * dt;
    player.x += player.vx * dt;
    player.y += player.vy * dt;

    const ty = terrainY(player.x) - 16;
    const slope = terrainSlope(player.x);

    if (player.y >= ty) {
      const wasAir = !player.grounded && player.airTime > 0.35;
      player.y = ty;
      if (wasAir) {
        if (slope > 0.04) {
          player.vx = Math.min(920, player.vx + 115);
          unbanked += 120;
          addPopup(player.x, player.y - 35, "SLOPE BOOST! 🔥", "#2dd4bf");
          tone(660, 0.12, "sawtooth", 0.08);
        } else if (slope < -0.18 && player.vy > 480) {
          tone(110, 0.25, "sawtooth", 0.12);
          finishRun("crashed");
          return;
        }
      }
      player.grounded = true;
      player.airTime = 0;
      player.flipAcc = 0;
      player.rot = Math.atan(slope);
      const accel = holding ? (slope > 0 ? slope * 1200 + 220 : slope * 650) : slope * 480;
      player.vx = Math.max(210, Math.min(920, player.vx + accel * dt - 18 * dt));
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

    // Checkpoint Push Your Luck
    if (player.x >= nextCheckpointX) {
      if (zoneIdx >= zones.length - 1) {
        finishRun("finished");
        return;
      }
      state = "checkpoint";
      holding = false;
      cpText.textContent = `Reached ${zones[zoneIdx + 1]}! Unbanked: ${Math.floor(unbanked * mult)} pts. Bank now or push for ${mult + 1}x?`;
      btnPush.textContent = `🔥 PUSH FOR ${mult + 1}X!`;
      cpOverlay.classList.remove("hidden");
    }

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

    // Checkpoint gate
    const gsx = nextCheckpointX - camX;
    if (gsx > -40 && gsx < W + 40) {
      const gy = terrainY(nextCheckpointX);
      ctx.strokeStyle = "#fbbf24"; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(gsx, gy); ctx.lineTo(gsx, gy - 120); ctx.stroke();
      ctx.fillStyle = "#ff6b57";
      ctx.beginPath(); ctx.arc(gsx, gy - 124, 12, 0, Math.PI * 2); ctx.fill();
    }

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
    ctx.shadowColor = holding ? "#ff6b57" : "#2dd4bf";
    ctx.shadowBlur = 18;
    ctx.fillStyle = holding ? "#ff6b57" : "#2dd4bf";
    ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillRect(4, -4, 9, 5);
    ctx.restore();

    // Popups
    ctx.textAlign = "center"; ctx.font = "900 18px system-ui";
    for (const p of popups) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x - camX, p.y);
    }
    ctx.globalAlpha = 1;
  }

  // Controls: jump immediately on press (keydown / pointerdown), hold in air to flip
  function triggerJump() {
    if (state !== "playing") return;
    if (player.grounded) {
      const slope = terrainSlope(player.x);
      player.vy = Math.min(0, slope * player.vx * 0.45) - JUMP_VEL;
      player.grounded = false;
      player.y -= 2;
      tone(440, 0.08, "triangle", 0.06);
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

  document.addEventListener("keydown", e => {
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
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
  btnMute.addEventListener("click", () => { muted = !muted; btnMute.textContent = muted ? "🔇" : "🔊"; });

  requestAnimationFrame(loop);
})();

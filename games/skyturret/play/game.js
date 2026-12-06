(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const overlay = document.getElementById("overlay");
  const ovTitle = document.getElementById("ovTitle");
  const ovDesc = document.getElementById("ovDesc");
  const btnStart = document.getElementById("btnStart");
  const btnView = document.getElementById("btnView");
  const btnMute = document.getElementById("btnMute");
  const hudScore = document.getElementById("hudScore");
  const hudBest = document.getElementById("hudBest");
  const hudWave = document.getElementById("hudWave");
  const hudThreat = document.getElementById("hudThreat");

  let W = 900, H = 600;
  function resize() {
    W = canvas.clientWidth || window.innerWidth;
    H = canvas.clientHeight || (window.innerHeight - 54);
    canvas.width = W; canvas.height = H;
  }
  window.addEventListener("resize", resize);
  if (typeof ResizeObserver !== "undefined" && canvas.parentElement) new ResizeObserver(resize).observe(canvas.parentElement);
  resize();

  // Touch input: raise ground + turret (~one finger height, proportional) so it stays visible above the thumb.
  // GB = ground base line; all turret/bomb/ground positions are relative to it so collisions stay consistent.
  let touchMode = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  let GB = H;
  function updateGroundBase() {
    const lift = touchMode ? Math.round(Math.min(80, H * 0.12)) : 0;
    GB = H - lift;
  }
  updateGroundBase();

  let mode3D = false, audioCtx = null;
  // Sound on/off is persisted (localStorage) and mutes everything (effects + intro melody)
  let muted = localStorage.getItem("tapps_skyturret_muted") === "1";
  function sfx(freq, dur = 0.07, type = "square", vol = 0.06, delay = 0) {
    if (muted) return;
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    const t = audioCtx.currentTime + delay;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(t); o.stop(t + dur);
  }

  function playBachIntro() {
    // Toccata & Fugue in D minor opening motif
    [[587, 0.08], [523, 0.08], [587, 0.24], [523, 0.08], [466, 0.08], [440, 0.08], [392, 0.08], [349, 0.14], [330, 0.14], [294, 0.34]]
      .reduce((t, [f, d]) => { sfx(f, d, "square", 0.07, t); return t + d * 1.05; }, 0);
  }

  let best = Number(localStorage.getItem("tapps_turret_best") || 0);
  let state = "menu";
  let score = 0, wave = 1, angle = -Math.PI / 2, recoil = 0, muzzle = 0;
  let fireCooldown = 0, spawnTimer = 0, jetTimer = 4;
  let firing = false;
  let bullets = [], craft = [], troopers = [], bombs = [], particles = [];
  let landedLeft = 0, landedRight = 0;
  let keys = {};

  function startGame() {
    score = 0; wave = 1; angle = -Math.PI / 2; recoil = 0; muzzle = 0;
    bullets = []; craft = []; troopers = []; bombs = []; particles = [];
    landedLeft = 0; landedRight = 0;
    spawnTimer = 0.5; jetTimer = 5;
    state = "playing";
    overlay.classList.add("hidden");
    playBachIntro();
    updateHud();
  }

  function updateHud() {
    if (score > best) { best = score; localStorage.setItem("tapps_turret_best", String(best)); }
    hudScore.textContent = `SCORE ${score}`;
    hudBest.textContent = `BEST ${best}`;
    hudWave.textContent = `WAVE ${wave}`;
    hudThreat.textContent = `L ${landedLeft}/4 • R ${landedRight}/4`;
    btnView.textContent = mode3D ? "2D OLDSCHOOL" : "3D AA-GUNNER";
  }

  function burst(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, sp = 50 + Math.random() * 190;
      particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.45, color });
    }
  }

  function gameOver(reason) {
    state = "gameover";
    sfx(110, 0.35, "sawtooth", 0.14);
    burst(W / 2, GB - 46, "#fb7185", 36);
    ovTitle.textContent = "TURRET DESTROYED";
    ovDesc.textContent = `${reason} • Final Score: ${score} (Best: ${best})`;
    btnStart.textContent = "▶ PLAY AGAIN";
    overlay.classList.remove("hidden");
    updateHud();
  }

  function fire() {
    if (fireCooldown > 0 || state !== "playing") return;
    fireCooldown = 0.14;
    recoil = 1; muzzle = 0.08;
    const bx = W / 2 + Math.cos(angle) * 44;
    const by = GB - 48 + Math.sin(angle) * 44;
    bullets.push({ x: bx, y: by, vx: Math.cos(angle) * 760, vy: Math.sin(angle) * 760, life: 1.5 });
    score = Math.max(0, score - 1);
    sfx(680, 0.05, "sawtooth", 0.05);
    updateHud();
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.04, (now - last) / 1000);
    last = now;
    updateGroundBase();
    if (state === "playing") update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  function update(dt) {
    wave = 1 + Math.floor(score / 450);
    if (keys["ArrowLeft"] || keys["a"] || keys["A"]) angle -= 2.3 * dt;
    if (keys["ArrowRight"] || keys["d"] || keys["D"]) angle += 2.3 * dt;
    angle = Math.max(-Math.PI + 0.16, Math.min(-0.16, angle));

    fireCooldown = Math.max(0, fireCooldown - dt);
    recoil = Math.max(0, recoil - dt * 6);
    muzzle = Math.max(0, muzzle - dt);
    if (firing || keys[" "]) fire();

    // Spawn helicopters (balanced pace & capped paratrooper drops per helicopter)
    spawnTimer -= dt;
    const activeHelis = craft.filter(c => c.type === "heli").length;
    const maxHelis = Math.min(4, 2 + Math.floor(wave / 3));
    if (spawnTimer <= 0 && activeHelis < maxHelis) {
      const fromLeft = Math.random() < 0.5;
      const dropsLeft = (wave >= 4 && Math.random() < 0.35) ? 2 : 1;
      craft.push({
        type: "heli",
        x: fromLeft ? -40 : W + 40,
        y: 64 + Math.random() * (H * 0.24),
        vx: (fromLeft ? 1 : -1) * (88 + wave * 10 + Math.random() * 35),
        dropTimer: 1.0 + Math.random() * 1.6,
        dropsLeft
      });
      spawnTimer = Math.max(1.4, 3.2 - wave * 0.14);
    }

    // Spawn bomber jets
    jetTimer -= dt;
    if (jetTimer <= 0) {
      const fromLeft = Math.random() < 0.5;
      craft.push({
        type: "jet",
        x: fromLeft ? -50 : W + 50,
        y: 44 + Math.random() * 60,
        vx: (fromLeft ? 1 : -1) * (205 + wave * 16),
        dropped: false
      });
      jetTimer = Math.max(3.6, 8.2 - wave * 0.38);
    }

    // Update craft
    for (const c of craft) {
      c.x += c.vx * dt;
      if (c.type === "heli") {
        c.dropTimer -= dt;
        if (c.dropsLeft > 0 && c.dropTimer <= 0 && c.x > 70 && c.x < W - 70 && Math.abs(c.x - W / 2) > 85) {
          c.dropsLeft--;
          c.dropTimer = 1.8 + Math.random() * 1.4;
          troopers.push({ x: c.x, y: c.y + 12, vy: 44 + wave * 3.5, chute: true });
        }
      } else if (c.type === "jet" && !c.dropped && Math.abs(c.x - W / 2) < W * 0.36) {
        c.dropped = true;
        const bx = c.x, by = c.y + 10;
        const tx = W / 2, ty = GB - 42;
        const dx = tx - bx, dy = ty - by;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const speed = 215 + Math.min(130, wave * 15);
        bombs.push({ x: bx, y: by, vx: (dx / dist) * speed, vy: (dy / dist) * speed });
      }
    }
    craft = craft.filter(c => c.x > -90 && c.x < W + 90);

    // Update bombs (locked dead-center onto turret — guaranteed hit unless shot down)
    for (const b of bombs) {
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (Math.hypot(b.x - W / 2, b.y - (GB - 42)) < 34) {
        gameOver("Direct hit from a bomber jet!");
        return;
      }
    }
    bombs = bombs.filter(b => b.y < GB);

    // Update paratroopers
    for (const t of troopers) {
      t.y += (t.chute ? t.vy : 260) * dt;
      if (t.y >= GB - 24) {
        if (!t.chute) {
          burst(t.x, GB - 24, "#fbbf24", 10);
          score += 5;
        } else {
          if (t.x < W / 2) landedLeft++; else landedRight++;
          sfx(220, 0.1, "triangle", 0.08);
          if (landedLeft >= 4 || landedRight >= 4) {
            gameOver("4 paratroopers stormed your bunker!");
            return;
          }
        }
        t.dead = true;
        updateHud();
      }
    }
    troopers = troopers.filter(t => !t.dead);

    // Bullets & collisions
    for (const b of bullets) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      for (const c of craft) {
        if (!c.dead && Math.abs(b.x - c.x) < 28 && Math.abs(b.y - c.y) < 16) {
          c.dead = true; b.life = 0;
          score += c.type === "jet" ? 40 : 20;
          sfx(180, 0.14, "sawtooth", 0.09);
          burst(c.x, c.y, c.type === "jet" ? "#22d3ee" : "#a855f7", 18);
          updateHud();
        }
      }
      for (const bm of bombs) {
        if (!bm.dead && Math.hypot(b.x - bm.x, b.y - bm.y) < 18) {
          bm.dead = true; b.life = 0;
          score += 30;
          sfx(300, 0.12, "square", 0.08);
          burst(bm.x, bm.y, "#fbbf24", 16);
          updateHud();
        }
      }
      for (const t of troopers) {
        if (!t.dead && t.chute && Math.abs(b.x - t.x) < 18 && Math.abs(b.y - (t.y - 16)) < 16) {
          t.chute = false; b.life = 0;
          score += 10;
          sfx(520, 0.06, "square", 0.06);
          updateHud();
        } else if (!t.dead && Math.hypot(b.x - t.x, b.y - t.y) < 16) {
          t.dead = true; b.life = 0;
          score += 15;
          sfx(380, 0.07, "square", 0.06);
          burst(t.x, t.y, "#fb7185", 10);
          updateHud();
        }
      }
    }
    craft = craft.filter(c => !c.dead);
    bombs = bombs.filter(bm => !bm.dead);
    troopers = troopers.filter(t => !t.dead);
    bullets = bullets.filter(b => b.life > 0 && b.x >= 0 && b.x <= W && b.y >= 0 && b.y <= H);

    particles.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; });
    particles = particles.filter(p => p.life > 0);
  }

  const STARS = Array.from({ length: 55 }, (_, i) => ({
    x: ((i * 83) % 100) / 100,
    y: ((i * 47) % 78) / 100,
    r: 0.8 + (i % 3) * 0.6,
    p: i * 0.9
  }));
  let animTick = 0;

  function draw() {
    animTick += 0.16;
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#030712");
    grad.addColorStop(0.65, "#0b1124");
    grad.addColorStop(1, "#140c29");
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);

    // Twinkling stars
    for (const s of STARS) {
      const a = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(animTick * 0.4 + s.p));
      ctx.fillStyle = `rgba(226, 232, 240, ${a})`;
      ctx.beginPath(); ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2); ctx.fill();
    }

    // Concentric Android neon radar arcs from turret pivot
    ctx.save();
    for (const rf of [0.24, 0.46, 0.68]) {
      ctx.strokeStyle = "rgba(34, 211, 238, 0.09)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(W / 2, GB - 52, W * rf, Math.PI, 0);
      ctx.stroke();
    }
    ctx.restore();

    // 3D naval horizon grid (when toggled)
    if (mode3D) {
      ctx.strokeStyle = "rgba(34, 211, 238, 0.18)";
      ctx.lineWidth = 1;
      for (let i = 0; i < 8; i++) {
        const y = GB - 110 + i * 16;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }
      const rx = W / 2 + Math.cos(angle) * 210, ry = GB - 52 + Math.sin(angle) * 210;
      ctx.strokeStyle = "rgba(34, 211, 238, 0.65)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(rx, ry, 18, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(rx - 26, ry); ctx.lineTo(rx + 26, ry); ctx.moveTo(rx, ry - 26); ctx.lineTo(rx, ry + 26); ctx.stroke();
    }

    // Neon Ground Deck
    ctx.fillStyle = "#0b1224";
    ctx.fillRect(0, GB - 24, W, 24 + (H - GB));
    ctx.save();
    ctx.shadowColor = "#22d3ee"; ctx.shadowBlur = 10;
    ctx.strokeStyle = "#22d3ee"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(0, GB - 24); ctx.lineTo(W, GB - 24); ctx.stroke();
    ctx.restore();

    function drawNeonTrooper(x, footY, trooperH, color, withChute) {
      const headR = trooperH * 0.16;
      const headY = footY - trooperH * 0.84;
      const shoulderY = footY - trooperH * 0.64;
      const hipY = footY - trooperH * 0.34;
      const armHalf = trooperH * 0.24;
      const legHalf = trooperH * 0.18;

      ctx.save();
      ctx.lineCap = "round";
      if (withChute) {
        const canopyY = footY - trooperH * 1.45;
        const cw = trooperH * 1.25;
        const ch = trooperH * 0.9;
        ctx.fillStyle = "rgba(244, 114, 182, 0.28)";
        ctx.beginPath();
        ctx.ellipse(x, canopyY, cw * 0.5, ch * 0.5, 0, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#f472b6";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(x, canopyY, cw * 0.5, ch * 0.5, 0, Math.PI, 0);
        ctx.stroke();
        ctx.strokeStyle = "rgba(34, 211, 238, 0.75)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x - cw * 0.44, canopyY); ctx.lineTo(x, shoulderY);
        ctx.moveTo(x + cw * 0.44, canopyY); ctx.lineTo(x, shoulderY);
        ctx.stroke();
      }
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, headY, headR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x, headY + headR); ctx.lineTo(x, hipY);
      ctx.stroke();
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(x - armHalf, shoulderY); ctx.lineTo(x + armHalf, shoulderY);
      ctx.moveTo(x, hipY); ctx.lineTo(x - legHalf, footY);
      ctx.moveTo(x, hipY); ctx.lineTo(x + legHalf, footY);
      ctx.stroke();
      ctx.restore();
    }

    const landedColorLeft = landedLeft >= 3 ? "#fb7185" : "#f472b6";
    const landedColorRight = landedRight >= 3 ? "#fb7185" : "#f472b6";
    for (let i = 0; i < landedLeft; i++) drawNeonTrooper(W / 2 - 68 - i * 20, GB - 24, 26, landedColorLeft, false);
    for (let i = 0; i < landedRight; i++) drawNeonTrooper(W / 2 + 68 + i * 20, GB - 24, 26, landedColorRight, false);

    // Detailed Neon Helicopters & Delta-Wing Fighter Jets (Android style)
    for (const c of craft) {
      const dir = c.vx >= 0 ? 1 : -1;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(dir, 1);
      if (c.type === "jet") {
        // Afterburner flame
        const flame = 12 + Math.sin(animTick * 4) * 5;
        ctx.fillStyle = "#fb923c";
        ctx.beginPath(); ctx.moveTo(-24, -3); ctx.lineTo(-24 - flame, 0); ctx.lineTo(-24, 3); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#fde68a";
        ctx.beginPath(); ctx.moveTo(-24, -1.5); ctx.lineTo(-24 - flame * 0.55, 0); ctx.lineTo(-24, 1.5); ctx.closePath(); ctx.fill();

        // Sleek swept delta wing jet body
        ctx.shadowColor = "#22d3ee"; ctx.shadowBlur = 10;
        ctx.fillStyle = "#0e2a47";
        ctx.strokeStyle = "#22d3ee"; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(30, 1);
        ctx.lineTo(8, -6);
        ctx.lineTo(-14, -12);
        ctx.lineTo(-22, -4);
        ctx.lineTo(-24, 3);
        ctx.lineTo(14, 5);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        // Glowing gold cockpit canopy
        ctx.fillStyle = "#fbbf24";
        ctx.beginPath(); ctx.ellipse(10, -2.5, 7, 2.8, 0.1, 0, Math.PI * 2); ctx.fill();
      } else {
        // Neon Military Helicopter
        ctx.shadowColor = "#c084fc"; ctx.shadowBlur = 9;
        // Tail boom & tail rotor
        ctx.strokeStyle = "#c084fc"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-10, -1); ctx.lineTo(-32, -4); ctx.stroke();
        ctx.strokeStyle = "#e2e8f0"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-32, -10); ctx.lineTo(-32, 2); ctx.stroke();
        // Landing skids
        ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(-12, 11); ctx.lineTo(14, 11); ctx.moveTo(-6, 6); ctx.lineTo(-6, 11); ctx.moveTo(6, 6); ctx.lineTo(6, 11); ctx.stroke();
        // Rounded fuselage
        ctx.fillStyle = "#2a1247";
        ctx.strokeStyle = "#c084fc"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(-14, -7, 30, 14, 7); ctx.fill(); ctx.stroke();
        // Cyan cockpit glass
        ctx.fillStyle = "#22d3ee";
        ctx.beginPath(); ctx.roundRect(4, -5, 10, 6, 3); ctx.fill();
        // Spinning main rotor
        const rLen = 20 + Math.abs(Math.sin(animTick * 5)) * 12;
        ctx.strokeStyle = "#f8fafc"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(0, -12); ctx.moveTo(-rLen, -12); ctx.lineTo(rLen, -12); ctx.stroke();
      }
      ctx.restore();
    }

    // Aerodynamic Glowing Neon Bombs (pointed directly along trajectory toward turret)
    for (const bm of bombs) {
      ctx.save();
      ctx.translate(bm.x, bm.y);
      ctx.rotate(Math.atan2(bm.vy, bm.vx) - Math.PI / 2);
      ctx.shadowColor = "#fb7185"; ctx.shadowBlur = 10;
      ctx.fillStyle = "#fb7185";
      ctx.beginPath(); ctx.moveTo(-5, -9); ctx.lineTo(5, -9); ctx.lineTo(0, -3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#fbbf24";
      ctx.beginPath(); ctx.ellipse(0, 1, 5.5, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#fb7185"; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.restore();
    }

    // Paratroopers (Android neon stick-figure + glowing magenta chute)
    for (const t of troopers) {
      drawNeonTrooper(t.x, t.y + 8, 26, t.chute ? "#34d399" : "#f472b6", t.chute);
    }

    // Tracer bullets
    for (const b of bullets) {
      ctx.strokeStyle = "#fde68a"; ctx.lineWidth = mode3D ? 4 : 3;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - b.vx * 0.025, b.y - b.vy * 0.025);
      ctx.stroke();
    }

    // Layered Glowing Neon Barrel (Android TurretRenderer2D style)
    const barrelLen = (mode3D ? 58 : 48) - recoil * 8;
    ctx.save();
    ctx.translate(W / 2, GB - 52);
    ctx.rotate(angle);
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(34, 211, 238, 0.32)"; ctx.lineWidth = 18;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(barrelLen, 0); ctx.stroke();
    ctx.strokeStyle = "#22d3ee"; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(barrelLen, 0); ctx.stroke();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(barrelLen, 0); ctx.stroke();
    if (muzzle > 0) {
      ctx.shadowColor = "#fbbf24"; ctx.shadowBlur = 16;
      ctx.fillStyle = "rgba(251, 191, 36, 0.85)";
      ctx.beginPath(); ctx.arc(barrelLen + 4, 0, 14 * (muzzle / 0.08), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // Armored Neon Turret Tower & Dome
    ctx.save();
    ctx.shadowColor = "#22d3ee"; ctx.shadowBlur = 12;
    ctx.fillStyle = "#16213e";
    ctx.strokeStyle = "#22d3ee"; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(W / 2, GB - 48, 22, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#0f172a";
    ctx.beginPath(); ctx.roundRect(W / 2 - 32, GB - 48, 64, 24, 4); ctx.fill(); ctx.stroke();
    // Glowing armor core bar
    ctx.fillStyle = "#34d399";
    ctx.fillRect(W / 2 - 14, GB - 40, 28, 5);
    ctx.restore();

    particles.forEach(p => {
      ctx.globalAlpha = Math.max(0, p.life * 2);
      ctx.fillStyle = p.color; ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
    });
    ctx.globalAlpha = 1;
  }

  function aimAt(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    const x = clientX - r.left, y = clientY - r.top;
    angle = Math.atan2(y - (GB - 48), x - W / 2);
    angle = Math.max(-Math.PI + 0.16, Math.min(-0.16, angle));
  }

  canvas.addEventListener("pointermove", e => { if (state === "playing") aimAt(e.clientX, e.clientY); });
  canvas.addEventListener("pointerdown", e => {
    const t = e.pointerType === "touch" || e.pointerType === "pen";
    if (t !== touchMode) { touchMode = t; updateGroundBase(); }
  });
  canvas.addEventListener("pointerdown", e => { if (state === "playing") { aimAt(e.clientX, e.clientY); firing = true; fire(); } });
  window.addEventListener("pointerup", () => { firing = false; });
  window.addEventListener("keydown", e => {
    keys[e.key] = true;
    if (e.key === "v" || e.key === "V") { mode3D = !mode3D; updateHud(); }
    if (e.key === "Enter" && state !== "playing") startGame();
  });
  window.addEventListener("keyup", e => { keys[e.key] = false; });

  btnStart.addEventListener("click", startGame);
  btnView.addEventListener("click", () => { mode3D = !mode3D; updateHud(); });
  function syncMuteButton() {
    btnMute.textContent = muted ? "🔇" : "🔊";
    btnMute.setAttribute("aria-label", muted ? "Sound off" : "Sound on");
    btnMute.title = muted ? "Sound off" : "Sound on";
  }
  btnMute.addEventListener("click", () => {
    muted = !muted;
    localStorage.setItem("tapps_skyturret_muted", muted ? "1" : "0");
    if (muted && audioCtx && audioCtx.state === "running") audioCtx.suspend();
    else if (!muted && audioCtx && audioCtx.state === "suspended") audioCtx.resume();
    syncMuteButton();
  });
  syncMuteButton();

  updateHud();
  requestAnimationFrame(loop);
})();

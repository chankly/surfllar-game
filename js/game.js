(function (global) {
  'use strict';

  const S = global.Surfllar;
  const { clamp, lerp, damp, circleCircle, circleRect } = S.utils;
  const CFG = S.CONFIG;
  const SP = S.sprites;
  const W = CFG.VIEW_W;
  const H = CFG.VIEW_H;
  const SPEED = 292;
  const LOCAL_BASE_SPEED = 245;
  const LOCAL_RAMP_SPEED = 23;
  const SLOW_FACTOR = 0.5;
  const STORE_KEY = 'surfllar.records.v1';
  const AUDIO = S.audio;
  const TAU = Math.PI * 2;

  const MAX_DPR = 2;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const stage = document.getElementById('stage');
  const root = document.documentElement;
  const coarseQuery = global.matchMedia ? global.matchMedia('(pointer: coarse)') : null;
  let renderSX = 1;
  let renderSY = 1;

  function isCoarsePointer() {
    return !!(coarseQuery && coarseQuery.matches);
  }

  function setCanvasResolution(cssWidth) {
    const dpr = Math.min(global.devicePixelRatio || 1, MAX_DPR);
    const targetW = Math.max(320, Math.min(Math.round(W * MAX_DPR), Math.round(cssWidth * dpr)));
    const targetH = Math.max(180, Math.round(targetW * H / W));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    renderSX = canvas.width / W;
    renderSY = canvas.height / H;
  }

  const el = {
    lives: document.getElementById('lives'),
    timer: document.getElementById('timer'),
    fill: document.getElementById('progress-fill'),
    marker: document.getElementById('progress-marker'),
    screens: {
      start: document.getElementById('screen-start'),
      pause: document.getElementById('screen-pause'),
      win: document.getElementById('screen-win'),
      lose: document.getElementById('screen-lose'),
    },
    winStars: document.getElementById('win-stars'),
    winTime: document.getElementById('win-time'),
    winHits: document.getElementById('win-hits'),
    winMsg: document.getElementById('win-msg'),
    loseProgress: document.getElementById('lose-progress'),
    loseMsg: document.getElementById('lose-msg'),
    track: document.querySelector('.progress-track'),
    collect: document.getElementById('collect'),
    zoneBanner: document.getElementById('zone-banner'),
    btnMute: document.getElementById('btn-mute'),
    records: document.getElementById('records'),
    winCollect: document.getElementById('win-collect'),
    winRecord: document.getElementById('win-record'),
    btnPause: document.getElementById('btn-pause'),
  };

  function loadRecords() {
    const out = { bestTime: null, bestHits: null, bestCollect: null };
    try {
      const raw = global.localStorage.getItem(STORE_KEY);
      if (!raw) return out;
      const data = JSON.parse(raw);
      if (data && typeof data === 'object') {
        if (typeof data.bestTime === 'number' && isFinite(data.bestTime)) out.bestTime = data.bestTime;
        if (typeof data.bestHits === 'number' && isFinite(data.bestHits)) out.bestHits = data.bestHits;
        if (typeof data.bestCollect === 'number' && isFinite(data.bestCollect)) out.bestCollect = data.bestCollect;
      }
    } catch (err) {
      /* sin almacenamiento o datos corruptos: se empieza sin records */
    }
    return out;
  }

  function saveRecords() {
    try {
      global.localStorage.setItem(STORE_KEY, JSON.stringify(game.records));
    } catch (err) {
      /* sin persistencia */
    }
  }

  const game = {
    mode: 'start',      // 'start' | 'playing' | 'paused' | 'win' | 'lose'
    seed: 1,
    level: null,
    surfer: null,
    banistas: [],
    dogs: [],
    dogTimer: 0,
    local: null,
    fx: [],
    footprints: [],
    camX: 0,
    anim: 0,            // reloj visual (olas, rebotes...)
    time: 0,            // reloj de la partida
    lives: CFG.LIVES,
    hits: 0,
    collected: 0,
    zone: 0,
    bannerTimer: 0,
    records: loadRecords(),
    shake: 0,
    flash: 0,
    finish: null,       // { type, delay }
    stepTimer: 0,
    stepSide: 1,
  };

  const keys = new Set();
  const pointer = { down: false, x: 0, y: 0, mode: null, id: null, tx: 0, ty: 0 };

  function randomSeed() {
    return (Math.random() * 0x7fffffff) | 0;
  }

  // ------------------------------------------------------------ HUD y pantallas

  const hudCache = { lives: -1, time: '', prog: -1, collect: -1, total: -1 };

  function fmtTime(t) {
    const m = Math.floor(t / 60);
    const sec = t - m * 60;
    const whole = Math.floor(sec);
    const tenth = Math.floor((sec - whole) * 10);
    return m + ':' + String(whole).padStart(2, '0') + '.' + tenth;
  }

  function hitsLabel(n) {
    return n === 1 ? '1 golpe' : n + ' golpes';
  }

  function routeProgress(x) {
    return clamp((x - CFG.FIRST_CLUSTER_X) / (CFG.GOAL_X - CFG.END_BUFFER - CFG.FIRST_CLUSTER_X), 0, 1);
  }

  function updateHud(force) {
    if (force || hudCache.lives !== game.lives) {
      hudCache.lives = game.lives;
      let html = '';
      for (let i = 0; i < CFG.LIVES; i++) {
        html += '<span class="heart' + (i < game.lives ? '' : ' lost') + '">♥</span>';
      }
      el.lives.innerHTML = html;
    }
    const total = game.level && game.level.collectibles ? game.level.collectibles.length : 0;
    if (force || hudCache.collect !== game.collected || hudCache.total !== total) {
      hudCache.collect = game.collected;
      hudCache.total = total;
      el.collect.textContent = game.collected + '/' + total;
    }
    const t = fmtTime(game.time);
    if (force || hudCache.time !== t) {
      hudCache.time = t;
      el.timer.textContent = t;
    }
    const prog = clamp((game.surfer.x - CFG.START_X) / (CFG.GOAL_X - CFG.START_X), 0, 1);
    if (force || Math.abs(prog - hudCache.prog) > 0.0005) {
      hudCache.prog = prog;
      const pct = (prog * 100).toFixed(2) + '%';
      el.fill.style.width = pct;
      el.marker.style.left = pct;
    }
  }

  function showScreen(name) {
    for (const key in el.screens) {
      el.screens[key].classList.toggle('hidden', key !== name);
    }
    root.classList.toggle('is-playing', name === null);
  }

  function updateMuteUi() {
    const m = AUDIO.isMuted();
    el.btnMute.textContent = m ? '🔇' : '🔊';
    el.btnMute.setAttribute('aria-label', m ? 'Activar sonido' : 'Silenciar sonido');
    el.btnMute.title = m ? 'Sonido (M)' : 'Silenciar (M)';
    el.btnMute.classList.toggle('muted', m);
  }

  function updateRecordsUi() {
    const r = game.records;
    if (r.bestTime == null && r.bestHits == null && r.bestCollect == null) {
      el.records.classList.add('hidden');
      return;
    }
    const parts = [];
    if (r.bestTime != null) parts.push('Mejor tiempo ' + fmtTime(r.bestTime));
    if (r.bestHits != null) parts.push('Menos golpes: ' + hitsLabel(r.bestHits));
    if (r.bestCollect != null) parts.push('★ ' + r.bestCollect);
    el.records.textContent = 'Tus récords · ' + parts.join(' · ');
    el.records.classList.remove('hidden');
  }

  function buildZoneTicks() {
    const span = CFG.GOAL_X - CFG.END_BUFFER - CFG.FIRST_CLUSTER_X;
    for (let i = 1; i < S.ZONES.length; i++) {
      const x = CFG.FIRST_CLUSTER_X + S.ZONES[i].from * span;
      const pct = clamp((x - CFG.START_X) / (CFG.GOAL_X - CFG.START_X), 0, 1) * 100;
      const tick = document.createElement('span');
      tick.className = 'progress-zone';
      tick.style.left = pct.toFixed(2) + '%';
      el.track.appendChild(tick);
    }
  }

  function showZoneBanner(index) {
    const zone = S.ZONES[index];
    if (!zone) return;
    el.zoneBanner.classList.remove('danger');
    el.zoneBanner.innerHTML = '<span class="zone-num">Zona ' + (index + 1) + '</span>' + zone.name;
    el.zoneBanner.classList.remove('show');
    void el.zoneBanner.offsetWidth;
    el.zoneBanner.classList.add('show');
    game.bannerTimer = 2.75;
  }

  function showChaserBanner() {
    el.zoneBanner.classList.add('danger');
    el.zoneBanner.innerHTML = '<span class="zone-num">¡Aviso!</span>¡ONLY LOCALS! Corre y no pares';
    el.zoneBanner.classList.remove('show');
    void el.zoneBanner.offsetWidth;
    el.zoneBanner.classList.add('show');
    game.bannerTimer = 2.75;
  }

  function hideZoneBanner() {
    el.zoneBanner.classList.remove('show');
    el.zoneBanner.classList.remove('danger');
    game.bannerTimer = 0;
  }

  // ------------------------------------------------------------ ciclo de partida

  function newRun(seed) {
    game.seed = seed;
    game.level = S.generateLevel(seed);
    game.surfer = {
      x: CFG.START_X,
      y: CFG.START_Y,
      vx: 0,
      vy: 0,
      facing: 'right',
      walkPhase: 0,
      moving: false,
      invuln: 0,
    };
    game.banistas = [];
    game.dogs = [];
    game.dogTimer = 3 + Math.random() * 2.5;
    game.local = null;
    game.fx = [];
    game.footprints = [];
    game.camX = 0;
    game.time = 0;
    game.lives = CFG.LIVES;
    game.hits = 0;
    game.collected = 0;
    game.zone = 0;
    game.shake = 0;
    game.flash = 0;
    game.finish = null;
    game.stepTimer = 0;
    game.stepSide = 1;
    hideZoneBanner();
    updateHud(true);
  }

  function resetInput() {
    keys.clear();
    pointer.down = false;
    pointer.mode = null;
    pointer.id = null;
  }

  function startNewRun() {
    requestGameFullscreen();
    resetInput();
    newRun(randomSeed());
    game.mode = 'playing';
    showScreen(null);
    showZoneBanner(0);
  }

  function retryRun() {
    requestGameFullscreen();
    resetInput();
    newRun(game.seed);
    game.mode = 'playing';
    showScreen(null);
    showZoneBanner(0);
  }

  function pauseGame() {
    if (game.mode !== 'playing') return;
    game.mode = 'paused';
    resetInput();
    showScreen('pause');
  }

  function resumeGame() {
    if (game.mode !== 'paused') return;
    requestGameFullscreen();
    resetInput();
    game.mode = 'playing';
    showScreen(null);
  }

  function endRun(type) {
    resetInput();
    if (type === 'win') {
      game.mode = 'win';
      const stars = game.hits === 0 ? 3 : game.hits === 1 ? 2 : 1;
      let html = '';
      for (let i = 0; i < 3; i++) {
        html += '<span class="star' + (i < stars ? '' : ' off') + '">★</span>';
      }
      el.winStars.innerHTML = html;
      el.winTime.textContent = fmtTime(game.time);
      el.winHits.textContent = hitsLabel(game.hits);
      el.winCollect.textContent = game.collected + '/' + game.level.collectibles.length;
      el.winMsg.textContent = stars === 3
        ? '¡Paseo impecable, ni un solo encontronazo!'
        : stars === 2
          ? '¡Buen paseo! Solo un despiste por el camino.'
          : 'Lo importante es llegar… ¡y has llegado!';

      const r = game.records;
      const wasEmpty = r.bestTime == null && r.bestHits == null && r.bestCollect == null;
      const improvedTime = r.bestTime == null || game.time < r.bestTime;
      const improvedHits = r.bestHits == null || game.hits < r.bestHits;
      const improvedCollect = r.bestCollect == null || game.collected > r.bestCollect;
      if (improvedTime) r.bestTime = game.time;
      if (improvedHits) r.bestHits = game.hits;
      if (improvedCollect) r.bestCollect = game.collected;
      if (improvedTime || improvedHits || improvedCollect) saveRecords();

      if (wasEmpty) {
        el.winRecord.textContent = 'Récord guardado · ' + fmtTime(game.time) + ' · ' + hitsLabel(game.hits) + ' · ' + game.collected + (game.collected === 1 ? ' estrella' : ' estrellas');
        el.winRecord.classList.remove('hidden');
      } else if (improvedTime || improvedHits || improvedCollect) {
        const bits = [];
        if (improvedTime) bits.push('Mejor tiempo ' + fmtTime(game.time));
        if (improvedHits) bits.push('Menos golpes: ' + hitsLabel(game.hits));
        if (improvedCollect) bits.push('Más estrellas: ' + game.collected);
        el.winRecord.textContent = '¡Nuevo récord! ' + bits.join(' · ');
        el.winRecord.classList.remove('hidden');
      } else {
        el.winRecord.textContent = '';
        el.winRecord.classList.add('hidden');
      }
      updateRecordsUi();
      AUDIO.play('win');
      showScreen('win');
    } else {
      game.mode = 'lose';
      const prog = Math.round(clamp((game.surfer.x - CFG.START_X) / (CFG.GOAL_X - CFG.START_X), 0, 1) * 100);
      el.loseProgress.textContent = prog + '%';
      el.loseMsg.textContent = prog >= 70
        ? '¡Estabas casi llegando al contenedor!'
        : prog >= 35
          ? 'Buen avance, pero la playa se te ha puesto difícil.'
          : 'La orilla estaba llena de gente… ¡prueba otra vez!';
      AUDIO.play('lose');
      showScreen('lose');
    }
    updateHud(true);
  }

  // ------------------------------------------------------------ entrada

  function canvasPos(ev) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - r.left) * (W / r.width),
      y: (ev.clientY - r.top) * (H / r.height),
    };
  }

  function touchTarget(ev) {
    const p = canvasPos(ev);
    return {
      x: clamp(clamp(p.x, 0, W) + game.camX, 56, CFG.GOAL_X + 40),
      y: clamp(clamp(p.y, 0, H), CFG.PLAY_TOP, CFG.PLAY_BOTTOM),
    };
  }

  global.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'arrowup' || k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright' || k === ' ') {
      e.preventDefault();
    }
    if (e.repeat) {
      keys.add(k);
      return;
    }
    AUDIO.unlock();
    if (k === 'm') {
      const m = AUDIO.toggle();
      updateMuteUi();
      if (!m) AUDIO.play('click');
      return;
    }
    if (k === 'p' || k === 'escape') {
      if (game.mode === 'playing') { AUDIO.play('click'); pauseGame(); }
      else if (game.mode === 'paused') { AUDIO.play('click'); resumeGame(); }
      return;
    }
    if (k === 'enter' || k === ' ') {
      if (game.mode === 'start' || game.mode === 'win') { AUDIO.play('click'); startNewRun(); return; }
      if (game.mode === 'lose') { AUDIO.play('click'); retryRun(); return; }
      if (game.mode === 'paused') { AUDIO.play('click'); resumeGame(); return; }
    }
    keys.add(k);
  });

  global.addEventListener('keyup', (e) => {
    keys.delete(e.key.toLowerCase());
  });

  global.addEventListener('blur', () => {
    resetInput();
  });

  stage.addEventListener('pointerdown', (e) => {
    if (game.mode !== 'playing') return;
    if (e.target && e.target.closest && e.target.closest('button')) return;
    requestGameFullscreen();
    AUDIO.unlock();
    if (pointer.down) return;
    pointer.down = true;
    pointer.id = e.pointerId;
    if (e.pointerType === 'touch') {
      // Tocar la playa fija el destino en el mundo; el surfista camina hacia el punto tocado.
      const p = touchTarget(e);
      pointer.mode = 'touch';
      pointer.tx = p.x;
      pointer.ty = p.y;
    } else {
      const p = canvasPos(e);
      pointer.mode = 'drag';
      pointer.x = p.x;
      pointer.y = p.y;
    }
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* puntero sintetico */ }
  });

  stage.addEventListener('pointermove', (e) => {
    if (!pointer.down) return;
    if (pointer.id !== null && e.pointerId !== pointer.id) return;
    if (pointer.mode === 'touch') {
      const p = touchTarget(e);
      pointer.tx = p.x;
      pointer.ty = p.y;
    } else if (pointer.mode === 'drag') {
      const p = canvasPos(e);
      pointer.x = p.x;
      pointer.y = p.y;
    }
  });

  const endPointer = (e) => {
    if (!pointer.down) return;
    if (pointer.id !== null && e && e.pointerId !== undefined && e.pointerId !== pointer.id) return;
    pointer.down = false;
    pointer.id = null;
    if (pointer.mode !== 'touch') pointer.mode = null;
  };
  stage.addEventListener('pointerup', endPointer);
  stage.addEventListener('pointercancel', endPointer);

  // ------------------------------------------------------------ actualizacion

  function makeBanista(sp) {
    return {
      x: sp.x + sp.jitter,
      y: 764,
      palette: Math.floor(Math.random() * 5),
      scale: 0.86 + Math.random() * 0.2,
      speed: 56 + Math.random() * 26,
      phaseSpeed: 7 + Math.random() * 2,
      walkPhase: Math.random() * TAU,
      state: 'walk',
      fade: 0,
    };
  }

  function spawnDog() {
    const p = routeProgress(game.surfer.x);
    game.dogs.push({
      x: game.camX + W + 70,
      y: CFG.PLAY_TOP + 34 + Math.random() * (CFG.PLAY_BOTTOM - CFG.PLAY_TOP - 68),
      speed: 300 + 60 * p + Math.random() * 50,
      phase: Math.random() * TAU,
      variant: Math.floor(Math.random() * 4),
    });
    AUDIO.play('bark');
  }

  function spawnLocal() {
    const s = game.surfer;
    const side = Math.random() < 0.5 ? -1 : 1;
    game.local = {
      x: game.camX - 70,
      y: clamp(s.y + side * (60 + Math.random() * 40), CFG.PLAY_TOP + 10, CFG.PLAY_BOTTOM - 10),
      face: 1,
      phase: 0,
      speed: 0,
    };
    showChaserBanner();
    AUDIO.play('shout');
  }

  function hitSurfer(sx, sy) {
    const s = game.surfer;
    game.lives -= 1;
    game.hits += 1;
    s.invuln = 1.8;
    game.shake = 13;
    game.flash = 1;

    let dx = s.x - sx;
    let dy = s.y - sy;
    const len = Math.hypot(dx, dy);
    if (len < 1) {
      dx = -1;
      dy = 0;
    } else {
      dx /= len;
      dy /= len;
    }
    s.vx = dx * 430;
    s.vy = dy * 430;

    game.fx.push({ type: 'bang', x: sx, y: sy - 54, life: 0.85, max: 0.85 });
    game.fx.push({ type: 'ring', x: s.x, y: s.y, life: 0.45, max: 0.45 });
    AUDIO.play('hit');

    if (game.lives <= 0 && !game.finish) {
      game.finish = { type: 'lose', delay: 0.65 };
      s.vx *= 0.4;
      s.vy *= 0.4;
    }
    updateHud(true);
  }

  function update(dt) {
    if (game.mode !== 'paused') game.anim += dt;
    if (game.mode !== 'playing') return;

    const s = game.surfer;
    const level = game.level;
    const playing = !game.finish;

    if (playing) game.time += dt;
    if (game.bannerTimer > 0) {
      game.bannerTimer -= dt;
      if (game.bannerTimer <= 0) el.zoneBanner.classList.remove('show');
    }

    // --- entrada de movimiento
    let ix = 0;
    let iy = 0;
    if (playing) {
      if (keys.has('arrowleft') || keys.has('a')) ix -= 1;
      if (keys.has('arrowright') || keys.has('d')) ix += 1;
      if (keys.has('arrowup') || keys.has('w')) iy -= 1;
      if (keys.has('arrowdown') || keys.has('s')) iy += 1;
      if (ix !== 0 || iy !== 0) {
        const l = Math.hypot(ix, iy);
        ix /= l;
        iy /= l;
      } else if (pointer.mode === 'touch') {
        const dx = pointer.tx - s.x;
        const dy = pointer.ty - s.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 16) {
          const mag = Math.min(1, dist / 70);
          ix = (dx / dist) * mag;
          iy = (dy / dist) * mag;
        }
      } else if (pointer.mode === 'drag') {
        const dx = pointer.x + game.camX - s.x;
        const dy = pointer.y - s.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 16) {
          const mag = Math.min(1, dist / 70);
          ix = (dx / dist) * mag;
          iy = (dy / dist) * mag;
        }
      }
      if (keys.has('shift')) {
        ix *= SLOW_FACTOR;
        iy *= SLOW_FACTOR;
      }
    }

    // --- movimiento
    if (playing) {
      s.vx = damp(s.vx, ix * SPEED, 12, dt);
      s.vy = damp(s.vy, iy * SPEED, 12, dt);
    } else {
      s.vx = damp(s.vx, 0, 8, dt);
      s.vy = damp(s.vy, 0, 8, dt);
    }
    s.x = clamp(s.x + s.vx * dt, 56, CFG.GOAL_X + 40);
    s.y = clamp(s.y + s.vy * dt, CFG.PLAY_TOP, CFG.PLAY_BOTTOM);

    const spd = Math.hypot(s.vx, s.vy);
    s.moving = spd > 22;
    if (s.moving) {
      s.walkPhase += dt * (4.4 + (spd / SPEED) * 8.2);
      if (Math.abs(s.vx) > 30 && Math.abs(s.vx) >= Math.abs(s.vy) * 0.75) {
        s.facing = s.vx > 0 ? 'right' : 'left';
      } else if (s.vy < -30) {
        s.facing = 'up';
      } else if (s.vy > 30) {
        s.facing = 'down';
      }
      game.stepTimer -= dt;
      if (game.stepTimer <= 0) {
        game.stepTimer = 0.16;
        game.stepSide *= -1;
        game.footprints.push({
          x: s.x + game.stepSide * 5,
          y: s.y + 1.5,
          rot: game.stepSide * 0.28,
          life: 3,
          max: 3,
        });
        if (game.footprints.length > 110) game.footprints.shift();
        AUDIO.play('step');
      }
    } else {
      game.stepTimer = 0;
    }
    if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);

    // --- camara
    const camTarget = clamp(s.x - W * 0.34, 0, CFG.WORLD_W - W);
    game.camX = damp(game.camX, camTarget, 7, dt);

    // --- zona tematica
    if (playing) {
      const zi = S.zoneAt(routeProgress(s.x));
      if (zi > game.zone) {
        game.zone = zi;
        showZoneBanner(zi);
        AUDIO.play('zone');
      }
    }

    // --- aparicion de banistas
    for (const sp of level.spawners) {
      if (!sp.spawned && sp.x < game.camX + W + 40) {
        sp.spawned = true;
        game.banistas.push(makeBanista(sp));
      }
    }
    for (let i = game.banistas.length - 1; i >= 0; i--) {
      const b = game.banistas[i];
      b.walkPhase += dt * b.phaseSpeed;
      if (b.state === 'walk') {
        b.y -= b.speed * dt;
        if (b.y <= CFG.SEA_Y + 12) {
          b.state = 'swim';
          b.fade = 0;
        }
      } else {
        b.y -= b.speed * 0.38 * dt;
        b.fade += dt / 1.15;
        if (b.fade >= 1) game.banistas.splice(i, 1);
      }
    }

    // --- perros que cruzan la playa corriendo
    if (playing) {
      game.dogTimer -= dt;
      if (game.dogTimer <= 0) {
        spawnDog();
        game.dogTimer = lerp(10.5, 7.0, routeProgress(s.x)) + Math.random() * 2.5;
      }
    }
    for (let i = game.dogs.length - 1; i >= 0; i--) {
      const d = game.dogs[i];
      d.x -= d.speed * dt;
      d.phase += dt * 13;
      if (d.x < game.camX - 90) game.dogs.splice(i, 1);
    }

    // --- surfista local que persigue al jugador desde un tercio del recorrido
    if (playing && !game.local && routeProgress(s.x) >= CFG.LOCAL_TRIGGER_P) {
      spawnLocal();
    }
    if (game.local) {
      const L = game.local;
      const dx = s.x - L.x;
      const dy = s.y - L.y;
      const dist = Math.hypot(dx, dy);
      if (Math.abs(dx) > 4) L.face = dx > 0 ? 1 : -1;
      if (playing) {
        const targetSpeed = LOCAL_BASE_SPEED + LOCAL_RAMP_SPEED * routeProgress(s.x);
        L.speed = damp(L.speed, targetSpeed, 4, dt);
        if (dist > 1) {
          const stepLen = Math.min(dist, L.speed * dt);
          L.x = clamp(L.x + (dx / dist) * stepLen, 56, CFG.GOAL_X + 40);
          L.y = clamp(L.y + (dy / dist) * stepLen, CFG.PLAY_TOP, CFG.PLAY_BOTTOM);
        }
        L.phase += dt * (5 + (L.speed / 260) * 8);
      }
    }

    // --- pelotas de las palas y cangrejos
    for (const o of level.obstacles) {
      if (o.type === 'palas') {
        o.phase += o.speed * dt;
      } else if (o.type === 'triple') {
        o.phase1 += o.speed1 * dt;
        o.phase2 += o.speed2 * dt;
      } else if (o.type === 'crab') {
        o.phase += o.speed * dt;
      }
    }

    // --- colisiones y meta
    if (playing) {
      if (s.invuln <= 0) {
        const R = CFG.SURFER_RADIUS;
        let hit = null;
        for (const o of level.obstacles) {
          if (Math.abs(o.x - s.x) > 320) continue;
          if (o.type === 'tumbado') {
            if (circleRect(s.x, s.y, R, o.x - 39, o.y - 16, 78, 32)) {
              hit = { x: o.x, y: o.y };
              break;
            }
          } else if (o.type === 'castle') {
            if (circleRect(s.x, s.y, R, o.x - CFG.CASTLE.w / 2, o.y - CFG.CASTLE.h / 2, CFG.CASTLE.w, CFG.CASTLE.h)) {
              hit = { x: o.x, y: o.y };
              break;
            }
          } else if (o.type === 'crab') {
            const cxp = S.crabX(o);
            if (circleCircle(s.x, s.y, R, cxp, o.y, CFG.CRAB_RADIUS)) {
              hit = { x: cxp, y: o.y };
              break;
            }
          } else if (o.type === 'palas') {
            const players = S.palasPlayers(o);
            for (const pl of players) {
              if (circleCircle(s.x, s.y, R, pl.x, pl.y, 19)) {
                hit = { x: pl.x, y: pl.y };
                break;
              }
            }
            if (!hit) {
              const ball = S.palasBall(o);
              if (circleCircle(s.x, s.y, R, ball.x, ball.y, 11)) {
                hit = { x: ball.x, y: ball.y };
              }
            }
            if (hit) break;
          } else if (o.type === 'triple') {
            const players = S.triplePlayers(o);
            for (const pl of players) {
              if (circleCircle(s.x, s.y, R, pl.x, pl.y, 19)) {
                hit = { x: pl.x, y: pl.y };
                break;
              }
            }
            if (!hit) {
              const balls = S.tripleBalls(o);
              for (const b of balls) {
                if (circleCircle(s.x, s.y, R, b.x, b.y, 11)) {
                  hit = { x: b.x, y: b.y };
                  break;
                }
              }
            }
            if (hit) break;
          }
        }
        if (!hit) {
          for (const b of game.banistas) {
            if (b.state !== 'walk') continue;
            if (circleCircle(s.x, s.y, R, b.x, b.y, 15 * b.scale)) {
              hit = { x: b.x, y: b.y };
              break;
            }
          }
        }
        if (!hit) {
          for (const d of game.dogs) {
            if (circleCircle(s.x, s.y, R, d.x, d.y, CFG.DOG_RADIUS)) {
              hit = { x: d.x, y: d.y };
              break;
            }
          }
        }
        if (!hit && game.local) {
          const L = game.local;
          if (circleCircle(s.x, s.y, R, L.x, L.y, CFG.LOCAL_RADIUS)) {
            hit = { x: L.x, y: L.y };
          }
        }
        if (hit) hitSurfer(hit.x, hit.y);
      }

      // --- estrellas doradas
      if (!game.finish) {
        for (const c of level.collectibles) {
          if (c.taken || Math.abs(c.x - s.x) > 80) continue;
          if (Math.hypot(s.x - c.x, s.y - c.y) < CFG.COLLECT_RADIUS) {
            c.taken = true;
            game.collected += 1;
            game.fx.push({ type: 'sparkle', x: c.x, y: c.y - 14, life: 0.55, max: 0.55 });
            AUDIO.play('pickup');
            updateHud(true);
          }
        }
      }

      if (!game.finish && s.x >= CFG.GOAL_X) {
        game.finish = { type: 'win', delay: 1.05 };
        game.fx.push({ type: 'ring', x: s.x, y: s.y, life: 0.6, max: 0.6, color: '#ffd23f' });
      }
    }

    // --- cuenta atras de fin de partida
    if (game.finish) {
      game.finish.delay -= dt;
      if (game.finish.delay <= 0) {
        const type = game.finish.type;
        game.finish = null;
        endRun(type);
      }
    }

    // --- efectos
    game.shake = Math.max(0, game.shake - dt * 42);
    game.flash = Math.max(0, game.flash - dt * 2.4);
    for (let i = game.fx.length - 1; i >= 0; i--) {
      game.fx[i].life -= dt;
      if (game.fx[i].life <= 0) game.fx.splice(i, 1);
    }
    for (let i = game.footprints.length - 1; i >= 0; i--) {
      game.footprints[i].life -= dt;
      if (game.footprints[i].life <= 0) game.footprints.splice(i, 1);
    }

    updateHud(false);
  }

  // ------------------------------------------------------------ render

  function render() {
    ctx.setTransform(renderSX, 0, 0, renderSY, 0, 0);
    ctx.clearRect(0, 0, W, H);

    let shx = 0;
    let shy = 0;
    if (game.shake > 0) {
      shx = (Math.random() * 2 - 1) * game.shake;
      shy = (Math.random() * 2 - 1) * game.shake * 0.7;
    }

    ctx.save();
    ctx.translate(shx, shy);
    SP.drawBackground(ctx, game.camX, game.anim);

    const camX = game.camX;
    const t = game.anim;
    const x0 = camX - 120;
    const x1 = camX + W + 120;
    const level = game.level;

    ctx.save();
    ctx.translate(-camX, 0);

    if (pointer.mode === 'touch' && !game.finish) {
      const mdx = pointer.tx - game.surfer.x;
      const mdy = pointer.ty - game.surfer.y;
      if (Math.hypot(mdx, mdy) > 16) {
        const pulse = 1 + Math.sin(t * 6) * 0.12;
        ctx.save();
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = '#fffdf6';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(pointer.tx, pointer.ty, 16 * pulse, 9 * pulse, 0, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,95,74,0.9)';
        ctx.beginPath();
        ctx.arc(pointer.tx, pointer.ty, 4, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    for (const fp of game.footprints) {
      if (fp.x < x0 || fp.x > x1) continue;
      SP.drawFootprint(ctx, fp);
    }
    for (const d of level.decor) {
      if (d.x < camX - 30 || d.x > camX + W + 30) continue;
      SP.drawDecor(ctx, d);
    }

    // elementos ordenados por profundidad (y de los pies)
    const items = [];
    for (const o of level.obstacles) {
      if (o.type === 'tumbado') {
        if (o.x < x0 || o.x > x1) continue;
        items.push({ y: o.y, kind: 'tumbado', o });
      } else if (o.type === 'castle') {
        if (o.x < x0 || o.x > x1) continue;
        items.push({ y: o.y, kind: 'castle', o });
      } else if (o.type === 'crab') {
        if (o.x < x0 - 100 || o.x > x1 + 100) continue;
        items.push({ y: o.y, kind: 'crab', o, x: S.crabX(o) });
      } else if (o.type === 'palas') {
        if (o.x < x0 - 140 || o.x > x1 + 140) continue;
        const players = S.palasPlayers(o);
        const ball = S.palasBall(o);
        items.push({ y: players[0].y, kind: 'p1', o, pl: players[0] });
        items.push({ y: players[1].y, kind: 'p2', o, pl: players[1] });
        items.push({ y: ball.y, kind: 'ballpos', ball });
      } else if (o.type === 'triple') {
        if (o.x < x0 - 140 || o.x > x1 + 140) continue;
        const players = S.triplePlayers(o);
        for (let i = 0; i < players.length; i++) {
          items.push({ y: players[i].y, kind: 'tpp', o, pl: players[i], pal: o.palette + i });
        }
        for (const ball of S.tripleBalls(o)) {
          items.push({ y: ball.y, kind: 'ballpos', ball });
        }
      }
    }
    for (const c of level.collectibles) {
      if (c.taken || c.x < x0 || c.x > x1) continue;
      items.push({ y: c.y, kind: 'collectible', c });
    }
    for (const d of game.dogs) {
      if (d.x < camX - 80 || d.x > camX + W + 80) continue;
      items.push({ y: d.y, kind: 'dog', d });
    }
    for (const b of game.banistas) {
      if (b.x < camX - 40 || b.x > camX + W + 40) continue;
      if (b.y > H + 60 || b.y < -40) continue;
      items.push({ y: b.y, kind: 'banista', b });
    }
    const s = game.surfer;
    items.push({ y: s.y + 0.01, kind: 'surfer' });
    if (game.local && game.local.x > camX - 200 && game.local.x < camX + W + 200) {
      items.push({ y: game.local.y, kind: 'local' });
    }
    items.push({ y: CFG.CONTAINER.baseY, kind: 'container' });
    items.push({ y: CFG.MONITOR.y, kind: 'monitor' });
    const greeting = s.x > CFG.GOAL_X - 660 || (game.finish && game.finish.type === 'win');
    if (greeting) items.push({ y: CFG.MONITOR.y + 0.5, kind: 'bubble' });

    items.sort((a, b) => a.y - b.y);

    for (const it of items) {
      if (it.kind === 'tumbado') {
        SP.drawTumbado(ctx, it.o);
      } else if (it.kind === 'castle') {
        SP.drawCastle(ctx, it.o, t);
      } else if (it.kind === 'crab') {
        SP.drawCrab(ctx, it.o, it.x, t);
      } else if (it.kind === 'collectible') {
        SP.drawCollectible(ctx, it.c, t);
      } else if (it.kind === 'dog') {
        SP.drawDog(ctx, it.d, t);
      } else if (it.kind === 'p1') {
        SP.drawPaddlePlayer(ctx, it.pl, it.o.palette, t, it.pl.swingOffset);
      } else if (it.kind === 'p2') {
        SP.drawPaddlePlayer(ctx, it.pl, it.o.palette + 1, t, it.pl.swingOffset);
      } else if (it.kind === 'tpp') {
        SP.drawPaddlePlayer(ctx, it.pl, it.pal, t, it.pl.swingOffset);
      } else if (it.kind === 'ballpos') {
        SP.drawPalasBall(ctx, it.ball);
      } else if (it.kind === 'monitor') {
        SP.drawMonitor(ctx, CFG.MONITOR.x, CFG.MONITOR.y, t);
      } else if (it.kind === 'bubble') {
        SP.drawMonitorBubble(ctx, CFG.MONITOR.x, CFG.MONITOR.y, t);
      } else if (it.kind === 'banista') {
        SP.drawBanista(ctx, it.b, t);
      } else if (it.kind === 'surfer') {
        ctx.save();
        if (s.invuln > 0) {
          ctx.globalAlpha = 0.42 + 0.4 * Math.abs(Math.sin(t * 20));
        }
        if (game.finish && game.finish.type === 'win') {
          ctx.translate(0, -Math.abs(Math.sin(t * 9)) * 9);
        }
        SP.drawSurfer(ctx, s);
        ctx.restore();
      } else if (it.kind === 'local') {
        SP.drawLocal(ctx, game.local, t);
      } else if (it.kind === 'container') {
        SP.drawContainer(ctx, CFG.CONTAINER, t);
      }
    }

    // efectos por encima de todo
    for (const f of game.fx) {
      const k = f.life / f.max;
      if (f.type === 'bang') {
        ctx.save();
        ctx.globalAlpha = Math.min(1, f.life * 3);
        const y = f.y - (1 - k) * 20;
        ctx.font = '900 30px "Arial Black", "Trebuchet MS", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#ffffff';
        ctx.strokeText('!', f.x, y);
        ctx.fillStyle = '#ff4d3d';
        ctx.fillText('!', f.x, y);
        ctx.restore();
      } else if (f.type === 'ring') {
        ctx.save();
        const r = (1 - k) * 34 + 6;
        ctx.globalAlpha = k * 0.85;
        ctx.strokeStyle = f.color || '#ff5f4a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(f.x, f.y, r, r * 0.55, 0, 0, TAU);
        ctx.stroke();
        ctx.restore();
      } else if (f.type === 'sparkle') {
        ctx.save();
        const rr = (1 - k) * 16 + 8;
        ctx.globalAlpha = Math.min(1, k * 1.2);
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const rad = i % 2 === 0 ? rr : rr * 0.38;
          const a = (i * Math.PI) / 4 - Math.PI / 2;
          const px = f.x + Math.cos(a) * rad;
          const py = f.y + Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.restore(); // mundo

    if (game.flash > 0.01) {
      const gr = ctx.createRadialGradient(W / 2, H / 2, 250, W / 2, H / 2, 780);
      gr.addColorStop(0, 'rgba(255,70,45,0)');
      gr.addColorStop(1, 'rgba(255,70,45,' + (0.45 * game.flash).toFixed(3) + ')');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, W, H);
    }

    ctx.restore(); // sacudida
  }

  // ------------------------------------------------------------ arranque

  let last = performance.now();

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  function fullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  function lockLandscape() {
    const orientation = global.screen && global.screen.orientation;
    if (!orientation || !orientation.lock) return;
    try {
      const result = orientation.lock('landscape');
      if (result && result.catch) result.catch(() => { /* orientacion no bloqueable */ });
    } catch (err) {
      /* sin bloqueo de orientacion */
    }
  }

  // En movil se pide pantalla completa dentro de un gesto para ocultar la barra del navegador.
  function requestGameFullscreen() {
    if (!isCoarsePointer() || fullscreenElement()) return;
    const target = document.documentElement;
    try {
      if (target.requestFullscreen) {
        const result = target.requestFullscreen({ navigationUI: 'hide' });
        if (result && result.catch) result.catch(() => { /* denegado o sin soporte */ });
      } else if (target.webkitRequestFullscreen) {
        target.webkitRequestFullscreen();
      }
    } catch (err) {
      /* sin pantalla completa nativa */
    }
  }

  function onFullscreenChange() {
    if (fullscreenElement() && isCoarsePointer()) lockLandscape();
    resize();
  }
  document.addEventListener('fullscreenchange', onFullscreenChange);
  document.addEventListener('webkitfullscreenchange', onFullscreenChange);

  function resize() {
    const vw = global.innerWidth || W;
    const vh = global.innerHeight || H;
    const coarse = isCoarsePointer();
    const mobileLayout = coarse || vw <= 900 || vh <= 560;
    const portrait = vh > vw;
    root.classList.toggle('touch-device', coarse);
    root.classList.toggle('layout-mobile', mobileLayout);
    root.classList.toggle('is-portrait', coarse && portrait);

    if (mobileLayout) {
      stage.style.transform = '';
      const sw = stage.clientWidth || vw;
      const sh = stage.clientHeight || vh;
      const cw = Math.min(sw, sh * W / H);
      const ch = cw * H / W;
      canvas.style.width = cw.toFixed(2) + 'px';
      canvas.style.height = ch.toFixed(2) + 'px';
      canvas.style.left = ((sw - cw) / 2).toFixed(2) + 'px';
      canvas.style.top = ((sh - ch) / 2).toFixed(2) + 'px';
      setCanvasResolution(cw);
    } else {
      const sc = Math.min(vw / W, vh / H);
      stage.style.transform = 'translate(-50%, -50%) scale(' + sc + ')';
      canvas.style.width = '';
      canvas.style.height = '';
      canvas.style.left = '';
      canvas.style.top = '';
      setCanvasResolution(W);
    }

    if (coarse && portrait && game.mode === 'playing') pauseGame();
  }
  global.addEventListener('resize', resize);
  global.addEventListener('orientationchange', () => {
    setTimeout(resize, 120);
    setTimeout(resize, 350);
  });
  if (global.visualViewport) global.visualViewport.addEventListener('resize', resize);
  if (coarseQuery && coarseQuery.addEventListener) coarseQuery.addEventListener('change', resize);
  else if (coarseQuery && coarseQuery.addListener) coarseQuery.addListener(resize);
  resize();

  function onButton(id, fn) {
    document.getElementById(id).addEventListener('click', (e) => {
      const btn = e.currentTarget;
      if (btn && btn.blur) btn.blur();
      AUDIO.unlock();
      AUDIO.play('click');
      fn();
    });
  }
  onButton('btn-start', startNewRun);
  onButton('btn-resume', resumeGame);
  onButton('btn-win-again', startNewRun);
  onButton('btn-retry', retryRun);
  onButton('btn-new', startNewRun);

  el.btnMute.addEventListener('click', (e) => {
    if (e.currentTarget && e.currentTarget.blur) e.currentTarget.blur();
    AUDIO.unlock();
    const m = AUDIO.toggle();
    updateMuteUi();
    if (!m) AUDIO.play('click');
  });

  if (el.btnPause) {
    el.btnPause.addEventListener('click', (e) => {
      if (e.currentTarget && e.currentTarget.blur) e.currentTarget.blur();
      AUDIO.unlock();
      if (game.mode !== 'playing') return;
      AUDIO.play('click');
      pauseGame();
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.mode === 'playing') pauseGame();
  });

  buildZoneTicks();
  updateMuteUi();
  newRun(randomSeed());
  game.mode = 'start';
  updateRecordsUi();
  showScreen('start');

  requestAnimationFrame(frame);
})(typeof window !== 'undefined' ? window : globalThis);

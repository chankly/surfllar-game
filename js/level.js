(function (global) {
  'use strict';

  const Surfllar = global.Surfllar || (global.Surfllar = {});
  const { clamp, lerp, mulberry32 } = Surfllar.utils;

  const CONFIG = {
    VIEW_W: 1280,
    VIEW_H: 720,
    SEA_Y: 168,          // linea de orilla (fin de la arena mojada)
    PLAY_TOP: 208,       // y minima de los pies del surfista
    PLAY_BOTTOM: 692,    // y maxima de los pies del surfista
    OB_TOP: 252,         // banda donde pueden colocarse los obstaculos estaticos
    OB_BOTTOM: 648,
    WORLD_W: 10800,
    START_X: 140,
    START_Y: 520,
    GOAL_X: 10160,
    CONTAINER: { x: 10440, baseY: 612, w: 312, h: 172 },
    MONITOR: { x: 10316, y: 660 },
    SURFER_RADIUS: 17,
    LIVES: 3,
    FIRST_CLUSTER_X: 1020,
    END_BUFFER: 420,
    CASTLE: { w: 46, h: 30 },
    CRAB_RADIUS: 13,
    DOG_RADIUS: 20,
    LOCAL_RADIUS: 18,
    LOCAL_TRIGGER_P: 1 / 3,
    COLLECT_RADIUS: 24,
  };

  // Tramos tematicos del recorrido (p = progreso normalizado entre el primer grupo y el final).
  const ZONES = [
    { id: 'shore', name: 'La orilla', from: 0, to: 0.28 },
    { id: 'busy', name: 'Playa concurrida', from: 0.28, to: 0.62 },
    { id: 'pro', name: 'Zona de palas', from: 0.62, to: 1.01 },
  ];

  function zoneAt(p) {
    const v = clamp(p, 0, 1);
    for (let i = ZONES.length - 1; i >= 0; i--) {
      if (v >= ZONES[i].from) return i;
    }
    return 0;
  }

  // ------------------------------------------------------------- geometria palas

  // Posiciones de los dos jugadores de una pareja de palas.
  function palasPlayers(o) {
    if (o.axis === 'v') {
      return [
        { x: o.x, y: o.y - o.gap / 2, flip: 1, back: false, swingOffset: 0 },
        { x: o.x, y: o.y + o.gap / 2, flip: 1, back: true, swingOffset: 1.7 },
      ];
    }
    return [
      { x: o.x - o.gap / 2, y: o.y, flip: 1, back: false, swingOffset: 0 },
      { x: o.x + o.gap / 2, y: o.y, flip: -1, back: false, swingOffset: 1.7 },
    ];
  }

  // Posicion en el suelo de la pelota y altura (0..22) sobre el suelo.
  function palasBall(o) {
    const s = 0.5 - 0.5 * Math.cos(o.phase);
    const h = Math.abs(Math.sin(o.phase)) * 22;
    if (o.axis === 'v') {
      return { x: o.x, y: lerp(o.y + o.gap / 2, o.y - o.gap / 2, s), h };
    }
    return { x: lerp(o.x - o.gap / 2, o.x + o.gap / 2, s), y: o.y, h };
  }

  // Tres jugadores en columna (dos parejas encajadas). o.y = y del jugador de arriba.
  function triplePlayers(o) {
    return [
      { x: o.x, y: o.y, flip: 1, back: false, swingOffset: 0 },
      { x: o.x, y: o.y + o.gap1, flip: 1, back: false, swingOffset: 1.1 },
      { x: o.x, y: o.y + o.gap1 + o.gap2, flip: 1, back: true, swingOffset: 2.2 },
    ];
  }

  function tripleBalls(o) {
    const s1 = 0.5 - 0.5 * Math.cos(o.phase1);
    const s2 = 0.5 - 0.5 * Math.cos(o.phase2);
    return [
      { x: o.x, y: lerp(o.y + o.gap1, o.y, s1), h: Math.abs(Math.sin(o.phase1)) * 22 },
      { x: o.x, y: lerp(o.y + o.gap1 + o.gap2, o.y + o.gap1, s2), h: Math.abs(Math.sin(o.phase2)) * 22 },
    ];
  }

  // ------------------------------------------------------------- recorrido

  function weightedPick(rng, options) {
    let total = 0;
    for (const [, w] of options) total += w;
    let r = rng() * total;
    for (const [type, w] of options) {
      r -= w;
      if (r <= 0) return type;
    }
    return options[options.length - 1][0];
  }

  function clusterTypes(p) {
    if (p < ZONES[1].from) {
      return [['sunbathers', 0.32], ['palasV', 0.28], ['palasH', 0.24], ['sandcastles', 0.16]];
    }
    if (p < ZONES[2].from) {
      return [
        ['sunbathers', 0.24], ['palasV', 0.22], ['palasH', 0.16],
        ['mixed', 0.14], ['sandcastles', 0.10], ['crabs', 0.14],
      ];
    }
    return [
      ['sunbathers', 0.16], ['palasV', 0.20], ['palasH', 0.12],
      ['mixed', 0.16], ['triple', 0.16], ['sandcastles', 0.06], ['crabs', 0.14],
    ];
  }

  function buildLevel(rng, rand, pick) {
    const obstacles = [];
    const clusters = [];
    const spawners = [];
    const decor = [];

    for (let i = 0; i < 150; i++) {
      decor.push({
        x: rand(30, CONFIG.WORLD_W - 30),
        y: rand(CONFIG.SEA_Y + 34, 706),
        kind: pick(['shell', 'shell', 'starfish', 'pebble', 'pebble', 'pebble']),
        rot: rand(0, Math.PI * 2),
        size: rand(0.8, 1.35),
      });
    }

    const firstX = CONFIG.FIRST_CLUSTER_X;
    const limit = CONFIG.GOAL_X - CONFIG.END_BUFFER;
    const span = limit - firstX;
    let cursor = firstX;
    let lastType = '';

    while (cursor < limit) {
      const p = clamp((cursor - firstX) / span, 0, 1);
      const ballSpeed = () => 1.85 + 1.0 * p + rng() * 0.55;

      let types = clusterTypes(p);
      let type = weightedPick(rng, types);
      if (type === lastType && type !== 'sunbathers') type = weightedPick(rng, types);
      lastType = type;

      const start = cursor;
      const obsBefore = obstacles.length;
      let end = cursor;

      if (type === 'sunbathers') {
        const maxN = p > 0.3 ? 4 : 3;
        const n = 1 + Math.floor(rng() * maxN);
        const baseY = rand(CONFIG.OB_TOP + 22, CONFIG.OB_BOTTOM - 22);
        let cx = start + 44;
        for (let i = 0; i < n; i++) {
          const y = clamp(baseY + rand(-30, 30), CONFIG.OB_TOP + 17, CONFIG.OB_BOTTOM - 17);
          obstacles.push({
            type: 'tumbado',
            x: cx,
            y,
            flip: rng() < 0.5,
            variant: Math.floor(rng() * 4),
            rot: rand(-0.1, 0.1),
          });
          if (i < n - 1) cx += 98;
        }
        end = cx + 44;
      } else if (type === 'sandcastles') {
        const n = 1 + (rng() < 0.45 ? 1 : 0);
        const baseY = rand(CONFIG.OB_TOP + 24, CONFIG.OB_BOTTOM - 24);
        let cx = start + 40;
        for (let i = 0; i < n; i++) {
          const y = clamp(baseY + rand(-26, 26), CONFIG.OB_TOP + 20, CONFIG.OB_BOTTOM - 20);
          obstacles.push({
            type: 'castle',
            x: cx,
            y,
            flip: rng() < 0.5,
            variant: Math.floor(rng() * 3),
          });
          if (i < n - 1) cx += 86;
        }
        end = cx + 40;
      } else if (type === 'crabs') {
        const n = 2 + (rng() < 0.4 ? 1 : 0);
        const gapY = rand(72, 88);
        const total = gapY * (n - 1);
        const yMin = CONFIG.OB_TOP + 22;
        const yMax = CONFIG.OB_BOTTOM - 22 - total;
        const baseY = rand(yMin, Math.max(yMin, yMax));
        const range = rand(54, 88);
        const cx = start + 52 + range;
        for (let i = 0; i < n; i++) {
          const y = clamp(baseY + i * gapY + rand(-6, 6), yMin, CONFIG.OB_BOTTOM - 22);
          obstacles.push({
            type: 'crab',
            x: cx,
            y,
            range,
            phase: rand(0, Math.PI * 2),
            speed: 1.15 + 0.9 * p + rng() * 0.45,
            flip: rng() < 0.5,
          });
        }
        end = cx + range + 34;
      } else if (type === 'palasV' || (type === 'mixed' && rng() < 0.5)) {
        const gap = rand(148, 206);
        const px = start + 46;
        const cyMin = CONFIG.OB_TOP + 14 + gap / 2;
        const cyMax = CONFIG.OB_BOTTOM - 14 - gap / 2;
        const cy = rand(cyMin, Math.max(cyMin, cyMax));
        obstacles.push({
          type: 'palas',
          axis: 'v',
          x: px,
          y: cy,
          gap,
          phase: rand(0, Math.PI * 2),
          speed: ballSpeed(),
          palette: Math.floor(rng() * 4),
        });
        end = px + 46;
      } else if (type === 'palasH' || type === 'mixed') {
        const gap = rand(type === 'mixed' ? 170 : 176, type === 'mixed' ? 220 : 228);
        const midX = start + gap / 2 + 34;
        const y = rand(CONFIG.OB_TOP + 20, CONFIG.OB_BOTTOM - 20);
        obstacles.push({
          type: 'palas',
          axis: 'h',
          x: midX,
          y,
          gap,
          phase: rand(0, Math.PI * 2),
          speed: ballSpeed(),
          palette: Math.floor(rng() * 4),
        });
        end = midX + gap / 2 + 34;
      }

      if (type === 'mixed') {
        const nT = 1 + (rng() < 0.5 ? 1 : 0);
        let tx = end + 48 + 44;
        const baseY = rand(CONFIG.OB_TOP + 22, CONFIG.OB_BOTTOM - 22);
        for (let i = 0; i < nT; i++) {
          const y = clamp(baseY + rand(-30, 30), CONFIG.OB_TOP + 17, CONFIG.OB_BOTTOM - 17);
          obstacles.push({
            type: 'tumbado',
            x: tx,
            y,
            flip: rng() < 0.5,
            variant: Math.floor(rng() * 4),
            rot: rand(-0.1, 0.1),
          });
          if (i < nT - 1) tx += 98;
        }
        end = tx + 44;
      } else if (type === 'triple') {
        const gap1 = rand(142, 160);
        const gap2 = rand(142, 160);
        const yMin = CONFIG.OB_TOP + 19;
        const yMax = CONFIG.OB_BOTTOM - 19 - gap1 - gap2;
        const y1 = rand(yMin, Math.max(yMin, yMax));
        const px = start + 46;
        obstacles.push({
          type: 'triple',
          x: px,
          y: y1,
          gap1,
          gap2,
          phase1: rand(0, Math.PI * 2),
          phase2: rand(0, Math.PI * 2),
          speed1: ballSpeed(),
          speed2: ballSpeed(),
          palette: Math.floor(rng() * 4),
        });
        end = px + 46;
      }

      if (end > limit) {
        obstacles.length = obsBefore;
        break;
      }

      clusters.push({ x1: start, x2: end });

      // El hueco con el siguiente grupo se estrecha a medida que avanza el recorrido.
      const ramp = p;
      cursor = end + rand(lerp(200, 100, ramp), lerp(292, 152, ramp));
    }

    // Banistas que bajan hacia el agua: aparecen por delante de la camara
    let sx = 560;
    const sLimit = CONFIG.GOAL_X - 180;
    while (sx < sLimit) {
      const p = clamp((sx - firstX) / span, 0, 1);
      const ramp = p;
      const margin = Math.round(lerp(48, 16, ramp));
      const minGap = Math.round(lerp(120, 60, ramp));
      let x = Math.round(sx + rand(0, 70));
      let moved = true;
      let guard = 0;
      while (moved && guard < 16) {
        moved = false;
        guard++;
        for (const c of clusters) {
          if (x > c.x1 - margin && x < c.x2 + margin) {
            x = Math.ceil(c.x2 + margin + 10);
            moved = true;
          }
        }
      }
      const last = spawners[spawners.length - 1];
      if (x < sLimit && (!last || x - last.x > minGap)) {
        spawners.push({ x, jitter: Math.round(rand(-12, 12)), spawned: false });
      }
      sx += lerp(265, 135, ramp) + rand(0, 105);
    }

    // Estrellas doradas: coleccionables deterministas en puntos libres de obstaculos estaticos
    const collectibles = placeCollectibles(obstacles, rand);

    return {
      obstacles,
      spawners,
      decor,
      collectibles,
      clusters,
      width: CONFIG.WORLD_W,
      goalX: CONFIG.GOAL_X,
    };
  }

  // Bloques solidos de los obstaculos estaticos, ya inflados con el radio del surfista.
  function staticBlocks(obstacles) {
    const R = CONFIG.SURFER_RADIUS;
    const blocks = [];
    for (const o of obstacles) {
      if (o.type === 'tumbado') {
        blocks.push({ x1: o.x - 39 - R, x2: o.x + 39 + R, y1: o.y - 16 - R, y2: o.y + 16 + R });
      } else if (o.type === 'castle') {
        const hw = CONFIG.CASTLE.w / 2;
        const hh = CONFIG.CASTLE.h / 2;
        blocks.push({ x1: o.x - hw - R, x2: o.x + hw + R, y1: o.y - hh - R, y2: o.y + hh + R });
      } else if (o.type === 'palas') {
        for (const pl of palasPlayers(o)) {
          blocks.push({ x1: pl.x - 19 - R, x2: pl.x + 19 + R, y1: pl.y - 19 - R, y2: pl.y + 19 + R });
        }
      } else if (o.type === 'triple') {
        for (const pl of triplePlayers(o)) {
          blocks.push({ x1: pl.x - 19 - R, x2: pl.x + 19 + R, y1: pl.y - 19 - R, y2: pl.y + 19 + R });
        }
      }
    }
    return blocks;
  }

  function placeCollectibles(obstacles, rand) {
    const blocks = staticBlocks(obstacles);
    const margin = 16;
    const list = [];
    const endX = CONFIG.GOAL_X - 220;
    let x = 620 + rand(0, 120);
    while (x < endX) {
      for (let attempt = 0; attempt < 10; attempt++) {
        const cx = Math.round(x + rand(-30, 30));
        const cy = Math.round(rand(CONFIG.PLAY_TOP + 26, CONFIG.PLAY_BOTTOM - 26));
        if (cx < 300 || cx > endX) continue;
        let clash = false;
        for (const b of blocks) {
          if (cx > b.x1 - margin && cx < b.x2 + margin && cy > b.y1 - margin && cy < b.y2 + margin) {
            clash = true;
            break;
          }
        }
        if (!clash) {
          list.push({ x: cx, y: cy, taken: false });
          break;
        }
      }
      x += rand(500, 680);
    }
    return list;
  }

  // Posicion horizontal actual de un cangrejo (se pasea alrededor de o.x).
  function crabX(o) {
    return o.x + Math.sin(o.phase) * o.range;
  }

  // ------------------------------------------------------------- comprobacion de recorrido

  function mergeIntervals(list) {
    if (list.length < 2) return list;
    list.sort((a, b) => a[0] - b[0]);
    const out = [list[0]];
    for (let i = 1; i < list.length; i++) {
      const cur = out[out.length - 1];
      if (list[i][0] <= cur[1] + 1e-9) {
        cur[1] = Math.max(cur[1], list[i][1]);
      } else {
        out.push(list[i]);
      }
    }
    return out;
  }

  function subtractIntervals(base, cuts) {
    if (!cuts.length) return base;
    const merged = mergeIntervals(cuts.map((c) => [c[0], c[1]]));
    const out = [];
    for (const [a, b] of base) {
      let start = a;
      for (const [c1, c2] of merged) {
        if (c2 <= start || c1 >= b) continue;
        if (c1 > start) out.push([start, Math.min(c1, b)]);
        start = Math.max(start, c2);
        if (start >= b) break;
      }
      if (start < b) out.push([start, b]);
    }
    return out;
  }

  // Comprueba con intervalos de y alcanzables que existe un camino continuo hasta la meta
  // esquivando todos los obstaculos estaticos (pelotas, cangrejos y banistas se pueden temporizar).
  // Paso 10 px y margen minimo de 6 px de holgura: conservador, garantiza recorrido justo.
  function isSolvable(level) {
    const lo = CONFIG.PLAY_TOP;
    const hi = CONFIG.PLAY_BOTTOM;
    const blocks = staticBlocks(level.obstacles);

    const STEP = 10;
    const MIN_WIDTH = 6;
    let reach = [[CONFIG.START_Y, CONFIG.START_Y]];
    let x = CONFIG.START_X;

    while (x < CONFIG.GOAL_X) {
      const nx = Math.min(x + STEP, CONFIG.GOAL_X);
      const shift = nx - x; // vx = vy como maximo: en dx px se puede mover como mucho dx en vertical
      let iv = reach.map(([a, b]) => [Math.max(lo, a - shift), Math.min(hi, b + shift)]);
      iv = mergeIntervals(iv);
      const active = [];
      for (const b of blocks) {
        if (nx > b.x1 && nx < b.x2) active.push([b.y1, b.y2]);
      }
      iv = subtractIntervals(iv, active);
      if (!iv.length) return false;
      reach = iv;
      x = nx;
    }
    return reach.some(([a, b]) => b - a > MIN_WIDTH);
  }

  function generateLevel(seed) {
    const rng = mulberry32(seed);
    const rand = (a, b) => a + rng() * (b - a);
    const pick = (arr) => arr[Math.floor(rng() * arr.length)];

    let level = null;
    for (let attempt = 0; attempt < 12; attempt++) {
      level = buildLevel(rng, rand, pick);
      if (isSolvable(level)) break;
    }
    level.seed = seed;
    return level;
  }

  Surfllar.CONFIG = CONFIG;
  Surfllar.ZONES = ZONES;
  Surfllar.zoneAt = zoneAt;
  Surfllar.generateLevel = generateLevel;
  Surfllar.isSolvable = isSolvable;
  Surfllar.staticBlocks = staticBlocks;
  Surfllar.crabX = crabX;
  Surfllar.palasPlayers = palasPlayers;
  Surfllar.palasBall = palasBall;
  Surfllar.triplePlayers = triplePlayers;
  Surfllar.tripleBalls = tripleBalls;
})(typeof window !== 'undefined' ? window : globalThis);

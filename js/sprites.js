(function (global) {
  'use strict';

  const S = global.Surfllar || (global.Surfllar = {});
  const { clamp, mulberry32, roundRectPath } = S.utils;
  const CFG = S.CONFIG;
  const TAU = Math.PI * 2;

  function ellipse(ctx, x, y, rx, ry, rot) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot || 0, 0, TAU);
  }

  function star(ctx, cx, cy, points, outer, inner) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const a = (i * Math.PI) / points - Math.PI / 2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  // ------------------------------------------------------------------ fondo

  let sandPatternCache = null;

  function getSandPattern(ctx) {
    if (sandPatternCache) return sandPatternCache;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const g = c.getContext('2d');
    const rng = mulberry32(90210);
    for (let i = 0; i < 260; i++) {
      const dark = rng() < 0.55;
      g.fillStyle = dark ? 'rgba(176,134,72,0.20)' : 'rgba(255,250,226,0.30)';
      g.beginPath();
      g.arc(rng() * 256, rng() * 256, 0.6 + rng() * 1.5, 0, TAU);
      g.fill();
    }
    sandPatternCache = ctx.createPattern(c, 'repeat');
    return sandPatternCache;
  }

  function drawBackground(ctx, camX, t) {
    const W = CFG.VIEW_W;
    const H = CFG.VIEW_H;
    const seaY = CFG.SEA_Y;

    // --- mar
    let grad = ctx.createLinearGradient(0, 0, 0, seaY);
    grad.addColorStop(0, '#065a86');
    grad.addColorStop(0.45, '#0d86ab');
    grad.addColorStop(0.8, '#2bb6c3');
    grad.addColorStop(1, '#8ce6d6');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, seaY + 2);

    // crestas de olas
    ctx.lineCap = 'round';
    for (let k = 0; k < 5; k++) {
      const baseY = 16 + k * 29;
      const par = 0.25 + k * 0.12;
      const amp = 3.5 + k * 1.1;
      ctx.beginPath();
      for (let x = -20; x <= W + 20; x += 16) {
        const wx = x + camX * par;
        const y = baseY +
          Math.sin(wx * 0.017 + t * (0.9 + k * 0.25) + k * 1.9) * amp +
          Math.sin(wx * 0.041 - t * 1.3 + k) * amp * 0.35;
        if (x === -20) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.30 - k * 0.035).toFixed(3) + ')';
      ctx.lineWidth = 2.6 - k * 0.2;
      ctx.stroke();
    }

    // --- arena
    grad = ctx.createLinearGradient(0, seaY, 0, H);
    grad.addColorStop(0, '#f6e0ae');
    grad.addColorStop(0.5, '#f1d49a');
    grad.addColorStop(1, '#e7c384');
    ctx.fillStyle = grad;
    ctx.fillRect(0, seaY, W, H - seaY);

    // motas de arena (paralaje con la camara)
    const pat = getSandPattern(ctx);
    const off = -(((camX % 256) + 256) % 256);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, seaY + 46, W, H - seaY - 46);
    ctx.clip();
    ctx.translate(off, 0);
    ctx.fillStyle = pat;
    ctx.fillRect(0, seaY + 46, W + 256, H - seaY - 46);
    ctx.restore();

    // arena mojada
    grad = ctx.createLinearGradient(0, seaY, 0, seaY + 74);
    grad.addColorStop(0, 'rgba(150,108,52,0.48)');
    grad.addColorStop(0.45, 'rgba(160,118,62,0.24)');
    grad.addColorStop(1, 'rgba(160,118,62,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, seaY, W, 76);

    // --- espuma en la orilla
    const foamY = (x) => {
      const wx = x + camX * 0.65;
      return seaY - 2 + Math.sin(wx * 0.021 + t * 1.7) * 5 + Math.sin(wx * 0.052 - t * 2.3) * 2.5;
    };

    ctx.beginPath();
    for (let x = -10; x <= W + 10; x += 12) {
      const y = foamY(x) - 13 + Math.sin((x + camX) * 0.035 + t * 1.1) * 4;
      if (x === -10) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.30)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.beginPath();
    for (let x = -10; x <= W + 10; x += 12) {
      const y = foamY(x) - 6;
      if (x === -10) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let x = W + 10; x >= -10; x -= 12) {
      ctx.lineTo(x, foamY(x) + 9);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.fill();

    ctx.beginPath();
    for (let x = -10; x <= W + 10; x += 12) {
      const y = foamY(x) - 6;
      if (x === -10) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  function drawDecor(ctx, d) {
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rot);
    ctx.scale(d.size, d.size);
    if (d.kind === 'shell') {
      ctx.fillStyle = 'rgba(255,245,230,0.85)';
      ellipse(ctx, 0, 0, 7, 5.2, 0);
      ctx.fill();
      ctx.strokeStyle = 'rgba(196,140,110,0.7)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 4.2, 0.4, 2.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0.2, 3.4);
      ctx.stroke();
    } else if (d.kind === 'starfish') {
      ctx.fillStyle = 'rgba(238,120,92,0.85)';
      star(ctx, 0, 0, 5, 8.5, 3.6);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(150,132,110,0.55)';
      ellipse(ctx, 0, 0, 5, 3.4, 0);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ellipse(ctx, -1.4, -1, 2, 1, 0);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFootprint(ctx, fp) {
    const k = clamp(fp.life / fp.max, 0, 1);
    ctx.fillStyle = 'rgba(120,86,40,' + (0.26 * k).toFixed(3) + ')';
    ellipse(ctx, fp.x, fp.y, 4.6, 2.6, fp.rot);
    ctx.fill();
  }

  // ------------------------------------------------------------------ surfista

  function drawSurfer(ctx, s) {
    const flip = s.facing === 'left' ? -1 : 1;
    const back = s.facing === 'up';
    const moving = s.moving;
    const bob = moving ? Math.abs(Math.sin(s.walkPhase)) * 2.2 : 0;
    const swing = moving ? Math.sin(s.walkPhase) * 5 : 0;

    ctx.fillStyle = 'rgba(70,45,15,0.22)';
    ellipse(ctx, s.x, s.y + 1, 25, 8.5, 0);
    ctx.fill();

    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.scale(flip, 1);

    // tabla bajo el brazo (detras del cuerpo)
    ctx.save();
    ctx.translate(14, -35 - bob);
    ctx.rotate(0.10);
    ctx.fillStyle = '#ff6f52';
    roundRectPath(ctx, -8.5, -35, 17, 70, 8.5);
    ctx.fill();
    ctx.fillStyle = '#fff3e0';
    roundRectPath(ctx, -2.4, -34, 4.8, 68, 2.4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    roundRectPath(ctx, -6.8, -30, 2.6, 44, 1.3);
    ctx.fill();
    ctx.fillStyle = '#d94f36';
    ctx.beginPath();
    ctx.moveTo(6, 24);
    ctx.lineTo(12.5, 32);
    ctx.lineTo(6, 34);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // piernas
    const hipY = -20;
    const footA = { x: -5 + swing * 0.9, y: -3 };
    const footB = { x: 5 - swing * 0.9, y: -3 };
    ctx.strokeStyle = '#123449';
    ctx.lineCap = 'round';
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(-5, hipY);
    ctx.lineTo(footA.x, footA.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(5, hipY);
    ctx.lineTo(footB.x, footB.y);
    ctx.stroke();
    ctx.fillStyle = '#e8b48b';
    ellipse(ctx, footA.x, footA.y + 0.5, 4.6, 2.8, 0);
    ctx.fill();
    ellipse(ctx, footB.x, footB.y + 0.5, 4.6, 2.8, 0);
    ctx.fill();

    // tronco, brazos y cabeza
    ctx.save();
    ctx.translate(0, -bob);

    ctx.fillStyle = '#0f3b57';
    roundRectPath(ctx, -11.5, -45, 23, 28, 9);
    ctx.fill();
    ctx.save();
    roundRectPath(ctx, -11.5, -45, 23, 28, 9);
    ctx.clip();
    ctx.fillStyle = '#ff6f52';
    ctx.fillRect(-12, -36, 24, 6);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0, -44);
    ctx.lineTo(0, -38);
    ctx.stroke();

    // brazo lejano
    ctx.strokeStyle = '#0f3b57';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-9, -40);
    ctx.lineTo(-12 - swing * 0.5, -26);
    ctx.stroke();
    ctx.fillStyle = '#e8b48b';
    ellipse(ctx, -12 - swing * 0.5, -24.5, 3.1, 3.1, 0);
    ctx.fill();

    // cabeza
    const headY = -53.5;
    ctx.fillStyle = '#edb98e';
    ellipse(ctx, 0, headY, 9.4, 9.6, 0);
    ctx.fill();
    if (back) {
      ctx.fillStyle = '#3b2a1c';
      ellipse(ctx, 0, headY - 0.4, 9.6, 9.8, 0);
      ctx.fill();
      ctx.fillStyle = '#edb98e';
      ellipse(ctx, -8.6, headY + 1.2, 1.9, 2.6, 0);
      ctx.fill();
      ellipse(ctx, 8.6, headY + 1.2, 1.9, 2.6, 0);
      ctx.fill();
    } else {
      ctx.fillStyle = '#3b2a1c';
      ctx.beginPath();
      ctx.ellipse(0, headY - 2.2, 9.7, 8.2, 0, Math.PI * 0.96, Math.PI * 2.04);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(4.5, headY - 8.4, 4.5, 2.6, 0.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#edb98e';
      ellipse(ctx, -9, headY + 1, 1.8, 2.5, 0);
      ctx.fill();
      ellipse(ctx, 9, headY + 1, 1.8, 2.5, 0);
      ctx.fill();
      // gafas de sol
      ctx.fillStyle = '#1c2733';
      roundRectPath(ctx, -7.4, headY - 2.6, 7, 4.2, 1.9);
      ctx.fill();
      roundRectPath(ctx, 0.4, headY - 2.6, 7, 4.2, 1.9);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      roundRectPath(ctx, -6, headY - 1.8, 2.4, 1.3, 0.6);
      ctx.fill();
      // sonrisa
      ctx.strokeStyle = '#8a4b34';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, headY + 3.2, 3, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
    }

    // brazo cercano sujetando la tabla
    ctx.strokeStyle = '#0f3b57';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(9, -40);
    ctx.lineTo(14.5, -29);
    ctx.stroke();
    ctx.fillStyle = '#edb98e';
    ellipse(ctx, 15, -27.5, 3.3, 3.3, 0);
    ctx.fill();

    ctx.restore(); // bob
    ctx.restore(); // translate + escala
  }

  // ------------------------------------------------------------------ banistas

  const SWIMMERS = [
    { suit: '#ff6b6b', skin: '#f2c29b', hair: '#2d2118', ring: false, ringColor: '#ffd23f' },
    { suit: '#2f80ed', skin: '#c98a5b', hair: '#14100c', ring: true, ringColor: '#ff8a5c' },
    { suit: '#f7b731', skin: '#f5cfa6', hair: '#a8652a', ring: false, ringColor: '#3ddad7' },
    { suit: '#9b51e0', skin: '#8d5524', hair: '#1b1310', ring: true, ringColor: '#3ddad7' },
    { suit: '#27ae60', skin: '#eab88f', hair: '#5b3a1c', ring: false, ringColor: '#ff8a5c' },
  ];

  function drawBanista(ctx, b, t) {
    const p = SWIMMERS[b.palette % SWIMMERS.length];
    const s = b.scale;
    const swimming = b.state === 'swim';

    ctx.save();
    ctx.translate(b.x, b.y);

    if (swimming) {
      const rip = 0.6 + 0.4 * Math.sin(t * 6 + b.palette);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2.2;
      ellipse(ctx, 0, 0, 20 * s * rip, 7 * s * rip, 0);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ellipse(ctx, 0, 0, 28 * s * rip, 10 * s * rip, 0);
      ctx.stroke();
      ctx.globalAlpha = clamp(1 - b.fade, 0, 1);
    } else {
      ctx.fillStyle = 'rgba(70,45,15,0.20)';
      ellipse(ctx, 0, 0, 15 * s, 5.5 * s, 0);
      ctx.fill();
    }

    ctx.scale(s, s);

    const swing = Math.sin(b.walkPhase) * 5;
    const bob = Math.abs(Math.sin(b.walkPhase)) * 1.6;

    // piernas (vista de espaldas: caminan hacia el agua)
    ctx.strokeStyle = p.skin;
    ctx.lineCap = 'round';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-4, -17);
    ctx.lineTo(-4 + swing * 0.8, -3);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(4, -17);
    ctx.lineTo(4 - swing * 0.8, -3);
    ctx.stroke();

    // parte de abajo del bañador
    ctx.fillStyle = p.suit;
    roundRectPath(ctx, -8, -23, 16, 11, 4);
    ctx.fill();

    ctx.save();
    ctx.translate(0, -bob);

    // espalda
    ctx.fillStyle = p.skin;
    roundRectPath(ctx, -9.5, -42, 19, 22, 8);
    ctx.fill();
    ctx.fillStyle = p.suit;
    roundRectPath(ctx, -9.5, -37, 19, 5, 2.5);
    ctx.fill();

    // brazos
    ctx.strokeStyle = p.skin;
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(-8, -39);
    ctx.lineTo(-11 + swing * 0.6, -25);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(8, -39);
    ctx.lineTo(11 - swing * 0.6, -25);
    ctx.stroke();

    // flotador
    if (p.ring) {
      ctx.strokeStyle = p.ringColor;
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.ellipse(0, -26, 15.5, 6, 0, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, -27.5, 15.5, 6, 0, Math.PI * 1.08, Math.PI * 1.42);
      ctx.stroke();
    }

    // melena larga en algunas variantes
    if (b.palette % 2 === 1) {
      ctx.fillStyle = p.hair;
      roundRectPath(ctx, -6.5, -53, 13, 15, 6);
      ctx.fill();
    }

    // cabeza (de espaldas)
    ctx.fillStyle = p.skin;
    ellipse(ctx, 0, -50, 8.2, 8.6, 0);
    ctx.fill();
    ctx.fillStyle = p.hair;
    ellipse(ctx, 0, -50.5, 8.8, 8.8, 0);
    ctx.fill();
    ctx.fillStyle = p.skin;
    ellipse(ctx, -8.2, -49, 2.1, 2.9, 0);
    ctx.fill();
    ellipse(ctx, 8.2, -49, 2.1, 2.9, 0);
    ctx.fill();

    ctx.restore(); // bob
    ctx.restore();
  }

  // ------------------------------------------------------------------ tumbados

  const TOWELS = [
    { base: '#ff7a66', stripe: '#fff3e0', suit: '#1f8a9c', skin: '#f0bd91', hair: '#3b2a1c' },
    { base: '#22a7b5', stripe: '#fff8ec', suit: '#ff6b4a', skin: '#c98a5b', hair: '#1b1310' },
    { base: '#ffd24a', stripe: '#fff8ec', suit: '#2b5fa8', skin: '#f5cfa6', hair: '#6b4423' },
    { base: '#b58be8', stripe: '#fff3e0', suit: '#0f7a6c', skin: '#8d5524', hair: '#14100c' },
  ];

  function drawTumbado(ctx, o) {
    const p = TOWELS[o.variant % TOWELS.length];
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.rotate(o.rot || 0);
    ctx.scale(o.flip ? -1 : 1, 1);

    // sombra
    ctx.fillStyle = 'rgba(70,45,15,0.16)';
    roundRectPath(ctx, -41, -16, 84, 42, 9);
    ctx.fill();

    // toalla
    ctx.fillStyle = p.base;
    roundRectPath(ctx, -44, -22, 88, 44, 8);
    ctx.fill();
    ctx.save();
    roundRectPath(ctx, -44, -22, 88, 44, 8);
    ctx.clip();
    ctx.fillStyle = p.stripe;
    for (let i = 0; i < 6; i++) ctx.fillRect(-44 + i * 16 + 8, -22, 4.5, 44);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(-44, -22, 88, 6);
    ctx.restore();

    // flecos
    ctx.strokeStyle = p.stripe;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      ctx.moveTo(44, -18 + i * 6);
      ctx.lineTo(48, -18 + i * 6);
    }
    ctx.stroke();

    // piernas
    ctx.strokeStyle = p.skin;
    ctx.lineCap = 'round';
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(-29, -5);
    ctx.lineTo(-9, -4.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-29, 5);
    ctx.lineTo(-9, 4.5);
    ctx.stroke();
    ctx.fillStyle = p.skin;
    ellipse(ctx, -32, -5.5, 4.5, 3.2, 0);
    ctx.fill();
    ellipse(ctx, -32, 5.5, 4.5, 3.2, 0);
    ctx.fill();

    // bañador
    ctx.fillStyle = p.suit;
    roundRectPath(ctx, -16, -10, 19, 20, 6);
    ctx.fill();
    // torso
    ctx.fillStyle = p.skin;
    roundRectPath(ctx, -1, -10.5, 25, 21, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,70,40,0.25)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(12, -3);
    ctx.lineTo(12, 3);
    ctx.stroke();

    // brazos
    ctx.strokeStyle = p.skin;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(5, -8);
    ctx.lineTo(17, -16);
    ctx.lineTo(25, -11);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(5, 8);
    ctx.lineTo(19, 12);
    ctx.stroke();

    // cabeza
    ctx.fillStyle = p.skin;
    ellipse(ctx, 29, 0, 9, 9.6, 0);
    ctx.fill();
    ctx.fillStyle = p.hair;
    ctx.beginPath();
    ctx.ellipse(28.5, 0, 10.2, 10.6, 0, Math.PI * 0.5, Math.PI * 1.5);
    ctx.fill();
    // gafas de sol
    ctx.fillStyle = '#1f2a36';
    roundRectPath(ctx, 25.5, -6.5, 11, 4.6, 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    roundRectPath(ctx, 27, -6, 3, 1.4, 0.7);
    ctx.fill();

    ctx.restore();
  }

  // ------------------------------------------------------------------ palas

  const PADDLES = [
    { shirt: '#ff6b4a', shorts: '#1d3b5c', cap: '#ffd23f', skin: '#e8b48b', hair: '#2f2320' },
    { shirt: '#1fa9bd', shorts: '#2c2c54', cap: '#ffffff', skin: '#c98a5b', hair: '#14100c' },
    { shirt: '#f7b731', shorts: '#1f6f5c', cap: '#ff5f4a', skin: '#f0bd91', hair: '#5b3a1c' },
    { shirt: '#8e6bd8', shorts: '#1d2d44', cap: '#3ddad7', skin: '#8d5524', hair: '#1b1310' },
  ];

  function drawPaddlePlayer(ctx, pl, palette, t, swingOffset) {
    const p = PADDLES[((palette % PADDLES.length) + PADDLES.length) % PADDLES.length];

    ctx.save();
    ctx.translate(pl.x, pl.y);
    ctx.fillStyle = 'rgba(70,45,15,0.20)';
    ellipse(ctx, 0, 0, 17, 6, 0);
    ctx.fill();
    ctx.scale(pl.flip, 1);

    const bob = Math.sin(t * 2.2 + swingOffset) * 1.0;
    const swing = Math.sin(t * 3.2 + swingOffset) * 0.22;

    // piernas
    ctx.strokeStyle = p.skin;
    ctx.lineCap = 'round';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(-5, -20 + bob);
    ctx.lineTo(-6, -3);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(5, -20 + bob);
    ctx.lineTo(6, -3);
    ctx.stroke();
    // zapatillas
    ctx.fillStyle = '#ffffff';
    roundRectPath(ctx, -10.5, -4.5, 9, 4.5, 2);
    ctx.fill();
    roundRectPath(ctx, 1.5, -4.5, 9, 4.5, 2);
    ctx.fill();

    ctx.translate(0, -bob);

    // pantalon corto
    ctx.fillStyle = p.shorts;
    roundRectPath(ctx, -9.5, -27, 19, 14, 5);
    ctx.fill();
    // camiseta
    ctx.fillStyle = p.shirt;
    roundRectPath(ctx, -10, -46, 20, 23, 8);
    ctx.fill();
    if (!pl.back) {
      ctx.save();
      ctx.translate(0, -35);
      ctx.scale(pl.flip, 1); // el dorsal no debe salir en espejo
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '800 11px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('7', 0, 0);
      ctx.restore();
    }

    // pala
    ctx.save();
    ctx.translate(14, -38);
    ctx.rotate(swing - (pl.back ? 0.25 : 0.05));
    ctx.strokeStyle = '#b9793a';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.lineTo(0, -11);
    ctx.stroke();
    ctx.fillStyle = '#e6ad63';
    ellipse(ctx, 0, -21, 7.8, 11, 0);
    ctx.fill();
    ctx.strokeStyle = '#b9793a';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = 'rgba(140,88,40,0.55)';
    ellipse(ctx, -2.2, -24, 1.2, 1.6, 0);
    ctx.fill();
    ellipse(ctx, 2.2, -24, 1.2, 1.6, 0);
    ctx.fill();
    ellipse(ctx, 0, -18, 1.2, 1.6, 0);
    ctx.fill();
    ctx.restore();

    // brazos
    ctx.strokeStyle = p.skin;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(8, -41);
    ctx.lineTo(13, -35);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-8, -41);
    ctx.lineTo(-13, -31);
    ctx.stroke();

    // cabeza
    ctx.fillStyle = p.skin;
    ellipse(ctx, 0, -55, 8.6, 8.8, 0);
    ctx.fill();
    if (pl.back) {
      ctx.fillStyle = p.hair;
      ellipse(ctx, 0, -54.5, 8.8, 9, 0);
      ctx.fill();
      ctx.fillStyle = p.cap;
      ctx.beginPath();
      ctx.ellipse(0, -58, 9.2, 6.4, 0, Math.PI, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = p.hair;
      ctx.beginPath();
      ctx.ellipse(0, -57.5, 8.8, 6, 0, Math.PI * 0.98, Math.PI * 2.02);
      ctx.fill();
      ctx.fillStyle = p.cap;
      ctx.beginPath();
      ctx.ellipse(0, -59, 9.4, 6.2, 0, Math.PI, TAU);
      ctx.fill();
      roundRectPath(ctx, 2, -59.5, 11, 3.4, 1.7);
      ctx.fill();
      ctx.fillStyle = '#1f2a36';
      roundRectPath(ctx, -6.5, -56.2, 6, 3.6, 1.6);
      ctx.fill();
      roundRectPath(ctx, 0.5, -56.2, 6, 3.6, 1.6);
      ctx.fill();
      ctx.strokeStyle = '#8a4b34';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, -48.6, 2.6, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawPalasBall(ctx, ball) {
    const lift = 24 + ball.h;
    const sh = 1 - ball.h / 55;
    ctx.fillStyle = 'rgba(70,45,15,' + (0.22 * sh).toFixed(3) + ')';
    ellipse(ctx, ball.x, ball.y + 1, 7.5 * sh, 3.2 * sh, 0);
    ctx.fill();

    const r = 6.4 + ball.h * 0.03;
    const cy = ball.y - lift;
    ctx.fillStyle = '#d7ee3f';
    ellipse(ctx, ball.x, cy, r, r, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,150,20,0.6)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(ball.x - r * 0.55, cy, r * 0.9, -0.9, 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ball.x + r * 0.55, cy, r * 0.9, Math.PI - 0.9, Math.PI + 0.9);
    ctx.stroke();
  }

  // ------------------------------------------------------------------ castillo, cangrejo y estrella

  const CASTLE_FLAGS = ['#ff6f52', '#1fa9bd', '#ffd23f'];

  function drawCastle(ctx, o, t) {
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.fillStyle = 'rgba(70,45,15,0.20)';
    ellipse(ctx, 0, 15, 30, 8, 0);
    ctx.fill();
    ctx.scale(o.flip ? -1 : 1, 1);

    const sand = '#e2b06a';
    const sandHi = '#f0c98a';
    const sandDark = '#c2904e';

    // torres laterales con almenas
    ctx.fillStyle = sandDark;
    roundRectPath(ctx, -25, -22, 13, 37, 4);
    ctx.fill();
    roundRectPath(ctx, 12, -22, 13, 37, 4);
    ctx.fill();
    for (const tx of [-25, -18.6, 12.4, 19]) {
      roundRectPath(ctx, tx, -27, 6, 8, 2);
      ctx.fill();
    }

    // cuerpo central y torre del homenaje
    ctx.fillStyle = sand;
    roundRectPath(ctx, -16, -24, 32, 39, 5);
    ctx.fill();
    ctx.fillStyle = sandHi;
    roundRectPath(ctx, -11, -42, 22, 22, 4);
    ctx.fill();
    for (const bx of [-11, -3, 5]) {
      roundRectPath(ctx, bx, -48, 6, 9, 2);
      ctx.fill();
    }

    // sombra de la base y granitos de arena
    ctx.fillStyle = 'rgba(120,80,35,0.18)';
    ctx.fillRect(-16, 8, 32, 7);
    ctx.fillStyle = 'rgba(120,80,35,0.22)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(-11 + i * 8, -12 - (i % 2) * 12, 1.1, 0, TAU);
      ctx.fill();
    }

    // puerta en arco
    ctx.fillStyle = sandDark;
    ctx.beginPath();
    ctx.moveTo(-7, 15);
    ctx.lineTo(-7, 5);
    ctx.arc(0, 5, 7, Math.PI, 0);
    ctx.lineTo(7, 15);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(60,35,10,0.35)';
    ctx.beginPath();
    ctx.moveTo(-4.5, 15);
    ctx.lineTo(-4.5, 6);
    ctx.arc(0, 6, 4.5, Math.PI, 0);
    ctx.lineTo(4.5, 15);
    ctx.closePath();
    ctx.fill();

    // ventanitas
    ctx.fillStyle = sandDark;
    roundRectPath(ctx, -3, -36, 6, 8, 3);
    ctx.fill();
    roundRectPath(ctx, -22, -12, 6, 7, 3);
    ctx.fill();
    roundRectPath(ctx, 16, -12, 6, 7, 3);
    ctx.fill();

    // banderin ondeante
    const flagCol = CASTLE_FLAGS[o.variant % CASTLE_FLAGS.length];
    ctx.strokeStyle = '#0b3550';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -47);
    ctx.lineTo(0, -64);
    ctx.stroke();
    ctx.fillStyle = flagCol;
    const wave = Math.sin(t * 4 + o.x * 0.05) * 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -64);
    ctx.lineTo(17, -58 + wave);
    ctx.lineTo(0, -52);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  function drawCrab(ctx, o, x, t) {
    const scuttle = Math.sin(o.phase * 7) * 2.4;
    const claws = Math.sin(o.phase * 5) * 2;

    ctx.save();
    ctx.translate(x, o.y);
    ctx.fillStyle = 'rgba(70,45,15,0.22)';
    ellipse(ctx, 0, 1, 17, 5.5, 0);
    ctx.fill();
    const dir = Math.cos(o.phase) >= 0 ? 1 : -1;
    ctx.scale((o.flip ? -1 : 1) * dir, 1);

    const body = '#e2543a';
    const bodyDark = '#b23a26';
    const bodyHi = '#ff8a63';

    // patas
    ctx.strokeStyle = bodyDark;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const lx = -12 + i * 4;
      const swing = (i % 2 === 0 ? 1 : -1) * scuttle;
      ctx.beginPath();
      ctx.moveTo(lx, -4);
      ctx.lineTo(lx - 5, swing * 0.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-lx, -4);
      ctx.lineTo(-lx + 5, -swing * 0.4);
      ctx.stroke();
    }

    // pinzas
    ctx.strokeStyle = body;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(-11, -12);
    ctx.lineTo(-19, -16 - claws);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(11, -12);
    ctx.lineTo(19, -16 + claws);
    ctx.stroke();
    ctx.fillStyle = body;
    ellipse(ctx, -21, -18 - claws, 5.4, 4.2, 0.3);
    ctx.fill();
    ellipse(ctx, 21, -18 + claws, 5.4, 4.2, -0.3);
    ctx.fill();
    ctx.strokeStyle = bodyDark;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-24, -20 - claws);
    ctx.lineTo(-19, -18 - claws);
    ctx.moveTo(24, -20 + claws);
    ctx.lineTo(19, -18 + claws);
    ctx.stroke();

    // caparazon
    ctx.fillStyle = body;
    ellipse(ctx, 0, -11, 15, 10, 0);
    ctx.fill();
    ctx.fillStyle = bodyHi;
    ellipse(ctx, -4, -15, 7, 3.2, -0.15);
    ctx.fill();
    ctx.fillStyle = 'rgba(120,30,15,0.35)';
    ellipse(ctx, 0, -5, 10, 2.6, 0);
    ctx.fill();

    // ojos saltones
    ctx.strokeStyle = bodyDark;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-5, -19);
    ctx.lineTo(-6, -25);
    ctx.moveTo(5, -19);
    ctx.lineTo(6, -25);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ellipse(ctx, -6, -27, 3.3, 3.6, 0);
    ctx.fill();
    ellipse(ctx, 6, -27, 3.3, 3.6, 0);
    ctx.fill();
    ctx.fillStyle = '#1c2733';
    ellipse(ctx, -6.4, -27.4, 1.5, 1.7, 0);
    ctx.fill();
    ellipse(ctx, 5.6, -27.4, 1.5, 1.7, 0);
    ctx.fill();

    ctx.restore();
  }

  function drawCollectible(ctx, c, t) {
    if (c.taken) return;
    const bob = Math.sin(t * 2.6 + c.x * 0.05) * 3;
    const cy = c.y - 18 + bob;

    ctx.save();
    ctx.fillStyle = 'rgba(70,45,15,0.20)';
    ellipse(ctx, c.x, c.y + 2, 10, 3.6, 0);
    ctx.fill();

    const glow = 0.42 + 0.22 * Math.sin(t * 4 + c.x * 0.07);
    const g = ctx.createRadialGradient(c.x, cy, 2, c.x, cy, 24);
    g.addColorStop(0, 'rgba(255,210,63,' + glow.toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255,210,63,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c.x, cy, 24, 0, TAU);
    ctx.fill();

    star(ctx, c.x, cy, 5, 13, 6);
    ctx.fillStyle = '#ffd23f';
    ctx.fill();
    ctx.strokeStyle = '#e09a12';
    ctx.lineWidth = 1.6;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.fillStyle = '#fff2b8';
    star(ctx, c.x, cy, 5, 6, 2.6);
    ctx.fill();
    ctx.fillStyle = '#ff8a5c';
    ellipse(ctx, c.x, cy, 1.8, 1.8, 0);
    ctx.fill();

    ctx.restore();
  }

  // ------------------------------------------------------------------ perro

  const DOG_COLORS = [
    { fur: '#c8894c', belly: '#f4d9ad', ear: '#8f5a2c', collar: '#ff5f4a' },
    { fur: '#7a5236', belly: '#e6c59a', ear: '#4d3220', collar: '#1fa9bd' },
    { fur: '#f2ead9', belly: '#ffffff', ear: '#c9b79a', collar: '#ffd23f' },
    { fur: '#d9a45b', belly: '#fff0cf', ear: '#a06a34', collar: '#16a394' },
  ];

  // Perro corriendo hacia la izquierda (cruza la playa de derecha a izquierda).
  function drawDog(ctx, d, t) {
    const p = DOG_COLORS[d.variant % DOG_COLORS.length];
    const run = d.phase;
    const bob = Math.abs(Math.sin(run)) * 2.4;
    const wag = Math.sin(run * 2) * 5;

    ctx.save();
    ctx.translate(d.x, d.y);

    ctx.fillStyle = 'rgba(70,45,15,0.22)';
    ellipse(ctx, 0, 2, 25, 7, 0);
    ctx.fill();

    const y0 = -bob;

    // rabo
    ctx.strokeStyle = p.fur;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(19, -23 + y0);
    ctx.quadraticCurveTo(27, -30 + y0, 29, -38 + y0 + wag);
    ctx.stroke();
    ctx.fillStyle = p.belly;
    ellipse(ctx, 29, -39 + y0 + wag, 3, 3, 0);
    ctx.fill();

    // patas traseras
    ctx.strokeStyle = p.ear;
    ctx.lineWidth = 5;
    for (const [lx, ph] of [[13, 0], [18, Math.PI]]) {
      const swing = Math.sin(run + ph) * 9;
      ctx.beginPath();
      ctx.moveTo(lx, -13 + y0);
      ctx.lineTo(lx + swing, -1);
      ctx.stroke();
    }

    // cuerpo
    ctx.fillStyle = p.fur;
    ellipse(ctx, 0, -20 + y0, 22, 11.5, 0);
    ctx.fill();
    ctx.fillStyle = p.belly;
    ellipse(ctx, -3, -14 + y0, 15, 5, 0);
    ctx.fill();
    ctx.fillStyle = p.ear;
    ellipse(ctx, 6, -25 + y0, 7, 4.5, -0.25);
    ctx.fill();

    // patas delanteras
    ctx.strokeStyle = p.fur;
    ctx.lineWidth = 5;
    for (const [lx, ph] of [[-12, Math.PI], [-7, 0]]) {
      const swing = Math.sin(run + ph) * 9;
      ctx.beginPath();
      ctx.moveTo(lx, -13 + y0);
      ctx.lineTo(lx + swing, -1);
      ctx.stroke();
    }

    // collar con chapa
    ctx.strokeStyle = p.collar;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-15, -27 + y0);
    ctx.lineTo(-12, -19 + y0);
    ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ellipse(ctx, -13.5, -18 + y0, 2.4, 2.4, 0);
    ctx.fill();

    // cabeza
    ctx.fillStyle = p.fur;
    ellipse(ctx, -22, -29 + y0, 10.5, 9.8, -0.1);
    ctx.fill();
    ctx.fillStyle = p.ear;
    ellipse(ctx, -16.5, -32 + y0 + wag * 0.25, 5.4, 8.6, 0.55);
    ctx.fill();
    ctx.fillStyle = p.belly;
    ellipse(ctx, -31, -25 + y0, 8, 5.6, 0.08);
    ctx.fill();
    ctx.fillStyle = '#2a1c12';
    ellipse(ctx, -38, -26 + y0, 2.8, 2.3, 0);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ellipse(ctx, -25.5, -32.5 + y0, 2.7, 2.9, 0);
    ctx.fill();
    ctx.fillStyle = '#1c1410';
    ellipse(ctx, -26.4, -32.5 + y0, 1.4, 1.6, 0);
    ctx.fill();
    ctx.fillStyle = '#ff6f7a';
    roundRectPath(ctx, -35, -22 + y0 + wag * 0.2, 4.4, 7.5, 2.2);
    ctx.fill();

    ctx.restore();
  }

  // ------------------------------------------------------------------ surfista local (perseguidor)

  // Surfista local furioso: persigue al jugador con la tabla levantada y gritando "ONLY LOCALS!".
  function drawLocal(ctx, l, t) {
    const run = l.phase;
    const bob = Math.abs(Math.sin(run)) * 2.6;
    const swing = Math.sin(run) * 6;
    const skin = '#d99a6c';

    ctx.save();
    ctx.translate(l.x, l.y);
    ctx.fillStyle = 'rgba(70,45,15,0.24)';
    ellipse(ctx, 0, 1, 26, 8.5, 0);
    ctx.fill();
    ctx.scale(l.face || 1, 1);

    // piernas
    ctx.strokeStyle = skin;
    ctx.lineCap = 'round';
    ctx.lineWidth = 7.2;
    ctx.beginPath();
    ctx.moveTo(-5, -22);
    ctx.lineTo(-5 + swing * 0.9, -4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(5, -22);
    ctx.lineTo(5 - swing * 0.9, -4);
    ctx.stroke();
    ctx.fillStyle = '#16a394';
    ellipse(ctx, -5 + swing * 0.9, -2.6, 5.4, 2.9, 0);
    ctx.fill();
    ellipse(ctx, 5 - swing * 0.9, -2.6, 5.4, 2.9, 0);
    ctx.fill();

    ctx.translate(0, -bob);

    // tabla levantada en alto
    ctx.save();
    ctx.translate(16, -102);
    ctx.rotate(0.3 + Math.sin(run * 2) * 0.05);
    ctx.fillStyle = '#ffd23f';
    roundRectPath(ctx, -8.5, -36, 17, 72, 8.5);
    ctx.fill();
    ctx.fillStyle = '#1fa9bd';
    roundRectPath(ctx, -8.5, -36, 17, 16, 4);
    ctx.fill();
    ctx.fillStyle = '#fff3e0';
    roundRectPath(ctx, -2.4, -20, 4.8, 52, 2.4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,80,10,0.4)';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, -8.5, -36, 17, 72, 8.5);
    ctx.stroke();
    ctx.restore();

    // pantalon de baño
    ctx.fillStyle = '#22456b';
    roundRectPath(ctx, -10.5, -34, 21, 15, 5);
    ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(-10.5, -28, 21, 3);

    // brazo libre
    ctx.strokeStyle = skin;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-9, -50);
    ctx.lineTo(-15 - swing * 0.6, -37);
    ctx.stroke();
    ctx.fillStyle = skin;
    ellipse(ctx, -15.5 - swing * 0.6, -35.5, 3.1, 3.1, 0);
    ctx.fill();

    // torso con camiseta de tirantes verde
    ctx.fillStyle = '#2e7d5b';
    roundRectPath(ctx, -12, -55, 24, 26, 8);
    ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(-12, -33, 24, 3);
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.moveTo(-5, -55.5);
    ctx.lineTo(5, -55.5);
    ctx.lineTo(0, -49);
    ctx.closePath();
    ctx.fill();

    // brazo que sujeta la tabla en alto
    ctx.strokeStyle = skin;
    ctx.lineWidth = 6.2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(9, -50);
    ctx.lineTo(17, -62);
    ctx.lineTo(8, -74);
    ctx.stroke();
    ctx.fillStyle = skin;
    ellipse(ctx, 8, -75, 3.5, 3.5, 0);
    ctx.fill();

    // cabeza
    const headY = -66;
    ctx.fillStyle = skin;
    ellipse(ctx, 0, headY, 9.6, 10, 0);
    ctx.fill();
    // pelo al viento por detras
    ctx.fillStyle = '#4a2f18';
    ctx.beginPath();
    ctx.moveTo(-8, headY - 4);
    ctx.quadraticCurveTo(-18 - Math.sin(run * 2) * 2, headY + 2, -16, headY + 12);
    ctx.quadraticCurveTo(-11, headY + 8, -8, headY + 5);
    ctx.closePath();
    ctx.fill();
    // bandana coral
    ctx.fillStyle = '#ff5f4a';
    ctx.beginPath();
    ctx.ellipse(0, headY - 5.2, 10, 4.4, 0, Math.PI * 0.98, Math.PI * 2.02);
    ctx.fill();
    ctx.fillRect(-10, headY - 5.6, 20, 3.2);
    ctx.beginPath();
    ctx.moveTo(-9, headY - 4.4);
    ctx.lineTo(-19 - Math.sin(run * 3) * 3, headY - 7 + Math.sin(run * 3) * 2);
    ctx.lineTo(-17, headY + 1);
    ctx.closePath();
    ctx.fill();
    // cejas enfadadas
    ctx.strokeStyle = '#2f1c0e';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-6.6, headY - 3.2);
    ctx.lineTo(-1.8, headY - 1.2);
    ctx.moveTo(6.6, headY - 3.2);
    ctx.lineTo(1.8, headY - 1.2);
    ctx.stroke();
    // ojos
    ctx.fillStyle = '#1c1410';
    ellipse(ctx, -3.8, headY + 0.6, 1.4, 1.6, 0);
    ctx.fill();
    ellipse(ctx, 3.8, headY + 0.6, 1.4, 1.6, 0);
    ctx.fill();
    // boca gritando
    ctx.fillStyle = '#5a1f15';
    ellipse(ctx, 0, headY + 5.8, 4.4, 3.4, 0);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    roundRectPath(ctx, -3.2, headY + 3.2, 6.4, 1.8, 0.9);
    ctx.fill();
    ctx.fillStyle = '#ff8a8f';
    ellipse(ctx, 0, headY + 7.4, 2.2, 1.2, 0);
    ctx.fill();
    // barba incipiente
    ctx.strokeStyle = 'rgba(47,28,14,0.35)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, headY + 2.2, 7.4, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();

    ctx.restore(); // translate + escala

    // bocadillo de grito (sin espejar, siempre encima)
    const bx = l.x + 50;
    const by = l.y - 152 + Math.sin(t * 6) * 2;
    const bw = 156;
    const bh = 34;
    const jitter = Math.sin(t * 26) * 0.8;
    ctx.save();
    ctx.translate(jitter, 0);
    ctx.fillStyle = 'rgba(3, 35, 55, 0.22)';
    roundRectPath(ctx, bx - bw / 2 + 2, by + 3, bw, bh, 10);
    ctx.fill();
    ctx.fillStyle = '#fffdf6';
    roundRectPath(ctx, bx - bw / 2, by, bw, bh, 10);
    ctx.fill();
    ctx.strokeStyle = '#c4392a';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(l.x + 8, by + bh - 1);
    ctx.lineTo(l.x + 2, l.y - 78);
    ctx.lineTo(l.x + 20, by + bh - 1);
    ctx.closePath();
    ctx.fillStyle = '#fffdf6';
    ctx.fill();
    ctx.strokeStyle = '#c4392a';
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(l.x + 8, by + bh - 1);
    ctx.lineTo(l.x + 2, l.y - 78);
    ctx.lineTo(l.x + 20, by + bh - 1);
    ctx.stroke();
    ctx.fillStyle = '#c4392a';
    ctx.font = '900 17px "Arial Black", "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('¡ONLY LOCALS!', bx, by + bh / 2 + 1.5, bw - 14);
    ctx.restore();
  }

  // ------------------------------------------------------------------ contenedor

  function drawContainer(ctx, c, t) {
    const x = c.x;
    const baseY = c.baseY;
    const w = c.w;
    const h = c.h;
    const left = x - w / 2;
    const top = baseY - h;
    const inner = 9;
    const fx = left + inner;
    const fy = top + inner;
    const fw = w - inner * 2;
    const fh = h - inner * 2;

    // sombra en la arena
    ctx.fillStyle = 'rgba(55,38,14,0.26)';
    ellipse(ctx, x, baseY + 6, w / 2 + 18, 18, 0);
    ctx.fill();

    // banderín en el techo
    ctx.strokeStyle = '#0b3550';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(left + 30, top + 6);
    ctx.lineTo(left + 30, top - 38);
    ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.moveTo(left + 30, top - 38);
    ctx.lineTo(left + 66 + Math.sin(t * 3) * 4, top - 28);
    ctx.lineTo(left + 30, top - 18);
    ctx.closePath();
    ctx.fill();

    // marco
    ctx.fillStyle = '#07564e';
    roundRectPath(ctx, left, top, w, h, 8);
    ctx.fill();

    // cara interior
    let g = ctx.createLinearGradient(0, fy, 0, fy + fh);
    g.addColorStop(0, '#12a394');
    g.addColorStop(0.55, '#0b8b7d');
    g.addColorStop(1, '#08736a');
    ctx.fillStyle = g;
    ctx.fillRect(fx, fy, fw, fh);

    ctx.save();
    ctx.beginPath();
    ctx.rect(fx, fy, fw, fh);
    ctx.clip();

    // pliegues del contenedor
    for (let rx = fx + 4; rx < fx + fw; rx += 13) {
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.fillRect(rx, fy, 4, fh);
      ctx.fillStyle = 'rgba(0,0,0,0.10)';
      ctx.fillRect(rx + 4, fy, 3.5, fh);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(fx, fy, fw, 10);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(fx, fy + fh - 14, fw, 14);

    // junta y barras de las puertas (lado derecho)
    const doorX = left + w - 66;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(doorX, fy, 2.5, fh);
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.fillRect(doorX + 18, fy, 3, fh);
    ctx.fillRect(doorX + 40, fy, 3, fh);
    ctx.restore();

    // rotulo SURFLLAR
    const textX = x - 34;
    const textY = top + h * 0.43;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 50px "Arial Black", "Trebuchet MS", Impact, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.fillText('SURFLLAR', textX - 2, textY + 4, 226);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('SURFLLAR', textX, textY, 226);
    ctx.restore();

    // olas decorativas bajo el rotulo
    ctx.lineCap = 'round';
    const waveY = top + h * 0.66;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const xx = textX - 70 + i * 3.5;
      const yy = waveY + Math.sin(i * 0.55) * 4;
      if (i === 0) ctx.moveTo(xx, yy);
      else ctx.lineTo(xx, yy);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const xx = textX - 70 + i * 3.5;
      const yy = waveY + 12 + Math.sin(i * 0.55 + 1.2) * 4;
      if (i === 0) ctx.moveTo(xx, yy);
      else ctx.lineTo(xx, yy);
    }
    ctx.stroke();

    // tabla apoyada en el lateral derecho
    ctx.save();
    ctx.translate(left + w + 14, baseY - 58);
    ctx.fillStyle = 'rgba(55,38,14,0.22)';
    ellipse(ctx, 0, 66, 20, 6, 0);
    ctx.fill();
    ctx.rotate(0.16);
    ctx.save();
    roundRectPath(ctx, -11, -62, 22, 124, 11);
    ctx.clip();
    ctx.fillStyle = '#fff1d6';
    ctx.fillRect(-11, -62, 22, 124);
    ctx.fillStyle = '#ff6f52';
    ctx.fillRect(-11, -62, 22, 36);
    ctx.fillStyle = '#16a394';
    ctx.fillRect(-11, 26, 22, 36);
    ctx.restore();
    ctx.strokeStyle = 'rgba(120,80,30,0.35)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, -11, -62, 22, 124, 11);
    ctx.stroke();
    ctx.restore();
  }

  // ------------------------------------------------------------------ monitor de surf

  // Monitor de surf que espera junto al contenedor: rastas largas, barba y gafas de sol.
  // Mira hacia la izquierda (por donde llega el surfista) y saluda con la mano.
  function drawMonitor(ctx, x, y, t) {
    ctx.save();
    ctx.translate(x, y);

    ctx.fillStyle = 'rgba(70,45,15,0.24)';
    ellipse(ctx, 0, 1, 29, 9.5, 0);
    ctx.fill();

    ctx.save();
    ctx.scale(-1, 1);

    const skin = '#c98a5b';
    const skinDark = '#ad7145';
    const hair = '#38261b';
    const hairHi = '#775a3d';
    const beard = '#1d140e';

    // ---- piernas y chanclas
    ctx.strokeStyle = skin;
    ctx.lineCap = 'round';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-6.5, -26);
    ctx.lineTo(-7.5, -5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(6.5, -26);
    ctx.lineTo(7.5, -5);
    ctx.stroke();
    ctx.fillStyle = '#ff6f52';
    ctx.beginPath();
    ctx.ellipse(-8, -2.6, 7.5, 3.4, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(8, -2.6, 7.5, 3.4, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-12, -4.6);
    ctx.lineTo(-8, -5.6);
    ctx.lineTo(-4, -4.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(4, -4.6);
    ctx.lineTo(8, -5.6);
    ctx.lineTo(12, -4.6);
    ctx.stroke();

    // ---- pantalon de baño
    ctx.fillStyle = '#1c8f96';
    roundRectPath(ctx, -14, -40, 28, 20, 7);
    ctx.fill();
    ctx.save();
    roundRectPath(ctx, -14, -40, 28, 20, 7);
    ctx.clip();
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(-15, -31, 30, 3.5);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(-15, -40, 30, 5);
    ctx.restore();

    // ---- camiseta de tirantes con ola impresa
    ctx.fillStyle = '#ffc93c';
    roundRectPath(ctx, -14.5, -70, 29, 35, 10);
    ctx.fill();
    ctx.save();
    roundRectPath(ctx, -14.5, -70, 29, 35, 10);
    ctx.clip();
    ctx.strokeStyle = '#1c8f96';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) {
      const xx = -15 + i * 2.2;
      const yy = -52 + Math.sin(i * 0.7) * 3.2;
      if (i === 0) ctx.moveTo(xx, yy);
      else ctx.lineTo(xx, yy);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(-15, -42, 30, 8);
    ctx.restore();
    // escote
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.moveTo(-6, -70.5);
    ctx.lineTo(6, -70.5);
    ctx.lineTo(0, -62);
    ctx.closePath();
    ctx.fill();

    // ---- collar con diente de tiburon
    ctx.strokeStyle = '#5b3a1c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-7, -69.5);
    ctx.quadraticCurveTo(0, -61, 7, -69.5);
    ctx.stroke();
    ctx.fillStyle = '#fff6e6';
    ctx.beginPath();
    ctx.moveTo(-2.4, -64);
    ctx.lineTo(2.4, -64);
    ctx.lineTo(0.6, -57);
    ctx.closePath();
    ctx.fill();

    // ---- brazo relajado, mano en la cadera
    ctx.strokeStyle = skin;
    ctx.lineWidth = 7.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-12, -66);
    ctx.lineTo(-21, -52);
    ctx.lineTo(-13, -41);
    ctx.stroke();
    ctx.fillStyle = skin;
    ellipse(ctx, -12.5, -40, 4.6, 4.6, 0);
    ctx.fill();

    // ---- rastas que caen sobre los hombros
    const sway = (i) => Math.sin(t * 1.9 + i * 0.9) * 1.8;
    const backStrands = [
      [-9, -80, -18, -58, 0],
      [-5, -83, -12, -52, 1],
      [9, -80, 18, -58, 2],
      [5, -83, 12, -52, 3],
    ];
    for (const [sx0, sy0, ex0, ey0, id] of backStrands) {
      const s = sway(id);
      const mxp = (sx0 + ex0) / 2 + s * 0.4;
      const myp = (sy0 + ey0) / 2;
      ctx.strokeStyle = hair;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(sx0, sy0);
      ctx.quadraticCurveTo(mxp, myp, ex0 + s, ey0);
      ctx.stroke();
      ctx.strokeStyle = hairHi;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx0 - 1.2, sy0 + 3);
      ctx.quadraticCurveTo(mxp - 1.2, myp, ex0 + s - 1.2, ey0 - 2);
      ctx.stroke();
    }

    // ---- cabeza
    const headY = -82;
    ctx.fillStyle = skin;
    ellipse(ctx, 0, headY, 11, 11.6, 0);
    ctx.fill();
    ellipse(ctx, -11, headY + 1.5, 2.4, 3.2, 0);
    ctx.fill();
    ellipse(ctx, 11, headY + 1.5, 2.4, 3.2, 0);
    ctx.fill();

    // barba poblada
    ctx.fillStyle = beard;
    ctx.beginPath();
    ctx.moveTo(-10.8, headY - 1);
    ctx.quadraticCurveTo(-12.6, headY + 14, 0, headY + 16.5);
    ctx.quadraticCurveTo(12.6, headY + 14, 10.8, headY - 1);
    ctx.quadraticCurveTo(6, headY + 3.5, 0, headY + 3.5);
    ctx.quadraticCurveTo(-6, headY + 3.5, -10.8, headY - 1);
    ctx.closePath();
    ctx.fill();

    // sonrisa y bigote
    ctx.fillStyle = '#fff3e0';
    roundRectPath(ctx, -4.4, headY + 6.4, 8.8, 3.4, 1.7);
    ctx.fill();
    ctx.strokeStyle = hair;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-6.5, headY + 5);
    ctx.quadraticCurveTo(-2, headY + 3.2, 0, headY + 4.4);
    ctx.quadraticCurveTo(2, headY + 3.2, 6.5, headY + 5);
    ctx.stroke();

    // nariz
    ctx.fillStyle = skinDark;
    ellipse(ctx, 0.5, headY + 0.6, 3.2, 2.6, 0);
    ctx.fill();

    // gafas de sol
    ctx.fillStyle = '#1c2733';
    roundRectPath(ctx, -11, headY - 8, 10.2, 6.6, 3);
    ctx.fill();
    roundRectPath(ctx, 0.8, headY - 8, 10.2, 6.6, 3);
    ctx.fill();
    ctx.strokeStyle = '#1c2733';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-0.8, headY - 5.4);
    ctx.lineTo(0.8, headY - 5.4);
    ctx.moveTo(-11, headY - 5.4);
    ctx.lineTo(-12.2, headY - 4.5);
    ctx.moveTo(11, headY - 5.4);
    ctx.lineTo(12.2, headY - 4.5);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-8.2, headY - 6.6);
    ctx.lineTo(-5.6, headY - 2.4);
    ctx.moveTo(3.6, headY - 6.6);
    ctx.lineTo(6.2, headY - 2.4);
    ctx.stroke();

    // pelo y rastas cortas en la coronilla
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.ellipse(0, headY - 5.5, 11.4, 8.2, 0, Math.PI * 0.98, Math.PI * 2.02);
    ctx.fill();
    const bumps = [[-8.2, -88.5], [-4.2, -91.5], [0, -92.6], [4.2, -91.5], [8.2, -88.5]];
    ctx.strokeStyle = hair;
    ctx.lineWidth = 5.6;
    ctx.lineCap = 'round';
    for (const [bx, by] of bumps) {
      ctx.beginPath();
      ctx.moveTo(bx, by + 2.5);
      ctx.lineTo(bx * 0.96, by - 2.6);
      ctx.stroke();
    }
    ctx.strokeStyle = hairHi;
    ctx.lineWidth = 1.6;
    for (const [bx, by] of bumps) {
      ctx.beginPath();
      ctx.moveTo(bx - 1, by - 1);
      ctx.lineTo(bx - 1, by + 2);
      ctx.stroke();
    }

    // rastas largas a los lados del rostro y abalorios
    const sideStrands = [
      [-11.5, -85, -19.5, -63, 4],
      [11.5, -85, 19.5, -63, 5],
      [-9.5, -78, -17.5, -55, 6],
      [9.5, -78, 17.5, -55, 7],
    ];
    for (const [sx0, sy0, ex0, ey0, id] of sideStrands) {
      const s = sway(id);
      const mxp = (sx0 + ex0) / 2 + s * 0.3 + (ex0 > 0 ? 2 : -2);
      const myp = (sy0 + ey0) / 2;
      ctx.strokeStyle = hair;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(sx0, sy0);
      ctx.quadraticCurveTo(mxp, myp, ex0 + s, ey0);
      ctx.stroke();
      ctx.strokeStyle = hairHi;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(sx0 - 1.1, sy0 + 3);
      ctx.quadraticCurveTo(mxp - 1.1, myp, ex0 + s - 1.1, ey0 - 2);
      ctx.stroke();
    }
    const beads = [[-20.5, -61, '#ff6f52'], [20.5, -61, '#ffd23f'], [-18, -54, '#3ddad7'], [18, -54, '#ff6f52']];
    for (const [bx, by, col] of beads) {
      ctx.fillStyle = col;
      ellipse(ctx, bx, by, 3, 3, 0);
      ctx.fill();
    }

    // ---- brazo que saluda
    const shoulder = { x: 12, y: -65 };
    const elbow = { x: 24, y: -68 };
    const ang = -0.25 + Math.sin(t * 7) * 0.42;
    const hand = { x: elbow.x + Math.sin(ang) * 22, y: elbow.y - Math.cos(ang) * 21 };
    ctx.strokeStyle = skin;
    ctx.lineWidth = 7.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(shoulder.x, shoulder.y);
    ctx.lineTo(elbow.x, elbow.y);
    ctx.stroke();
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(elbow.x, elbow.y);
    ctx.lineTo(hand.x, hand.y);
    ctx.stroke();
    ctx.save();
    ctx.translate(hand.x, hand.y);
    ctx.rotate(ang);
    ctx.fillStyle = skin;
    ellipse(ctx, 0, -3, 5, 6, 0);
    ctx.fill();
    ctx.strokeStyle = skin;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-3.4, -7.5);
    ctx.lineTo(-4, -11.5);
    ctx.moveTo(0, -8.5);
    ctx.lineTo(0, -13);
    ctx.moveTo(3.4, -7.5);
    ctx.lineTo(4, -11.5);
    ctx.stroke();
    ctx.restore();

    ctx.restore(); // espejo
    ctx.restore(); // traslacion
  }

  // El bocadillo se coloca por encima del rotulo del contenedor para no taparlo.
  function drawMonitorBubble(ctx, mx, my, t) {
    const bw = 286;
    const bh = 48;
    const cx = mx - 6;
    const by = my - 96 - bh - 88 + Math.sin(t * 2.4) * 2;
    const bottom = by + bh;
    const tipX = mx - 44;
    const tipY = my - 122;

    ctx.fillStyle = 'rgba(3, 35, 55, 0.22)';
    roundRectPath(ctx, cx - bw / 2 + 2, by + 4, bw, bh, 16);
    ctx.fill();

    ctx.fillStyle = '#fffdf6';
    roundRectPath(ctx, cx - bw / 2, by, bw, bh, 16);
    ctx.fill();
    ctx.strokeStyle = '#0b3550';
    ctx.lineWidth = 3;
    ctx.stroke();

    // cola hacia la mano levantada del monitor
    ctx.beginPath();
    ctx.moveTo(mx - 26, bottom - 1.5);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(mx - 2, bottom - 1.5);
    ctx.closePath();
    ctx.fillStyle = '#fffdf6';
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(mx - 26, bottom);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(mx - 2, bottom);
    ctx.stroke();

    ctx.fillStyle = '#0b3550';
    ctx.font = '900 22px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('¡Bienvenido a SURFLLAR!', cx, by + bh / 2 + 1, bw - 28);
  }

  S.sprites = {
    drawBackground,
    drawDecor,
    drawFootprint,
    drawSurfer,
    drawBanista,
    drawTumbado,
    drawPaddlePlayer,
    drawPalasBall,
    drawCastle,
    drawCrab,
    drawCollectible,
    drawDog,
    drawLocal,
    drawContainer,
    drawMonitor,
    drawMonitorBubble,
  };
})(typeof window !== 'undefined' ? window : globalThis);

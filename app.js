/* ============================================================
   온라인 불멍 — app.js
   밤하늘 · 모닥불 · 마시멜로 · 장작소리
   ============================================================ */
(() => {
  'use strict';

  /* ─────────────────────────────────────────────
     0. 환경 준비
  ───────────────────────────────────────────── */
  if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
      if (typeof r === 'number') r = [r, r, r, r];
      if (!Array.isArray(r)) r = [0, 0, 0, 0];
      const tl = r[0] || 0, tr = r[1] || 0, br = r[2] || 0, bl = r[3] || 0;
      this.beginPath();
      this.moveTo(x + tl, y);
      this.lineTo(x + w - tr, y); this.quadraticCurveTo(x + w, y, x + w, y + tr);
      this.lineTo(x + w, y + h - br); this.quadraticCurveTo(x + w, y + h, x + w - br, y + h);
      this.lineTo(x + bl, y + h); this.quadraticCurveTo(x, y + h, x, y + h - bl);
      this.lineTo(x, y + tl); this.quadraticCurveTo(x, y, x + tl, y);
      this.closePath();
      return this;
    };
  }

  const canvas = document.getElementById('fireCanvas');
  const ctx = canvas.getContext('2d');
  const timerEl = document.getElementById('timer');
  const guideEl = document.getElementById('guideText');
  const bodyEl = document.body;

  const reduceMotion = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pr = reduceMotion ? 0.55 : 1;

  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);

  // 부드러운 의사 노이즈 (-1 ~ 1)
  function n1(x) {
    return Math.sin(x) * 0.5 + Math.sin(x * 2.17 + 1.3) * 0.3 + Math.sin(x * 4.31 + 2.1) * 0.2;
  }

  // 고정 시드 난수 (풍경이 매번 같도록)
  function rng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  /* ─────────────────────────────────────────────
     1. 레이아웃 · 캔버스
  ───────────────────────────────────────────── */
  const FQ = 0.4;   // 불꽃 저해상도 캔버스
  const BQ = 0.1;   // 빛 번짐(bloom)

  const fcan = document.createElement('canvas');
  const fctx = fcan.getContext('2d');
  const bcan = document.createElement('canvas');
  const bctx = bcan.getContext('2d');
  const skyCan = document.createElement('canvas');
  const sctx = skyCan.getContext('2d');
  const nebCan = document.createElement('canvas');
  const nctx = nebCan.getContext('2d');
  const landCan = document.createElement('canvas');
  const lctx = landCan.getContext('2d');
  const shimmerCan = document.createElement('canvas');
  const shctx = shimmerCan.getContext('2d');

  let W = 0, H = 0, DPR = 1;
  let S = 1, FH = 1, cx = 0, by = 0, baseHalf = 118, groundTop = 0;

  function pickDPR() {
    let d = Math.min(2, window.devicePixelRatio || 1);
    const budget = 2_600_000;
    while (d > 1 && W * H * d * d > budget) d -= 0.1;
    return Math.max(1, Math.round(d * 10) / 10);
  }

  let lastW = 0, lastH = 0;

  function resize(force) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (!force && vw === lastW && vh === lastH) return;
    lastW = vw; lastH = vh;

    W = vw; H = vh;
    DPR = pickDPR();

    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    fcan.width = Math.ceil(W * FQ);
    fcan.height = Math.ceil(H * FQ);
    bcan.width = Math.ceil(W * BQ);
    bcan.height = Math.ceil(H * BQ);

    S = Math.max(0.55, Math.min(W / 560, H / 620));
    FH = Math.max(S, H / 780);
    cx = W / 2;
    by = H * 0.75;
    baseHalf = 118 * S;
    groundTop = by - 40 * S;

    buildSky();
    buildNebula();
    buildLand();
  }

  window.addEventListener('resize', () => {
    clearTimeout(resize._t);
    resize._t = setTimeout(() => resize(false), 140);
  }, { passive: true });
  window.addEventListener('orientationchange', () => {
    setTimeout(() => resize(true), 260);
  });

  /* ─────────────────────────────────────────────
     2. 배경 프리렌더 (하늘 · 은하수 · 지평선)
  ───────────────────────────────────────────── */
  function buildSky() {
    skyCan.width = Math.ceil(W * DPR);
    skyCan.height = Math.ceil(H * DPR);
    sctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    sctx.clearRect(0, 0, W, H);

    const g = sctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0.00, '#02040b');
    g.addColorStop(0.28, '#040713');
    g.addColorStop(0.52, '#070c1b');
    g.addColorStop(0.70, '#0c1126');
    g.addColorStop(0.84, '#141127');
    g.addColorStop(1.00, '#1c1220');
    sctx.fillStyle = g;
    sctx.fillRect(0, 0, W, H);

    // 지평선 근처의 아주 옅은 대기광
    const haze = sctx.createRadialGradient(cx, groundTop + H * 0.06, 0, cx, groundTop + H * 0.06, W * 0.72);
    haze.addColorStop(0, 'rgba(92, 78, 122, 0.16)');
    haze.addColorStop(0.45, 'rgba(52, 52, 92, 0.09)');
    haze.addColorStop(1, 'rgba(10, 12, 28, 0)');
    sctx.fillStyle = haze;
    sctx.fillRect(0, 0, W, H);
  }

  function buildNebula() {
    nebCan.width = Math.ceil(W * DPR);
    nebCan.height = Math.ceil(H * DPR);
    nctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    nctx.clearRect(0, 0, W, H);
    nctx.globalCompositeOperation = 'lighter';

    const ang = -0.28;
    const bandW = Math.max(W, H) * 1.6;
    const bcx = W * 0.5;
    const bcy = H * 0.29;
    const spread = Math.max(H, W * 0.55);

    nctx.save();
    nctx.translate(bcx, bcy);
    nctx.rotate(ang);

    // 띠 본체 — 띠에 수직인 선형 그라데이션 (가장자리 없이 부드럽게)
    const g = nctx.createLinearGradient(0, -spread, 0, spread);
    g.addColorStop(0.00, 'rgba(120, 132, 205, 0)');
    g.addColorStop(0.30, 'rgba(118, 130, 200, 0.045)');
    g.addColorStop(0.44, 'rgba(140, 150, 220, 0.125)');
    g.addColorStop(0.50, 'rgba(188, 194, 248, 0.19)');
    g.addColorStop(0.56, 'rgba(140, 150, 220, 0.125)');
    g.addColorStop(0.70, 'rgba(118, 130, 200, 0.042)');
    g.addColorStop(1.00, 'rgba(120, 132, 205, 0)');
    nctx.fillStyle = g;
    nctx.fillRect(-bandW, -spread * 2, bandW * 2, spread * 4);

    // 성운 덩어리 (보랏빛 · 청록빛)
    const rr = rng(90210);
    for (let i = 0; i < 11; i++) {
      const px = (rr() - 0.5) * bandW * 1.6;
      const py = (rr() - 0.5) * spread * 0.55;
      const r = spread * (0.10 + rr() * 0.16);
      const tone = rr();
      const col = tone < 0.45
        ? ['rgba(126, 104, 196, 0.055)', 'rgba(90, 70, 150, 0)']
        : tone < 0.78
          ? ['rgba(80, 128, 186, 0.045)', 'rgba(50, 90, 150, 0)']
          : ['rgba(186, 140, 170, 0.038)', 'rgba(120, 70, 110, 0)'];
      const gg = nctx.createRadialGradient(px, py, 0, px, py, r);
      gg.addColorStop(0, col[0]);
      gg.addColorStop(0.5, col[0].replace(/[\d.]+\)$/, '0.018)'));
      gg.addColorStop(1, col[1]);
      nctx.fillStyle = gg;
      nctx.beginPath();
      nctx.arc(px, py, r, 0, Math.PI * 2);
      nctx.fill();
    }

    // 별가루
    for (let i = 0; i < 1500; i++) {
      const px = (rr() - 0.5) * bandW * 1.7;
      const py = (rr() - 0.5) * spread * 0.62;
      const fade = Math.max(0, 1 - Math.abs(py) / (spread * 0.34));
      if (fade <= 0) continue;
      const a = (0.05 + rr() * 0.45) * fade * fade;
      const s = 0.4 + rr() * 0.85;
      nctx.fillStyle = `rgba(226, 234, 255, ${a})`;
      nctx.beginPath();
      nctx.arc(px, py, s, 0, Math.PI * 2);
      nctx.fill();
    }
    nctx.restore();
    nctx.globalCompositeOperation = 'source-over';
  }

  function buildLand() {
    landCan.width = Math.ceil(W * DPR);
    landCan.height = Math.ceil(H * DPR);
    lctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    lctx.clearRect(0, 0, W, H);

    const scaleK = Math.max(0.8, Math.min(1.5, S));
    const ridges = [
      { base: groundTop - H * 0.045, amp: 86 * scaleK, color: '#101a2f', seed: 1307, trees: false },
      { base: groundTop + H * 0.005, amp: 58 * scaleK, color: '#0a1122', seed: 2911, trees: false },
      { base: groundTop + H * 0.055, amp: 36 * scaleK, color: '#04070f', seed: 4723, trees: true }
    ];

    ridges.forEach((rg) => {
      const rr = rng(rg.seed);
      const p1 = rr() * Math.PI * 2;
      const p2 = rr() * Math.PI * 2;
      const p3 = rr() * Math.PI * 2;
      const f1 = (1.05 + rr() * 0.7) / W;
      const f2 = (2.6 + rr() * 1.7) / W;
      const f3 = (6.2 + rr() * 3.4) / W;

      const yAt = (x) => {
        const a = Math.abs(Math.sin(x * f1 * Math.PI + p1));
        const b = Math.abs(Math.sin(x * f2 * Math.PI + p2));
        const c = Math.abs(Math.sin(x * f3 * Math.PI + p3));
        return rg.base - rg.amp * (0.56 * a + 0.30 * b + 0.14 * c);
      };

      lctx.fillStyle = rg.color;
      lctx.beginPath();
      lctx.moveTo(-12, H);
      for (let x = -12; x <= W + 12; x += 5) lctx.lineTo(x, yAt(x));
      lctx.lineTo(W + 12, H);
      lctx.closePath();
      lctx.fill();

      // 침엽수 숲 실루엣 (가장 가까운 능선)
      if (rg.trees) {
        const tr = rng(rg.seed + 77);
        const step = 26 * scaleK;
        for (let x = -10; x < W + 10; x += step * (0.55 + tr() * 1.1)) {
          const h = (16 + tr() * 30) * scaleK;
          const baseY = yAt(x) + h * 0.30;
          drawPine(lctx, x, baseY, h, tr);
        }
      }
    });

    // 지평선 안개 (원경을 살짝 띄움)
    const haze = lctx.createLinearGradient(0, groundTop - H * 0.10, 0, groundTop + H * 0.03);
    haze.addColorStop(0, 'rgba(24, 30, 54, 0)');
    haze.addColorStop(0.65, 'rgba(30, 34, 60, 0.28)');
    haze.addColorStop(1, 'rgba(34, 32, 56, 0.42)');
    lctx.fillStyle = haze;
    lctx.fillRect(0, groundTop - H * 0.10, W, H * 0.13);
  }

  function drawPine(g, x, baseY, h, rr) {
    const w = h * (0.34 + rr() * 0.12);
    g.beginPath();
    g.moveTo(x, baseY - h * 1.05);
    g.lineTo(x - w, baseY);
    g.lineTo(x + w, baseY);
    g.closePath();
    g.fill();

    g.beginPath();
    g.moveTo(x, baseY - h * 1.35);
    g.lineTo(x - w * 0.72, baseY - h * 0.32);
    g.lineTo(x + w * 0.72, baseY - h * 0.32);
    g.closePath();
    g.fill();
  }

  /* ─────────────────────────────────────────────
     3. 스프라이트
  ───────────────────────────────────────────── */
  function makeSprite(size, stops) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(([o, col]) => grad.addColorStop(o, col));
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }
  const spriteHot = makeSprite(64, [[0, 'rgba(255,252,226,1)'], [0.32, 'rgba(255,206,110,0.62)'], [1, 'rgba(255,150,40,0)']]);
  const spriteMid = makeSprite(64, [[0, 'rgba(255,168,58,0.92)'], [0.44, 'rgba(242,96,20,0.46)'], [1, 'rgba(200,50,10,0)']]);
  const spriteCool = makeSprite(64, [[0, 'rgba(214,62,14,0.72)'], [0.5, 'rgba(150,30,8,0.3)'], [1, 'rgba(90,10,5,0)']]);
  const spriteEmber = makeSprite(32, [[0, 'rgba(255,250,214,1)'], [0.2, 'rgba(255,178,62,0.88)'], [1, 'rgba(255,88,10,0)']]);
  const spriteSmoke = makeSprite(64, [[0, 'rgba(158,140,136,0.5)'], [0.55, 'rgba(96,86,92,0.22)'], [1, 'rgba(60,52,60,0)']]);
  const spriteSpark = makeSprite(16, [[0, 'rgba(255,255,240,1)'], [0.4, 'rgba(255,200,120,0.5)'], [1, 'rgba(255,140,40,0)']]);

  /* ─────────────────────────────────────────────
     4. 상태
  ───────────────────────────────────────────── */
  let fireIntensity = 1.0;      // 1.0 ~ 1.75
  let flare = 0;                // 클릭 순간의 번쩍임
  let showAurora = true;
  let auroraAlpha = 1;
  let isRoasting = false;
  let roastProgress = 0;        // 0(하양) → 1(노릇) → 1.6(탐)
  const roastDrag = { x: 0, y: 0 };
  let bubbleA = 0;
  let roastHintUntil = 0;

  /* ─────────────────────────────────────────────
     5. 별 · 유성
  ───────────────────────────────────────────── */
  const stars = [];
  for (let i = 0; i < 230; i++) {
    const tier = i < 140 ? 0 : i < 200 ? 1 : 2;
    const warm = Math.random();
    stars.push({
      x: Math.random(),
      y: Math.pow(Math.random(), 1.2) * 0.76,
      s: tier === 0 ? rand(0.45, 1.0) : tier === 1 ? rand(1.0, 1.6) : rand(1.6, 2.5),
      a: tier === 0 ? rand(0.16, 0.38) : tier === 1 ? rand(0.34, 0.66) : rand(0.65, 1),
      ph: Math.random() * Math.PI * 2,
      sp: rand(0.004, 0.017) * (tier ? 1.25 : 1),
      tier,
      col: warm < 0.72 ? '255, 250, 238' : warm < 0.9 ? '208, 224, 255' : '255, 226, 190'
    });
  }

  const meteors = [];
  let nextMeteor = 4 + Math.random() * 5;

  class Meteor {
    constructor() {
      const dir = Math.random() < 0.5 ? 1 : -1;
      const a = rand(0.34, 0.72);
      const speed = rand(560, 980) * Math.max(0.7, S);
      this.x = dir > 0 ? rand(-0.05, 0.45) * W : rand(0.55, 1.05) * W;
      this.y = rand(-0.03, 0.30) * H;
      this.vx = dir * Math.cos(a) * speed;
      this.vy = Math.sin(a) * speed * 0.62;
      this.len = rand(110, 260) * Math.max(0.75, S);
      this.life = 1;
      this.width = rand(0.9, 1.8);
    }
    update(dt) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.life -= dt * 0.85;
    }
    draw() {
      const a = clamp01(this.life) * 0.85;
      if (a <= 0.01) return;
      const sp = Math.hypot(this.vx, this.vy) || 1;
      const tx = this.x - (this.vx / sp) * this.len;
      const ty = this.y - (this.vy / sp) * this.len;
      const g = ctx.createLinearGradient(this.x, this.y, tx, ty);
      g.addColorStop(0, `rgba(255, 250, 235, ${a})`);
      g.addColorStop(0.25, `rgba(206, 224, 255, ${a * 0.5})`);
      g.addColorStop(1, 'rgba(160, 190, 255, 0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = this.width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(this.x, this.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a;
      const s = 12;
      ctx.drawImage(spriteHot, this.x - s / 2, this.y - s / 2, s, s);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  /* ─────────────────────────────────────────────
     6. 불꽃
  ───────────────────────────────────────────── */
  const LAYERS = [
    { w: 1.00, h: 1.00, stops: [[0, 'rgba(255,138,42,0.30)'], [0.26, 'rgba(255,104,24,0.30)'], [0.58, 'rgba(228,54,10,0.19)'], [0.84, 'rgba(150,22,6,0.07)'], [1, 'rgba(80,6,3,0)']] },
    { w: 0.80, h: 0.92, stops: [[0, 'rgba(255,172,64,0.30)'], [0.34, 'rgba(255,124,30,0.28)'], [0.70, 'rgba(230,60,12,0.11)'], [1, 'rgba(160,20,4,0)']] },
    { w: 0.56, h: 0.76, stops: [[0, 'rgba(255,220,128,0.38)'], [0.38, 'rgba(255,172,56,0.32)'], [0.76, 'rgba(255,100,20,0.09)'], [1, 'rgba(255,80,10,0)']] },
    { w: 0.32, h: 0.54, stops: [[0, 'rgba(255,255,238,0.46)'], [0.40, 'rgba(255,240,172,0.36)'], [0.78, 'rgba(255,200,90,0.08)'], [1, 'rgba(255,180,60,0)']] }
  ];

  const layGrad = LAYERS.map((L) => {
    const g = fctx.createLinearGradient(0, 0.1, 0, -L.h);
    L.stops.forEach(([o, c]) => g.addColorStop(o, c));
    return g;
  });

  const tongues = [];
  const TONGUE_COUNT = 16;
  for (let i = 0; i < TONGUE_COUNT; i++) {
    const u = (i / (TONGUE_COUNT - 1)) * 2 - 1;
    tongues.push({
      u: u + (Math.random() - 0.5) * 0.07,
      hf: 0.30 + 0.70 * Math.pow(1 - Math.abs(u), 1.28),
      wf: 0.78 + Math.random() * 0.5,
      phase: Math.random() * 100,
      speed: 0.75 + Math.random() * 0.65
    });
  }

  function drawTongue(c, t, tg, L, g, grad) {
    const N = 14;
    const Hh = g.H * L.h;
    const Ww = g.W * L.w;
    const left = [];
    const right = [];
    for (let k = 0; k <= N; k++) {
      const y = k / N;
      const yn = y * L.h;
      const sway = (n1(t * 2.2 * tg.speed + tg.phase - yn * 2.8) * 0.75 + g.wind) * Math.pow(yn, 1.3) * 44 * S;
      const lean = -tg.u * Math.pow(yn, 1.5) * baseHalf * 0.5;
      const prof = Math.pow(1 - y, 1.1) * Math.min(1, 0.6 + y * 3.5);
      const wob = 1 + n1(t * 5.5 * tg.speed + tg.phase * 3 + y * 7) * 0.14;
      const hw = Ww * prof * wob;
      const xc = g.baseX + sway + lean;
      const yy = -y * L.h;
      left.push([xc - hw, yy]);
      right.push([xc + hw, yy]);
    }
    const pts = left.slice();
    for (let k = N - 1; k >= 0; k--) pts.push(right[k]);
    const foot = (Ww * 0.42) / Math.max(1, Hh);
    pts.push([g.baseX, foot]);

    c.fillStyle = grad;
    c.beginPath();
    const last = pts[pts.length - 1];
    c.moveTo((last[0] + pts[0][0]) / 2, (last[1] + pts[0][1]) / 2);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % pts.length];
      c.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    }
    c.closePath();
    c.fill();
  }

  // 불길에서 떨어져 나가 솟는 불꽃 조각
  const flames = [];
  class FlameParticle {
    constructor(boost = 1) {
      const g = ((Math.random() + Math.random() + Math.random()) / 3) * 2 - 1;
      this.x = cx + g * baseHalf * 0.9;
      this.y = by - 8 * S - Math.random() * Math.random() * 200 * FH;
      this.vx = (Math.random() - 0.5) * 0.6 * S - g * 0.5 * S;
      this.vy = -(1.6 + Math.random() * 2.2) * FH * boost;
      this.size = (18 + Math.random() * 22) * Math.sqrt(S) * Math.sqrt(boost);
      this.life = 1.0;
      this.decay = Math.random() * 0.012 + 0.014;
      this.seed = Math.random() * 100;
    }
    update(t) {
      this.x += this.vx + n1(t * 3 + this.seed + this.y * 0.01) * 0.8 * S;
      this.vx += (cx - this.x) * 0.0006;
      this.y += this.vy;
      this.vy *= 0.995;
      this.life -= this.decay;
    }
    draw(c) {
      if (this.life <= 0) return;
      const l = this.life;
      const s = this.size * (0.5 + 0.5 * l);
      const a = 0.42 * Math.min(1, (1 - l) * 10);
      const hot = clamp01((l - 0.55) / 0.45) * a;
      const mid = clamp01(1 - Math.abs(l - 0.6) / 0.4) * a;
      const cool = clamp01((0.6 - l) / 0.6) * a;
      const x = this.x - s * 0.36;
      const y = this.y - s * 0.85;
      if (hot > 0.01) { c.globalAlpha = hot; c.drawImage(spriteHot, x, y, s * 0.72, s * 1.7); }
      if (mid > 0.01) { c.globalAlpha = mid; c.drawImage(spriteMid, x, y, s * 0.78, s * 1.8); }
      if (cool > 0.01) { c.globalAlpha = cool; c.drawImage(spriteCool, x, y, s * 0.86, s * 1.9); }
      c.globalAlpha = 1;
    }
  }

  // 날아오르는 불티
  const embers = [];
  class Ember {
    constructor(x, y, spread, burst = false) {
      this.x = x + (Math.random() - 0.5) * spread;
      this.y = y - Math.random() * 30 * FH;
      this.vx = (Math.random() - 0.5) * (burst ? 4.6 : 1.3) * Math.sqrt(S);
      this.vy = -(Math.random() * (burst ? 4.6 : 2.5) + 1.3) * Math.sqrt(FH);
      this.size = (Math.random() * 2.1 + 0.9) * Math.sqrt(S);
      this.life = 1.0;
      this.decay = Math.random() * 0.0065 + 0.0035;
      this.ph = Math.random() * Math.PI * 2;
      this.flick = 0.6 + Math.random() * 0.5;
      this.spin = rand(-0.3, 0.3);
    }
    update(t) {
      // 상승 → 냉각 → 아주 느린 낙하
      this.vy += 0.022 * FH * (this.life < 0.45 ? 1.7 : 0.5);
      this.vx += Math.sin(t * 1.6 + this.ph + this.y * 0.011) * 0.035 * S + (cx - this.x) * 0.00035;
      this.vx *= 0.9965;
      this.vy *= 0.9945;
      this.x += this.vx + Math.sin(t * 2.4 + this.ph) * 0.22;
      this.y += this.vy;
      this.life -= this.decay;
    }
    draw(t) {
      if (this.life <= 0) return;
      const flickA = this.life * (0.72 + 0.28 * Math.sin(t * 7 * this.flick + this.ph));
      const s = this.size * 3.4 * (0.55 + 0.45 * this.life);
      ctx.globalAlpha = clamp01(flickA);
      ctx.drawImage(spriteEmber, this.x - s / 2, this.y - s / 2, s, s);
      ctx.globalAlpha = 1;
    }
  }

  // 옅은 연기
  const smokes = [];
  class Smoke {
    constructor() {
      this.x = cx + (Math.random() - 0.5) * baseHalf * 0.8;
      this.y = by - (215 + Math.random() * 90) * FH;
      this.vx = (Math.random() - 0.5) * 0.3 * S;
      this.vy = -(0.55 + Math.random() * 0.55) * FH;
      this.size = (44 + Math.random() * 44) * S;
      this.life = 1.0;
      this.decay = 0.0035 + Math.random() * 0.0028;
      this.seed = Math.random() * 100;
      this.drift = (Math.random() - 0.5) * 0.5;
    }
    update(t) {
      this.x += this.vx + n1(t * 0.55 + this.seed) * 0.45 * S + this.drift * 0.3;
      this.y += this.vy;
      this.size += 0.38 * S;
      this.vy *= 0.999;
      this.life -= this.decay;
    }
    draw() {
      if (this.life <= 0) return;
      const a = 0.085 * this.life * Math.min(1, (1 - this.life) * 6);
      ctx.globalAlpha = a;
      ctx.drawImage(spriteSmoke, this.x - this.size / 2, this.y - this.size / 2, this.size, this.size);
      ctx.globalAlpha = 1;
    }
  }

  // 클릭 시 퍼지는 열기 링
  const pulses = [];
  function drawPulses(now) {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i];
      const age = (now - p.t0) / 1000;
      if (age > 0.9) { pulses.splice(i, 1); continue; }
      const k = Math.max(0, age) / 0.9;
      const r = 26 * S + k * 210 * S;
      ctx.globalAlpha = (1 - k) * 0.35;
      ctx.strokeStyle = 'rgba(255, 150, 60, 1)';
      ctx.lineWidth = Math.max(1, (1 - k) * 3.2);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r, r * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function renderFire(t) {
    fctx.setTransform(1, 0, 0, 1, 0, 0);
    fctx.globalCompositeOperation = 'source-over';
    fctx.globalAlpha = 1;
    fctx.clearRect(0, 0, fcan.width, fcan.height);
    fctx.setTransform(FQ, 0, 0, FQ, 0, 0);
    fctx.globalCompositeOperation = 'lighter';

    // 불길 밑동의 뜨거운 열기
    fctx.save();
    fctx.translate(cx, by - 14 * S);
    fctx.scale(1, 0.36);
    const hg = fctx.createRadialGradient(0, 0, 0, 0, 0, baseHalf * 1.5);
    hg.addColorStop(0, `rgba(255, 198, 112, ${0.58 + 0.1 * flare})`);
    hg.addColorStop(0.45, 'rgba(255, 118, 34, 0.28)');
    hg.addColorStop(1, 'rgba(206, 56, 10, 0)');
    fctx.fillStyle = hg;
    fctx.beginPath();
    fctx.arc(0, 0, baseHalf * 1.5, 0, Math.PI * 2);
    fctx.fill();
    fctx.restore();

    const wind = n1(t * 0.31 + 11) * 0.42 + n1(t * 0.72 + 3) * 0.18;
    const surge = 0.93 + 0.07 * n1(t * 0.85 + 1.3);
    const maxH = 358 * FH * (1 + flare * 0.12);

    for (let i = 0; i < tongues.length; i++) {
      const tg = tongues[i];
      const flick = 0.68 + 0.32 * n1(t * 3.1 * tg.speed + tg.phase * 1.7);
      const g = {
        baseX: cx + tg.u * baseHalf + n1(t * 0.6 + tg.phase) * 7 * S,
        baseY: by - 4 * S,
        H: maxH * tg.hf * flick * surge * (0.6 + 0.4 * fireIntensity),
        W: 40 * S * tg.wf * (0.85 + 0.15 * fireIntensity),
        wind
      };
      for (let li = 0; li < LAYERS.length; li++) drawTongue(fctx, t, tg, LAYERS[li], g, layGrad[li]);
    }

    // 심지(백열) — 불길 중심의 하얀 열기
    fctx.save();
    fctx.translate(cx, by - 24 * S);
    fctx.scale(1, 0.72);
    const cg = fctx.createRadialGradient(0, 0, 0, 0, 0, baseHalf * 0.62);
    cg.addColorStop(0, `rgba(255, 252, 232, ${0.20 * (0.7 + 0.3 * fireIntensity)})`);
    cg.addColorStop(0.5, 'rgba(255, 214, 120, 0.10)');
    cg.addColorStop(1, 'rgba(255, 170, 60, 0)');
    fctx.fillStyle = cg;
    fctx.beginPath();
    fctx.arc(0, 0, baseHalf * 0.62, 0, Math.PI * 2);
    fctx.fill();
    fctx.restore();

    // 떨어져 솟는 불꽃 조각
    const spawn = (2.2 * fireIntensity + flare * 3) * pr;
    let n = Math.floor(spawn) + (Math.random() < spawn % 1 ? 1 : 0);
    while (n-- > 0) flames.push(new FlameParticle(fireIntensity));
    for (let i = flames.length - 1; i >= 0; i--) {
      flames[i].update(t);
      flames[i].draw(fctx);
      if (flames[i].life <= 0) flames.splice(i, 1);
    }
    if (flames.length > 260) flames.splice(0, flames.length - 260);

    fctx.globalCompositeOperation = 'source-over';

    bctx.globalCompositeOperation = 'source-over';
    bctx.clearRect(0, 0, bcan.width, bcan.height);
    bctx.drawImage(fcan, 0, 0, bcan.width, bcan.height);
  }

  /* ─────────────────────────────────────────────
     7. 장작 · 숯 · 돌
  ───────────────────────────────────────────── */
  let seed = 7;
  function srand() {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  }

  const FIRE_CENTER = { x: 0, y: -30 };

  function makeLog(x, y, angle, len, r, flip) {
    const hl = len / 2;
    const capX = hl - r * 0.35;
    const dx = FIRE_CENTER.x - x;
    const dy = FIRE_CENTER.y - y;
    let charC = dx * Math.cos(angle) + dy * Math.sin(angle);
    if (flip) charC = -charC;
    charC = Math.max(-hl * 0.8, Math.min(capX - 20, charC));

    const grain = [];
    for (let i = 0; i < 10; i++) {
      grain.push({
        oy: (srand() * 2 - 1) * 0.85,
        s: srand() * 0.45,
        e: 0.5 + srand() * 0.5,
        amp: 0.5 + srand() * 1.5,
        ph: srand() * 6,
        dark: srand() < 0.65
      });
    }
    const cracks = [];
    for (let i = 0; i < 8; i++) {
      let px = charC + (srand() * 2 - 1) * Math.min(hl * 0.55, 95);
      let py = (-0.85 + srand() * 1.1) * r;
      const pts = [[px, py]];
      const dir = srand() < 0.5 ? -1 : 1;
      const segs = 2 + Math.floor(srand() * 3);
      for (let k = 0; k < segs; k++) {
        px += dir * (6 + srand() * 12);
        py += (srand() * 2 - 1) * r * 0.25;
        pts.push([px, Math.max(-r * 0.9, Math.min(r * 0.6, py))]);
      }
      cracks.push({ pts, ph: srand() * 50, sp: 0.8 + srand() * 1.6 });
    }
    return { x, y, angle, len, r, flip, hl, capX, charC, grain, cracks, a: 1 };
  }

  seed = 20251126;
  const backLogs = [
    makeLog(8, -64, -1.22, 190, 15, false),
    makeLog(-64, -6, -0.2, 300, 21, true),
    makeLog(66, -8, 0.22, 290, 20, false)
  ];
  const frontLogs = [
    makeLog(-6, 36, 0.04, 350, 25, false)
  ];

  const extraLogs = [];
  const thrown = [];

  const coals = [];
  for (let i = 0; i < 34; i++) {
    const u = srand() * 2 - 1;
    coals.push({
      x: u * 165,
      y: 2 + srand() * 18 + Math.abs(u) * 6,
      r: 5 + srand() * 9,
      ph: srand() * 50,
      sp: 0.6 + srand() * 1.4
    });
  }

  const stones = [];
  const STONE_COUNT = 18;
  for (let i = 0; i < STONE_COUNT; i++) {
    const ang = (i / STONE_COUNT) * Math.PI * 2 + (srand() - 0.5) * 0.12;
    const depth = 1 + Math.sin(ang) * 0.16;
    stones.push({
      ang,
      x: Math.cos(ang) * 255,
      y: 46 + Math.sin(ang) * 44,
      rx: (22 + srand() * 12) * depth,
      ry: (15 + srand() * 7) * depth,
      rot: (srand() - 0.5) * 0.4,
      front: Math.sin(ang) > 0
    });
  }
  stones.sort((a, b) => a.y - b.y);

  function drawStone(st, light) {
    const vx = FIRE_CENTER.x - st.x;
    const vy = FIRE_CENTER.y - st.y;
    const d = Math.hypot(vx, vy) || 1;
    const lx = st.x + (vx / d) * st.rx * 0.45;
    const ly = st.y + (vy / d) * st.ry * 0.6;
    const g = ctx.createRadialGradient(lx, ly, 0, st.x, st.y, st.rx * 1.15);
    g.addColorStop(0, `rgb(${Math.round(124 * light)}, ${Math.round(76 * light)}, ${Math.round(54 * light)})`);
    g.addColorStop(0.45, '#2f2220');
    g.addColorStop(1, '#0c0809');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(st.x, st.y, st.rx, st.ry, st.rot, 0, Math.PI * 2);
    ctx.fill();

    // 돌 윗면의 젖은 듯한 불빛 반사
    ctx.globalCompositeOperation = 'lighter';
    const rg = ctx.createRadialGradient(lx, ly - st.ry * 0.2, 0, lx, ly - st.ry * 0.2, st.rx * 0.55);
    rg.addColorStop(0, `rgba(255, 146, 62, ${0.12 * light})`);
    rg.addColorStop(1, 'rgba(255, 110, 40, 0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.ellipse(lx, ly - st.ry * 0.2, st.rx * 0.55, st.ry * 0.45, st.rot, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawLog(log, t, light) {
    const { r, hl, capX } = log;
    ctx.save();
    ctx.translate(log.x, log.y);
    ctx.rotate(log.angle);
    if (log.flip) ctx.scale(-1, 1);

    const body = ctx.createLinearGradient(0, -r, 0, r);
    body.addColorStop(0, '#7a4526');
    body.addColorStop(0.16, '#55301a');
    body.addColorStop(0.5, '#2e190e');
    body.addColorStop(1, '#0b0604');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.roundRect(-hl, -r, capX + hl, r * 2, [r * 0.6, 0, 0, r * 0.6]);
    ctx.fill();

    ctx.save();
    ctx.clip();

    const bodyLen = capX + hl;
    log.grain.forEach((gr) => {
      const y0 = gr.oy * r;
      const x0 = -hl + gr.s * bodyLen;
      const x1 = -hl + gr.e * bodyLen;
      ctx.strokeStyle = gr.dark ? 'rgba(8, 4, 2, 0.5)' : 'rgba(150, 95, 58, 0.16)';
      ctx.lineWidth = gr.dark ? r * 0.08 : r * 0.05;
      ctx.beginPath();
      for (let k = 0; k <= 8; k++) {
        const px = x0 + (x1 - x0) * (k / 8);
        const py = y0 + Math.sin(gr.ph + k * 0.9) * gr.amp;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    });

    const span = Math.min(hl, 120);
    const charG = ctx.createLinearGradient(log.charC - span, 0, log.charC + span, 0);
    charG.addColorStop(0, 'rgba(6, 3, 2, 0)');
    charG.addColorStop(0.5, 'rgba(6, 3, 2, 0.72)');
    charG.addColorStop(1, 'rgba(6, 3, 2, 0)');
    ctx.fillStyle = charG;
    ctx.fillRect(-hl, -r, hl * 2, r * 2);

    ctx.globalCompositeOperation = 'lighter';
    const heat = (0.75 + 0.25 * fireIntensity) * light;
    const edgeG = ctx.createLinearGradient(log.charC - span, 0, log.charC + span, 0);
    edgeG.addColorStop(0, 'rgba(255, 90, 20, 0)');
    edgeG.addColorStop(0.5, `rgba(255, 110, 30, ${0.32 * heat})`);
    edgeG.addColorStop(1, 'rgba(255, 90, 20, 0)');
    ctx.fillStyle = edgeG;
    for (let k = 0; k < 4; k++) {
      ctx.globalAlpha = 1 - k / 4;
      ctx.fillRect(-hl, -r + k * r * 0.13, hl * 2, r * 0.13);
    }
    ctx.globalAlpha = 1;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    log.cracks.forEach((cr) => {
      const a = clamp01(0.45 + 0.45 * n1(t * cr.sp + cr.ph)) * heat;
      ctx.beginPath();
      cr.pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.strokeStyle = `rgba(255, 90, 20, ${a * 0.28})`;
      ctx.lineWidth = r * 0.32;
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, ${Math.round(140 + 80 * a)}, 60, ${a * 0.9})`;
      ctx.lineWidth = r * 0.08;
      ctx.stroke();
    });
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();

    // 장작 단면 (나이테)
    ctx.fillStyle = '#1a0d07';
    ctx.beginPath();
    ctx.ellipse(capX, 0, r * 0.42, r, 0, 0, Math.PI * 2);
    ctx.fill();
    const cg = ctx.createRadialGradient(capX, -r * 0.1, 0, capX, 0, r * 0.9);
    cg.addColorStop(0, '#b98552');
    cg.addColorStop(0.55, '#8f5d38');
    cg.addColorStop(1, '#55321b');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(capX + r * 0.03, 0, r * 0.33, r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(70, 38, 18, 0.55)';
    ctx.lineWidth = Math.max(0.8, r * 0.04);
    for (let k = 1; k <= 3; k++) {
      ctx.beginPath();
      ctx.ellipse(capX + r * 0.03, 0, (r * 0.33 * k) / 4, (r * 0.85 * k) / 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255, 120, 40, ${0.1 * light})`;
    ctx.beginPath();
    ctx.ellipse(capX, 0, r * 0.42, r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    ctx.restore();
  }

  function drawCoals(t, light) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.save();
    ctx.translate(0, 12);
    ctx.scale(1, 0.2);
    const bed = ctx.createRadialGradient(0, 0, 0, 0, 0, 185);
    bed.addColorStop(0, `rgba(255, 130, 40, ${0.55 * light})`);
    bed.addColorStop(0.6, `rgba(220, 60, 15, ${0.25 * light})`);
    bed.addColorStop(1, 'rgba(120, 20, 5, 0)');
    ctx.fillStyle = bed;
    ctx.beginPath();
    ctx.arc(0, 0, 185, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';

    coals.forEach((c) => {
      ctx.fillStyle = '#170a06';
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.r, c.r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.globalCompositeOperation = 'lighter';
    coals.forEach((c) => {
      const a = clamp01(0.5 + 0.5 * n1(t * c.sp + c.ph)) * light * (0.7 + 0.3 * fireIntensity);
      const g = ctx.createRadialGradient(c.x, c.y - c.r * 0.1, 0, c.x, c.y, c.r);
      g.addColorStop(0, `rgba(255, ${Math.round(150 + 70 * a)}, 70, ${0.85 * a})`);
      g.addColorStop(0.55, `rgba(240, 70, 15, ${0.5 * a})`);
      g.addColorStop(1, 'rgba(120, 15, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.r, c.r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalCompositeOperation = 'source-over';
  }

  /* ─────────────────────────────────────────────
     8. 장작 넣기 — 던져지는 장작 애니메이션
  ───────────────────────────────────────────── */
  function addWood() {
    fireIntensity = Math.min(1.75, fireIntensity + 0.35);
    flare = 1;

    const ang = rand(-0.95, 0.95);
    const flip = Math.random() < 0.5;
    const log = makeLog(rand(-30, 30), rand(-58, -8), ang, rand(255, 320), rand(17, 22), flip);

    const fromLeft = Math.random() < 0.55;
    const start = {
      x: fromLeft ? -W * 0.75 : W * 0.75,
      y: -H * 0.42,
      rot: (fromLeft ? -1 : 1) * rand(1.4, 2.4)
    };
    thrown.push({
      log,
      t0: performance.now(),
      dur: 780,
      from: start,
      to: { x: log.x, y: log.y, rot: 0 },
      spin: rand(-2.2, 2.2)
    });

    // 도착 전 미리 불티가 튀는 연출
    for (let i = 0; i < 12; i++) embers.push(new Ember(cx, by - 50 * FH, baseHalf * 1.1, true));
    pulses.push({ x: cx, y: by - 70 * FH, t0: performance.now() });

    if (isSoundOn) playCrackle(0.55, 'whoosh');
  }

  function updateThrown(t, now) {
    for (let i = thrown.length - 1; i >= 0; i--) {
      const th = thrown[i];
      const p = clamp01((now - th.t0) / th.dur);
      const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      const x = lerp(th.from.x, th.to.x, e);
      const y = lerp(th.from.y, th.to.y, e) - Math.sin(Math.PI * p) * 150 * S;
      const rot = lerp(th.from.rot, th.to.rot, e) + Math.sin(Math.PI * p) * th.spin;

      const log = th.log;
      const ox = log.x, oy = log.y, oa = log.angle;
      log.x = x; log.y = y; log.angle = oa + rot;
      ctx.save();
      ctx.translate(cx, by);
      ctx.scale(S, S);
      drawLog(log, t, 1);
      ctx.restore();
      log.x = ox; log.y = oy; log.angle = oa;

      if (p >= 1) {
        th.log.a = 1;
        extraLogs.push(th.log);
        if (extraLogs.length > 4) extraLogs.shift();
        thrown.splice(i, 1);

        for (let k = 0; k < 30; k++) embers.push(new Ember(cx, by - 40 * FH, baseHalf * 1.5, true));
        for (let k = 0; k < 16; k++) flames.push(new FlameParticle(1.5));
        pulses.push({ x: cx, y: by - 60 * FH, t0: now });
      }
    }

    for (let i = extraLogs.length - 1; i >= 0; i--) {
      extraLogs[i].a = Math.min(1, extraLogs[i].a + 0.05);
    }
  }

  /* ─────────────────────────────────────────────
     9. 마시멜로
  ───────────────────────────────────────────── */
  function marshmallowPos(t) {
    const bob = Math.sin(t * 2.2) * 3.2 * S + Math.sin(t * 5.1 + 1) * 1.1 * S;
    return {
      x: cx + 142 * S + roastDrag.x,
      y: by - 176 * FH + bob + roastDrag.y
    };
  }

  function marshmallowHeat(mx, my) {
    const hx = cx, hy = by - 110 * FH;
    const d = Math.hypot(mx - hx, my - hy);
    return clamp01(1.18 - d / (300 * FH));
  }

  const MALL_STOPS = [
    [0.00, 255, 252, 245],
    [0.24, 253, 242, 216],
    [0.50, 243, 209, 152],
    [0.74, 214, 158, 92],
    [0.98, 168, 103, 52],
    [1.28, 108, 64, 34],
    [1.60, 62, 42, 28]
  ];

  function mallColor(p) {
    p = clamp(p, 0, 1.6);
    for (let i = 0; i < MALL_STOPS.length - 1; i++) {
      const a = MALL_STOPS[i];
      const b = MALL_STOPS[i + 1];
      if (p >= a[0] && p <= b[0]) {
        const k = (p - a[0]) / (b[0] - a[0]);
        return [
          Math.round(lerp(a[1], b[1], k)),
          Math.round(lerp(a[2], b[2], k)),
          Math.round(lerp(a[3], b[3], k))
        ];
      }
    }
    const l = MALL_STOPS[MALL_STOPS.length - 1];
    return [l[1], l[2], l[3]];
  }

  function mallStageText(p) {
    if (p < 0.22) return '아직 하얗고 폭신해요';
    if (p < 0.48) return '크림색으로 살짝 익었어요';
    if (p < 0.78) return '노릇노릇, 골든브라운!';
    if (p < 1.08) return '이제 살짝 탄 것 같아요';
    if (p < 1.35) return '앗, 조금 많이 탔어요…';
    return '숯이 되어가고 있어요…';
  }

  function drawMarshmallow(t, now) {
    if (!isRoasting) {
      bubbleA = Math.max(0, bubbleA - 0.06);
      if (bubbleA <= 0.01) return;
    }

    const pos = marshmallowPos(t);
    const mx = pos.x, my = pos.y;
    const heat = marshmallowHeat(mx, my);

    if (isRoasting) {
      roastProgress = Math.min(1.6, roastProgress + 0.0012 * heat * fireIntensity * (frameDt * 60));
    }
    const p = roastProgress;

    // 온기 후광
    ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient(mx, my, 0, mx, my, 86 * S);
    halo.addColorStop(0, `rgba(255, 156, 70, ${0.10 + 0.16 * heat})`);
    halo.addColorStop(0.55, `rgba(255, 110, 30, ${0.05 + 0.07 * heat})`);
    halo.addColorStop(1, 'rgba(255, 80, 20, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(mx, my, 86 * S, 0, Math.PI * 2);
    ctx.fill();

    // 김 (김이 피어오르는 온기)
    for (let i = 0; i < 3; i++) {
      const k = ((t * 0.35 + i * 0.33) % 1);
      const sx = mx + Math.sin(t * 1.3 + i * 2) * 10 * S + (i - 1) * 10 * S;
      const sy = my - 16 * S - k * 66 * S;
      const a = (1 - k) * k * 0.5 * (0.4 + heat * 0.6);
      ctx.globalAlpha = a;
      const s = (16 + k * 26) * S;
      ctx.drawImage(spriteSmoke, sx - s / 2, sy - s / 2, s, s);
      ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = 'source-over';

    // 꼬치 + 마시멜로
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(0.30);
    ctx.scale(S, S);

    // 꼬치대
    const stick = ctx.createLinearGradient(0, -2, 0, 10);
    stick.addColorStop(0, '#c9a878');
    stick.addColorStop(0.45, '#9c7a54');
    stick.addColorStop(1, '#5d4630');
    ctx.strokeStyle = stick;
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(16, 3);
    ctx.quadraticCurveTo(230, 32, 610, 78);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 226, 190, 0.28)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(18, 0.6);
    ctx.quadraticCurveTo(230, 29, 608, 75);
    ctx.stroke();

    // 몸통
    const col = mallColor(p);
    const r = col[0], g = col[1], b = col[2];
    const squash = 1 + Math.sin(t * 3.1) * 0.018;
    const burnt = p > 1.0 ? clamp01((p - 1.0) / 0.6) : 0;

    ctx.save();
    ctx.scale(squash, 2 - squash);

    // 그림자
    ctx.fillStyle = 'rgba(20, 8, 4, 0.35)';
    ctx.beginPath();
    ctx.ellipse(2, 5, 22, 17, 0, 0, Math.PI * 2);
    ctx.fill();

    const bodyG = ctx.createLinearGradient(-20, -18, 16, 18);
    bodyG.addColorStop(0, `rgb(${Math.min(255, r + 14)}, ${Math.min(255, g + 12)}, ${Math.min(255, b + 10)})`);
    bodyG.addColorStop(0.5, `rgb(${r}, ${g}, ${b})`);
    bodyG.addColorStop(1, `rgb(${Math.round(r * 0.62)}, ${Math.round(g * 0.58)}, ${Math.round(b * 0.56)})`);
    ctx.fillStyle = bodyG;
    ctx.beginPath();
    ctx.roundRect(-21, -16, 42, 32, 10);
    ctx.fill();

    // 노릇하게 익은 자국
    if (p > 0.34) {
      const spots = [
        [-8, -6, 6.4, 0.42], [7, 4, 5.2, 0.4], [-2, 7, 4.6, 0.36],
        [11, -7, 3.8, 0.3], [-12, 4, 3.4, 0.3]
      ];
      const amt = clamp01((p - 0.34) / 0.5);
      spots.forEach(([sxp, syp, sr, sa], i) => {
        ctx.fillStyle = `rgba(132, 74, 32, ${sa * amt})`;
        ctx.beginPath();
        ctx.ellipse(sxp, syp, sr, sr * 0.8, i * 0.7, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    // 탄 자국
    if (burnt > 0) {
      ctx.fillStyle = `rgba(38, 22, 16, ${0.62 * burnt})`;
      ctx.beginPath();
      ctx.roundRect(-21, -16, 42, 32, 10);
      ctx.fill();
      const chars = [[-9, -8, 7], [8, 6, 6], [0, 1, 8]];
      chars.forEach(([sxp, syp, sr]) => {
        ctx.fillStyle = `rgba(22, 14, 12, ${0.7 * burnt})`;
        ctx.beginPath();
        ctx.ellipse(sxp, syp, sr, sr * 0.75, 0.4, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // 불 쪽(왼쪽 아래)에 비치는 불빛
    ctx.globalCompositeOperation = 'lighter';
    const lg = ctx.createLinearGradient(-21, 0, 20, 0);
    lg.addColorStop(0, `rgba(255, 130, 45, ${0.28 + 0.2 * heat})`);
    lg.addColorStop(1, 'rgba(255, 120, 40, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.roundRect(-21, -16, 42, 32, 10);
    ctx.fill();

    // 윤기
    ctx.fillStyle = 'rgba(255, 255, 245, 0.16)';
    ctx.beginPath();
    ctx.ellipse(-6, -9, 7.5, 4, -0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.restore();

    ctx.restore();

    // 튀는 불씨 (가까울수록 자주)
    if (Math.random() < 0.05 * heat) {
      embers.push(new Ember(mx - 10 * S, my + 4 * S, 14 * S, false));
    }

    drawBubble(mx, my, p, now);
  }

  function drawBubble(mx, my, p, now) {
    let text;
    if (now < roastHintUntil) text = '꼬치를 끌어 불 가까이 대 보세요';
    else text = mallStageText(p);

    const fs = Math.round(clamp(13 * Math.max(0.85, Math.min(1.1, S)), 11, 14));
    ctx.font = `500 ${fs}px -apple-system, BlinkMacSystemFont, "Pretendard", "Noto Sans KR", "Malgun Gothic", sans-serif`;
    const tw = ctx.measureText(text).width;
    const padX = 11;
    const padY = 7;
    const bw = tw + padX * 2;
    const bh = fs + padY * 2;

    let bx = mx - bw * 0.55 - 18 * S;
    let byy = my - 54 * S - bh;
    bx = clamp(bx, 10, W - bw - 10);
    byy = clamp(byy, 10, H - bh - 10);

    bubbleA = Math.min(1, bubbleA + 0.08);
    ctx.globalAlpha = bubbleA * 0.96;

    // 말풍선 본체
    ctx.fillStyle = 'rgba(24, 15, 12, 0.74)';
    ctx.strokeStyle = 'rgba(255, 178, 118, 0.30)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(bx, byy, bw, bh, bh * 0.5);
    ctx.fill();
    ctx.stroke();

    // 꼬리
    const tipX = clamp(mx - 6 * S, bx + 22, bx + bw - 22);
    ctx.beginPath();
    ctx.moveTo(tipX - 5, byy + bh - 0.5);
    ctx.lineTo(tipX + 1, byy + bh + 7);
    ctx.lineTo(tipX + 6, byy + bh - 0.5);
    ctx.closePath();
    ctx.fillStyle = 'rgba(24, 15, 12, 0.74)';
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 233, 208, 0.94)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + bw / 2, byy + bh / 2 + 0.5);

    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }

  /* ─────────────────────────────────────────────
     10. 사운드 (Web Audio)
  ───────────────────────────────────────────── */
  let audioCtx = null;
  let master = null;
  let fireBus = null;
  let airBus = null;
  let isSoundOn = false;
  let schedTimer = null;
  let cricketTimer = null;

  function makeNoise(kind, seconds) {
    const len = Math.floor(audioCtx.sampleRate * seconds);
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const d = buf.getChannelData(0);
    if (kind === 'brown') {
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.2;
      }
    } else {
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  function ensureAudio() {
    if (audioCtx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();

    master = audioCtx.createGain();
    master.gain.value = 0.0001;
    master.connect(audioCtx.destination);

    fireBus = audioCtx.createGain();
    fireBus.gain.value = 0.9;
    fireBus.connect(master);

    airBus = audioCtx.createGain();
    airBus.gain.value = 0.55;
    airBus.connect(master);

    // 1) 낮게 깔리는 불길 럼블
    const brown = makeNoise('brown', 4);
    const rumble = audioCtx.createBufferSource();
    rumble.buffer = brown;
    rumble.loop = true;
    const lp = audioCtx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 155;
    lp.Q.value = 0.8;
    const rg = audioCtx.createGain();
    rg.gain.value = 0.5;
    rumble.connect(lp);
    lp.connect(rg);
    rg.connect(fireBus);
    rumble.start(0);

    // 럼블의 느린 숨쉬기
    const lfo = audioCtx.createOscillator();
    lfo.frequency.value = 0.12;
    const lfoG = audioCtx.createGain();
    lfoG.gain.value = 0.14;
    lfo.connect(lfoG);
    lfoG.connect(rg.gain);
    lfo.start(0);

    // 2) 불길 중역의 사아아 소리
    const white = makeNoise('white', 3);
    const mid = audioCtx.createBufferSource();
    mid.buffer = white;
    mid.loop = true;
    const bp = audioCtx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 640;
    bp.Q.value = 0.7;
    const mg = audioCtx.createGain();
    mg.gain.value = 0.055;
    mid.connect(bp);
    bp.connect(mg);
    mg.connect(fireBus);
    mid.start(0);

    const lfo2 = audioCtx.createOscillator();
    lfo2.frequency.value = 0.31;
    const lfo2G = audioCtx.createGain();
    lfo2G.gain.value = 0.028;
    lfo2.connect(lfo2G);
    lfo2G.connect(mg.gain);
    lfo2.start(0);

    // 3) 밤 공기 앰비언스 (아주 옅은 바람)
    const wind = audioCtx.createBufferSource();
    wind.buffer = white;
    wind.loop = true;
    const hp = audioCtx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 1150;
    hp.Q.value = 0.45;
    const wg = audioCtx.createGain();
    wg.gain.value = 0.028;
    wind.connect(hp);
    hp.connect(wg);
    wg.connect(airBus);
    wind.start(0);

    const lfo3 = audioCtx.createOscillator();
    lfo3.frequency.value = 0.07;
    const lfo3G = audioCtx.createGain();
    lfo3G.gain.value = 0.016;
    lfo3.connect(lfo3G);
    lfo3G.connect(wg.gain);
    lfo3.start(0);
  }

  function playCrackle(volume = 0.25, kind = 'snap') {
    if (!audioCtx || !isSoundOn) return;
    const now = audioCtx.currentTime;
    const vol = Math.max(0.01, Math.min(1, volume));

    if (kind === 'pop') {
      const osc = audioCtx.createOscillator();
      osc.type = 'triangle';
      const g = audioCtx.createGain();
      osc.frequency.setValueAtTime(240 + Math.random() * 160, now);
      osc.frequency.exponentialRampToValueAtTime(70, now + 0.09);
      g.gain.setValueAtTime(vol * 0.5, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.1);
      osc.connect(g);
      g.connect(fireBus);
      osc.start(now);
      osc.stop(now + 0.11);
      sparkNoise(now, vol * 0.5, 0.02, 2400, 4);
      return;
    }

    if (kind === 'multi') {
      const count = 3 + Math.floor(Math.random() * 3);
      for (let i = 0; i < count; i++) {
        sparkNoise(now + Math.random() * 0.13, vol * (0.5 + Math.random() * 0.6),
          0.012 + Math.random() * 0.02, 1200 + Math.random() * 2400, 3);
      }
      return;
    }

    if (kind === 'whoosh') {
      const src = audioCtx.createBufferSource();
      src.buffer = makeNoise('white', 0.5);
      const f = audioCtx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(260, now);
      f.frequency.exponentialRampToValueAtTime(1400, now + 0.32);
      f.Q.value = 0.9;
      const g = audioCtx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(vol * 0.5, now + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.45);
      src.connect(f);
      f.connect(g);
      g.connect(fireBus);
      src.start(now);
      src.stop(now + 0.5);
      return;
    }

    // snap
    sparkNoise(now, vol, 0.02 + Math.random() * 0.05, 900 + Math.random() * 2600, 2.6);
  }

  function sparkNoise(when, vol, dur, freq, q) {
    const src = audioCtx.createBufferSource();
    src.buffer = makeNoise('white', Math.max(0.06, dur + 0.02));
    const f = audioCtx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(Math.max(0.0002, vol), when);
    g.gain.exponentialRampToValueAtTime(0.0006, when + dur);
    src.connect(f);
    f.connect(g);
    g.connect(fireBus);
    src.start(when);
    src.stop(when + dur + 0.03);
  }

  function scheduleCrackles() {
    if (!isSoundOn || !audioCtx) return;
    const base = 0.075 + Math.random() * 0.34;
    const interval = base / (0.45 + fireIntensity * 0.75);
    schedTimer = setTimeout(() => {
      const r = Math.random();
      const loud = 0.09 + 0.10 * fireIntensity;
      if (r < 0.60) playCrackle(loud * (0.6 + Math.random() * 0.7), 'snap');
      else if (r < 0.85) playCrackle(loud * (0.9 + Math.random() * 0.7), 'pop');
      else playCrackle(loud * 0.6, 'multi');
      scheduleCrackles();
    }, interval * 1000);
  }

  function scheduleCrickets() {
    if (!isSoundOn || !audioCtx) return;
    cricketTimer = setTimeout(() => {
      if (isSoundOn) chirp();
      scheduleCrickets();
    }, 3200 + Math.random() * 6500);
  }

  function chirp() {
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const base = 3800 + Math.random() * 900;
    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = base;
    const g = audioCtx.createGain();
    g.gain.value = 0;

    const am = audioCtx.createOscillator();
    am.frequency.value = 26 + Math.random() * 10;
    const amG = audioCtx.createGain();
    amG.gain.value = 0.5;
    am.connect(amG);
    amG.connect(g.gain);

    const env = audioCtx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(0.016, now + 0.05);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);

    osc.connect(g);
    g.connect(env);
    env.connect(airBus);
    osc.start(now);
    am.start(now);
    osc.stop(now + 0.55);
    am.stop(now + 0.55);
  }

  function toggleSound() {
    ensureAudio();
    if (!audioCtx) return;
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const btn = document.getElementById('soundBtn');
    isSoundOn = !isSoundOn;

    if (isSoundOn) {
      master.gain.cancelScheduledValues(audioCtx.currentTime);
      master.gain.setTargetAtTime(0.85, audioCtx.currentTime, 0.55);
      btn.textContent = '🔊 장작소리 ON';
      btn.classList.add('active');
      btn.setAttribute('aria-pressed', 'true');
      clearTimeout(schedTimer);
      scheduleCrackles();
      clearTimeout(cricketTimer);
      scheduleCrickets();
    } else {
      master.gain.cancelScheduledValues(audioCtx.currentTime);
      master.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.32);
      btn.textContent = '🔇 장작소리 OFF';
      btn.classList.remove('active');
      btn.setAttribute('aria-pressed', 'false');
      clearTimeout(schedTimer);
      clearTimeout(cricketTimer);
      schedTimer = null;
      cricketTimer = null;
    }
  }

  /* ─────────────────────────────────────────────
     11. 상호작용
  ───────────────────────────────────────────── */
  function isOnFire(x, y) {
    return Math.abs(x - cx) < 240 * S && y > by - 380 * FH && y < by + 90 * S;
  }

  let lastTap = 0;
  let dragging = false;
  let dragOrigin = null;

  function restoreUI() {
    bodyEl.classList.remove('hide-ui');
  }

  canvas.addEventListener('pointerdown', (e) => {
    const now = performance.now();
    const isDouble = now - lastTap < 320;
    lastTap = now;

    if (bodyEl.classList.contains('hide-ui') && (isDouble || e.pointerType === 'mouse')) {
      restoreUI();
      return;
    }
    if (isDouble && bodyEl.classList.contains('hide-ui')) {
      restoreUI();
      return;
    }

    const { x, y } = marshmallowPos(performance.now() / 1000);
    const grabR = Math.max(40, 46 * S);

    if (isRoasting && Math.hypot(e.clientX - x, e.clientY - y) < grabR) {
      dragging = true;
      dragOrigin = { px: e.clientX, py: e.clientY, ox: roastDrag.x, oy: roastDrag.y };
      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      return;
    }

    if (isOnFire(e.clientX, e.clientY)) {
      stokeFire(e.clientX, e.clientY);
    } else {
      // 밤하늘을 누르면 작은 별부스러기
      for (let i = 0; i < 6; i++) {
        embers.push(new Ember(e.clientX, e.clientY, 20, true));
      }
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragging || !dragOrigin) return;
    roastDrag.x = clamp(dragOrigin.ox + (e.clientX - dragOrigin.px), -170 * S, 120 * S);
    roastDrag.y = clamp(dragOrigin.oy + (e.clientY - dragOrigin.py), -150 * S, 170 * S);
  });

  function endDrag(e) {
    if (!dragging) return;
    dragging = false;
    dragOrigin = null;
    try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  canvas.addEventListener('dblclick', restoreUI);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') restoreUI();
  });

  function stokeFire(px, py) {
    fireIntensity = Math.min(1.75, fireIntensity + 0.35);
    flare = Math.min(1.4, flare + 0.9);

    const n = Math.round(30 * pr);
    for (let i = 0; i < n; i++) embers.push(new Ember(cx, by - 40 * FH, baseHalf * 1.3, true));
    for (let i = 0; i < 20; i++) flames.push(new FlameParticle(1.35));

    pulses.push({
      x: px != null ? px : cx,
      y: py != null ? py : by - 70 * FH,
      t0: performance.now()
    });

    if (isSoundOn) playCrackle(0.5, 'whoosh');
    if (embers.length > 900) embers.splice(0, embers.length - 900);
  }

  /* ─────────────────────────────────────────────
     12. 버튼
  ───────────────────────────────────────────── */
  document.getElementById('addWoodBtn').addEventListener('click', addWood);

  const auroraBtn = document.getElementById('auroraBtn');
  auroraBtn.addEventListener('click', () => {
    showAurora = !showAurora;
    auroraBtn.textContent = showAurora ? '🌌 은하수 ON' : '🌌 은하수 OFF';
    auroraBtn.classList.toggle('active', showAurora);
    auroraBtn.setAttribute('aria-pressed', String(showAurora));
  });

  const marshmallowBtn = document.getElementById('marshmallowBtn');
  marshmallowBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    isRoasting = !isRoasting;
    roastProgress = 0;
    roastDrag.x = 0;
    roastDrag.y = 0;
    bubbleA = 0;
    roastHintUntil = performance.now() + 3200;
    marshmallowBtn.classList.toggle('active', isRoasting);
    marshmallowBtn.setAttribute('aria-pressed', String(isRoasting));
    guideEl.textContent = isRoasting
      ? '마시멜로가 노릇노릇 구워지고 있습니다 (다시 누르면 새 마시멜로)'
      : '장작을 클릭하면 불꽃이 타오르고 불티가 솟아오릅니다';
  });

  document.getElementById('soundBtn').addEventListener('click', toggleSound);
  document.getElementById('hideUiBtn').addEventListener('click', () => {
    bodyEl.classList.add('hide-ui');
  });

  document.addEventListener('visibilitychange', () => {
    if (!audioCtx || !isSoundOn) return;
    if (document.hidden) {
      master.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.25);
    } else {
      master.gain.setTargetAtTime(0.85, audioCtx.currentTime, 0.5);
    }
  });

  /* ─────────────────────────────────────────────
     13. 타이머
  ───────────────────────────────────────────── */
  const startTime = performance.now();
  let shownSeconds = -1;
  function updateTimer(now) {
    const s = Math.floor((now - startTime) / 1000);
    if (s === shownSeconds) return;
    shownSeconds = s;
    const m = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    timerEl.textContent = `${m}:${ss}`;
  }

  /* ─────────────────────────────────────────────
     14. 연출 레이어
  ───────────────────────────────────────────── */
  function drawSky(t) {
    ctx.drawImage(skyCan, 0, 0, W, H);

    if (auroraAlpha > 0.004) {
      ctx.globalAlpha = auroraAlpha;
      ctx.drawImage(nebCan, 0, 0, W, H);
      ctx.globalAlpha = 1;
    }

    const starMul = 0.5 + 0.5 * auroraAlpha;

    // 별 (3단 밝기)
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      s.phase += s.sp;
      const tw = 0.55 + 0.45 * Math.sin(s.phase);
      const a = s.a * tw * starMul;
      if (a < 0.02) continue;
      const x = s.x * W;
      const y = s.y * H;
      ctx.fillStyle = `rgba(${s.col}, ${a})`;
      if (s.tier === 2) {
        ctx.beginPath();
        ctx.arc(x, y, s.s * 0.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a * 0.22;
        const gs = s.s * 4.5;
        ctx.drawImage(spriteHot, x - gs / 2, y - gs / 2, gs, gs);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      } else {
        ctx.beginPath();
        ctx.arc(x, y, s.s * 0.75, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawMeteors(dt) {
    for (let i = meteors.length - 1; i >= 0; i--) {
      meteors[i].update(dt);
      meteors[i].draw();
      if (meteors[i].life <= 0 || meteors[i].y > H * 0.9) meteors.splice(i, 1);
    }
  }

  function drawGround(t, light) {
    const groundG = ctx.createLinearGradient(0, groundTop, 0, H);
    groundG.addColorStop(0, '#0d0a0c');
    groundG.addColorStop(0.45, '#080608');
    groundG.addColorStop(1, '#030204');
    ctx.fillStyle = groundG;
    ctx.beginPath();
    ctx.ellipse(cx, groundTop + H * 1.2, W * 1.3, H * 1.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // 지평선 경계의 아주 얇은 빛 (달빛 같은 경계)
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(120, 130, 175, ${0.06 + 0.02 * light})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(cx, groundTop + H * 1.2, W * 1.3, H * 1.2, 0, Math.PI * 1.02, Math.PI * 1.98);
    ctx.stroke();

    // 불빛을 받은 땅
    ctx.save();
    ctx.translate(cx, by + 45 * S);
    ctx.scale(1, 0.26);
    const groundLight = ctx.createRadialGradient(0, 0, 0, 0, 0, 470 * S);
    groundLight.addColorStop(0, `rgba(255, 124, 42, ${(0.32 + 0.12 * flare) * light})`);
    groundLight.addColorStop(0.45, `rgba(190, 60, 20, ${0.11 * light})`);
    groundLight.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = groundLight;
    ctx.beginPath();
    ctx.arc(0, 0, 470 * S, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 땅에 맺힌 반사(불빛의 길다란 번짐)
    ctx.save();
    ctx.translate(cx, by + 66 * S);
    ctx.scale(1, 0.1);
    const streak = ctx.createRadialGradient(0, 0, 0, 0, 0, 300 * S);
    streak.addColorStop(0, `rgba(255, 140, 60, ${0.22 * light})`);
    streak.addColorStop(0.5, `rgba(220, 80, 25, ${0.07 * light})`);
    streak.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = streak;
    ctx.beginPath();
    ctx.arc(0, 0, 300 * S, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawSmoke(t) {
    if (Math.random() < 0.1 * pr && smokes.length < 44) smokes.push(new Smoke());
    for (let i = smokes.length - 1; i >= 0; i--) {
      smokes[i].update(t);
      smokes[i].draw();
      if (smokes[i].life <= 0) smokes.splice(i, 1);
    }
  }

  function drawEmbers(t) {
    if (Math.random() < 0.3 * fireIntensity * pr) {
      embers.push(new Ember(cx, by - 30 * FH, baseHalf * 1.4));
    }
    ctx.globalCompositeOperation = 'lighter';
    for (let i = embers.length - 1; i >= 0; i--) {
      embers[i].update(t);
      embers[i].draw(t);
      if (embers[i].life <= 0 || embers[i].y < -30) embers.splice(i, 1);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  // 열기 아지랑이 (불꽃 위 공기가 일렁임)
  function drawHeatShimmer(t) {
    if (reduceMotion) return;
    const w = Math.min(W * 0.85, 720 * S);
    const h = 210 * FH;
    const x0 = cx - w / 2;
    const y0 = by - 470 * FH;
    if (y0 < 0 || h <= 0) return;

    const sw = 72;
    const sh = Math.max(8, Math.round(h / 9));
    if (shimmerCan.width !== sw || shimmerCan.height !== sh) {
      shimmerCan.width = sw;
      shimmerCan.height = sh;
    }
    shctx.clearRect(0, 0, sw, sh);
    shctx.drawImage(canvas, x0 * DPR, y0 * DPR, w * DPR, h * DPR, 0, 0, sw, sh);

    const slices = 14;
    const sliceH = sh / slices;
    ctx.globalAlpha = 0.20;
    for (let i = 0; i < slices; i++) {
      const off = Math.sin(t * 2.3 + i * 0.7) * (1.1 + 1.2 * (i / slices));
      ctx.drawImage(
        shimmerCan,
        0, i * sliceH, sw, sliceH,
        x0 + off, y0 + (i * h) / slices, w, h / slices + 0.6
      );
    }
    ctx.globalAlpha = 1;
  }

  /* ─────────────────────────────────────────────
     15. 메인 루프
  ───────────────────────────────────────────── */
  let lastNow = performance.now();
  let cssTick = 0;
  let frameErrors = 0;
  let frameDt = 1 / 60;

  function animate(now) {
    try {
      frame(now);
    } catch (err) {
      if (frameErrors++ < 3) console.error('frame error', err);
    }
    requestAnimationFrame(animate);
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;
    frameDt = dt;
    const t = now / 1000;

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    // 화력 안정화 & 플레어 감쇠
    fireIntensity += (1.0 - fireIntensity) * 0.004;
    flare *= 0.94;
    if (flare < 0.002) flare = 0;
    auroraAlpha += ((showAurora ? 1 : 0) - auroraAlpha) * 0.06;

    const light = 0.9 + 0.07 * n1(t * 6.3) + 0.03 * n1(t * 13.7) + 0.06 * flare;

    // 은하수
    drawSky(t);

    // 유성
    if (t > nextMeteor && meteors.length < 2) {
      meteors.push(new Meteor());
      nextMeteor = t + 5 + Math.random() * 11;
    }
    drawMeteors(dt);

    // 지평선 실루엣
    ctx.drawImage(landCan, 0, 0, W, H);

    // 땅
    drawGround(t, light);

    // 뒤쪽 : 돌 · 장작 · 숯
    ctx.save();
    ctx.translate(cx, by);
    ctx.scale(S, S);
    stones.forEach((st) => { if (!st.front) drawStone(st, light); });
    backLogs.forEach((log) => drawLog(log, t, light));
    extraLogs.forEach((log) => {
      ctx.globalAlpha = log.a;
      drawLog(log, t, light);
      ctx.globalAlpha = 1;
    });
    drawCoals(t, light);
    ctx.restore();

    updateThrown(t, now);

    // 불꽃
    renderFire(t);
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(fcan, 0, 0, W, H);
    ctx.globalAlpha = 0.58;
    ctx.drawImage(bcan, 0, 0, W, H);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // 앞쪽 : 장작 · 돌
    ctx.save();
    ctx.translate(cx, by);
    ctx.scale(S, S);
    frontLogs.forEach((log) => drawLog(log, t, light));

    ctx.globalCompositeOperation = 'lighter';
    ctx.save();
    ctx.translate(0, 14);
    ctx.scale(1, 0.14);
    const wrap = ctx.createRadialGradient(0, 0, 0, 0, 0, 170);
    wrap.addColorStop(0, `rgba(255, 150, 60, ${0.24 * light})`);
    wrap.addColorStop(1, 'rgba(255, 80, 20, 0)');
    ctx.fillStyle = wrap;
    ctx.beginPath();
    ctx.arc(0, 0, 170, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';

    stones.forEach((st) => { if (st.front) drawStone(st, light); });
    ctx.restore();

    // 연기 · 불티 · 열기
    drawSmoke(t);
    drawEmbers(t);
    drawPulses(now);
    drawHeatShimmer(t);

    // 마시멜로
    drawMarshmallow(t, now);

    updateTimer(now);

    // 컨트롤 바의 불빛 세기
    if (++cssTick % 8 === 0) {
      const f = clamp01((fireIntensity - 0.95) / 0.8) * 0.7 + clamp01(flare) * 0.3;
      document.documentElement.style.setProperty('--fire', f.toFixed(3));
    }
  }

  /* ─────────────────────────────────────────────
     16. 시작
  ───────────────────────────────────────────── */
  resize(true);
  requestAnimationFrame(animate);
})();

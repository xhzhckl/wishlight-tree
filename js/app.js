/* --------------------------------------------------------------------------
   星愿圣诞树 · WISHLIGHT
   A small, dependency-free canvas Christmas tree.

   1. Thirty lights grow into a conical tree made of hundreds of sparks.
   2. Pinch open (or scroll up / press +) to scatter every light into a wish.
   3. Pinch closed (or scroll down / press −) to gather them into the tree again.
   -------------------------------------------------------------------------- */

(function () {
  'use strict';

  /* ------------------------------------------------------------------------
     DOM
     ------------------------------------------------------------------------ */

  var root = document.documentElement;
  var experience = document.getElementById('experience');
  var canvas = document.getElementById('scene');
  var ctx = canvas.getContext('2d');
  var masthead = document.getElementById('masthead');
  var dock = document.getElementById('dock');
  var toggleBtn = document.getElementById('toggleBtn');
  var shareBtn = document.getElementById('shareBtn');
  var shareLayer = document.getElementById('shareLayer');
  var shareClose = document.getElementById('shareClose');
  var shareDone = document.getElementById('shareDone');
  var shareCopy = document.getElementById('shareCopy');
  var sharePanel = shareLayer.querySelector('.share-panel');
  var toastEl = document.getElementById('toast');
  var liveEl = document.getElementById('live');
  var wishList = document.getElementById('wishList');
  var treeLabel = toggleBtn.querySelector('.toggle-btn__label--tree');
  var bloomLabel = toggleBtn.querySelector('.toggle-btn__label--bloom');
  var dockNote = dock.querySelector('.dock__note');
  var instructions = document.getElementById('instructions');

  /* ------------------------------------------------------------------------
     Copy
     ------------------------------------------------------------------------ */

  var WISHES = [
    '平安喜乐', '万事胜意', '心想事成', '顺遂无忧', '岁岁欢愉',
    '年年胜意', '喜乐长安', '诸事皆宜', '得偿所愿', '未来可期',
    '前程似锦', '所遇皆甜', '好运常在', '常安常乐', '温暖顺遂',
    '岁岁平安', '星河长明', '所行坦途', '万事顺遂', '一路生花',
    '温柔以待', '新岁无忧', '心有暖阳', '静待花开', '顺问冬安',
    '吉庆有余', '喜乐无忧', '圣诞快乐', '三餐四季', '皆得所愿'
  ];

  var WISH_COUNT = WISHES.length;

  /* ------------------------------------------------------------------------
     Math & deterministic randomness
     ------------------------------------------------------------------------ */

  var TAU = Math.PI * 2;
  var GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
  var SERIF_STACK = '"Wish Serif", "Songti SC", "STSong", "Noto Serif SC", "SimSun", serif';
  var SANS_STACK = '"Wish Sans", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

  var ZOOM_TREE = 1;
  var ZOOM_BLOOM = 1.8;
  var MAX_ZOOM = 2.12;
  var BLOOM_START = 1.08;
  var BLOOM_FULL = 1.74;
  var SNAP_BLOOM = 0.45;

  function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smooth(t) {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  }

  function smoother(t) {
    t = clamp(t, 0, 1);
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function easeOutCubic(t) {
    t = clamp(t, 0, 1);
    return 1 - Math.pow(1 - t, 3);
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rgba(rgb, alpha) {
    return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + alpha + ')';
  }

  function zoomToBloom(zoom) {
    return smooth((zoom - BLOOM_START) / (BLOOM_FULL - BLOOM_START));
  }

  var rng = mulberry32(20261225);

  /* ------------------------------------------------------------------------
     Palettes
     ------------------------------------------------------------------------ */

  // Light colours used by every spark in the tree, plus the bubble halos.
  var LIGHT_DEFS = [
    { rgb: [255, 206, 128], hot: [255, 247, 225] }, // 0 · champagne gold
    { rgb: [255, 244, 221], hot: [255, 253, 246] }, // 1 · warm ivory
    { rgb: [118, 232, 190], hot: [233, 255, 246] }, // 2 · jade / mistletoe
    { rgb: [255, 157, 164], hot: [255, 241, 236] }  // 3 · rose
  ];

  var BUBBLE_PALETTES = [
    {
      light: 0,
      body: [[128, 91, 42], [57, 37, 15], [22, 15, 8]],
      stroke: ['rgba(255, 237, 194, 0.94)', 'rgba(255, 222, 160, 0.46)', 'rgba(242, 183, 102, 0.32)'],
      text: '#fff8e9',
      sheen: 0.2
    },
    {
      light: 2,
      body: [[31, 104, 83], [10, 46, 37], [4, 22, 18]],
      stroke: ['rgba(190, 250, 226, 0.92)', 'rgba(146, 230, 198, 0.44)', 'rgba(83, 191, 158, 0.31)'],
      text: '#f3fffa',
      sheen: 0.17
    },
    {
      light: 3,
      body: [[115, 51, 61], [59, 25, 32], [26, 12, 17]],
      stroke: ['rgba(255, 206, 211, 0.92)', 'rgba(255, 172, 180, 0.44)', 'rgba(218, 112, 127, 0.31)'],
      text: '#fff3f4',
      sheen: 0.18
    }
  ];

  // A five-light rhythm that shifts each row, so colours do not line up in
  // monochrome columns: 18 gold, 6 jade and 6 rose lights in total.
  function wishPalette(i) {
    var m = (i * 2 + Math.floor(i / 5) * 3) % 5;
    return m === 2 ? 1 : m === 4 ? 2 : 0;
  }

  function pickSparkColor() {
    var r = rng();
    if (r < 0.54) return 0;
    if (r < 0.76) return 1;
    if (r < 0.94) return 2;
    return 3;
  }

  /* ------------------------------------------------------------------------
     Deterministic scene data
     ------------------------------------------------------------------------ */

  var wishData = WISHES.map(function (text, i) {
    var chars = Array.from(text);
    var split = Math.ceil(chars.length / 2);
    return {
      index: i,
      text: text,
      lines: [chars.slice(0, split).join(''), chars.slice(split).join('')],
      palette: wishPalette(i),
      t: 0.055 + 0.855 * (i / Math.max(1, WISH_COUNT - 1)),
      theta: i * GOLDEN_ANGLE + 0.35,
      phase: rng() * TAU,
      bphase: rng() * TAU,
      speed: 0.55 + rng() * 0.55,
      introDelay: (i / Math.max(1, WISH_COUNT - 1)) * 0.28 + rng() * 0.035,
      delay: (i / Math.max(1, WISH_COUNT - 1)) * 0.25 + rng() * 0.035,
      size: 28 + rng() * 10,
      arcX: (rng() * 2 - 1) * 30,
      arcY: (rng() * 2 - 1) * 38,
      bu: rng(),
      bv: rng(),
      bax: (rng() * 2 - 1) * 90,
      bay: (rng() * 2 - 1) * 90
    };
  });

  var sparkData = [];
  var GARLAND_STRANDS = 3;
  var GARLAND_PER_STRAND = 66;

  function addSpark(kind, base) {
    // kind: 0 = volume dust, 1 = spiral garland, 2 = little trunk.
    sparkData.push({
      kind: kind,
      t: base.t || 0,
      theta: base.theta || 0,
      rho: base.rho || 1,
      xN: base.xN || 0,
      yN: base.yN || 0,
      size: base.size,
      color: base.color,
      alpha: base.alpha,
      scatterAlpha: base.scatterAlpha,
      phase: base.phase,
      speed: base.speed,
      delay: base.delay,
      introDelay: base.introDelay,
      su: base.su,
      sv: base.sv,
      ax: base.ax,
      ay: base.ay,
      bu: base.bu,
      bv: base.bv,
      bax: base.bax,
      bay: base.bay
    });
  }

  (function buildDust() {
    var count = 230;
    for (var i = 0; i < count; i++) {
      var t = 0.025 + 0.925 * Math.pow(rng(), 0.7);
      var edge = i % 9 === 0;
      addSpark(0, {
        t: t,
        theta: rng() * TAU,
        rho: edge ? 1.035 : Math.sqrt(rng()) * 0.965,
        size: 7 + Math.pow(rng(), 1.6) * 10,
        color: pickSparkColor(),
        alpha: 0.34 + rng() * 0.5,
        scatterAlpha: 0.2 + rng() * 0.32,
        phase: rng() * TAU,
        speed: 0.5 + rng() * 1.05,
        delay: rng() * 0.2,
        introDelay: rng() * 0.27,
        su: rng(),
        sv: rng(),
        ax: (rng() * 2 - 1) * 46,
        ay: (rng() * 2 - 1) * 46,
        bu: rng(),
        bv: rng(),
        bax: (rng() * 2 - 1) * 64,
        bay: (rng() * 2 - 1) * 64
      });
    }
  })();

  (function buildGarlands() {
    for (var strand = 0; strand < GARLAND_STRANDS; strand++) {
      for (var k = 0; k < GARLAND_PER_STRAND; k++) {
        var q = k / (GARLAND_PER_STRAND - 1);
        var t = 0.012 + 0.955 * q;
        var theta = q * TAU * 4.7 + (strand * TAU) / GARLAND_STRANDS + 0.38 + Math.sin(q * 19 + strand * 2) * 0.055;
        var colorRoll = rng();
        var color = colorRoll < 0.57 ? 0 : colorRoll < 0.79 ? 1 : colorRoll < 0.96 ? 2 : 3;
        addSpark(1, {
          t: t,
          theta: theta,
          rho: 0.94 + Math.sin(q * 28 + strand) * 0.012,
          size: (10.5 + rng() * 8.5) * (0.72 + 0.34 * Math.sqrt(q)),
          color: color,
          alpha: 0.62 + rng() * 0.32,
          scatterAlpha: 0.2 + rng() * 0.3,
          phase: rng() * TAU,
          speed: 0.5 + rng() * 1.0,
          delay: rng() * 0.18,
          introDelay: q * 0.3 + rng() * 0.04,
          su: rng(),
          sv: rng(),
          ax: (rng() * 2 - 1) * 50,
          ay: (rng() * 2 - 1) * 50,
          bu: rng(),
          bv: rng(),
          bax: (rng() * 2 - 1) * 70,
          bay: (rng() * 2 - 1) * 70
        });
      }
    }
  })();

  (function buildTrunk() {
    for (var i = 0; i < 15; i++) {
      addSpark(2, {
        xN: (rng() * 2 - 1) * 0.092,
        yN: rng(),
        size: 8.5 + rng() * 7,
        color: rng() < 0.66 ? 0 : 1,
        alpha: 0.34 + rng() * 0.36,
        scatterAlpha: 0.16 + rng() * 0.24,
        phase: rng() * TAU,
        speed: 0.45 + rng() * 0.7,
        delay: rng() * 0.18,
        introDelay: 0.18 + rng() * 0.15,
        su: rng(),
        sv: rng(),
        ax: (rng() * 2 - 1) * 34,
        ay: (rng() * 2 - 1) * 34,
        bu: rng(),
        bv: rng(),
        bax: (rng() * 2 - 1) * 55,
        bay: (rng() * 2 - 1) * 55
      });
    }
  })();

  // Slow, barely-there ambient motes: stars and a little winter bokeh.
  var motes = [];
  (function buildMotes() {
    var i;
    for (i = 0; i < 22; i++) {
      motes.push({
        snow: false,
        u: rng(),
        v: rng(),
        size: 8 + rng() * 10,
        alpha: 0.16 + rng() * 0.3,
        speed: 0.08 + rng() * 0.22,
        twSpeed: 0.45 + rng() * 0.9,
        phase: rng() * TAU,
        swayX: 8 + rng() * 14,
        swayY: 7 + rng() * 12,
        color: rng() < 0.6 ? 0 : rng() < 0.55 ? 1 : 2
      });
    }
    for (i = 0; i < 8; i++) {
      motes.push({
        snow: true,
        u: rng(),
        v: rng(),
        size: 26 + rng() * 48,
        alpha: 0.025 + rng() * 0.05,
        speed: 0.14 + rng() * 0.2,
        twSpeed: 0.24 + rng() * 0.25,
        phase: rng() * TAU,
        swayX: 14 + rng() * 25,
        swayY: 0,
        fall: 0.009 + rng() * 0.014,
        color: rng() < 0.55 ? 0 : 1
      });
    }
  })();

  /* ------------------------------------------------------------------------
     Offscreen sprites
     ------------------------------------------------------------------------ */

  function makeCanvas(width, height) {
    var el = document.createElement('canvas');
    el.width = width;
    el.height = height;
    return el;
  }

  function makeLightSprite(def) {
    var S = 128;
    var el = makeCanvas(S, S);
    var c = el.getContext('2d');
    var g = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.05, rgba(def.hot, 0.99));
    g.addColorStop(0.11, rgba(def.rgb, 0.95));
    g.addColorStop(0.2, rgba(def.rgb, 0.56));
    g.addColorStop(0.41, rgba(def.rgb, 0.18));
    g.addColorStop(0.7, rgba(def.rgb, 0.042));
    g.addColorStop(1, rgba(def.rgb, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, S, S);
    return el;
  }

  function makeHaloSprite(rgb) {
    var S = 128;
    var el = makeCanvas(S, S);
    var c = el.getContext('2d');
    var g = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, rgba(rgb, 0.36));
    g.addColorStop(0.26, rgba(rgb, 0.2));
    g.addColorStop(0.56, rgba(rgb, 0.07));
    g.addColorStop(0.82, rgba(rgb, 0.018));
    g.addColorStop(1, rgba(rgb, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, S, S);
    return el;
  }

  function makeBubbleSprite(pal) {
    var S = 192;
    var el = makeCanvas(S, S);
    var c = el.getContext('2d');
    var mid = S / 2;
    var R = 88;

    c.save();
    c.beginPath();
    c.arc(mid, mid, R, 0, TAU);
    c.clip();

    var bg = c.createRadialGradient(mid - 27, mid - 33, 5, mid - 7, mid + 9, R + 9);
    bg.addColorStop(0, rgba(pal.body[0], 0.96));
    bg.addColorStop(0.5, rgba(pal.body[1], 0.97));
    bg.addColorStop(1, rgba(pal.body[2], 0.99));
    c.fillStyle = bg;
    c.fillRect(0, 0, S, S);

    var sheen = c.createRadialGradient(mid - 32, mid - 38, 0, mid - 32, mid - 38, 70);
    sheen.addColorStop(0, 'rgba(255,250,237,' + pal.sheen + ')');
    sheen.addColorStop(0.42, 'rgba(255,250,237,0.055)');
    sheen.addColorStop(1, 'rgba(255,250,237,0)');
    c.fillStyle = sheen;
    c.fillRect(0, 0, S, S);

    var depth = c.createLinearGradient(0, mid - 10, 0, S);
    depth.addColorStop(0, 'rgba(0,0,0,0)');
    depth.addColorStop(1, 'rgba(0,0,0,0.25)');
    c.fillStyle = depth;
    c.fillRect(0, mid - 10, S, mid + 10);
    c.restore();

    // Thin rim.
    var rim = c.createLinearGradient(mid - R * 0.76, mid - R * 0.8, mid + R * 0.72, mid + R * 0.8);
    rim.addColorStop(0, pal.stroke[0]);
    rim.addColorStop(0.48, pal.stroke[1]);
    rim.addColorStop(1, pal.stroke[2]);
    c.beginPath();
    c.arc(mid, mid, R - 1.2, 0, TAU);
    c.strokeStyle = rim;
    c.lineWidth = 2.2;
    c.stroke();

    // A second, inward hairline.
    c.beginPath();
    c.arc(mid, mid, R - 8.5, 0, TAU);
    c.strokeStyle = 'rgba(255,250,236,0.075)';
    c.lineWidth = 1;
    c.stroke();

    // Glass-like highlight on the upper-left rim.
    c.beginPath();
    c.arc(mid, mid, R - 6.2, Math.PI * 1.055, Math.PI * 1.53);
    c.strokeStyle = 'rgba(255,252,239,0.55)';
    c.lineWidth = 1.7;
    c.lineCap = 'round';
    c.stroke();

    return el;
  }

  var lightSprites = LIGHT_DEFS.map(makeLightSprite);
  var haloSpriteDefs = LIGHT_DEFS.map(function (def) { return def.rgb; });
  var haloSprites = haloSpriteDefs.map(makeHaloSprite);
  var bubbleSprites = BUBBLE_PALETTES.map(makeBubbleSprite);

  /* ------------------------------------------------------------------------
     State & layout
     ------------------------------------------------------------------------ */

  var prefersReducedMotion = false;
  if (window.matchMedia) {
    prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  var finePointer = false;
  if (window.matchMedia) {
    finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  }

  var state = {
    ready: false,
    mode: 'tree',
    zoom: ZOOM_TREE,
    zoomTarget: ZOOM_TREE,
    bloom: 0,
    time: 0,
    lastNow: 0,
    intro: 0,
    introPending: false,
    introRunning: false,
    introDone: false,
    introDelay: 0,
    wheelActiveUntil: 0,
    wheelTimer: 0,
    lastTouchAt: -10,
    suppressTapUntil: -10,
    lastTap: null,
    mouseDown: null,
    lastShareFocus: null
  };

  var layout = null;
  var pinchSession = null;
  var tapCandidate = null;
  var ripples = [];
  var wishFrames = wishData.map(function () {
    return { x: 0, y: 0, p: 0, tw: 1, inA: 1, r: 0, bodyA: 0, textA: 0 };
  });
  var toastTimer = 0;
  var resizeFrame = 0;

  function computeLayout() {
    var rect = experience.getBoundingClientRect();
    var w = rect.width;
    var h = rect.height;
    if (w < 1 || h < 1) return null;

    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var landscape = w > h * 1.08;
    var shortLandscape = landscape && h < 560;
    var stageMax = landscape ? 760 : 540;
    var stageMaxCss = stageMax + 'px';
    if (root.style.getPropertyValue('--stage-max') !== stageMaxCss) {
      root.style.setProperty('--stage-max', stageMaxCss);
    }

    // offsetTop / offsetHeight deliberately ignore the entrance CSS transforms;
    // measuring those would otherwise leave the layout a few pixels off.
    var mastBottom = masthead.offsetTop + masthead.offsetHeight;
    var dockTop = dock.offsetTop;
    var compact = h < 620;
    var topBound = mastBottom + (compact ? 6 : 10);
    var bottomBound = Math.min(h - 6, dockTop - (compact ? 10 : 15));
    var areaH = Math.max(100, bottomBound - topBound);
    var reserveStar = clamp(stageMax * 0.06, 24, 34);
    var treeH = Math.max(120, Math.min(stageMax * 1.42, areaH * 0.96 - reserveStar));
    var groupH = treeH + reserveStar;
    var groupTop = topBound + (areaH - groupH) * 0.44;
    var treeTop = groupTop + reserveStar;
    var treeBase = treeTop + treeH;
    var baseR = Math.max(40, Math.min(stageMax * 0.255, treeH * 0.405));

    // Never let the wish field be wider than the actual device. On portrait
    // phones stageMax (540) is intentionally wider than the viewport. A phone
    // turned sideways is short, so use ten smaller-height rows of three rows
    // and a wider field so the lettering stays comfortably legible.
    var fieldMaxW = shortLandscape
      ? Math.min(stageMax, w)
      : Math.min(stageMax, w, landscape ? 600 : 540);
    var fieldLeft = (w - fieldMaxW) / 2 + 15;
    var fieldRight = w - fieldLeft;
    var fieldTop = mastBottom + (compact ? 10 : 17);
    var fieldBottom = Math.min(h - 8, dockTop - (compact ? 10 : 17));
    var cols = shortLandscape ? 10 : landscape ? 6 : 5;
    var rows = Math.ceil(WISH_COUNT / cols);
    var fieldW = Math.max(90, fieldRight - fieldLeft);
    var fieldH = Math.max(90, fieldBottom - fieldTop);
    var cellW = fieldW / cols;
    var cellH = fieldH / rows;
    var bubbleR = Math.max(14, Math.min(cellW * 0.425, cellH * 0.415, landscape ? 36 : 39.5));
    var fontPx = clamp(bubbleR * 0.455, 9.4, 18.2);
    var bubblePos = [];

    for (var i = 0; i < WISH_COUNT; i++) {
      var row = Math.floor(i / cols);
      var col = i % cols;
      var inRow = Math.min(cols, WISH_COUNT - row * cols);
      var rowHalf = (inRow - 1) / 2;
      var rowShift = (row % 2 === 0 ? -1 : 1) * cellW * 0.038;
      bubblePos.push({
        x: w / 2 + (col - rowHalf) * cellW + rowShift + Math.sin(row * 1.63 + col * 1.31) * cellW * 0.02,
        y: fieldTop + (row + 0.5) * cellH + Math.cos(col * 1.42 + row * 1.07) * cellH * 0.018
      });
    }

    return {
      w: w,
      h: h,
      dpr: dpr,
      cx: w / 2,
      cy: h / 2,
      landscape: landscape,
      shortLandscape: shortLandscape,
      stageMax: stageMax,
      mastBottom: mastBottom,
      dockTop: dockTop,
      topBound: topBound,
      bottomBound: bottomBound,
      treeTop: treeTop,
      treeBase: treeBase,
      treeH: treeH,
      baseR: baseR,
      cols: cols,
      rows: rows,
      bubbleR: bubbleR,
      fontPx: fontPx,
      fieldTop: fieldTop,
      fieldBottom: fieldBottom,
      bubblePos: bubblePos,
      starR: clamp(baseR * 0.195, 13, 22)
    };
  }

  function refreshLayout() {
    if (!ctx) return;
    var next = computeLayout();
    if (!next) return;
    layout = next;
    var bw = Math.max(1, Math.round(layout.w * layout.dpr));
    var bh = Math.max(1, Math.round(layout.h * layout.dpr));
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    ctx.setTransform(layout.dpr, 0, 0, layout.dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
  }

  function scheduleResize() {
    if (resizeFrame) return;
    resizeFrame = window.requestAnimationFrame(function () {
      resizeFrame = 0;
      refreshLayout();
    });
  }

  /* ------------------------------------------------------------------------
     Drawing helpers
     ------------------------------------------------------------------------ */

  function drawSprite(sprite, x, y, width, height, alpha) {
    if (alpha <= 0.002) return;
    ctx.globalAlpha = alpha > 1 ? 1 : alpha;
    ctx.drawImage(sprite, x - width / 2, y - height / 2, width, height);
  }

  function drawMotes(L, time, bloom) {
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < motes.length; i++) {
      var m = motes[i];
      var x = m.u * L.w + Math.sin(time * m.speed + m.phase) * m.swayX;
      if (m.snow) {
        var sy = (((m.v + time * m.fall) % 1) + 1) % 1;
        var ySnow = sy * (L.h + 90) - 45;
        var snowA = m.alpha * (0.78 + 0.22 * Math.sin(time * m.speed * 1.6 + m.phase));
        drawSprite(haloSprites[m.color], x, ySnow, m.size, m.size, snowA);
      } else {
        var y = m.v * L.h + Math.cos(time * m.speed * 0.8 + m.phase * 1.4) * m.swayY;
        var tw = 0.55 + 0.45 * Math.sin(time * m.twSpeed + m.phase);
        var starA = m.alpha * tw * (0.92 + 0.18 * bloom);
        drawSprite(lightSprites[m.color], x, y, m.size, m.size, starA);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawAuras(L, time, bloom, introReveal) {
    var strength = introReveal * (1 - 0.62 * smooth(bloom));
    if (strength <= 0.003) return;
    ctx.globalCompositeOperation = 'lighter';
    var auraSize = L.baseR * 5.6 * (0.97 + 0.03 * Math.sin(time * 0.4));
    drawSprite(
      haloSprites[0],
      L.cx,
      L.treeTop + L.treeH * 0.54,
      auraSize,
      auraSize,
      0.19 * strength
    );
    var groundW = L.baseR * 4.6;
    var groundH = L.baseR * 1.15;
    drawSprite(
      haloSprites[0],
      L.cx,
      L.treeBase - groundH * 0.12,
      groundW,
      groundH,
      0.26 * strength
    );
    ctx.globalAlpha = 1;
  }

  function drawSparks(L, time, bloom, intro) {
    var scale = clamp(L.baseR / 100, 0.76, 1.2);
    var idle = prefersReducedMotion ? 0.3 : 1;
    ctx.globalCompositeOperation = 'lighter';

    for (var i = 0; i < sparkData.length; i++) {
      var p = sparkData[i];
      var rx;
      var ry;
      var depth = 1;

      if (p.kind === 2) {
        rx = L.cx + p.xN * L.baseR + Math.sin(time * 0.35 + p.phase) * 0.6 * idle;
        ry = L.treeBase + 5 + p.yN * L.baseR * 0.28 + Math.cos(time * 0.4 + p.phase) * 0.4 * idle;
      } else {
        var rad = L.baseR * (0.028 + 0.955 * p.t) * p.rho;
        var theta = p.theta + Math.sin(time * 0.25 + p.phase) * 0.025 * idle;
        var sn = Math.sin(theta);
        var cs = Math.cos(theta);
        depth = 0.55 + 0.45 * (sn * 0.5 + 0.5);
        rx = L.cx + cs * rad + Math.sin(time * 0.42 + p.phase) * p.t * 1.5 * idle;
        ry = L.treeTop + p.t * L.treeH + sn * rad * 0.15 + Math.cos(time * 0.52 + p.phase) * 0.8 * idle;
      }

      // Intro: each spark drifts in from a far corner of the night.
      var iq = clamp((intro - p.introDelay) / (1 - p.introDelay), 0, 1);
      var ie = easeOutCubic(iq);
      var x = rx;
      var y = ry;
      if (ie < 1) {
        var bx = L.cx + (p.bu - 0.5) * L.w * 1.02;
        var by = L.cy + (p.bv - 0.5) * L.h * 0.9;
        var birthArc = Math.sin(Math.PI * ie);
        x = lerp(bx, rx, ie) + p.bax * birthArc;
        y = lerp(by, ry, ie) + p.bay * birthArc;
      }

      // Bloom: particles are thrown to a loose, full-screen star field.
      var q = clamp((bloom - p.delay) / (1 - p.delay), 0, 1);
      var be = smooth(q);
      if (q > 0) {
        var tx = L.cx + (p.su - 0.5) * L.w * (L.landscape ? 1.12 : 1.22);
        var ty = L.cy + (p.sv - 0.5) * L.h * 1.16;
        var bloomArc = Math.sin(Math.PI * be);
        x = lerp(x, tx, be) + p.ax * bloomArc;
        y = lerp(y, ty, be) + p.ay * bloomArc;
      }

      var tw = 0.72 + 0.28 * Math.sin(time * p.speed + p.phase);
      var restAlpha = p.alpha * depth;
      var alpha = lerp(restAlpha, p.scatterAlpha, be) * tw;
      alpha *= iq <= 0 ? 0 : smooth(iq);
      var size = p.size * scale * (1 - 0.18 * be) * (0.94 + 0.06 * tw);
      if (ie < 1) size *= lerp(0.6, 1, ie);
      if (alpha <= 0.003) continue;
      drawSprite(lightSprites[p.color], x, y, size, size, alpha);
    }
    ctx.globalAlpha = 1;
  }

  function drawGhostAndComputeWishes(L, time, bloom, intro, zoom) {
    var idle = prefersReducedMotion ? 0.3 : 1;
    var scale = clamp(L.baseR / 100, 0.76, 1.2);
    var zoomScale = 1 + Math.max(0, zoom - ZOOM_BLOOM) * 0.32;

    for (var i = 0; i < wishData.length; i++) {
      var w = wishData[i];
      var f = wishFrames[i];
      var th = w.theta + Math.sin(time * 0.24 + w.phase) * 0.05 * idle;
      var wr = L.baseR * (0.06 + 0.94 * w.t) * 0.965;
      var sn = Math.sin(th);
      var cs = Math.cos(th);
      var restX = L.cx + cs * wr + Math.sin(time * 0.4 + w.phase) * 0.95 * w.t * idle;
      var restY = L.treeTop + w.t * L.treeH + sn * wr * 0.15 + Math.cos(time * 0.5 + w.phase) * 0.8 * idle;

      var iq = clamp((intro - w.introDelay) / (1 - w.introDelay), 0, 1);
      var ie = easeOutCubic(iq);
      var sx = restX;
      var sy = restY;
      if (ie < 1) {
        var bx = L.cx + (w.bu - 0.5) * L.w * 1.02;
        var by = L.cy + (w.bv - 0.5) * L.h * 0.9;
        var birthArc = Math.sin(Math.PI * ie);
        sx = lerp(bx, restX, ie) + w.bax * birthArc;
        sy = lerp(by, restY, ie) + w.bay * birthArc;
      }

      var q = clamp((bloom - w.delay) / (1 - w.delay), 0, 1);
      var p = smoother(q);
      var destX = L.bubblePos[i].x + Math.sin(time * 0.56 + w.bphase) * 1.6 * p * idle;
      var destY = L.bubblePos[i].y + Math.cos(time * 0.49 + w.bphase * 1.3) * 2.0 * p * idle;
      var x = sx;
      var y = sy;
      if (p > 0) {
        var arc = Math.sin(Math.PI * p);
        x = lerp(sx, destX, p) + w.arcX * arc;
        y = lerp(sy, destY, p) + w.arcY * arc;
      }

      var tw = 0.72 + 0.28 * Math.sin(time * w.speed + w.phase);
      var grow = easeOutCubic(clamp((p - 0.1) / 0.8, 0, 1));
      f.x = x;
      f.y = y;
      f.p = p;
      f.tw = tw;
      f.inA = smooth(clamp(iq * 1.2, 0, 1));
      f.r = L.bubbleR * zoomScale * (0.22 + 0.78 * grow);
      // Let the glass body arrive gently; while it is still forming, the
      // original point of light and its halo remain the main visual.
      f.bodyA = smooth(clamp((p - 0.18) / 0.42, 0, 1));
      f.textA = smooth(clamp((p - 0.46) / 0.36, 0, 1));

      // The original light stays visible until its bubble has started to form.
      var lightA = (1 - smooth(clamp((p - 0.08) / 0.36, 0, 1))) * f.inA * (0.86 + 0.14 * tw);
      if (lightA > 0.004) {
        var lightSize = w.size * scale * (0.72 + 0.28 * f.inA) * (1 - 0.15 * p);
        drawSprite(lightSprites[BUBBLE_PALETTES[w.palette].light], x, y, lightSize, lightSize, lightA);
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawWishThread(bloom) {
    var alpha = smooth(clamp((bloom - 0.7) / 0.26, 0, 1));
    if (alpha <= 0.003) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = 'rgba(242, 218, 170, 0.15)';
    ctx.lineWidth = 1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    var previous = null;
    var rows = layout.rows;
    var cols = layout.cols;
    for (var row = 0; row < rows; row++) {
      var start = row % 2 === 0 ? 0 : cols - 1;
      var end = row % 2 === 0 ? cols - 1 : 0;
      var step = row % 2 === 0 ? 1 : -1;
      for (var col = start; col !== end + step; col += step) {
        var index = row * cols + col;
        if (index >= WISH_COUNT) continue;
        var frame = wishFrames[index];
        if (previous) {
          ctx.moveTo(previous.x, previous.y);
          ctx.lineTo(frame.x, frame.y);
        }
        previous = frame;
      }
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawWishHalos(L, bloom) {
    var visible = smooth(clamp(bloom / 0.55, 0, 1));
    if (visible <= 0.003) return;
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < wishData.length; i++) {
      var w = wishData[i];
      var f = wishFrames[i];
      if (f.p <= 0.001) continue;
      var size = f.r * 5.7 * (0.88 + 0.07 * Math.sin(state.time * 0.85 + w.bphase));
      var haloA = f.inA * visible * (0.5 + 0.1 * f.tw) * smooth(clamp(f.p / 0.55, 0, 1));
      drawSprite(haloSprites[BUBBLE_PALETTES[w.palette].light], f.x, f.y, size, size, haloA);
    }
    ctx.globalAlpha = 1;
  }

  function drawWishLine(text, cx, cy, fontSize, spacing, alpha) {
    var chars = Array.from(text);
    var widths = [];
    var total = 0;
    var i;
    for (i = 0; i < chars.length; i++) {
      var w = ctx.measureText(chars[i]).width;
      widths.push(w);
      total += w;
    }
    total += spacing * Math.max(0, chars.length - 1);
    var cursor = cx - total / 2;
    for (i = 0; i < chars.length; i++) {
      ctx.fillText(chars[i], cursor + widths[i] / 2, cy);
      cursor += widths[i] + spacing;
    }
  }

  function drawWishBodiesAndText(L, bloom) {
    var any = false;
    for (var i = 0; i < WISH_COUNT; i++) {
      if (wishFrames[i].p > 0.08) {
        any = true;
        break;
      }
    }
    if (!any) return;

    ctx.globalCompositeOperation = 'source-over';

    // Glass bodies first, so no later glow sits on top of the lettering.
    for (i = 0; i < WISH_COUNT; i++) {
      var w = wishData[i];
      var f = wishFrames[i];
      var bodyAlpha = f.inA * f.bodyA;
      if (bodyAlpha <= 0.003) continue;
      var side = (f.r / 88) * 192;
      ctx.globalAlpha = bodyAlpha;
      ctx.drawImage(bubbleSprites[w.palette], f.x - side / 2, f.y - side / 2, side, side);
    }
    ctx.globalAlpha = 1;

    // Lettering: two calm lines, set inside each orb like a tiny lantern.
    for (i = 0; i < WISH_COUNT; i++) {
      w = wishData[i];
      f = wishFrames[i];
      var textAlpha = f.inA * f.textA;
      if (textAlpha <= 0.004) continue;
      var fontSize = L.fontPx * (f.r / Math.max(1, L.bubbleR));
      var lineGap = fontSize * 1.14;
      ctx.save();
      ctx.globalAlpha = textAlpha;
      ctx.fillStyle = BUBBLE_PALETTES[w.palette].text;
      ctx.font = '600 ' + fontSize.toFixed(2) + 'px ' + SERIF_STACK;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawWishLine(w.lines[0], f.x, f.y - lineGap * 0.5 + fontSize * 0.02, fontSize, fontSize * 0.075, textAlpha);
      drawWishLine(w.lines[1], f.x, f.y + lineGap * 0.5 + fontSize * 0.02, fontSize, fontSize * 0.075, textAlpha);
      ctx.restore();
    }
  }

  function drawRipples(time) {
    if (!ripples.length) return;
    ctx.globalCompositeOperation = 'lighter';
    for (var i = ripples.length - 1; i >= 0; i--) {
      var rip = ripples[i];
      var age = time - rip.born;
      if (age > 1.05) {
        ripples.splice(i, 1);
        continue;
      }
      var q = clamp(age / 1.05, 0, 1);
      var radius = lerp(rip.startR, rip.startR + 42, easeOutCubic(q));
      ctx.globalAlpha = Math.pow(1 - q, 2) * 0.62;
      ctx.strokeStyle = rgba(LIGHT_DEFS[rip.color].rgb, 1);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(rip.x, rip.y, radius, 0, TAU);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function traceSparkleStar(x, y, outer, inner, rotation) {
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = rotation + (i * Math.PI) / 4;
      var r = i % 2 === 0 ? outer : inner;
      var px = x + Math.cos(a) * r;
      var py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawTopStar(L, time, bloom, intro) {
    var appear = smooth(clamp((intro - 0.55) / 0.34, 0, 1));
    var gone = smooth(clamp(bloom / 0.42, 0, 1));
    var alpha = appear * (1 - gone);
    if (alpha <= 0.004) return;
    var idle = prefersReducedMotion ? 0.3 : 1;
    var R = L.starR;
    var x = L.cx;
    var y = L.treeTop - R * 0.95 - gone * 27;
    var pulse = 1 + 0.035 * Math.sin(time * 1.55) * idle;
    var scale = (0.64 + 0.36 * easeOutCubic(appear)) * pulse;

    ctx.globalCompositeOperation = 'lighter';
    drawSprite(haloSprites[0], x, y, R * 11, R * 11, 0.34 * alpha * (0.88 + 0.12 * Math.sin(time * 1.25)));
    drawSprite(lightSprites[0], x, y, R * 8.2, R * 8.2, 0.48 * alpha);

    var grad = ctx.createRadialGradient(x, y, 0, x, y, R * 1.05);
    grad.addColorStop(0, 'rgba(255,255,250,1)');
    grad.addColorStop(0.3, 'rgba(255,245,214,0.98)');
    grad.addColorStop(0.74, 'rgba(255,217,144,0.92)');
    grad.addColorStop(1, 'rgba(235,177,93,0.82)');

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = grad;
    var rot = -Math.PI / 2 + Math.sin(time * 0.36) * 0.055 * idle;
    traceSparkleStar(x, y, R * scale, R * 0.155 * scale, rot);
    ctx.fill();

    ctx.globalAlpha = alpha * 0.62;
    traceSparkleStar(x, y, R * 0.62 * scale, R * 0.11 * scale, rot + Math.PI / 4);
    ctx.fill();
    ctx.restore();

    // Two satellite glints that make the crown feel alive.
    var g1 = 0.48 + 0.52 * (0.5 + 0.5 * Math.sin(time * 1.2 + 0.7));
    drawSprite(
      lightSprites[0],
      x - R * 1.95 + Math.sin(time * 0.5) * 4 * idle,
      y + R * 0.55,
      R * 0.95,
      R * 0.95,
      alpha * 0.5 * g1
    );
    var g2 = 0.5 + 0.5 * Math.sin(time * 1.5 + 2.1);
    drawSprite(
      lightSprites[1],
      x + R * 1.68,
      y - R * 0.15 + Math.cos(time * 0.43) * 3 * idle,
      R * 0.7,
      R * 0.7,
      alpha * 0.42 * (0.3 + 0.7 * g2)
    );
    ctx.globalAlpha = 1;
  }

  function draw(now) {
    if (!layout) return;
    var L = layout;
    var time = state.time;
    var bloom = state.bloom;
    var intro = state.intro;
    var introReveal = smooth(clamp(intro * 1.45, 0, 1));

    ctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
    ctx.clearRect(0, 0, L.w, L.h);

    drawMotes(L, time, bloom);
    drawAuras(L, time, bloom, introReveal);
    drawSparks(L, time, bloom, intro);

    ctx.globalCompositeOperation = 'lighter';
    drawGhostAndComputeWishes(L, time, bloom, intro, state.zoom);
    drawWishThread(bloom);
    drawWishHalos(L, bloom);
    drawWishBodiesAndText(L, bloom);
    drawRipples(time);
    drawTopStar(L, time, bloom, intro);

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  /* ------------------------------------------------------------------------
     Main loop
     ------------------------------------------------------------------------ */

  function frame(now) {
    window.requestAnimationFrame(frame);
    if (!state.lastNow) state.lastNow = now;
    var dt = (now - state.lastNow) / 1000;
    state.lastNow = now;
    dt = clamp(dt, 0, 0.05);
    state.time += dt;

    if (state.introPending) {
      state.introDelay -= dt;
      if (state.introDelay <= 0) {
        state.introPending = false;
        state.introRunning = true;
      }
    }
    if (state.introRunning) {
      state.intro += dt / (prefersReducedMotion ? 0.32 : 1.85);
      if (state.intro >= 1) {
        state.intro = 1;
        state.introRunning = false;
        state.introDone = true;
      }
    }

    if (!pinchSession && now >= state.wheelActiveUntil) {
      var follow = 1 - Math.exp(-dt * (prefersReducedMotion ? 16 : 5.8));
      state.zoom += (state.zoomTarget - state.zoom) * follow;
      if (Math.abs(state.zoomTarget - state.zoom) < 0.0005) state.zoom = state.zoomTarget;
    }
    state.bloom = zoomToBloom(state.zoom);
    draw(now);
  }

  function finishIntro() {
    state.intro = 1;
    state.introPending = false;
    state.introRunning = false;
    state.introDone = true;
  }

  function markInteracted() {
    if (experience.classList.contains('has-interacted')) return;
    experience.classList.add('has-interacted');
  }

  /* ------------------------------------------------------------------------
     Mode changes & interface copy
     ------------------------------------------------------------------------ */

  function labelFor(bloomed) {
    if (finePointer) {
      return bloomed ? '滚轮向下，或点击按钮，让光点重聚' : '滚轮向上，或点击按钮，散开祝福';
    }
    return bloomed ? '双指捏合，或点击按钮，让光点重聚' : '双指张开，或点击按钮，散开祝福';
  }

  function setMode(next, options) {
    var bloomed = next === true || next === 'bloom';
    var nextMode = bloomed ? 'bloom' : 'tree';
    var changed = state.mode !== nextMode;
    options = options || {};

    state.mode = nextMode;
    state.zoomTarget = bloomed ? ZOOM_BLOOM : ZOOM_TREE;
    document.body.dataset.mode = nextMode;

    var actionText = bloomed
      ? '当前已散开三十句祝福。点击按钮，或' + (finePointer ? '向下滚动滚轮' : '双指捏合') + '，让光点重聚。'
      : '当前是聚合的圣诞树。点击按钮，或' + (finePointer ? '向上滚动滚轮' : '双指张开') + '，散开三十句祝福。';
    toggleBtn.setAttribute('aria-label', actionText);
    toggleBtn.setAttribute('title', labelFor(bloomed));

    if (changed && options.announce !== false) {
      liveEl.textContent = bloomed
        ? '祝福已散开，共三十束光。'
        : '光点已重聚成星愿圣诞树。';
    }
  }

  function settleModeFromZoom() {
    setMode(state.bloom >= SNAP_BLOOM);
  }

  function cancelPendingWheel() {
    window.clearTimeout(state.wheelTimer);
    state.wheelTimer = 0;
    state.wheelActiveUntil = 0;
  }

  function toggleMode() {
    if (!state.ready || !shareLayer.hidden) return;
    finishIntro();
    markInteracted();
    cancelPendingWheel();
    setMode(state.mode !== 'bloom');
  }

  function applyPointerCopy() {
    if (finePointer) {
      treeLabel.textContent = '滚轮向上，散开祝福';
      bloomLabel.textContent = '滚轮向下，让光点重聚';
      dockNote.textContent = '也可以轻点按钮，或按 + / −';
      instructions.textContent = '星愿圣诞树。向上滚动鼠标滚轮，或按加号，光点会散开成三十句祝福；向下滚动滚轮，或按减号，光点重新聚成一棵圣诞树。也可以点击屏幕下方的按钮。';
    } else {
      treeLabel.textContent = '双指张开，散开祝福';
      bloomLabel.textContent = '双指捏合，让光点重聚';
      dockNote.textContent = '也可以轻点按钮';
    }
  }

  /* ------------------------------------------------------------------------
     Taps, ripples, double-tap
     ------------------------------------------------------------------------ */

  function addRipple(x, y, colorIndex, startR) {
    ripples.push({
      x: x,
      y: y,
      color: colorIndex,
      startR: startR,
      born: state.time
    });
    if (ripples.length > 12) ripples.shift();
  }

  function bubbleAt(x, y) {
    if (state.mode !== 'bloom' || state.bloom < 0.82) return -1;
    var best = -1;
    var bestD = Infinity;
    for (var i = 0; i < WISH_COUNT; i++) {
      var f = wishFrames[i];
      if (f.p < 0.82) continue;
      var dx = x - f.x;
      var dy = y - f.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < f.r * 1.05 && d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  function registerTap(x, y) {
    if (!state.ready || !shareLayer.hidden) return;
    finishIntro();
    markInteracted();
    cancelPendingWheel();

    // A second tap nearby, quickly, is a double-tap.
    if (state.lastTap) {
      var dtTap = state.time - state.lastTap.time;
      var dxTap = x - state.lastTap.x;
      var dyTap = y - state.lastTap.y;
      if (dtTap < 0.4 && dtTap >= 0 && dxTap * dxTap + dyTap * dyTap < 36 * 36) {
        state.lastTap = null;
        toggleMode();
        return;
      }
    }
    state.lastTap = { x: x, y: y, time: state.time };

    var hit = bubbleAt(x, y);
    if (hit >= 0) {
      var w = wishData[hit];
      var f = wishFrames[hit];
      addRipple(f.x, f.y, BUBBLE_PALETTES[w.palette].light, f.r * 0.94);
    } else {
      addRipple(x, y, 0, 4);
    }
  }

  /* ------------------------------------------------------------------------
     Touch pinch & tap
     ------------------------------------------------------------------------ */

  function isControl(target) {
    return !!(target && target.closest && target.closest('button, a, input, textarea, select, [role="button"]'));
  }

  function touchDistance(a, b) {
    var dx = a.clientX - b.clientX;
    var dy = a.clientY - b.clientY;
    return Math.max(1, Math.sqrt(dx * dx + dy * dy));
  }

  function touchesOnControl(touchList) {
    for (var i = 0; i < touchList.length; i++) {
      if (isControl(touchList[i].target)) return true;
    }
    return false;
  }

  function cancelPinch() {
    if (!pinchSession) return;
    pinchSession = null;
    state.zoomTarget = state.mode === 'bloom' ? ZOOM_BLOOM : ZOOM_TREE;
  }

  function onTouchStart(e) {
    state.lastTouchAt = state.time;
    if (!state.ready || !shareLayer.hidden) return;

    if (e.touches.length >= 2) {
      if (touchesOnControl(e.touches)) {
        cancelPinch();
        tapCandidate = null;
        return;
      }
      if (e.cancelable) e.preventDefault();
      finishIntro();
      markInteracted();
      cancelPendingWheel();
      tapCandidate = null;
      state.lastTap = null;
      if (!pinchSession) {
        pinchSession = {
          d0: touchDistance(e.touches[0], e.touches[1]),
          z0: state.zoom,
          moved: false
        };
        state.zoomTarget = state.zoom;
      }
      return;
    }

    if (e.touches.length === 1 && !pinchSession && !isControl(e.target)) {
      var t = e.touches[0];
      tapCandidate = {
        id: t.identifier,
        x: t.clientX,
        y: t.clientY,
        started: state.time,
        moved: false
      };
    }
  }

  function onTouchMove(e) {
    state.lastTouchAt = state.time;
    if (!state.ready || !shareLayer.hidden) return;

    if (pinchSession && e.touches.length >= 2) {
      if (e.cancelable) e.preventDefault();
      var d = touchDistance(e.touches[0], e.touches[1]);
      if (Math.abs(d - pinchSession.d0) > 3) pinchSession.moved = true;
      state.zoom = clamp(pinchSession.z0 * (d / pinchSession.d0), ZOOM_TREE, MAX_ZOOM);
      state.zoomTarget = state.zoom;
      state.bloom = zoomToBloom(state.zoom);
      return;
    }

    if (e.touches.length === 1 && !pinchSession) {
      if (isControl(e.target)) return;
      if (e.cancelable) e.preventDefault();
      if (tapCandidate && tapCandidate.id === e.touches[0].identifier) {
        var dx = e.touches[0].clientX - tapCandidate.x;
        var dy = e.touches[0].clientY - tapCandidate.y;
        if (dx * dx + dy * dy > 100) tapCandidate.moved = true;
      }
    }
  }

  function endPinch() {
    if (!pinchSession) return;
    pinchSession = null;
    state.suppressTapUntil = state.time + 0.35;
    settleModeFromZoom();
  }

  function onTouchEnd(e) {
    state.lastTouchAt = state.time;
    if (!shareLayer.hidden) return;

    if (pinchSession) {
      if (e.touches.length < 2) {
        if (e.cancelable) e.preventDefault();
        endPinch();
      }
      return;
    }

    if (e.touches.length === 0 && tapCandidate) {
      var t = e.changedTouches[0];
      var c = tapCandidate;
      tapCandidate = null;
      if (!t || !c || t.identifier !== c.id) return;
      var dx = t.clientX - c.x;
      var dy = t.clientY - c.y;
      var elapsed = state.time - c.started;
      if (!c.moved && dx * dx + dy * dy < 100 && elapsed < 0.55 && state.time >= state.suppressTapUntil) {
        registerTap(t.clientX, t.clientY);
      }
    }
  }

  function onTouchCancel(e) {
    tapCandidate = null;
    if (pinchSession) {
      pinchSession = null;
      state.zoomTarget = state.mode === 'bloom' ? ZOOM_BLOOM : ZOOM_TREE;
    }
    state.suppressTapUntil = state.time + 0.3;
  }

  /* ------------------------------------------------------------------------
     Mouse, wheel & keyboard
     ------------------------------------------------------------------------ */

  function onWheel(e) {
    if (!shareLayer.hidden) return;
    if (!state.ready) return;
    e.preventDefault();
    finishIntro();
    markInteracted();

    var now = performance.now();
    var unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? layout.h : 1;
    var factor = e.ctrlKey ? 0.011 : 0.0022;
    var step = -e.deltaY * unit * factor;
    step = clamp(step, -0.24, 0.24);
    state.zoom = clamp(state.zoom + step, ZOOM_TREE, MAX_ZOOM);
    state.zoomTarget = state.zoom;
    state.bloom = zoomToBloom(state.zoom);
    state.wheelActiveUntil = now + 180;
    window.clearTimeout(state.wheelTimer);
    state.wheelTimer = window.setTimeout(function () {
      state.wheelTimer = 0;
      if (!pinchSession) settleModeFromZoom();
    }, 175);
  }

  function onKeyDown(e) {
    if (!shareLayer.hidden) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeShare();
      }
      return;
    }
    if (!state.ready) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;

    var plus = e.key === '+' || e.key === '=' || e.key === 'ArrowUp' || e.key === 'PageUp';
    var minus = e.key === '-' || e.key === '_' || e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === 'Home';
    if (plus || minus) {
      e.preventDefault();
      finishIntro();
      markInteracted();
      cancelPendingWheel();
      setMode(plus);
      return;
    }
    if ((e.key === ' ' || e.key === 'Enter') && !isControl(e.target)) {
      e.preventDefault();
      toggleMode();
    }
  }

  /* ------------------------------------------------------------------------
     Share dialog & clipboard
     ------------------------------------------------------------------------ */

  function showToast(message, duration) {
    toastEl.textContent = message;
    toastEl.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toastEl.classList.remove('is-visible');
    }, duration || 2400);
  }

  function openShare() {
    if (!shareLayer.hidden) return;
    if (pinchSession) cancelPinch();
    tapCandidate = null;
    state.lastTap = null;
    var isWeChat = /MicroMessenger/i.test(navigator.userAgent || '');
    shareLayer.dataset.context = isWeChat ? 'wechat' : 'browser';
    sharePanel.setAttribute('aria-describedby', isWeChat ? 'shareDescWechat' : 'shareDesc');
    state.lastShareFocus = document.activeElement;
    shareLayer.hidden = false;
    shareBtn.setAttribute('aria-expanded', 'true');
    experience.classList.add('is-share-open');
    window.requestAnimationFrame(function () {
      var target = isWeChat ? shareClose : shareCopy;
      if (target) {
        try { target.focus({ preventScroll: true }); } catch (err) { target.focus(); }
      }
    });
  }

  function closeShare() {
    if (shareLayer.hidden) return;
    shareLayer.hidden = true;
    shareBtn.setAttribute('aria-expanded', 'false');
    experience.classList.remove('is-share-open');
    var previous = state.lastShareFocus;
    state.lastShareFocus = null;
    if (previous && typeof previous.focus === 'function') {
      try { previous.focus({ preventScroll: true }); } catch (err2) { /* noop */ }
    }
  }

  function fallbackCopy(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
    document.body.appendChild(area);
    try { area.focus(); area.select(); area.setSelectionRange(0, text.length); } catch (err) { /* noop */ }
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (err2) { ok = false; }
    document.body.removeChild(area);
    return ok;
  }

  function copyShareLink() {
    var text = window.location.href.split('#')[0];
    var copied = false;
    var label = shareCopy.querySelector('span');

    function finish(ok) {
      if (ok) {
        if (label) {
          label.textContent = '已复制，去微信粘贴';
          window.setTimeout(function () {
            if (label) label.textContent = '复制页面链接';
          }, 2400);
        }
        showToast('链接已复制，去微信发给朋友吧');
      } else {
        showToast('没有复制成功，请长按地址栏手动复制');
      }
    }

    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () {
        finish(true);
      }).catch(function () {
        finish(fallbackCopy(text));
      });
    } else {
      finish(fallbackCopy(text));
    }
  }

  function trapShareFocus(e) {
    if (e.key !== 'Tab' || shareLayer.hidden) return;
    var buttons = Array.prototype.slice.call(shareLayer.querySelectorAll('button'));
    var usable = buttons.filter(function (el) {
      return el.tabIndex !== -1 && !el.disabled && el.getClientRects().length > 0;
    });
    if (!usable.length) return;
    var first = usable[0];
    var last = usable[usable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  /* ------------------------------------------------------------------------
     Event wiring
     ------------------------------------------------------------------------ */

  experience.addEventListener('touchstart', onTouchStart, { passive: false });
  experience.addEventListener('touchmove', onTouchMove, { passive: false });
  experience.addEventListener('touchend', onTouchEnd, { passive: false });
  experience.addEventListener('touchcancel', onTouchCancel, { passive: false });

  // iOS Safari's page-pinch gestures (also guards WKWebView builds that ignore
  // user-scalable=no). Our own pinch handling remains untouched.
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturechange', function (e) { e.preventDefault(); }, { passive: false });

  experience.addEventListener('pointerdown', function (e) {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    if (!state.ready || !shareLayer.hidden || isControl(e.target)) return;
    state.mouseDown = { x: e.clientX, y: e.clientY, time: state.time };
  });

  experience.addEventListener('pointerup', function (e) {
    if (e.pointerType !== 'mouse' || !state.mouseDown) return;
    var down = state.mouseDown;
    state.mouseDown = null;
    if (!state.ready) return;
    var dx = e.clientX - down.x;
    var dy = e.clientY - down.y;
    if (dx * dx + dy * dy < 49 && state.time - down.time < 0.6) {
      registerTap(e.clientX, e.clientY);
    }
  });

  window.addEventListener('pointercancel', function () { state.mouseDown = null; });

  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('resize', scheduleResize, { passive: true });
  window.addEventListener('orientationchange', function () {
    window.setTimeout(scheduleResize, 180);
  }, { passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', scheduleResize, { passive: true });
  }

  toggleBtn.addEventListener('click', toggleMode);
  shareBtn.addEventListener('click', openShare);
  shareClose.addEventListener('click', closeShare);
  shareDone.addEventListener('click', closeShare);
  shareCopy.addEventListener('click', copyShareLink);
  shareLayer.addEventListener('click', function (e) {
    if (e.target && e.target.hasAttribute && e.target.hasAttribute('data-close-share')) closeShare();
  });
  shareLayer.addEventListener('keydown', trapShareFocus);
  experience.addEventListener('contextmenu', function (e) {
    if (shareLayer.hidden) e.preventDefault();
  });
  document.addEventListener('visibilitychange', function () {
    state.lastNow = 0;
  });

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */

  // Open Graph consumers require absolute image URLs. Static hosts do not
  // know their own public URL, so make the relative metadata absolute at
  // runtime for clients that execute JS. `npm run set-url` can also bake a
  // final HTTPS URL into index.html for crawlers that do not run scripts.
  (function absolutizeSocialMeta() {
    try {
      var metas = document.querySelectorAll('meta[property="og:image"], meta[itemprop="image"]');
      for (var i = 0; i < metas.length; i++) {
        var value = metas[i].getAttribute('content') || '';
        if (value && !/^https?:\/\//i.test(value)) {
          metas[i].setAttribute('content', new URL(value, window.location.href).href);
        }
      }
      if (!document.querySelector('meta[property="og:url"]')) {
        var urlMeta = document.createElement('meta');
        urlMeta.setAttribute('property', 'og:url');
        urlMeta.setAttribute('content', window.location.href.split('#')[0]);
        document.head.appendChild(urlMeta);
      }
    } catch (err) { /* metadata is a progressive enhancement */ }
  })();

  // Unlock screen-reader copy for the wishes. They stay in the DOM as text,
  // so assistive tech can read every light even though the canvas is visual.
  WISHES.forEach(function (text) {
    var li = document.createElement('li');
    li.textContent = text;
    wishList.appendChild(li);
  });

  shareBtn.setAttribute('aria-haspopup', 'dialog');
  shareBtn.setAttribute('aria-expanded', 'false');
  applyPointerCopy();
  setMode('tree', { announce: false });
  refreshLayout();

  window.requestAnimationFrame(frame);

  function wait(ms) {
    return new Promise(function (resolve) { window.setTimeout(resolve, ms); });
  }

  function bootFonts() {
    if (!document.fonts || !document.fonts.load) {
      return Promise.resolve();
    }
    var serifText = WISHES.join('') + '星愿圣诞树把这份星光送给想念的人';
    var sansText = '双指张开散开祝福滚轮向上向下让光点重聚也可以轻点按钮或按';
    var loads = [
      document.fonts.load('600 28px "Wish Serif"', serifText),
      document.fonts.load('500 14px "Wish Sans"', sansText)
    ];
    return Promise.all(loads).catch(function () { /* fall back to local fonts */ });
  }

  function boot() {
    var readyTimer = wait(1500);
    Promise.race([bootFonts(), readyTimer]).then(function () {
      return Promise.race([document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve(), wait(500)]);
    }).then(function () {
      state.ready = true;
      refreshLayout();
      root.classList.add('is-ready');
      state.introDelay = 0.08;
      state.introPending = true;
    });
  }

  boot();

  // Small, read-only introspection hook for automated checks. It cannot alter
  // the experience or be used as a shortcut around the real gestures.
  window.__WISHLIGHT__ = Object.freeze({
    getState: function () {
      return {
        mode: state.mode,
        zoom: Math.round(state.zoom * 1000) / 1000,
        bloom: Math.round(state.bloom * 1000) / 1000,
        intro: Math.round(state.intro * 1000) / 1000,
        ready: state.ready,
        pinching: !!pinchSession,
        wishCount: WISH_COUNT,
        cols: layout ? layout.cols : 0,
        rows: layout ? layout.rows : 0,
        bubbleR: layout ? Math.round(layout.bubbleR * 10) / 10 : 0
      };
    },
    getWishTexts: function () {
      return WISHES.slice();
    },
    getLayout: function () {
      if (!layout) return null;
      return {
        width: layout.w,
        height: layout.h,
        cols: layout.cols,
        rows: layout.rows,
        bubbleR: layout.bubbleR,
        fontPx: layout.fontPx,
        treeTop: layout.treeTop,
        treeBase: layout.treeBase,
        baseR: layout.baseR,
        fieldTop: layout.fieldTop,
        fieldBottom: layout.fieldBottom,
        mastBottom: layout.mastBottom,
        dockTop: layout.dockTop
      };
    },
    getBubbles: function () {
      return wishFrames.map(function (f, i) {
        return {
          text: WISHES[i],
          x: Math.round(f.x * 10) / 10,
          y: Math.round(f.y * 10) / 10,
          r: Math.round(f.r * 10) / 10,
          p: Math.round(f.p * 100) / 100
        };
      });
    }
  });

})();

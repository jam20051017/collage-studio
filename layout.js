/* ------------------------------------------------------------------
 * layout.js — 拼图排版引擎（纯几何计算，不依赖 DOM）
 * 输入：画板尺寸、内边距、间距、图片宽高比列表、版式
 * 输出：每张图在画板上的目标矩形 { id, x, y, w, h, rotate? }
 * ------------------------------------------------------------------ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CollageLayout = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function safeAR(ar) {
    if (!isFinite(ar) || ar <= 0) return 1;
    return clamp(ar, 0.15, 6.5);
  }

  /* 一组图片的几何平均宽高比 */
  function geoAR(items) {
    if (!items.length) return 1;
    var s = 0;
    for (var i = 0; i < items.length; i++) s += Math.log(safeAR(items[i].ar));
    return Math.exp(s / items.length);
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* 估计「把一个矩形切成若干格」时格子的形状失真程度：
     尽量让每格的长宽比接近这一组图片的平均长宽比，避免出现细长条 */
  function blockCost(rect, items) {
    var k = items.length;
    if (!k) return 0;
    var target = geoAR(items);
    var rw = Math.max(1, rect.w), rh = Math.max(1, rect.h);
    if (k === 1) return Math.abs(Math.log((rw / rh) / target));
    var best = Infinity;
    for (var c = 1; c <= k; c++) {
      var r = Math.ceil(k / c);
      var cellAR = (rw / c) / (rh / r);
      var d = Math.abs(Math.log(cellAR / target));
      var waste = (c * r - k) / k;
      var s = d + 0.32 * waste;
      if (s < best) best = s;
    }
    // 轻微惩罚过细的条状区块
    return best + 0.05 * Math.abs(Math.log(rw / rh));
  }

  /* ---------------- 递归二分马赛克：完美铺满，按比例裁切 ---------------- */
  function mosaicSplit(rect, items, g, out) {
    if (items.length === 1) {
      out.push({ id: items[0].id, x: rect.x, y: rect.y, w: rect.w, h: rect.h });
      return;
    }
    var n = items.length;
    var mid = n / 2;
    var best = null;
    var lo = Math.max(1, Math.floor(mid) - 2);
    var hi = Math.min(n - 1, Math.ceil(mid) + 2);

    for (var k = lo; k <= hi; k++) {
      var A = items.slice(0, k), B = items.slice(k);
      for (var dir = 0; dir < 2; dir++) {
        var vertical = dir === 0;
        var gap = Math.min(g, (vertical ? rect.w : rect.h) * 0.35);
        var a, b;
        if (vertical) {
          var wA = Math.max(1, (rect.w - gap) * (k / n));
          a = { x: rect.x, y: rect.y, w: wA, h: rect.h };
          b = { x: rect.x + wA + gap, y: rect.y, w: rect.w - wA - gap, h: rect.h };
        } else {
          var hA = Math.max(1, (rect.h - gap) * (k / n));
          a = { x: rect.x, y: rect.y, w: rect.w, h: hA };
          b = { x: rect.x, y: rect.y + hA + gap, w: rect.w, h: rect.h - hA - gap };
        }
        if (b.w < 1 || b.h < 1) continue;
        var score = blockCost(a, A) + blockCost(b, B) + 0.05 * Math.abs(k - mid);
        if (!best || score < best.score) {
          best = { score: score, k: k, a: a, b: b };
        }
      }
    }

    if (!best) { // 极端情况兜底
      best = { k: Math.max(1, Math.floor(n / 2)) };
      var g2 = Math.min(g, rect.h * 0.3);
      var hh = Math.max(1, (rect.h - g2) * (best.k / n));
      best.a = { x: rect.x, y: rect.y, w: rect.w, h: hh };
      best.b = { x: rect.x, y: rect.y + hh + g2, w: rect.w, h: rect.h - hh - g2 };
    }
    mosaicSplit(best.a, items.slice(0, best.k), g, out);
    mosaicSplit(best.b, items.slice(best.k), g, out);
  }

  function mosaic(items, rect, g) {
    var out = [];
    if (!items.length) return out;
    mosaicSplit(rect, items.slice(), g, out);
    return out;
  }

  /* ---------------- 整齐网格：行数自选，行内等分，绝不出现拉伸条 ---------------- */
  function evenGrid(items, rect, g, rows) {
    var n = items.length;
    var base = Math.floor(n / rows), extra = n % rows;
    var rowH = (rect.h - g * (rows - 1)) / rows;
    var out = [], idx = 0, y = rect.y;
    for (var r = 0; r < rows; r++) {
      var k = base + (r < extra ? 1 : 0);
      if (!k) continue;
      var usable = rect.w - g * (k - 1);
      var cw = usable / k;
      var x = rect.x;
      for (var c = 0; c < k; c++) {
        var w = (c === k - 1) ? (rect.x + rect.w - x) : cw;
        out.push({ id: items[idx].id, x: x, y: y, w: w, h: rowH });
        idx++; x += cw + g;
      }
      y += rowH + g;
    }
    return out;
  }

  function grid(items, rect, g, forceCols) {
    var n = items.length;
    if (!n) return [];
    if (n === 1) return [{ id: items[0].id, x: rect.x, y: rect.y, w: rect.w, h: rect.h }];

    if (forceCols) {
      var rowsF = Math.ceil(n / Math.max(1, forceCols));
      return evenGrid(items, rect, g, rowsF);
    }

    var best = null;
    for (var rows = 1; rows <= n; rows++) {
      if ((rect.h - g * (rows - 1)) / rows < 6) continue;
      var frames = evenGrid(items, rect, g, rows);
      var worst = 0;
      var rowH = (rect.h - g * (rows - 1)) / rows;
      for (var i = 0; i < frames.length; i++) {
        var cellAR = frames[i].w / Math.max(1, rowH);
        var dev = Math.abs(Math.log(cellAR / safeAR(items[i].ar)));
        if (dev > worst) worst = dev;
      }
      if (!best || worst < best.score - 1e-9) best = { score: worst, rows: rows };
    }
    return best ? evenGrid(items, rect, g, best.rows) : evenGrid(items, rect, g, 1);
  }

  /* ---------------- 等高行：行高一致，行内按比例铺满 ---------------- */
  function rowsLayout(items, rect, g) {
    var n = items.length;
    if (n === 1) return [{ id: items[0].id, x: rect.x, y: rect.y, w: rect.w, h: rect.h }];

    var best = null;
    var maxRows = Math.min(n, 9);
    for (var R = 1; R <= maxRows; R++) {
      var rowH = (rect.h - g * (R - 1)) / R;
      if (rowH < 6) continue;
      // minimax 切分：让「最难看的那一行」尽量不难看
      var cost = [], pre = [];
      pre[0] = 0;
      for (var i = 0; i < n; i++) pre[i + 1] = pre[i] + safeAR(items[i].ar);
      for (var a = 0; a <= n; a++) { cost[a] = []; for (var b = 0; b <= n; b++) cost[a][b] = Infinity; }
      function segCost(s, e) { // [s, e)
        var k = e - s;
        var usable = rect.w - g * (k - 1);
        var sum = pre[e] - pre[s];
        var dev = Math.abs(Math.log(usable / Math.max(1e-6, sum * rowH)));
        if (k === 1 && n > 3) dev += 0.85;
        return dev;
      }
      // dp[r][i]：前 i 个图分 r 行的最优（最大偏差）
      var dp = [], cut = [];
      for (var r0 = 0; r0 <= R; r0++) { dp[r0] = []; cut[r0] = []; for (var i0 = 0; i0 <= n; i0++) dp[r0][i0] = Infinity; }
      dp[0][0] = 0;
      for (var r1 = 1; r1 <= R; r1++) {
        for (var i1 = 1; i1 <= n; i1++) {
          for (var j1 = 0; j1 < i1; j1++) {
            if (dp[r1 - 1][j1] === Infinity) continue;
            var val = Math.max(dp[r1 - 1][j1], segCost(j1, i1));
            if (val < dp[r1][i1]) { dp[r1][i1] = val; cut[r1][i1] = j1; }
          }
        }
      }
      if (dp[R][n] === Infinity) continue;
      if (!best || dp[R][n] < best.score - 1e-9) {
        // 回溯出每一行的起止
        var bounds = [n], cur = n;
        for (var r2 = R; r2 >= 1; r2--) { cur = cut[r2][cur]; bounds.unshift(cur); }
        best = { score: dp[R][n], rowH: rowH, bounds: bounds };
      }
    }
    if (!best) best = { rowH: rect.h, bounds: [0, n] };

    var out = [];
    var y = rect.y;
    for (var b = 0; b < best.bounds.length - 1; b++) {
      var s = best.bounds[b], e = best.bounds[b + 1];
      var k = e - s;
      var usable2 = rect.w - g * (k - 1);
      var sum2 = 0;
      for (var t = s; t < e; t++) sum2 += safeAR(items[t].ar);
      var x = rect.x;
      for (var m = s; m < e; m++) {
        var ar = safeAR(items[m].ar);
        var w = (m === e - 1) ? (rect.x + rect.w - x) : (usable2 * ar / sum2);
        out.push({ id: items[m].id, x: x, y: y, w: w, h: best.rowH });
        x += w + g;
      }
      y += best.rowH + g;
    }
    return out;
  }

  /* ---------------- 瀑布流：列高对齐填满 ---------------- */
  function masonry(items, rect, g) {
    var n = items.length;
    if (n <= 2) return grid(items, rect, g);
    var target = geoAR(items);
    // 让「每列总高」接近画板高度：c ≈ sqrt(n * W / (ar * H))
    var ideal = Math.sqrt(n * rect.w / Math.max(0.2, target * rect.h));
    var cols = clamp(Math.round(ideal), 1, Math.min(n, 6));
    if (!cols) cols = 1;
    var colW = (rect.w - g * (cols - 1)) / cols;
    var colsItems = [];
    for (var i = 0; i < cols; i++) colsItems.push([]);
    var heights = new Array(cols).fill(0);
    for (var j = 0; j < n; j++) {
      var idx = 0;
      for (var t = 1; t < cols; t++) if (heights[t] < heights[idx] - 0.5) idx = t;
      var h = colW / safeAR(items[j].ar);
      colsItems[idx].push({ item: items[j], h: h });
      heights[idx] += h + g;
    }
    var out = [];
    for (var c2 = 0; c2 < cols; c2++) {
      var list = colsItems[c2];
      if (!list.length) continue;
      var natural = 0;
      for (var q = 0; q < list.length; q++) natural += list[q].h;
      var avail = rect.h - g * (list.length - 1);
      var f = natural > 0 ? avail / natural : 1;
      var y = rect.y;
      for (var q2 = 0; q2 < list.length; q2++) {
        var hh = list[q2].h * f;
        out.push({ id: list[q2].item.id, x: rect.x + c2 * (colW + g), y: y, w: colW, h: hh });
        y += hh + g;
      }
    }
    return out;
  }

  /* ---------------- 主图 + 辅图 ---------------- */
  function hero(items, rect, g) {
    var n = items.length;
    if (n === 1) return [{ id: items[0].id, x: rect.x, y: rect.y, w: rect.w, h: rect.h }];
    var rest = items.slice(1);
    var out = [];
    var landscape = rect.w / rect.h >= 1;

    if (n === 2) {
      if (landscape) {
        var wA = (rect.w - g) * 0.62;
        out.push({ id: items[0].id, x: rect.x, y: rect.y, w: wA, h: rect.h });
        out.push({ id: items[1].id, x: rect.x + wA + g, y: rect.y, w: rect.w - wA - g, h: rect.h });
      } else {
        var hA = (rect.h - g) * 0.58;
        out.push({ id: items[0].id, x: rect.x, y: rect.y, w: rect.w, h: hA });
        out.push({ id: items[1].id, x: rect.x, y: rect.y + hA + g, w: rect.w, h: rect.h - hA - g });
      }
      return out;
    }

    if (landscape) {
      var hw = (rect.w - g) * 0.62;
      out.push({ id: items[0].id, x: rect.x, y: rect.y, w: hw, h: rect.h });
      var side = { x: rect.x + hw + g, y: rect.y, w: rect.w - hw - g, h: rect.h };
      var cols = pickCols(rest.length, side.w / side.h);
      return out.concat(heroGrid(rest, side, g, cols));
    }
    var hh = (rect.h - g) * 0.56;
    out.push({ id: items[0].id, x: rect.x, y: rect.y, w: rect.w, h: hh });
    var below = { x: rect.x, y: rect.y + hh + g, w: rect.w, h: rect.h - hh - g };
    var cols2 = pickCols(rest.length, below.w / below.h);
    return out.concat(heroGrid(rest, below, g, cols2));
  }

  /* 侧栏里排几列最顺眼：按「小格接近正方形」估算 */
  function pickCols(n, rectAR) {
    if (n <= 1) return 1;
    var ideal = Math.sqrt(n * Math.max(0.1, rectAR) / 1.1);
    return clamp(Math.round(ideal + 0.25), 1, 4);
  }

  function heroGrid(items, rect, g, cols) {
    cols = Math.max(1, Math.min(cols, items.length));
    return evenGrid(items, rect, g, Math.ceil(items.length / cols));
  }

  /* ---------------- 自由拼贴：轻微旋转、叠加 ---------------- */
  function scatter(items, rect, g, seed) {
    var padX = rect.w * 0.022, padY = rect.h * 0.022;
    var base = { x: rect.x + padX, y: rect.y + padY, w: rect.w - padX * 2, h: rect.h - padY * 2 };
    var frames = mosaic(items, base, Math.max(g, Math.min(rect.w, rect.h) * 0.02));
    var rnd = mulberry32((seed >>> 0) || 1);
    var out = [];
    for (var i = 0; i < frames.length; i++) {
      var f = frames[i];
      var grow = 1.01 + rnd() * 0.035;
      var w = f.w * grow, h = f.h * grow;
      var cx = f.x + f.w / 2 + (rnd() - 0.5) * f.w * 0.015;
      var cy = f.y + f.h / 2 + (rnd() - 0.5) * f.h * 0.015;
      out.push({
        id: f.id, x: cx - w / 2, y: cy - h / 2, w: w, h: h,
        rotate: (rnd() - 0.5) * 9
      });
    }
    return out;
  }

  /* ---------------- 二次分配：把每张图放进最合适的格子 ---------------- */
  function refineAssignment(frames, items, passes) {
    var map = {};
    for (var i = 0; i < items.length; i++) map[items[i].id] = items[i];
    var assign = [];
    for (var j = 0; j < frames.length; j++) assign.push(map[frames[j].id] || null);
    function cost(f, it) {
      if (!it || !f.h) return 0;
      return Math.abs(Math.log((f.w / f.h) / safeAR(it.ar)));
    }
    for (var p = 0; p < (passes || 5); p++) {
      var improved = false;
      for (var a = 0; a < frames.length; a++) {
        for (var b = a + 1; b < frames.length; b++) {
          if (!assign[a] || !assign[b]) continue;
          var cur = cost(frames[a], assign[a]) + cost(frames[b], assign[b]);
          var swp = cost(frames[a], assign[b]) + cost(frames[b], assign[a]);
          if (swp < cur - 1e-4) {
            var t = assign[a]; assign[a] = assign[b]; assign[b] = t;
            improved = true;
          }
        }
      }
      if (!improved) break;
    }
    for (var q = 0; q < frames.length; q++) if (assign[q]) frames[q].id = assign[q].id;
  }

  /* ---------------- 对外接口 ---------------- */
  function computeFrames(opt) {
    var W = Math.max(1, opt.width || 1080);
    var H = Math.max(1, opt.height || 1080);
    var m = Math.max(0, Math.min(opt.margin || 0, Math.min(W, H) * 0.3));
    var g = Math.max(0, opt.gutter || 0);
    var items = opt.items || [];
    if (!items.length) return [];

    var inner = { x: m, y: m, w: Math.max(1, W - m * 2), h: Math.max(1, H - m * 2) };
    var frames;

    switch (opt.layout) {
      case 'grid': frames = grid(items, inner, g); break;
      case 'rows': frames = rowsLayout(items, inner, g); break;
      case 'masonry': frames = masonry(items, inner, g); break;
      case 'hero': frames = hero(items, inner, g); break;
      case 'scatter': frames = scatter(items, inner, g, opt.seed || 1); break;
      default: frames = mosaic(items, inner, g); break;
    }

    if (opt.smart !== false) refineAssignment(frames, items);

    // 亚像素归一，避免拼接缝隙
    for (var i = 0; i < frames.length; i++) {
      var f = frames[i];
      f.x = Math.round(f.x * 100) / 100;
      f.y = Math.round(f.y * 100) / 100;
      f.w = Math.round(f.w * 100) / 100;
      f.h = Math.round(f.h * 100) / 100;
    }
    return frames;
  }

  return {
    computeFrames: computeFrames,
    _internal: { mosaic: mosaic, grid: grid, rowsLayout: rowsLayout, masonry: masonry, hero: hero, scatter: scatter, refineAssignment: refineAssignment }
  };
});

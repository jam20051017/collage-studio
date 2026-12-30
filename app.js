/* ------------------------------------------------------------------
 * app.js — 拼图台 · 画布编辑器（Illustrator 式工作流）
 *
 *  1. 状态与历史   2. 图片   3. 排版   4. 对象渲染
 *  5. 视图 / 覆盖层（选择框、手柄、智能参考线）
 *  6. 指针交互（移动 / 缩放 / 旋转 / 裁切 / 框选 / 平移）
 *  7. 键盘        8. 图层面板  9. 属性面板
 * 10. 导出（PNG / JPEG / PDF）
 * ------------------------------------------------------------------ */
(function () {
  'use strict';

  var L = window.CollageLayout;

  /* ================================================================
   * 常量
   * ================================================================ */

  var PRESETS = [
    { id: '1:1',    label: '方形 1:1 · 1080',      w: 1080, h: 1080 },
    { id: '4:5',    label: '竖版 4:5 · 1080×1350', w: 1080, h: 1350 },
    { id: '3:4',    label: '竖版 3:4 · 1080×1440', w: 1080, h: 1440 },
    { id: '9:16',   label: '故事 9:16 · 1080×1920',w: 1080, h: 1920 },
    { id: 'xhs',    label: '小红书 · 1242×1660',   w: 1242, h: 1660 },
    { id: '16:9',   label: '横版 16:9 · 1920×1080',w: 1920, h: 1080 },
    { id: '3:2',    label: '横版 3:2 · 1500×1000', w: 1500, h: 1000 },
    { id: 'a4v',    label: 'A4 竖 · 2480×3508',    w: 2480, h: 3508 },
    { id: 'a4h',    label: 'A4 横 · 3508×2480',    w: 3508, h: 2480 },
    { id: 'custom', label: '自定义尺寸',            w: 0,    h: 0 }
  ];

  var LAYOUTS = [
    { key: 'mosaic',  name: '马赛克',
      ico: [[0, 0, 13, 26], [15, 0, 25, 12], [15, 14, 12, 12], [29, 14, 11, 12]] },
    { key: 'grid',    name: '网格',
      ico: [[0, 0, 12, 7], [14, 0, 12, 7], [28, 0, 12, 7],
            [0, 9, 12, 7], [14, 9, 12, 7], [28, 9, 12, 7],
            [0, 18, 12, 8], [14, 18, 12, 8], [28, 18, 12, 8]] },
    { key: 'rows',    name: '等高行',
      ico: [[0, 0, 40, 6], [0, 8, 40, 6], [0, 16, 40, 10]] },
    { key: 'masonry', name: '瀑布流',
      ico: [[0, 0, 12, 15], [0, 17, 12, 9], [14, 0, 12, 9], [14, 11, 12, 15],
            [28, 0, 12, 12], [28, 14, 12, 12]] },
    { key: 'hero',    name: '主图 + 辅图',
      ico: [[0, 0, 24, 26], [26, 0, 14, 12], [26, 14, 14, 12]] },
    { key: 'scatter', name: '自由拼贴',
      ico: [[1, 2, 14, 12, 5], [17, 0, 12, 12, -6], [5, 16, 12, 10, -5],
            [19, 15, 14, 11, 7], [31, 4, 8, 8, 12]] }
  ];

  var STYLES = [
    { name: '极简白',   bg: '#ffffff', margin: 48, gutter: 10, radius: 0,  shadow: false, layout: 'mosaic' },
    { name: '白框画册', bg: '#ffffff', margin: 64, gutter: 22, radius: 2,  shadow: true,  layout: 'grid' },
    { name: '暗夜放映', bg: '#12100f', margin: 24, gutter: 6,  radius: 4,  shadow: false, layout: 'hero' },
    { name: '拍立得',   bg: '#f2ece1', margin: 54, gutter: 26, radius: 3,  shadow: true,  layout: 'scatter' },
    { name: '手帐便签', bg: '#f6f1e7', margin: 36, gutter: 14, radius: 10, shadow: true,  layout: 'masonry' },
    { name: '通栏杂志', bg: '#f7f7f5', margin: 0,  gutter: 0,  radius: 0,  shadow: false, layout: 'rows' }
  ];

  var FONTS = [
    { v: '"Microsoft YaHei","PingFang SC","Hiragino Sans GB",sans-serif', n: '黑体 / 雅黑' },
    { v: 'SimSun,"Songti SC",serif',                          n: '宋体' },
    { v: 'KaiTi,"Kaiti SC",STKaiti,serif',                    n: '楷体' },
    { v: 'Georgia,"Times New Roman",serif',                    n: 'Georgia 衬线' },
    { v: '"Arial Black",Impact,"Microsoft YaHei",sans-serif',  n: 'Impact 粗黑' },
    { v: '"Courier New",Consolas,monospace',                   n: '等宽' }
  ];

  var MIN_SIZE = 8;
  var MAX_EXPORT = 12000;

  /* ================================================================
   * 小工具
   * ================================================================ */

  function $(s) { return document.querySelector(s); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function round2(v) { return Math.round(v * 100) / 100; }
  function uid() { return 'o' + Math.random().toString(36).slice(2, 9); }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function setPath(obj, path, val) {
    var parts = path.split('.');
    var t = obj;
    for (var i = 0; i < parts.length - 1; i++) t = t[parts[i]];
    t[parts[parts.length - 1]] = val;
  }
  function getPath(obj, path) {
    var parts = path.split('.');
    var t = obj;
    for (var i = 0; i < parts.length; i++) { if (t == null) return undefined; t = t[parts[i]]; }
    return t;
  }

  function fmtSize(w, h) { return Math.round(w) + ' × ' + Math.round(h); }

  /* ================================================================
   * 1. 状态 / 历史
   * ================================================================ */

  var state = {
    w: 1080, h: 1080,
    bg: '#ffffff',
    transparent: false,
    margin: 32, gutter: 12, radius: 8,
    shadow: false,
    layout: 'mosaic',
    scale: 2,
    fmt: 'png',
    objects: [],
    sel: [],
    tool: 'move',
    view: { zoom: 1, panX: 0, panY: 0 },
    grid: false,
    snap: true,
    seed: 7,
    createdAt: Date.now()
  };

  var imgCache = {};       // id -> HTMLImageElement
  var objEls = {};         // id -> DOM
  var clipboard = null;
  var undoStack = [];
  var redoStack = [];
  var lastCommitAt = 0;

  function serialize() {
    return JSON.stringify({
      w: state.w, h: state.h, bg: state.bg, transparent: state.transparent,
      margin: state.margin, gutter: state.gutter, radius: state.radius,
      shadow: state.shadow, layout: state.layout, seed: state.seed,
      objects: state.objects
    });
  }

  function commit() {
    undoStack.push(serialize());
    if (undoStack.length > 80) undoStack.shift();
    redoStack.length = 0;
    lastCommitAt = Date.now();
    updateHistBtns();
  }
  function commitThrottled() {
    if (Date.now() - lastCommitAt < 350) return;
    commit();
  }

  function restore(json) {
    var s;
    try { s = JSON.parse(json); } catch (e) { return; }
    state.w = s.w; state.h = s.h; state.bg = s.bg; state.transparent = s.transparent;
    state.margin = s.margin; state.gutter = s.gutter; state.radius = s.radius;
    state.shadow = s.shadow; state.layout = s.layout; state.seed = s.seed;
    state.objects = s.objects;
    state.sel = state.sel.filter(function (id) {
      return state.objects.some(function (o) { return o.id === id; });
    });
    // 图片位图缓存可能缺失（例如历史里新增了对象）
    state.objects.forEach(function (o) {
      if (o.type === 'image' && !imgCache[o.id] && o.src) {
        var im = new Image();
        im.onload = function () { syncObject(o); };
        im.src = o.src;
        imgCache[o.id] = im;
      }
      if (o.type === 'text') reflowText(o);
    });
    renderAll();
    updateHistBtns();
  }

  function undo() {
    if (!undoStack.length) return;
    redoStack.push(serialize());
    restore(undoStack.pop());
    toast('已撤销');
  }
  function redo() {
    if (!redoStack.length) return;
    undoStack.push(serialize());
    restore(redoStack.pop());
    toast('已重做');
  }
  function updateHistBtns() {
    $('#undoBtn').disabled = !undoStack.length;
    $('#redoBtn').disabled = !redoStack.length;
  }

  /* ================================================================
   * 2. 图片
   * ================================================================ */

  function loadImage(src) {
    return new Promise(function (res) {
      var im = new Image();
      im.onload = function () { res(im); };
      im.onerror = function () { res(null); };
      im.src = src;
    });
  }

  function makeImageObj(im, name, src) {
    var id = uid();
    imgCache[id] = im;
    return {
      id: id, type: 'image', name: (name || '图片').slice(0, 40).replace(/\.[^.]+$/, ''),
      src: src,
      nw: im.naturalWidth || im.width, nh: im.naturalHeight || im.height,
      x: 0, y: 0, w: 400, h: 400, rot: 0,
      fx: 0.5, fy: 0.5,
      r: state.radius,
      border: { w: 0, c: '#ffffff' },
      shadow: { on: state.shadow, blur: 20, dx: 0, dy: 7, c: 'rgba(20,16,12,.32)' },
      adj: { br: 100, ct: 100, sa: 100 },
      flipX: false, flipY: false,
      op: 1, locked: false, hidden: false
    };
  }

  var replaceId = null;

  function replaceWith(file) {
    var o = byId(replaceId);
    replaceId = null;
    if (!o || !file) return;
    loadImage(URL.createObjectURL(file)).then(function (im) {
      if (!im) { toast('图片读取失败'); return; }
      commit();
      imgCache[o.id] = im;
      o.src = im.src;
      o.nw = im.naturalWidth || im.width;
      o.nh = im.naturalHeight || im.height;
      o.name = (file.name || '图片').slice(0, 40).replace(/\.[^.]+$/, '');
      o.fx = 0.5; o.fy = 0.5;
      renderAll();
      toast('已替换图片');
    });
  }

  function addFiles(files) {
    var list = Array.prototype.slice.call(files).filter(function (f) {
      return /^image\//.test(f.type);
    });
    if (!list.length) { toast('没有可用的图片'); return; }
    var wasEmpty = countImages() === 0;

    Promise.all(list.map(function (f) {
      return loadImage(URL.createObjectURL(f));
    })).then(function (ims) {
      var n = 0;
      ims.forEach(function (im, i) {
        if (!im) return;
        var o = makeImageObj(im, list[i].name, im.src);
        state.objects.push(o);
        n++;
      });
      if (!n) { toast('图片读取失败'); return; }
      renderAll();
      if (wasEmpty) { autoLayout(); }
      else { toast('已添加 ' + n + ' 张图片'); }
      fitView();
    });
  }

  function countImages() {
    return state.objects.filter(function (o) { return o.type === 'image'; }).length;
  }

  /* ================================================================
   * 3. 排版
   * ================================================================ */

  function autoLayout(silent) {
    var imgs = state.objects.filter(function (o) { return o.type === 'image' && !o.hidden; });
    if (!imgs.length) return;

    var items = imgs.map(function (o) { return { id: o.id, ar: o.nw / o.nh }; });
    var frames = L.computeFrames({
      layout: state.layout, items: items,
      width: state.w, height: state.h,
      margin: state.margin, gutter: state.gutter,
      seed: state.seed, smart: true
    });
    var map = {};
    frames.forEach(function (f) { map[f.id] = f; });

    imgs.forEach(function (o) {
      var f = map[o.id];
      if (!f) return;
      o.x = f.x; o.y = f.y; o.w = f.w; o.h = f.h;
      o.rot = f.rotate || 0;
      o.r = state.radius;
      o.shadow.on = state.shadow;
    });

    renderAll();
    if (!silent) {
      toast('已排成「' + layoutName(state.layout) + '」，共 ' + imgs.length + ' 张');
    }
  }

  function layoutName(k) {
    for (var i = 0; i < LAYOUTS.length; i++) if (LAYOUTS[i].key === k) return LAYOUTS[i].name;
    return k;
  }

  /* ================================================================
   * 4. 对象渲染
   * ================================================================ */

  var mctx = document.createElement('canvas').getContext('2d');

  function fontStr(o) { return o.weight + ' ' + o.size + 'px ' + o.font; }

  function wrapText(o) {
    mctx.font = fontStr(o);
    try { mctx.letterSpacing = (o.ls || 0) + 'px'; } catch (e) {}
    var maxW = Math.max(8, o.w);
    var segs = String(o.text == null ? '' : o.text).split('\n');
    var lines = [];

    // 中日文按字断行，拉丁文按单词断行
    function tokenize(str) {
      var out = [], re = /[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]|[^\s\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]+|\s+/g, m;
      while ((m = re.exec(str)) !== null) out.push(m[0]);
      return out;
    }

    function hardBreak(tk) {
      var res = [], piece = '';
      for (var i = 0; i < tk.length; i++) {
        if (piece && mctx.measureText(piece + tk[i]).width > maxW) { res.push(piece); piece = tk[i]; }
        else piece += tk[i];
      }
      if (piece) res.push(piece);
      return res;
    }

    for (var s = 0; s < segs.length; s++) {
      var seg = segs[s];
      if (!seg) { lines.push(''); continue; }
      var toks = tokenize(seg);
      var cur = '';
      for (var i = 0; i < toks.length; i++) {
        var tk = toks[i];
        if (mctx.measureText(cur + tk).width <= maxW) { cur += tk; continue; }
        if (cur.trim()) { lines.push(cur.replace(/\s+$/, '')); cur = ''; }
        if (/^\s+$/.test(tk)) continue;
        if (mctx.measureText(tk).width > maxW) {
          var parts = hardBreak(tk);
          for (var p = 0; p < parts.length - 1; p++) lines.push(parts[p]);
          cur = parts[parts.length - 1];
        } else {
          cur = tk;
        }
      }
      lines.push(cur.replace(/\s+$/, ''));
    }
    return lines.length ? lines : [''];
  }

  function reflowText(o) {
    o.lines = wrapText(o);
    var lh = o.size * o.lh;
    o.h = Math.max(lh, o.lines.length * lh);
    return o.lines;
  }

  function buildObjectEl(o) {
    var e = document.createElement('div');
    e.className = 'obj ' + (o.type === 'image' ? 'obj-img' : 'obj-text');
    e.dataset.id = o.id;

    if (o.type === 'image') {
      var card = document.createElement('div');
      card.className = 'card';
      var img = document.createElement('img');
      img.alt = '';
      img.src = o.src;
      img.draggable = false;
      card.appendChild(img);
      e.appendChild(card);
    } else {
      var body = document.createElement('div');
      body.className = 't-body';
      e.appendChild(body);
      renderTextBody(o, body);
    }
    return e;
  }

  function renderTextBody(o, body) {
    var lh = o.size * o.lh;
    var html = '';
    var al = o.align === 'center' ? 'center' : o.align === 'right' ? 'right' : 'left';
    for (var i = 0; i < o.lines.length; i++) {
      html += '<div class="t-line" style="height:' + lh + 'px;line-height:' + lh + 'px;text-align:' + al + '">' +
        (o.lines[i] ? esc(o.lines[i]) : '&nbsp;') + '</div>';
    }
    body.innerHTML = html;
    body.style.fontFamily = o.font;
    body.style.fontSize = o.size + 'px';
    body.style.fontWeight = o.weight;
    body.style.color = o.color;
    body.style.letterSpacing = (o.ls || 0) + 'px';
    body.style.textShadow = o.shadow.on
      ? (o.shadow.dx + 'px ' + o.shadow.dy + 'px ' + o.shadow.blur + 'px ' + o.shadow.c)
      : 'none';
  }

  function syncObject(o) {
    var e = objEls[o.id];
    if (!e) return;
    e.style.left = o.x + 'px';
    e.style.top = o.y + 'px';
    e.style.width = o.w + 'px';
    e.style.height = o.h + 'px';
    e.style.transform = o.rot ? 'rotate(' + o.rot + 'deg)' : '';
    e.style.opacity = o.op;
    e.style.visibility = o.hidden ? 'hidden' : '';
    e.style.zIndex = state.objects.indexOf(o) + 1;

    if (o.type === 'image') {
      var card = e.firstChild;
      card.style.borderRadius = o.r + 'px';
      var sh = '';
      if (o.shadow.on) {
        sh = o.shadow.dx + 'px ' + o.shadow.dy + 'px ' + o.shadow.blur + 'px ' + o.shadow.c;
      }
      if (o.border.w > 0) {
        sh += (sh ? ', ' : '') + 'inset 0 0 0 ' + o.border.w + 'px ' + o.border.c;
      }
      card.style.boxShadow = sh || 'none';
      var img = card.firstChild;
      img.style.objectPosition = (o.fx * 100) + '% ' + (o.fy * 100) + '%';
      img.style.filter = 'brightness(' + o.adj.br + '%) contrast(' + o.adj.ct + '%) saturate(' + o.adj.sa + '%)';
      img.style.transform = (o.flipX && o.flipY) ? 'scale(-1,-1)'
        : o.flipX ? 'scaleX(-1)' : o.flipY ? 'scaleY(-1)' : '';
    } else {
      renderTextBody(o, e.firstChild);
    }
  }

  function renderObjects() {
    var inner = $('#boardInner');
    inner.innerHTML = '';
    objEls = {};
    state.objects.forEach(function (o) {
      if (o.type === 'text' && !o.lines) reflowText(o);
      var e = buildObjectEl(o);
      objEls[o.id] = e;
      inner.appendChild(e);
      syncObject(o);
    });
  }

  function renderAll() {
    var board = $('#board');
    board.style.width = state.w + 'px';
    board.style.height = state.h + 'px';
    board.style.background = state.transparent ? 'transparent' : state.bg;
    board.style.backgroundImage = state.transparent
      ? 'linear-gradient(45deg,#eceae7 25%,transparent 25%,transparent 75%,#eceae7 75%),linear-gradient(45deg,#eceae7 25%,transparent 25%,transparent 75%,#eceae7 75%)'
      : '';
    board.style.backgroundSize = state.transparent ? '16px 16px' : '';
    board.style.backgroundPosition = state.transparent ? '0 0,8px 8px' : '';
    board.classList.toggle('is-grid', state.grid);

    renderObjects();
    renderLayers();
    renderInspector();
    drawOverlay();
    updateChrome();
  }

  /* ================================================================
   * 5. 视图 / 覆盖层
   * ================================================================ */

  function applyView() {
    var v = state.view;
    var board = $('#board');
    board.style.transform = 'translate(' + v.panX + 'px,' + v.panY + 'px) scale(' + v.zoom + ')';
    $('#zoomLabel').textContent = Math.round(v.zoom * 100) + '%';
    drawOverlay();
  }

  function fitView() {
    var wrap = $('#stageWrap');
    var rw = wrap.clientWidth, rh = wrap.clientHeight;
    if (!rw || !rh) return;
    var pad = 56;
    var z = Math.min((rw - pad * 2) / state.w, (rh - pad * 2) / state.h);
    z = clamp(z, 0.02, 2);
    state.view.zoom = z;
    state.view.panX = (rw - state.w * z) / 2;
    state.view.panY = (rh - state.h * z) / 2;
    applyView();
  }

  function zoomAt(cx, cy, factor) {
    var wrap = $('#stageWrap');
    var r = wrap.getBoundingClientRect();
    var z0 = state.view.zoom;
    var z1 = clamp(z0 * factor, 0.04, 8);
    if (z1 === z0) return;
    var px = cx - r.left, py = cy - r.top;
    state.view.panX = px - (px - state.view.panX) * (z1 / z0);
    state.view.panY = py - (py - state.view.panY) * (z1 / z0);
    state.view.zoom = z1;
    applyView();
  }

  function zoomCenter(factor) {
    var wrap = $('#stageWrap');
    var r = wrap.getBoundingClientRect();
    zoomAt(r.left + r.width / 2, r.top + r.height / 2, factor);
  }

  /** 屏幕坐标 → 画板坐标 */
  function toBoard(clientX, clientY) {
    var r = $('#stageWrap').getBoundingClientRect();
    var v = state.view;
    return {
      x: (clientX - r.left - v.panX) / v.zoom,
      y: (clientY - r.top - v.panY) / v.zoom
    };
  }

  function selectedObjects() {
    return state.objects.filter(function (o) { return state.sel.indexOf(o.id) >= 0; });
  }
  function movableSelection() {
    return selectedObjects().filter(function (o) { return !o.locked; });
  }
  function isSelected(id) { return state.sel.indexOf(id) >= 0; }

  function select(ids, additive) {
    if (additive) {
      var out = state.sel.slice();
      ids.forEach(function (id) {
        var i = out.indexOf(id);
        if (i >= 0) out.splice(i, 1); else out.push(id);
      });
      state.sel = out;
    } else {
      state.sel = ids.slice();
    }
    renderLayers();
    renderInspector();
    drawOverlay();
    updateChrome();
  }

  function boundsOf(objs) {
    if (!objs.length) return null;
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    objs.forEach(function (o) {
      var c = { x: o.x + o.w / 2, y: o.y + o.h / 2 };
      var rad = (o.rot || 0) * Math.PI / 180;
      var hw = o.w / 2, hh = o.h / 2;
      var corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
      corners.forEach(function (p) {
        var rx = p[0] * Math.cos(rad) - p[1] * Math.sin(rad) + c.x;
        var ry = p[0] * Math.sin(rad) + p[1] * Math.cos(rad) + c.y;
        if (rx < x0) x0 = rx;
        if (ry < y0) y0 = ry;
        if (rx > x1) x1 = rx;
        if (ry > y1) y1 = ry;
      });
    });
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  var guideState = { v: [], h: [] };
  var marqueeRect = null;

  function drawOverlay() {
    var ov = $('#overlay');
    var v = state.view;
    var html = '';

    function S(x, y) { return { x: v.panX + x * v.zoom, y: v.panY + y * v.zoom }; }

    var sel = selectedObjects();

    if (sel.length === 1) {
      var o = sel[0];
      var p = S(o.x, o.y);
      html += '<div class="sel-box" style="left:' + p.x + 'px;top:' + p.y + 'px;width:' +
        (o.w * v.zoom) + 'px;height:' + (o.h * v.zoom) + 'px;transform:rotate(' + (o.rot || 0) + 'deg)">' +
        '<div class="frame"></div>' +
        '<div class="rot-line"></div>' +
        '<div class="rot" data-dir="rot" title="拖动旋转（Shift 15°）"></div>' +
        ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map(function (d) {
          return '<div class="hd" data-dir="' + d + '"></div>';
        }).join('') +
        '</div>';
    } else if (sel.length > 1) {
      var b = boundsOf(sel);
      var p2 = S(b.x, b.y);
      html += '<div class="sel-box is-multi" style="left:' + p2.x + 'px;top:' + p2.y + 'px;width:' +
        (b.w * v.zoom) + 'px;height:' + (b.h * v.zoom) + 'px"><div class="frame"></div></div>';
    }

    guideState.v.forEach(function (x) {
      html += '<div class="guide v" style="left:' + S(x, 0).x + 'px"></div>';
    });
    guideState.h.forEach(function (y) {
      html += '<div class="guide h" style="top:' + S(0, y).y + 'px"></div>';
    });

    if (marqueeRect) {
      var q = S(marqueeRect.x, marqueeRect.y);
      html += '<div class="marquee" style="left:' + q.x + 'px;top:' + q.y + 'px;width:' +
        (marqueeRect.w * v.zoom) + 'px;height:' + (marqueeRect.h * v.zoom) + 'px"></div>';
    }

    ov.innerHTML = html;
  }

  function updateChrome() {
    $('#stageMeta').textContent = fmtSize(state.w, state.h) + ' px';
    $('#stageSel').textContent = state.sel.length
      ? (state.sel.length === 1
        ? (function () {
          var o = selectedObjects()[0];
          return (o.type === 'image' ? '图片' : '文字') + ' · ' + fmtSize(o.w, o.h);
        })()
        : state.sel.length + ' 个对象')
      : '未选中对象';
    $('#layerCount').textContent = state.objects.length;
    $('#exportDims').textContent = fmtSize(state.w * state.scale, state.h * state.scale) + ' px';
    $('#docW').value = Math.round(state.w);
    $('#docH').value = Math.round(state.h);
    $('#docBg').value = state.bg;
    $('#transChk').checked = state.transparent;
    var empty = state.objects.length === 0;
    $('#emptyState').classList.toggle('is-hide', !empty);
  }

  /* ================================================================
   * 6. 指针交互
   * ================================================================ */

  var drag = null;
  var spaceDown = false;

  function onPointerDown(e) {
    if (e.button === 2) return;
    var wrap = $('#stageWrap');

    // 平移
    if (state.tool === 'hand' || spaceDown || e.button === 1) {
      drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, px: state.view.panX, py: state.view.panY };
      bindDrag();
      e.preventDefault();
      return;
    }

    var handle = e.target.closest ? e.target.closest('[data-dir]') : null;
    var objEl = e.target.closest ? e.target.closest('.obj') : null;
    var pt = toBoard(e.clientX, e.clientY);

    // 手柄
    if (handle) {
      var o = selectedObjects()[0];
      if (!o || o.locked) return;
      var dir = handle.dataset.dir;
      if (dir === 'rot') {
        var cx = o.x + o.w / 2, cy = o.y + o.h / 2;
        drag = {
          mode: 'rotate', id: o.id,
          cx: cx, cy: cy,
          startAngle: Math.atan2(pt.y - cy, pt.x - cx),
          origRot: o.rot || 0,
          dirty: false
        };
      } else {
        drag = {
          mode: 'resize', id: o.id, dir: dir,
          start: pt,
          orig: { x: o.x, y: o.y, w: o.w, h: o.h, rot: o.rot || 0 },
          dirty: false
        };
      }
      bindDrag();
      e.preventDefault();
      return;
    }

    // 文字工具：点哪里加哪里（即使压在图片上）
    if (state.tool === 'text') {
      addTextAt(pt.x, pt.y);
      setTool('move');
      e.preventDefault();
      return;
    }

    // 对象
    if (objEl) {
      var id = objEl.dataset.id;
      var obj = state.objects.filter(function (x) { return x.id === id; })[0];
      if (!obj) return;

      if (e.shiftKey) {
        select([id], true);
      } else if (!isSelected(id)) {
        select([id], false);
      }

      if (obj.locked) { e.preventDefault(); return; }

      // Alt / 裁切工具 → 改取景
      if ((e.altKey || state.tool === 'crop') && obj.type === 'image') {
        drag = { mode: 'crop', id: id, start: pt, orig: { fx: obj.fx, fy: obj.fy }, dirty: false };
        bindDrag();
        e.preventDefault();
        return;
      }

      drag = {
        mode: 'move', id: id, start: pt,
        orig: movableSelection().map(function (x) { return { id: x.id, x: x.x, y: x.y }; }),
        dirty: false
      };
      bindDrag();
      e.preventDefault();
      return;
    }

    // 空白：框选
    if (!e.shiftKey) select([], false);
    drag = { mode: 'marquee', start: pt, dirty: false };
    bindDrag();
    e.preventDefault();
  }

  function bindDrag() {
    document.body.classList.add('is-dragging');
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
  }

  function onPointerMove(e) {
    if (!drag) return;

    if (drag.mode === 'pan') {
      state.view.panX = drag.px + (e.clientX - drag.sx);
      state.view.panY = drag.py + (e.clientY - drag.sy);
      applyView();
      return;
    }

    var pt = toBoard(e.clientX, e.clientY);

    if (drag.mode === 'move') {
      if (!drag.dirty) { commit(); drag.dirty = true; }
      var dx = pt.x - drag.start.x, dy = pt.y - drag.start.y;
      if (e.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0;
      }
      var moving = drag.orig.map(function (p) {
        return { id: p.id, x: p.x + dx, y: p.y + dy };
      });
      var boxes = moving.map(function (m) {
        var o = byId(m.id);
        return { x: m.x, y: m.y, w: o.w, h: o.h };
      });
      var snap = computeSnap(boxes, drag.orig.map(function (p) { return p.id; }));
      moving.forEach(function (m, i) {
        var o = byId(m.id);
        o.x = round2(m.x + snap.dx);
        o.y = round2(m.y + snap.dy);
        syncObject(o);
      });
      drawOverlay();
      updateChrome();
      return;
    }

    if (drag.mode === 'resize') {
      if (!drag.dirty) { commit(); drag.dirty = true; }
      var o2 = byId(drag.id);
      if (!o2) return;
      var d = drag.dir;
      var sgnX = d.indexOf('w') >= 0 ? -1 : d.indexOf('e') >= 0 ? 1 : 0;
      var sgnY = d.indexOf('n') >= 0 ? -1 : d.indexOf('s') >= 0 ? 1 : 0;
      var og = drag.orig;

      // 指针转到对象局部坐标（以中心为原点）
      var cx0 = og.x + og.w / 2, cy0 = og.y + og.h / 2;
      var rad = -og.rot * Math.PI / 180;
      var lx = (pt.x - cx0) * Math.cos(rad) - (pt.y - cy0) * Math.sin(rad);
      var ly = (pt.x - cx0) * Math.sin(rad) + (pt.y - cy0) * Math.cos(rad);

      var ax = sgnX ? -sgnX * og.w / 2 : 0;
      var ay = sgnY ? -sgnY * og.h / 2 : 0;

      var nw = sgnX ? Math.max(MIN_SIZE, Math.abs(lx - ax)) : og.w;
      var nh = sgnY ? Math.max(MIN_SIZE, Math.abs(ly - ay)) : og.h;

      if (e.shiftKey && sgnX && sgnY) {
        var k = Math.max(nw / og.w, nh / og.h);
        nw = og.w * k; nh = og.h * k;
      }
      if (o2.type === 'text') nh = og.h;   // 文字高度由排版决定

      // 新中心（局部，相对旧中心）
      var mLocalX = sgnX ? ax + sgnX * nw / 2 : 0;
      var mLocalY = sgnY ? ay + sgnY * nh / 2 : 0;

      var wr = og.rot * Math.PI / 180;
      var ncx = cx0 + (mLocalX * Math.cos(wr) - mLocalY * Math.sin(wr));
      var ncy = cy0 + (mLocalX * Math.sin(wr) + mLocalY * Math.cos(wr));

      o2.w = round2(nw);
      o2.h = round2(nh);
      o2.x = round2(ncx - nw / 2);
      o2.y = round2(ncy - nh / 2);

      if (o2.type === 'text') reflowText(o2);
      syncObject(o2);
      drawOverlay();
      updateChrome();
      return;
    }

    if (drag.mode === 'rotate') {
      if (!drag.dirty) { commit(); drag.dirty = true; }
      var o3 = byId(drag.id);
      if (!o3) return;
      var a = Math.atan2(pt.y - drag.cy, pt.x - drag.cx);
      var deg = (a - drag.startAngle) * 180 / Math.PI + drag.origRot;
      if (e.shiftKey) deg = Math.round(deg / 15) * 15;
      o3.rot = round2(deg);
      syncObject(o3);
      drawOverlay();
      updateChrome();
      return;
    }

    if (drag.mode === 'crop') {
      if (!drag.dirty) { commit(); drag.dirty = true; }
      var o4 = byId(drag.id);
      if (!o4 || o4.type !== 'image') return;
      var sc = Math.max(o4.w / o4.nw, o4.h / o4.nh);
      var availX = o4.nw * sc - o4.w;
      var availY = o4.nh * sc - o4.h;
      var dxr = pt.x - drag.start.x, dyr = pt.y - drag.start.y;
      if (availX > 0.5) o4.fx = clamp(drag.orig.fx - dxr / availX, 0, 1);
      if (availY > 0.5) o4.fy = clamp(drag.orig.fy - dyr / availY, 0, 1);
      syncObject(o4);
      drawOverlay();
      return;
    }

    if (drag.mode === 'marquee') {
      marqueeRect = {
        x: Math.min(drag.start.x, pt.x),
        y: Math.min(drag.start.y, pt.y),
        w: Math.abs(pt.x - drag.start.x),
        h: Math.abs(pt.y - drag.start.y)
      };
      drawOverlay();
      return;
    }
  }

  function onPointerUp() {
    if (!drag) return;
    if (drag.mode === 'marquee' && marqueeRect) {
      var m = marqueeRect;
      var hit = state.objects.filter(function (o) {
        if (o.hidden) return false;
        return !(o.x > m.x + m.w || o.x + o.w < m.x || o.y > m.y + m.h || o.y + o.h < m.y);
      }).map(function (o) { return o.id; });
      marqueeRect = null;
      if (hit.length) select(hit, false);
    }
    if (drag.mode === 'move' || drag.mode === 'resize' || drag.mode === 'crop' || drag.mode === 'rotate') {
      renderLayers();
      renderInspector();
    }
    drag = null;
    guideState.v = [];
    guideState.h = [];
    document.body.classList.remove('is-dragging');
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    drawOverlay();
    updateChrome();
  }

  function byId(id) {
    for (var i = 0; i < state.objects.length; i++) if (state.objects[i].id === id) return state.objects[i];
    return null;
  }

  /* 智能参考线：返回需要施加的位移与参考线位置 */
  function computeSnap(boxes, excludeIds) {
    var out = { dx: 0, dy: 0 };
    guideState.v = [];
    guideState.h = [];
    if (!state.snap || !boxes.length) return out;

    var v = state.view;
    var th = 7 / v.zoom;

    var xs = [0, state.w / 2, state.w];
    var ys = [0, state.h / 2, state.h];

    state.objects.forEach(function (o) {
      if (excludeIds.indexOf(o.id) >= 0 || o.hidden || o.rot) return;
      xs.push(o.x, o.x + o.w / 2, o.x + o.w);
      ys.push(o.y, o.y + o.h / 2, o.y + o.h);
    });

    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    boxes.forEach(function (b) {
      if (b.x < x0) x0 = b.x;
      if (b.y < y0) y0 = b.y;
      if (b.x + b.w > x1) x1 = b.x + b.w;
      if (b.y + b.h > y1) y1 = b.y + b.h;
    });

    var anchorsX = [x0, (x0 + x1) / 2, x1];
    var anchorsY = [y0, (y0 + y1) / 2, y1];

    var bestX = null, bestY = null;
    anchorsX.forEach(function (a) {
      xs.forEach(function (c) {
        var d = c - a;
        if (Math.abs(d) <= th && (!bestX || Math.abs(d) < Math.abs(bestX.d))) bestX = { d: d, at: c };
      });
    });
    anchorsY.forEach(function (a) {
      ys.forEach(function (c) {
        var d = c - a;
        if (Math.abs(d) <= th && (!bestY || Math.abs(d) < Math.abs(bestY.d))) bestY = { d: d, at: c };
      });
    });

    if (bestX) { out.dx = bestX.d; guideState.v.push(bestX.at); }
    if (bestY) { out.dy = bestY.d; guideState.h.push(bestY.at); }

    if (state.grid) {
      var gs = 20;
      if (!bestX) out.dx = Math.round(x0 / gs) * gs - x0;
      if (!bestY) out.dy = Math.round(y0 / gs) * gs - y0;
    }
    return out;
  }

  /* ================================================================
   * 7. 键盘
   * ================================================================ */

  function isTyping(e) {
    var t = e.target;
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  }

  function onKeyDown(e) {
    if (e.code === 'Space' && !isTyping(e)) {
      if (!spaceDown) { spaceDown = true; document.body.dataset.space = '1'; }
      e.preventDefault();
      return;
    }
    if (isTyping(e)) return;

    var meta = e.ctrlKey || e.metaKey;

    if (meta && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
      return;
    }
    if (meta && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    if (meta && e.key.toLowerCase() === 'a') { e.preventDefault(); select(state.objects.map(function (o) { return o.id; }), false); return; }
    if (meta && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateSel(); return; }
    if (meta && e.key.toLowerCase() === 'c') { doCopy(); return; }
    if (meta && e.key.toLowerCase() === 'v') { doPaste(); return; }
    if (meta && e.key === '0') { e.preventDefault(); fitView(); return; }
    if (meta && e.key === '1') { e.preventDefault(); state.view.zoom = 1; applyView(); return; }
    if (meta && (e.key === '=' || e.key === '+')) { e.preventDefault(); zoomCenter(1.2); return; }
    if (meta && e.key === '-') { e.preventDefault(); zoomCenter(1 / 1.2); return; }

    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSel(); return; }
    if (e.key === 'Escape') {
      if (state.tool !== 'move') setTool('move'); else select([], false);
      return;
    }

    if (!meta && !e.altKey) {
      var k = e.key.toLowerCase();
      if (k === 'v') { setTool('move'); return; }
      if (k === 'h') { setTool('hand'); return; }
      if (k === 't') { setTool('text'); return; }
      if (k === 'c') { setTool('crop'); return; }
    }

    if (/^Arrow/.test(e.key)) {
      e.preventDefault();
      var step = e.shiftKey ? 10 : 1;
      var dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
      var dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
      var movable = movableSelection();
      if (!movable.length) return;
      commitThrottled();
      movable.forEach(function (o) {
        o.x = round2(o.x + dx);
        o.y = round2(o.y + dy);
        syncObject(o);
      });
      drawOverlay();
      updateChrome();
    }
  }

  function onKeyUp(e) {
    if (e.code === 'Space') {
      spaceDown = false;
      delete document.body.dataset.space;
    }
  }

  function setTool(t) {
    state.tool = t;
    document.body.dataset.tool = t;
    document.querySelectorAll('.tool[data-tool]').forEach(function (b) {
      b.classList.toggle('is-on', b.dataset.tool === t);
    });
    var hints = {
      move: '拖动移动 · 端点缩放 · 顶部圆点旋转 · Alt 拖动改裁切',
      hand: '拖动平移画布 · 滚轮上下 · Ctrl+滚轮缩放',
      text: '在画板上点击即可添加文字',
      crop: '在图片上拖动，改变取景范围'
    };
    $('#footHint').textContent = hints[t] || '';
    drawOverlay();
  }

  function deleteSel() {
    if (!state.sel.length) return;
    commit();
    state.objects = state.objects.filter(function (o) { return state.sel.indexOf(o.id) < 0; });
    state.sel = [];
    renderAll();
    toast('已删除');
  }

  function duplicateSel() {
    if (!state.sel.length) return;
    commit();
    var copies = [];
    selectedObjects().forEach(function (o) {
      var c = JSON.parse(JSON.stringify(o));
      c.id = uid();
      c.x += 16; c.y += 16;
      c.name = o.name;
      if (o.type === 'image') imgCache[c.id] = imgCache[o.id];
      state.objects.push(c);
      copies.push(c.id);
    });
    state.sel = copies;
    renderAll();
    toast('已复制 ' + copies.length + ' 个对象');
  }

  function doCopy() {
    if (!state.sel.length) return;
    clipboard = JSON.stringify(selectedObjects());
    toast('已复制');
  }

  function doPaste() {
    if (!clipboard) return;
    var arr;
    try { arr = JSON.parse(clipboard); } catch (e) { return; }
    commit();
    var ids = [];
    arr.forEach(function (o) {
      o.id = uid();
      o.x += 20; o.y += 20;
      if (o.type === 'image') {
        // 位图按 src 重新加载
        var im = new Image();
        im.src = o.src;
        imgCache[o.id] = im;
      }
      state.objects.push(o);
      ids.push(o.id);
    });
    state.sel = ids;
    renderAll();
    toast('已粘贴');
  }

  /* ================================================================
   * 8. 图层面板
   * ================================================================ */

  function renderLayers() {
    var list = $('#layerList');
    var rows = [];

    for (var i = state.objects.length - 1; i >= 0; i--) {
      var o = state.objects[i];
      var selCls = isSelected(o.id) ? ' is-sel' : '';
      var hidCls = o.hidden ? ' is-hidden' : '';
      var thumb = o.type === 'image'
        ? '<img class="thumb" src="' + o.src + '" alt="">'
        : '<div class="thumb txt">T</div>';
      rows.push(
        '<div class="layer' + selCls + hidCls + '" data-id="' + o.id + '">' +
        thumb +
        '<span class="lname">' + esc(o.name || (o.type === 'image' ? '图片' : '文字')) + '</span>' +
        '<span class="lacts">' +
        '<button class="lbtn' + (o.hidden ? ' is-on' : '') + '" data-act="hide" title="显示/隐藏">' +
        '<svg viewBox="0 0 16 16">' + (o.hidden
          ? '<path d="M2 8s2.4-4 6-4 6 4 6 4-2.4 4-6 4-6-4-6-4z" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M2.5 2.5l11 11" stroke="currentColor" stroke-width="1.2"/>'
          : '<path d="M2 8s2.4-4 6-4 6 4 6 4-2.4 4-6 4-6-4-6-4z" fill="none" stroke="currentColor" stroke-width="1.2"/><circle cx="8" cy="8" r="1.7" fill="currentColor"/>') +
        '</svg></button>' +
        '<button class="lbtn' + (o.locked ? ' is-on' : '') + '" data-act="lock" title="锁定/解锁">' +
        '<svg viewBox="0 0 16 16">' + (o.locked
          ? '<rect x="3.5" y="7" width="9" height="6.5" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M5.6 7V5.2a2.4 2.4 0 0 1 4.8 0V7" fill="none" stroke="currentColor" stroke-width="1.2"/>'
          : '<rect x="3.5" y="7" width="9" height="6.5" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.2"/><path d="M5.6 7V5.2a2.4 2.4 0 0 1 4.8 0" fill="none" stroke="currentColor" stroke-width="1.2"/>') +
        '</svg></button>' +
        '</span>' +
        '</div>'
      );
    }
    list.innerHTML = rows.join('') || '<div class="insp-empty">还没有对象。放入图片或添加文字后会出现在这里。</div>';
  }

  /* 图层拖拽排序：列表自上而下 = 对象数组自后而前 */
  function bindLayerDrag() {
    var list = $('#layerList');
    var d = null;

    list.addEventListener('pointerdown', function (e) {
      if (e.button === 2 || e.target.closest('[data-act]')) return;
      var row = e.target.closest('.layer');
      if (!row) return;
      d = { id: row.dataset.id, row: row, y0: e.clientY, active: false, target: null };
    });

    window.addEventListener('pointermove', function (e) {
      if (!d) return;
      if (!d.active) {
        if (Math.abs(e.clientY - d.y0) < 5) return;
        d.active = true;
        d.row.classList.add('is-drag');
        list.classList.add('is-reordering');
        document.body.classList.add('is-dragging');
      }
      var rows = [].slice.call(list.querySelectorAll('.layer'));
      rows.forEach(function (r) { r.classList.remove('drop-before'); });
      var target = null;
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        if (r === d.row) continue;
        var b = r.getBoundingClientRect();
        if (e.clientY < b.top + b.height / 2) { target = r; break; }
      }
      if (target) target.classList.add('drop-before');
      d.target = target;
      e.preventDefault();
    });

    window.addEventListener('pointerup', function () {
      if (!d) return;
      var cur = d; d = null;
      list.classList.remove('is-reordering');
      document.body.classList.remove('is-dragging');
      cur.row.classList.remove('is-drag');
      list.querySelectorAll('.drop-before').forEach(function (r) { r.classList.remove('drop-before'); });
      if (!cur.active) return;

      var o = byId(cur.id);
      if (!o) return;
      commit();
      var arr = state.objects;
      arr.splice(arr.indexOf(o), 1);
      if (cur.target) {
        var t = byId(cur.target.dataset.id);
        var ti = arr.indexOf(t);
        arr.splice(ti + 1, 0, o);   // 列表中位于 t 之上 = 数组中位于 t 之后
      } else {
        arr.unshift(o);             // 拖到列表末尾 = 数组最底层
      }
      renderAll();
      toast('已调整层次');
    });
  }

  function onLayerClick(e) {
    var btn = e.target.closest('[data-act]');
    var row = e.target.closest('.layer');
    if (!row) return;
    var id = row.dataset.id;
    var o = byId(id);
    if (!o) return;

    if (btn) {
      commit();
      if (btn.dataset.act === 'hide') o.hidden = !o.hidden;
      if (btn.dataset.act === 'lock') o.locked = !o.locked;
      syncObject(o);
      renderLayers();
      drawOverlay();
      return;
    }
    if (e.shiftKey) select([id], true);
    else select([id], false);
  }

  /* ================================================================
   * 9. 属性面板
   * ================================================================ */

  function segRow(k, val, opts) {
    return '<div class="seg">' + opts.map(function (op) {
      return '<button type="button" data-k="' + k + '" data-v="' + op.v + '" class="' +
        (String(val) === String(op.v) ? 'is-on' : '') + '">' + op.n + '</button>';
    }).join('') + '</div>';
  }

  function sliderRow(label, k, val, min, max, step, unit) {
    return '<div class="slider-row"><div class="slider-head"><label>' + label +
      '</label><output>' + val + (unit || '') + '</output></div>' +
      '<input type="range" data-k="' + k + '" min="' + min + '" max="' + max + '" step="' + (step || 1) +
      '" value="' + val + '"></div>';
  }

  function numField(label, k, val, min, max, step, dp) {
    var v = typeof dp === 'number' ? (+val).toFixed(dp) : Math.round(val);
    return '<label class="field"><span>' + label + '</span><input class="input" type="number" data-k="' + k +
      '" value="' + v + '" min="' + (min == null ? -99999 : min) + '" max="' + (max == null ? 99999 : max) +
      '" step="' + (step || 1) + '"></label>';
  }

  function alignIcons() {
    return {
      left:    '<svg viewBox="0 0 16 16"><path d="M2 2v12" stroke="currentColor" stroke-width="1.4"/><rect x="4" y="3.5" width="9" height="3" fill="currentColor" opacity=".55"/><rect x="4" y="9.5" width="6" height="3" fill="currentColor" opacity=".55"/></svg>',
      cx:      '<svg viewBox="0 0 16 16"><path d="M8 2v12" stroke="currentColor" stroke-width="1.4"/><rect x="3" y="3.5" width="10" height="3" fill="currentColor" opacity=".55"/><rect x="5" y="9.5" width="6" height="3" fill="currentColor" opacity=".55"/></svg>',
      right:   '<svg viewBox="0 0 16 16"><path d="M14 2v12" stroke="currentColor" stroke-width="1.4"/><rect x="3" y="3.5" width="9" height="3" fill="currentColor" opacity=".55"/><rect x="6" y="9.5" width="6" height="3" fill="currentColor" opacity=".55"/></svg>',
      top:     '<svg viewBox="0 0 16 16"><path d="M2 2h12" stroke="currentColor" stroke-width="1.4"/><rect x="3.5" y="4" width="3" height="9" fill="currentColor" opacity=".55"/><rect x="9.5" y="4" width="3" height="6" fill="currentColor" opacity=".55"/></svg>',
      cy:      '<svg viewBox="0 0 16 16"><path d="M2 8h12" stroke="currentColor" stroke-width="1.4"/><rect x="3.5" y="3" width="3" height="10" fill="currentColor" opacity=".55"/><rect x="9.5" y="5" width="3" height="6" fill="currentColor" opacity=".55"/></svg>',
      bottom:  '<svg viewBox="0 0 16 16"><path d="M2 14h12" stroke="currentColor" stroke-width="1.4"/><rect x="3.5" y="3" width="3" height="9" fill="currentColor" opacity=".55"/><rect x="9.5" y="6" width="3" height="6" fill="currentColor" opacity=".55"/></svg>',
      dh:      '<svg viewBox="0 0 16 16"><rect x="1.5" y="5" width="3" height="6" fill="currentColor" opacity=".55"/><rect x="6.5" y="5" width="3" height="6" fill="currentColor" opacity=".55"/><rect x="11.5" y="5" width="3" height="6" fill="currentColor" opacity=".55"/></svg>',
      dv:      '<svg viewBox="0 0 16 16"><rect x="5" y="1.5" width="6" height="3" fill="currentColor" opacity=".55"/><rect x="5" y="6.5" width="6" height="3" fill="currentColor" opacity=".55"/><rect x="5" y="11.5" width="6" height="3" fill="currentColor" opacity=".55"/></svg>'
    };
  }

  function renderInspector() {
    var box = $('#inspector');
    var sel = selectedObjects();
    $('#inspHint').textContent = sel.length ? sel.length + ' 选' : '未选中';

    if (!sel.length) {
      box.innerHTML = '<div class="insp-empty">选中画板上的对象后，这里会出现它的属性。<br><br>' +
        '· 双击图片可让取景回中<br>· Alt 拖动图片可改裁切<br>· 右键不常用，快捷键更顺手</div>';
      return;
    }

    if (sel.length > 1) {
      var ic = alignIcons();
      box.innerHTML =
        '<div class="ig"><div class="ig-title">对齐<span>' + sel.length + ' 个对象</span></div>' +
        '<div class="align-grid">' +
        ['left', 'cx', 'right', 'top', 'cy', 'bottom'].map(function (k) {
          return '<button class="abtn" data-act="align" data-v="' + k + '" title="' + k + '">' + ic[k] + '</button>';
        }).join('') +
        '</div>' +
        '<div class="align-grid mt6">' +
        ['dh', 'dv'].map(function (k) {
          return '<button class="abtn" data-act="dist" data-v="' + k + '" title="' + (k === 'dh' ? '水平等距' : '垂直等距') + '">' + ic[k] + '</button>';
        }).join('') +
        '<button class="abtn" data-act="flip-h" title="水平翻转（换列）"><svg viewBox="0 0 16 16"><path d="M8 2v12" stroke="currentColor" stroke-width="1.2"/><path d="M6.5 4L2 8l4.5 4z" fill="currentColor" opacity=".55"/><path d="M9.5 4L14 8l-4.5 4z" fill="currentColor" opacity=".55"/></svg></button>' +
        '<button class="abtn" data-act="remove" title="删除"><svg viewBox="0 0 16 16"><path d="M3.5 5h9M6 5V3.6h4V5M5 5l.6 8h4.8l.6-8" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg></button>' +
        '</div></div>';
      return;
    }

    var o = sel[0];
    var html = '';

    html += '<input class="obj-name" data-k="name" value="' + esc(o.name || '') + '" placeholder="名称">';

    // 位置与尺寸
    html += '<div class="ig"><div class="ig-title">位置与尺寸</div>' +
      '<div class="xy-grid">' + numField('X', 'x', o.x) + numField('Y', 'y', o.y) + '</div>' +
      '<div class="xy-grid mt6">' + numField('宽', 'w', o.w, MIN_SIZE) + numField('高', 'h', o.h, MIN_SIZE) + '</div>' +
      '<div class="xy-grid mt6">' + numField('旋转', 'rot', o.rot || 0) + numField('不透明', 'op', o.op, 0, 1, 0.05, 2) + '</div>' +
      '<div class="ig-sub">对齐画板</div>' +
      '<div class="align-grid">' +
      ['left', 'cx', 'right', 'top', 'cy', 'bottom'].map(function (k) {
        return '<button class="abtn" data-act="align" data-v="' + k + '" title="对齐画板">' + alignIcons()[k] + '</button>';
      }).join('') +
      '</div>' +
      '</div>';

    if (o.type === 'image') {
      html += '<div class="ig"><div class="ig-title">裁切<span>' +
        '<button class="mini-btn" data-act="crop-reset" title="取景回中">回中</button></span></div>' +
        sliderRow('水平', 'fx', Math.round(o.fx * 100), 0, 100, 1, '%') +
        sliderRow('垂直', 'fy', Math.round(o.fy * 100), 0, 100, 1, '%') +
        '<div class="row2"><span class="mini-note" style="margin:0">原图 ' + o.nw + '×' + o.nh + '</span></div>' +
        '</div>';

      html += '<div class="ig"><div class="ig-title">外观</div>' +
        sliderRow('圆角', 'r', Math.round(o.r), 0, 200, 1, 'px') +
        sliderRow('描边', 'border.w', o.border.w, 0, 40, 1, 'px') +
        '<div class="row2"><label class="field"><span>色</span><input type="color" class="color" data-k="border.c" value="' + o.border.c + '"></label></div>' +
        '<div class="row2 mt6">' +
        '<button class="btn btn-quiet" data-act="flip-x" title="水平镜像">水平翻转</button>' +
        '<button class="btn btn-quiet" data-act="flip-y" title="垂直镜像">垂直翻转</button>' +
        '</div>' +
        '<button class="btn btn-quiet btn-block" data-act="replace" title="用另一张图替换这张">替换图片…</button>' +
        '<label class="chk mt6"><input type="checkbox" data-k="shadow.on"' + (o.shadow.on ? ' checked' : '') + '> 投影</label>' +
        (o.shadow.on ? (
          sliderRow('模糊', 'shadow.blur', o.shadow.blur, 0, 80, 1, 'px') +
          sliderRow('偏移 Y', 'shadow.dy', o.shadow.dy, -60, 60, 1, 'px')
        ) : '') +
        '</div>';

      html += '<div class="ig"><div class="ig-title">调整</div>' +
        sliderRow('亮度', 'adj.br', o.adj.br, 30, 170, 1, '%') +
        sliderRow('对比', 'adj.ct', o.adj.ct, 30, 200, 1, '%') +
        sliderRow('饱和', 'adj.sa', o.adj.sa, 0, 220, 1, '%') +
        '<button class="btn btn-quiet btn-block" data-act="adj-reset">还原</button>' +
        '</div>';
    } else {
      html += '<div class="ig"><div class="ig-title">文字</div>' +
        '<textarea class="textin" data-k="text" placeholder="输入文字…">' + esc(o.text) + '</textarea>' +
        '</div>';

      html += '<div class="ig"><div class="ig-title">字符</div>' +
        '<select class="input" data-k="font">' + FONTS.map(function (f) {
          return '<option value="' + f.v.replace(/"/g, '&quot;') + '"' + (f.v === o.font ? ' selected' : '') + '>' + f.n + '</option>';
        }).join('') + '</select>' +
        '<div class="xy-grid mt6">' + numField('字号', 'size', o.size, 6) + numField('字重', 'weight', o.weight, 100, 900) + '</div>' +
        '<div class="xy-grid mt6">' + numField('行距', 'lh', o.lh, 0.6) + numField('字距', 'ls', o.ls) + '</div>' +
        '<div class="row2 mt6">' +
        '<label class="field"><span>色</span><input type="color" class="color" data-k="color" value="' + o.color + '"></label>' +
        '</div>' +
        '<div class="mt6">' + segRow('align', o.align, [
          { v: 'left', n: '左' }, { v: 'center', n: '中' }, { v: 'right', n: '右' }
        ]) + '</div>' +
        '<div class="swatches mt6">' + ['#1c1917', '#ffffff', '#ff5c00', '#1f7af0', '#e11d48', '#8b8681'].map(function (c) {
          return '<button class="sw-dot" data-act="color" data-v="' + c + '" style="background:' + c + '"></button>';
        }).join('') + '</div>' +
        '<label class="chk mt6"><input type="checkbox" data-k="shadow.on"' + (o.shadow.on ? ' checked' : '') + '> 文字投影</label>' +
        '</div>';
    }

    html += '<div class="ig"><div class="ig-title">排列</div>' +
      '<div class="align-grid three">' +
      '<button class="abtn" data-act="order" data-v="front" title="置于顶层">顶</button>' +
      '<button class="abtn" data-act="order" data-v="up" title="上移一层">上</button>' +
      '<button class="abtn" data-act="order" data-v="down" title="下移一层">下</button>' +
      '</div>' +
      '<div class="align-grid three mt6">' +
      '<button class="abtn" data-act="order" data-v="back" title="置于底层">底</button>' +
      '<button class="abtn" data-act="dup" title="复制 (Ctrl+D)">复制</button>' +
      '<button class="abtn" data-act="remove" title="删除 (Delete)">删除</button>' +
      '</div></div>';

    box.innerHTML = html;
  }

  /* 属性修改 */
  function applyProp(k, v) {
    selectedObjects().forEach(function (o) {
      if (o.type === 'image' && (k === 'fx' || k === 'fy')) {
        o[k] = clamp(v / 100, 0, 1);
      } else if (k === 'op') {
        o.op = clamp(v, 0, 1);
      } else if (k === 'w' || k === 'h') {
        o[k] = Math.max(MIN_SIZE, v);
        if (o.type === 'text' && k === 'w') reflowText(o);
      } else if (k === 'weight') {
        o.weight = clamp(Math.round(v / 100) * 100, 100, 900);
      } else {
        setPath(o, k, v);
      }
      if (o.type === 'text' && /^(text|size|font|weight|lh|ls|w)$/.test(k)) reflowText(o);
      syncObject(o);
    });
    drawOverlay();
    updateChrome();
    if (state.sel.length) renderLayers();
  }

  function alignSel(kind) {
    var sel = selectedObjects();
    if (!sel.length) return;
    commit();
    var b = sel.length === 1 ? { x: 0, y: 0, w: state.w, h: state.h } : boundsOf(sel);
    sel.forEach(function (o) {
      var ob = boundsOf([o]);
      if (kind === 'left') o.x += b.x - ob.x;
      if (kind === 'right') o.x += (b.x + b.w) - (ob.x + ob.w);
      if (kind === 'cx') o.x += (b.x + b.w / 2) - (ob.x + ob.w / 2);
      if (kind === 'top') o.y += b.y - ob.y;
      if (kind === 'bottom') o.y += (b.y + b.h) - (ob.y + ob.h);
      if (kind === 'cy') o.y += (b.y + b.h / 2) - (ob.y + ob.h / 2);
      o.x = round2(o.x); o.y = round2(o.y);
      syncObject(o);
    });
    drawOverlay();
    updateChrome();
  }

  function distributeSel(axis) {
    var sel = selectedObjects();
    if (sel.length < 3) { toast('至少选中 3 个对象才能等距分布'); return; }

    var arr = sel.map(function (o) { return { o: o, b: boundsOf([o]) }; });
    arr.sort(function (a, b) { return axis === 'dh' ? a.b.x - b.b.x : a.b.y - b.b.y; });

    var first = arr[0].b, last = arr[arr.length - 1].b;
    var total = axis === 'dh' ? (last.x + last.w) - first.x : (last.y + last.h) - first.y;
    var used = arr.reduce(function (s, it) { return s + (axis === 'dh' ? it.b.w : it.b.h); }, 0);
    var gap = (total - used) / (arr.length - 1);
    if (gap < 0) { toast('对象已经重叠，先分散开再等距'); return; }

    commit();
    var cur = axis === 'dh' ? first.x : first.y;
    arr.forEach(function (it) {
      if (axis === 'dh') it.o.x = round2(it.o.x + (cur - it.b.x));
      else it.o.y = round2(it.o.y + (cur - it.b.y));
      cur += (axis === 'dh' ? it.b.w : it.b.h) + gap;
      syncObject(it.o);
    });
    drawOverlay();
    updateChrome();
    toast('已等距分布');
  }

  function orderSel(kind) {
    var sel = selectedObjects();
    if (!sel.length) return;
    commit();
    var all = state.objects;
    sel.forEach(function (o) {
      var i = all.indexOf(o);
      all.splice(i, 1);
      if (kind === 'front') all.push(o);
      else if (kind === 'back') all.unshift(o);
      else if (kind === 'up') all.splice(Math.min(all.length, i + 1), 0, o);
      else all.splice(Math.max(0, i - 1), 0, o);
    });
    renderObjects();
    renderLayers();
    drawOverlay();
  }

  function onInspectorInput(e) {
    var t = e.target;
    var k = t.dataset.k;
    if (!k) return;
    var v;
    if (t.type === 'checkbox') v = t.checked;
    else if (t.type === 'number' || t.type === 'range') v = parseFloat(t.value);
    else v = t.value;
    if (typeof v === 'number' && !isFinite(v)) return;

    applyProp(k, v);

    // 更新滑块旁的数值
    if (t.type === 'range') {
      var out = t.parentElement.querySelector('output');
      if (out) {
        var unit = /(px|%)$/.test(out.textContent) ? out.textContent.replace(/^[\-\d.]+/, '') : '';
        out.textContent = Math.round(v) + unit;
      }
    }
    if (k === 'shadow.on') renderInspector();
    if (k === 'name') renderLayers();

    // 文字重排后高度会变，同步回填数值
    if (k === 'text' || k === 'size' || k === 'lh' || k === 'w' || k === 'font' || k === 'weight') {
      var cur = selectedObjects()[0];
      var hField = document.querySelector('#inspector [data-k="h"]');
      if (cur && hField) hField.value = Math.round(cur.h);
    }
  }

  function onInspectorClick(e) {
    var b = e.target.closest('[data-act]');
    if (!b) return;
    var act = b.dataset.act;
    var v = b.dataset.v;

    if (act === 'align') { alignSel(v); return; }
    if (act === 'dist') { distributeSel(v); return; }
    if (act === 'order') { orderSel(v); return; }
    if (act === 'dup') { duplicateSel(); return; }
    if (act === 'remove') { deleteSel(); return; }
    if (act === 'flip-x' || act === 'flip-y') {
      commit();
      selectedObjects().forEach(function (o) {
        if (o.type !== 'image') return;
        if (act === 'flip-x') o.flipX = !o.flipX; else o.flipY = !o.flipY;
        syncObject(o);
      });
      return;
    }
    if (act === 'replace') {
      var cur = selectedObjects()[0];
      if (!cur || cur.type !== 'image') { toast('选中一张图片再替换'); return; }
      replaceId = cur.id;
      $('#fileInput').click();
      return;
    }
    if (act === 'crop-reset') {
      commit();
      selectedObjects().forEach(function (o) { if (o.type === 'image') { o.fx = 0.5; o.fy = 0.5; syncObject(o); } });
      renderInspector();
      return;
    }
    if (act === 'adj-reset') {
      commit();
      selectedObjects().forEach(function (o) {
        if (o.type === 'image') { o.adj = { br: 100, ct: 100, sa: 100 }; syncObject(o); }
      });
      renderInspector();
      return;
    }
    if (act === 'color') {
      commit();
      selectedObjects().forEach(function (o) { o.color = v; syncObject(o); });
      renderInspector();
      return;
    }
    // seg 按钮（data-k + data-v）
    var k = b.dataset.k;
    if (k) {
      commit();
      applyProp(k, v);
      var seg = b.parentElement;
      seg.querySelectorAll('button').forEach(function (x) { x.classList.toggle('is-on', x === b); });
    }
  }

  /* ================================================================
   * 10. 导出
   * ================================================================ */

  function roundRectPath(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  function drawImageObj(ctx, o) {
    var im = imgCache[o.id];
    ctx.save();
    ctx.globalAlpha = o.op;
    ctx.translate(o.x + o.w / 2, o.y + o.h / 2);
    if (o.rot) ctx.rotate(o.rot * Math.PI / 180);
    var hw = o.w / 2, hh = o.h / 2;

    if (o.shadow.on) {
      ctx.save();
      ctx.shadowColor = o.shadow.c;
      ctx.shadowBlur = o.shadow.blur;
      ctx.shadowOffsetX = o.shadow.dx;
      ctx.shadowOffsetY = o.shadow.dy;
      ctx.fillStyle = '#ffffff';
      roundRectPath(ctx, -hw, -hh, o.w, o.h, o.r);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    roundRectPath(ctx, -hw, -hh, o.w, o.h, o.r);
    ctx.clip();
    if (im && im.width) {
      var sc = Math.max(o.w / o.nw, o.h / o.nh);
      var sw = Math.min(o.nw, o.w / sc);
      var sh = Math.min(o.nh, o.h / sc);
      var sx = (o.nw - sw) * o.fx;
      var sy = (o.nh - sh) * o.fy;
      ctx.imageSmoothingQuality = 'high';
      ctx.filter = 'brightness(' + o.adj.br + '%) contrast(' + o.adj.ct + '%) saturate(' + o.adj.sa + '%)';
      try {
        if (o.flipX || o.flipY) {
          ctx.translate(-hw, -hh);
          ctx.scale(o.flipX ? -1 : 1, o.flipY ? -1 : 1);
          ctx.drawImage(im, sx, sy, sw, sh, o.flipX ? -o.w : 0, o.flipY ? -o.h : 0, o.w, o.h);
        } else {
          ctx.drawImage(im, sx, sy, sw, sh, -hw, -hh, o.w, o.h);
        }
      } catch (e) {}
      ctx.filter = 'none';
    }
    ctx.restore();

    if (o.border.w > 0) {
      var bw = o.border.w;
      ctx.lineWidth = bw;
      ctx.strokeStyle = o.border.c;
      roundRectPath(ctx, -hw + bw / 2, -hh + bw / 2, o.w - bw, o.h - bw, Math.max(0, o.r - bw / 2));
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTextObj(ctx, o) {
    var lh = o.size * o.lh;
    ctx.save();
    ctx.globalAlpha = o.op;
    ctx.translate(o.x + o.w / 2, o.y + o.h / 2);
    if (o.rot) ctx.rotate(o.rot * Math.PI / 180);
    ctx.font = fontStr(o);
    try { ctx.letterSpacing = (o.ls || 0) + 'px'; } catch (e) {}
    ctx.textBaseline = 'middle';
    ctx.textAlign = o.align === 'center' ? 'center' : o.align === 'right' ? 'right' : 'left';
    ctx.fillStyle = o.color;
    if (o.shadow.on) {
      ctx.shadowColor = o.shadow.c;
      ctx.shadowBlur = o.shadow.blur;
      ctx.shadowOffsetX = o.shadow.dx;
      ctx.shadowOffsetY = o.shadow.dy;
    }
    var tx = o.align === 'center' ? 0 : o.align === 'right' ? o.w / 2 : -o.w / 2;
    for (var i = 0; i < o.lines.length; i++) {
      if (!o.lines[i]) continue;
      ctx.fillText(o.lines[i], tx, -o.h / 2 + (i + 0.5) * lh);
    }
    try { ctx.letterSpacing = '0px'; } catch (e) {}
    ctx.restore();
  }

  function renderCanvas(scale, forceBg) {
    var cv = document.createElement('canvas');
    cv.width = Math.round(state.w * scale);
    cv.height = Math.round(state.h * scale);
    var ctx = cv.getContext('2d');

    if (!state.transparent || forceBg) {
      ctx.fillStyle = state.transparent ? '#ffffff' : state.bg;
      ctx.fillRect(0, 0, cv.width, cv.height);
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, state.w, state.h);
    ctx.clip();

    state.objects.forEach(function (o) {
      if (o.hidden) return;
      if (o.type === 'image') drawImageObj(ctx, o);
      else drawTextObj(ctx, o);
    });
    ctx.restore();
    return cv;
  }

  function bytesOf(str) {
    var a = new Uint8Array(str.length);
    for (var i = 0; i < str.length; i++) a[i] = str.charCodeAt(i) & 0xff;
    return a;
  }

  function buildPDF(canvas) {
    var w = canvas.width, h = canvas.height;
    var dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    var bin = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
    var img = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) img[i] = bin.charCodeAt(i);

    var parts = [], len = 0;
    function push(d) {
      var u = typeof d === 'string' ? bytesOf(d) : d;
      parts.push(u);
      len += u.length;
      return len;
    }

    var offsets = {};
    push('%PDF-1.4\n');
    push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

    offsets[1] = len;
    push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    offsets[2] = len;
    push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
    offsets[3] = len;
    push('3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + w + ' ' + h +
      '] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n');
    offsets[4] = len;
    push('4 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + w + ' /Height ' + h +
      ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + img.length + ' >>\nstream\n');
    push(img);
    push('\nendstream\nendobj\n');

    var content = 'q\n' + w + ' 0 0 ' + h + ' 0 0 cm\n/Im0 Do\nQ\n';
    offsets[5] = len;
    push('5 0 obj\n<< /Length ' + content.length + ' >>\nstream\n' + content + 'endstream\nendobj\n');

    var xref = len;
    var s = 'xref\n0 6\n0000000000 65535 f \n';
    for (var k = 1; k <= 5; k++) {
      s += ('0000000000' + offsets[k]).slice(-10) + ' 00000 n \n';
    }
    s += 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
    push(s);

    return new Blob(parts, { type: 'application/pdf' });
  }

  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(url);
      a.remove();
    }, 1500);
  }

  function stamp() {
    var d = new Date();
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
  }

  function exportImage() {
    if (!state.objects.length) { toast('先放入图片再导出'); return; }

    var scale = state.scale;
    var cap = Math.min(MAX_EXPORT / state.w, MAX_EXPORT / state.h);
    var capped = false;
    if (scale > cap) { scale = Math.max(1, Math.floor(cap * 10) / 10); capped = true; }

    var name = '拼图台-' + Math.round(state.w) + 'x' + Math.round(state.h) + '-' + stamp();

    if (state.fmt === 'pdf') {
      var cvp = renderCanvas(Math.min(scale, 3), true);
      download(buildPDF(cvp), name + '.pdf');
      toast('已导出 PDF · ' + cvp.width + '×' + cvp.height);
      return;
    }

    var cv = renderCanvas(scale);
    var mime = state.fmt === 'jpeg' ? 'image/jpeg' : 'image/png';
    var ext = state.fmt === 'jpeg' ? 'jpg' : 'png';

    cv.toBlob(function (blob) {
      if (!blob) { toast('导出失败，请降低倍率'); return; }
      download(blob, name + '.' + ext);
      toast((capped ? '尺寸过大，按 ' + scale + '× 导出 · ' : '已导出 ') + cv.width + ' × ' + cv.height);
    }, mime, 0.94);
  }

  /* ================================================================
   * 文字对象
   * ================================================================ */

  function addTextAt(x, y) {
    commit();
    var size = Math.round(clamp(state.w / 12, 24, 132));
    var o = {
      id: uid(), type: 'text', name: '文字',
      text: '输入标题',
      x: 0, y: 0, w: Math.round(state.w * 0.66), rot: 0,
      font: FONTS[0].v, size: size, weight: 700, color: '#1c1917',
      align: 'left', lh: 1.3, ls: 0,
      shadow: { on: false, blur: 12, dx: 0, dy: 4, c: 'rgba(0,0,0,.35)' },
      op: 1, locked: false, hidden: false
    };
    reflowText(o);
    o.x = round2(clamp(x - o.w / 2, 0, state.w - o.w));
    o.y = round2(clamp(y - o.h / 2, 0, state.h - o.h));
    state.objects.push(o);
    state.sel = [o.id];
    renderAll();
    setTool('move');
    var ta = $('#inspector textarea');
    if (ta) { ta.focus(); ta.select(); }
    toast('文字已添加，在右侧输入内容');
  }

  function addTextCenter() {
    addTextAt(state.w / 2, state.h / 2);
  }

  /* ================================================================
   * 填充示例图片
   * ================================================================ */

  function makeDemoImage(w, h, c1, c2, idx) {
    var cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    var ctx = cv.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, w * 0.9, h);
    g.addColorStop(0, c1);
    g.addColorStop(1, c2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    ctx.globalAlpha = 0.16;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(w * (0.25 + (idx % 3) * 0.2), h * 0.3, Math.min(w, h) * 0.32, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 0.1;
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(w * 0.75, h * 0.78, Math.min(w, h) * 0.38, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 1;
    return cv.toDataURL('image/jpeg', 0.9);
  }

  function loadDemo() {
    var specs = [
      [1400, 933, '#1f4e6b', '#5aa6d8'],
      [900, 1350, '#7a2f12', '#e08a45'],
      [1200, 1200, '#1d5c3f', '#5fbf92'],
      [1600, 800, '#3b2255', '#8f6bbd'],
      [1000, 1400, '#6b5a10', '#d8bb52'],
      [1300, 900, '#5c1c2e', '#d0607c'],
      [1100, 1100, '#1a4a55', '#54a7b8'],
      [1500, 1000, '#403c14', '#a8a03c'],
      [960, 1280, '#2c2a4a', '#7d78b8']
    ];
    var urls = specs.map(function (s, i) { return makeDemoImage(s[0], s[1], s[2], s[3], i); });
    Promise.all(urls.map(loadImage)).then(function (ims) {
      state.objects = [];
      imgCache = {};
      ims.forEach(function (im, i) {
        var o = makeImageObj(im, '示例 ' + (i + 1), im.src);
        state.objects.push(o);
      });
      renderAll();
      autoLayout(true);
      fitView();
      toast('已载入 9 张示例图');
    });
  }

  /* ================================================================
   * 初始化 / 绑定
   * ================================================================ */

  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-show'); }, 2000);
  }

  function bindDoc() {
    var sel = $('#preset');
    sel.innerHTML = PRESETS.map(function (p) {
      return '<option value="' + p.id + '">' + p.label + '</option>';
    }).join('');

    function setDoc(w, h, keepPreset) {
      state.w = clamp(Math.round(w), 64, 8000);
      state.h = clamp(Math.round(h), 64, 8000);
      if (!keepPreset) sel.value = 'custom';
      if (countImages()) autoLayout(true);
      renderAll();
      fitView();
    }

    sel.addEventListener('change', function () {
      var p = PRESETS.filter(function (x) { return x.id === sel.value; })[0];
      if (!p || p.id === 'custom') return;
      commit();
      setDoc(p.w, p.h, true);
    });

    $('#docW').addEventListener('change', function () {
      commit();
      setDoc(parseFloat(this.value) || state.w, state.h);
    });
    $('#docH').addEventListener('change', function () {
      commit();
      setDoc(state.w, parseFloat(this.value) || state.h);
    });
    $('#swapBtn').addEventListener('click', function () {
      commit();
      setDoc(state.h, state.w, true);
      sel.value = 'custom';
    });
    $('#docBg').addEventListener('input', function () {
      commitThrottled();
      state.bg = this.value;
      state.transparent = false;
      $('#transChk').checked = false;
      $('#board').style.background = state.bg;
    });
    $('#transChk').addEventListener('change', function () {
      commit();
      state.transparent = this.checked;
      renderAll();
    });
  }

  function bindSliders() {
    function bind(id, key, outId, unit) {
      var inp = $('#' + id);
      var out = $('#' + outId);
      inp.value = state[key];
      inp.addEventListener('pointerdown', function () { commit(); });
      inp.addEventListener('input', function () {
        state[key] = parseFloat(this.value);
        out.textContent = this.value + unit;
        if (key === 'radius') {
          state.objects.forEach(function (o) { if (o.type === 'image') { o.r = state.radius; syncObject(o); } });
          drawOverlay();
        } else if (countImages()) {
          autoLayout(true);
        }
      });
    }
    bind('margin', 'margin', 'marginOut', '');
    bind('gutter', 'gutter', 'gutterOut', '');
    bind('radius', 'radius', 'radiusOut', '');

    $('#shadowChk').addEventListener('change', function () {
      commit();
      state.shadow = this.checked;
      state.objects.forEach(function (o) {
        if (o.type === 'image') { o.shadow.on = state.shadow; syncObject(o); }
      });
    });
    $('#gridChk').addEventListener('change', function () {
      state.grid = this.checked;
      $('#board').classList.toggle('is-grid', state.grid);
    });
    $('#snapChk').addEventListener('change', function () {
      state.snap = this.checked;
      toast(this.checked ? '智能参考线已开启' : '智能参考线已关闭');
    });
  }

  function bindLayouts() {
    var box = $('#layoutList');
    box.innerHTML = LAYOUTS.map(function (l) {
      var ico = l.ico.map(function (r) {
        var rot = r[4] || 0;
        return '<i style="left:' + r[0] + 'px;top:' + r[1] + 'px;width:' + r[2] + 'px;height:' + r[3] + 'px;' +
          (rot ? 'transform:rotate(' + rot + 'deg);' : '') + '"></i>';
      }).join('');
      return '<button type="button" class="layout-btn' + (state.layout === l.key ? ' is-on' : '') +
        '" data-layout="' + l.key + '"><span class="ico">' + ico + '</span><span>' + l.name + '</span></button>';
    }).join('');

    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-layout]');
      if (!b) return;
      commit();
      state.layout = b.dataset.layout;
      box.querySelectorAll('.layout-btn').forEach(function (x) {
        x.classList.toggle('is-on', x === b);
      });
      autoLayout();
    });
  }

  function swatchBars(layout, barColor) {
    var P = 8, A = 100 - P * 2;
    function cell(x, y, w, h, rot) {
      var st = 'left:' + (P + x * A / 100) + '%;top:' + (P + y * A / 100) + '%;' +
        'width:' + (w * A / 100) + '%;height:' + (h * A / 100) + '%;';
      if (rot) st += 'transform:rotate(' + rot + 'deg);';
      return '<b style="' + st + '"></b>';
    }
    var map = {
      rows:     [[0, 0, 100, 30], [0, 35, 100, 30], [0, 70, 100, 30]],
      hero:     [[0, 0, 62, 100], [66, 0, 34, 45], [66, 55, 34, 45]],
      grid:     [[0, 0, 47, 47], [53, 0, 47, 47], [0, 53, 47, 47], [53, 53, 47, 47]],
      masonry:  [[0, 0, 30, 60], [0, 65, 30, 35], [35, 0, 30, 36], [35, 41, 30, 59],
                 [70, 0, 30, 50], [70, 55, 30, 45]],
      scatter:  [[0, 8, 44, 40, 6], [50, 0, 44, 38, -7], [6, 56, 40, 36, -5], [50, 50, 44, 42, 5]]
    };
    var arr = map[layout] || [[0, 0, 42, 100], [47, 0, 53, 45], [47, 55, 24, 45], [73, 55, 27, 45]];
    return arr.map(function (r) {
      var html = cell(r[0], r[1], r[2], r[3], r[4]);
      return html.replace('<b style="', '<b style="background:' + barColor + ';');
    }).join('');
  }

  function hexLum(hex) {
    var h = hex.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var r = parseInt(h.slice(0, 2), 16) / 255;
    var g = parseInt(h.slice(2, 4), 16) / 255;
    var b = parseInt(h.slice(4, 6), 16) / 255;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function bindStyles() {
    var box = $('#styleList');
    box.innerHTML = STYLES.map(function (s, i) {
      var bar = hexLum(s.bg) > 0.5 ? 'rgba(28,25,23,.26)' : 'rgba(255,255,255,.38)';
      return '<button type="button" class="style-btn" data-style="' + i + '">' +
        '<span class="sw" style="background:' + s.bg + '">' + swatchBars(s.layout, bar) + '</span>' +
        '<span>' + s.name + '</span></button>';
    }).join('');

    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-style]');
      if (!b) return;
      var s = STYLES[+b.dataset.style];
      commit();
      state.bg = s.bg;
      state.transparent = false;
      state.margin = s.margin;
      state.gutter = s.gutter;
      state.radius = s.radius;
      state.shadow = s.shadow;
      state.layout = s.layout;
      $('#transChk').checked = false;
      $('#margin').value = s.margin; $('#marginOut').textContent = s.margin;
      $('#gutter').value = s.gutter; $('#gutterOut').textContent = s.gutter;
      $('#radius').value = s.radius; $('#radiusOut').textContent = s.radius;
      $('#shadowChk').checked = s.shadow;
      document.querySelectorAll('.layout-btn').forEach(function (x) {
        x.classList.toggle('is-on', x.dataset.layout === s.layout);
      });
      box.querySelectorAll('.style-btn').forEach(function (x) {
        x.classList.toggle('is-on', x === b);
      });
      renderAll();
      autoLayout(true);
      toast('已套用「' + s.name + '」');
    });
  }

  function bindExport() {
    $('#scaleSeg').addEventListener('click', function (e) {
      var b = e.target.closest('[data-scale]');
      if (!b) return;
      state.scale = parseInt(b.dataset.scale, 10);
      this.querySelectorAll('button').forEach(function (x) { x.classList.toggle('is-on', x === b); });
      updateChrome();
    });
    $('#fmtSeg').addEventListener('click', function (e) {
      var b = e.target.closest('[data-fmt]');
      if (!b) return;
      state.fmt = b.dataset.fmt;
      this.querySelectorAll('button').forEach(function (x) { x.classList.toggle('is-on', x === b); });
    });
    $('#exportBtn').addEventListener('click', exportImage);
    $('#exportBtn2').addEventListener('click', exportImage);
  }

  function bindStage() {
    var wrap = $('#stageWrap');
    wrap.addEventListener('pointerdown', onPointerDown);

    wrap.addEventListener('wheel', function (e) {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        zoomAt(e.clientX, e.clientY, Math.pow(0.9985, e.deltaY));
      } else {
        e.preventDefault();
        state.view.panX -= e.deltaX;
        state.view.panY -= e.deltaY;
        applyView();
      }
    }, { passive: false });

    wrap.addEventListener('dblclick', function (e) {
      var el = e.target.closest('.obj');
      if (!el) return;
      var o = byId(el.dataset.id);
      if (!o) return;
      if (o.type === 'image') {
        commit();
        o.fx = 0.5; o.fy = 0.5;
        syncObject(o);
        renderInspector();
        toast('取景已回中');
      } else {
        var ta = $('#inspector textarea');
        if (ta) { ta.focus(); ta.select(); }
      }
    });

    // 拖放上传
    ['dragenter', 'dragover'].forEach(function (ev) {
      wrap.addEventListener(ev, function (e) {
        e.preventDefault();
        $('#dropZone').classList.add('is-over');
      });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      wrap.addEventListener(ev, function (e) {
        if (ev === 'dragleave' && e.relatedTarget && wrap.contains(e.relatedTarget)) return;
        $('#dropZone').classList.remove('is-over');
      });
    });
    wrap.addEventListener('drop', function (e) {
      e.preventDefault();
      if (e.dataTransfer && e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
    });

    window.addEventListener('paste', function (e) {
      if (isTyping(e)) return;
      var items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      var files = [];
      for (var i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') === 0) {
          var f = items[i].getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length) { e.preventDefault(); addFiles(files); }
    });

    window.addEventListener('resize', function () {
      var wrap = $('#stageWrap');
      var rw = wrap.clientWidth, rh = wrap.clientHeight;
      if (!rw || !rh) return;
      var fitZ = Math.min((rw - 112) / state.w, (rh - 112) / state.h);
      if (!state.objects.length || state.view.zoom > fitZ + 0.001) { fitView(); return; }
      // 保持缩放，仅重新居中
      state.view.panX = (rw - state.w * state.view.zoom) / 2;
      state.view.panY = (rh - state.h * state.view.zoom) / 2;
      applyView();
    });
  }

  function init() {
    // 画板下拉 + 三个滑块
    bindDoc();
    bindSliders();
    bindLayouts();
    bindStyles();
    bindExport();
    bindStage();

    $('#layerList').addEventListener('click', onLayerClick);
    bindLayerDrag();
    var insp = $('#inspector');
    insp.addEventListener('input', onInspectorInput);
    insp.addEventListener('change', onInspectorInput);
    insp.addEventListener('click', onInspectorClick);
    insp.addEventListener('pointerdown', function (e) {
      if (e.target.matches('input,textarea,select')) commit();
    });

    $('#addBtn').addEventListener('click', function () { $('#fileInput').click(); });
    $('#pickBtn').addEventListener('click', function () { $('#fileInput').click(); });
    $('#fileInput').addEventListener('change', function () {
      if (!this.files.length) { replaceId = null; return; }
      if (replaceId) replaceWith(this.files[0]);
      else addFiles(this.files);
      this.value = '';
    });
    $('#demoBtn').addEventListener('click', loadDemo);
    $('#demoBtn2').addEventListener('click', loadDemo);
    $('#reflowBtn').addEventListener('click', function () { commit(); autoLayout(); });
    $('#shuffleBtn').addEventListener('click', function () {
      commit();
      state.seed = (state.seed + 1) % 9973;
      // 打乱顺序再排一次
      var imgs = state.objects.filter(function (o) { return o.type === 'image'; });
      var arr = imgs.slice();
      for (var i = arr.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
      }
      var others = state.objects.filter(function (o) { return o.type !== 'image'; });
      state.objects = arr.concat(others);
      autoLayout();
    });

    $('#undoBtn').addEventListener('click', undo);
    $('#redoBtn').addEventListener('click', redo);

    document.querySelectorAll('.tool[data-tool]').forEach(function (b) {
      b.addEventListener('click', function () { setTool(b.dataset.tool); });
    });

    $('#zoomIn').addEventListener('click', function () { zoomCenter(1.2); });
    $('#zoomOut').addEventListener('click', function () { zoomCenter(1 / 1.2); });
    $('#zoomFit').addEventListener('click', fitView);
    $('#zoomLabel').addEventListener('click', function () { state.view.zoom = 1; applyView(); });

    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);

    document.body.dataset.tool = 'move';
    updateHistBtns();
    renderAll();
    requestAnimationFrame(fitView);

    // 供外部（打包/测试）调用
    window.CollageStudio = {
      state: state,
      renderCanvas: renderCanvas,
      select: select,
      autoLayout: autoLayout,
      layout: function (k) { state.layout = k; autoLayout(true); },
      addText: addTextCenter,
      exportImage: exportImage,
      undo: undo, redo: redo,
      fit: fitView,
      addTextAt: addTextAt,
      buildPDF: buildPDF
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

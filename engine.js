/* BACKROOMS: THE HUM — raycasting engine, sprites, pathfinding */
(function () {
  'use strict';
  var ART = window.BR_ART;
  var TS = ART.TS;
  var VW = 640, VH = 360, SW = 960, SH = 540;

  var ENG = window.BR_ENGINE = { VW: VW, VH: VH, SW: SW, SH: SH, SPR: {}, vmImg: null };

  var cv = document.createElement('canvas'); cv.width = VW; cv.height = VH;
  var c2 = cv.getContext('2d');
  var img = c2.createImageData(VW, VH);
  var buf32 = new Uint32Array(img.data.buffer);
  var zbuf = new Float32Array(VW);
  var colLight = new Float32Array(VW);

  // ---------- asset loading ----------
  ENG.loadAssets = function (done) {
    var list = [['wire', 'art/wire.png'], ['tv', 'art/tv.png'], ['tape', 'art/tape.png']];
    var pending = list.length + 1;
    var errMsg = '';
    function step() { if (--pending === 0) done(errMsg || null); }
    list.forEach(function (it) {
      var im = new Image();
      im.onload = function () {
        var c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
        var x = c.getContext('2d'); x.drawImage(im, 0, 0);
        try {
          var d = x.getImageData(0, 0, c.width, c.height);
          ENG.SPR[it[0]] = { w: c.width, h: c.height, data: new Uint32Array(d.data.buffer.slice(0)) };
        } catch (e) { errMsg = 'The game images are blocked by the browser. Open the game from a web address (https or localhost).'; }
        step();
      };
      im.onerror = function () { errMsg = 'Could not load ' + it[1] + '.'; step(); };
      im.src = it[1];
    });
    var vm = new Image();
    vm.onload = function () { ENG.vmImg = vm; step(); };
    vm.onerror = function () { ENG.vmImg = null; step(); };
    vm.src = 'art/viewmodel.png';
  };

  // ---------- level building ----------
  ENG.buildLevel = function (def) {
    var map = def.map, H = map.length, W = map[0].length;
    var grid = new Uint8Array(W * H); // 0 floor, 1 wall, 2 pillar, 3 door, 4 tv
    var tapes = [], tv = null, door = null, start = { x: 2.5, y: 2.5 }, mspawn = { x: 2.5, y: 2.5 };
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var ch = map[y][x], i = y * W + x;
      if (ch === '#') grid[i] = 1;
      else if (ch === 'P') grid[i] = 2;
      else if (ch === 'D') { grid[i] = 3; door = { x: x + 0.5, y: y + 0.5, cx: x, cy: y }; }
      else if (ch === 'T') { grid[i] = 4; tv = { x: x + 0.5, y: y + 0.5, cx: x, cy: y }; }
      else if (def.tapeCells[ch]) tapes.push({ id: def.tapeCells[ch], x: x + 0.5, y: y + 0.5, taken: false });
      else if (ch === '@') start = { x: x + 0.5, y: y + 0.5 };
      else if (ch === 'S') mspawn = { x: x + 0.5, y: y + 0.5 };
    }
    var T = ART.tex, isPool = def.key === 'pool';
    var L = {
      def: def, W: W, H: H, grid: grid, tapes: tapes, tv: tv, door: door, start: start, mspawn: mspawn,
      texWall: T[def.tex.wall], texPillar: T[def.tex.pillar], texDoor: T[def.tex.door],
      floorTex: isPool ? T.poolFloor : T.carpet,
      ceilTex: isPool ? T.poolCeil : T.ceilTile,
      lampTex: isPool ? null : T.ceilLamp,
      isPool: isPool
    };
    // pick facing with the longest clear view
    var bestA = 0, bestLen = -1;
    [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach(function (a) {
      var dx = Math.cos(a), dy = Math.sin(a), len = 0;
      for (var s = 0.2; s < 12; s += 0.15) {
        var cx = (start.x + dx * s) | 0, cy = (start.y + dy * s) | 0;
        if (cx < 0 || cy < 0 || cx >= W || cy >= H || grid[cy * W + cx] !== 0) break;
        len = s;
      }
      if (len > bestLen) { bestLen = len; bestA = a; }
    });
    L.startA = bestA;
    L.monster = { x: mspawn.x, y: mspawn.y, state: 'roam', path: [], pathT: 0, freeze: 0, animT: 0, aware: 0, wasChase: false };
    return L;
  };

  ENG.resetMonster = function (L) {
    var m = L.monster;
    m.x = L.mspawn.x; m.y = L.mspawn.y; m.state = 'roam'; m.path = []; m.pathT = 0; m.freeze = 0; m.aware = 0; m.wasChase = false;
  };

  // ---------- collision / LOS ----------
  ENG.solid = function (L, cx, cy) {
    if (cx < 0 || cy < 0 || cx >= L.W || cy >= L.H) return true;
    return L.grid[cy * L.W + cx] !== 0;
  };
  ENG.canWalk = function (L, x, y, r) {
    return !ENG.solid(L, (x - r) | 0, (y - r) | 0) && !ENG.solid(L, (x + r) | 0, (y - r) | 0) &&
           !ENG.solid(L, (x - r) | 0, (y + r) | 0) && !ENG.solid(L, (x + r) | 0, (y + r) | 0);
  };
  ENG.los = function (L, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy);
    if (d < 0.01) return true;
    var steps = Math.ceil(d / 0.12);
    for (var i = 1; i < steps; i++) {
      var t = i / steps;
      if (ENG.solid(L, ((x1 + dx * t) | 0), ((y1 + dy * t) | 0))) return false;
    }
    return true;
  };
  ENG.isSafe = function (L, cx, cy) { var s = L.def.safe; return cx >= s.x0 && cx <= s.x1 && cy >= s.y0 && cy <= s.y1; };

  // ---------- BFS pathfinding ----------
  function blocked(L, cx, cy) {
    if (cx < 0 || cy < 0 || cx >= L.W || cy >= L.H) return true;
    if (L.grid[cy * L.W + cx] !== 0) return true;
    if (ENG.isSafe(L, cx, cy)) return true;
    return false;
  }
  function bfs(L, sx, sy) {
    var W = L.W, H = L.H, n = W * H;
    var dist = new Int16Array(n); dist.fill(-1);
    var prev = new Int32Array(n); prev.fill(-1);
    var q = new Int32Array(n), qh = 0, qt = 0;
    var s = sy * W + sx;
    if (sx < 0 || sy < 0 || sx >= W || sy >= H) return { dist: dist, prev: prev, W: W, H: H };
    dist[s] = 0; q[qt++] = s;
    while (qh < qt) {
      var c = q[qh++], cx = c % W, cy = (c / W) | 0;
      for (var k = 0; k < 4; k++) {
        var nx = cx + (k === 0 ? 1 : k === 1 ? -1 : 0), ny = cy + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        var ni = ny * W + nx;
        if (dist[ni] !== -1 || blocked(L, nx, ny)) continue;
        dist[ni] = dist[c] + 1; prev[ni] = c; q[qt++] = ni;
      }
    }
    return { dist: dist, prev: prev, W: W, H: H };
  }
  function pathFrom(res, tx, ty) {
    var T = ty * res.W + tx;
    if (T < 0 || T >= res.dist.length || res.dist[T] <= 0) return [];
    var out = [], c = T, guard = 0;
    while (c !== -1 && res.dist[c] > 0 && guard++ < 4000) { out.push({ x: (c % res.W) + 0.5, y: ((c / res.W) | 0) + 0.5 }); c = res.prev[c]; }
    out.reverse();
    return out;
  }
  ENG.pathToPlayer = function (L, p) {
    var m = L.monster;
    var res = bfs(L, m.x | 0, m.y | 0);
    var pcx = p.x | 0, pcy = p.y | 0;
    if (!ENG.isSafe(L, pcx, pcy) && res.dist[pcy * L.W + pcx] >= 0) return pathFrom(res, pcx, pcy);
    // player hides in the TV room: wait at the closest boundary cell
    var s = L.def.safe, best = null, bestD = 1e9;
    for (var y = s.y0 - 1; y <= s.y1 + 1; y++) for (var x = s.x0 - 1; x <= s.x1 + 1; x++) {
      if (ENG.isSafe(L, x, y)) continue;
      if (x < 0 || y < 0 || x >= L.W || y >= L.H) continue;
      if (blocked(L, x, y)) continue;
      if (res.dist[y * L.W + x] < 0) continue;
      var d = Math.abs(x + 0.5 - p.x) + Math.abs(y + 0.5 - p.y);
      if (d < bestD) { bestD = d; best = { x: x, y: y }; }
    }
    return best ? pathFrom(res, best.x, best.y) : [];
  };
  ENG.roamPath = function (L, p) {
    var m = L.monster, W = L.W;
    var res = bfs(L, m.x | 0, m.y | 0);
    var cands = [];
    for (var i = 0; i < res.dist.length; i++) {
      var d = res.dist[i];
      if (d < 5) continue;
      var cx = i % W, cy = (i / W) | 0;
      if (Math.hypot(cx + 0.5 - p.x, cy + 0.5 - p.y) < 5) continue;
      cands.push(i);
    }
    if (!cands.length) return [];
    var pick = cands[(Math.random() * cands.length) | 0];
    return pathFrom(res, pick % W, (pick / W) | 0);
  };
  ENG.nearestSafeSpot = function (L) {
    var s = L.def.safe, best = null, bestD = 1e9;
    for (var y = s.y0; y <= s.y1; y++) for (var x = s.x0; x <= s.x1; x++) {
      if (x < 0 || y < 0 || x >= L.W || y >= L.H) continue;
      if (L.grid[y * L.W + x] !== 0) continue;
      var d = Math.abs(x + 0.5 - L.tv.x) + Math.abs(y + 0.5 - L.tv.y);
      if (d < bestD) { bestD = d; best = { x: x + 0.5, y: y + 0.5 }; }
    }
    return best || { x: L.start.x, y: L.start.y };
  };

  // ---------- sprite drawing ----------
  function drawSprite(p, dirX, dirY, planeX, planeY, spr, wx, wy, wf, hf, floorOff, extra, boost, fogD, fogR, fogG, fogB) {
    var sx = wx - p.x, sy = wy - p.y;
    var invDet = 1 / (planeX * dirY - dirX * planeY);
    var tX = invDet * (dirY * sx - dirX * sy);
    var tY = invDet * (-planeY * sx + planeX * sy);
    if (tY < 0.2) return;
    var scrX = ((VW / 2) * (1 + tX / tY)) | 0;
    var ppu = VH / tY;
    var hpx = (hf * ppu) | 0, wpx = (wf * ppu) | 0;
    if (hpx < 2 || wpx < 1) return;
    var floorY = (VH / 2 + 0.5 * VH / tY) | 0;
    var bottom = floorY - ((floorOff * ppu) | 0);
    var top = bottom - hpx;
    var left = scrX - (wpx >> 1);
    var x0 = Math.max(0, left), x1 = Math.min(VW - 1, left + wpx - 1);
    var y0 = Math.max(0, top), y1 = Math.min(VH - 1, bottom - 1);
    if (x1 < x0 || y1 < y0) return;
    var fog = 1 - Math.exp(-tY * fogD), keep = 1 - fog;
    var fr = fogR * fog, fg = fogG * fog, fb = fogB * fog;
    var att = 1 / (1 + tY * tY * 0.035);
    var sw = spr.w, sh = spr.h, sd = spr.data;
    for (var x = x0; x <= x1; x++) {
      if (tY >= zbuf[x]) continue;
      var tx = (((x - left) * sw) / wpx) | 0; if (tx >= sw) tx = sw - 1;
      var base = (colLight[x] * att + extra) * boost;
      for (var y = y0; y <= y1; y++) {
        var ty = (((y - top) * sh) / hpx) | 0; if (ty >= sh) ty = sh - 1;
        var pix = sd[ty * sw + tx];
        var a = pix >>> 24; if (a < 24) continue;
        var sr = pix & 255, sg = (pix >>> 8) & 255, sb = (pix >>> 16) & 255;
        var lk = base * keep;
        var rr = sr * lk + fr, gg = sg * lk + fg, bb = sb * lk + fb;
        var idx = y * VW + x;
        if (a < 250) {
          var old = buf32[idx], oa = 255 - a;
          rr = rr * a / 255 + (old & 255) * oa / 255;
          gg = gg * a / 255 + ((old >>> 8) & 255) * oa / 255;
          bb = bb * a / 255 + ((old >>> 16) & 255) * oa / 255;
        }
        if (rr > 255) rr = 255; if (gg > 255) gg = 255; if (bb > 255) bb = 255;
        buf32[idx] = 0xff000000 | ((bb | 0) << 16) | ((gg | 0) << 8) | (rr | 0);
      }
    }
  }

  // ---------- main scene renderer ----------
  ENG.renderScene = function (sctx, L, p, t, burst) {
    var dirX = Math.cos(p.a), dirY = Math.sin(p.a);
    var planeX = -dirY * 0.80, planeY = dirX * 0.80;
    var def = L.def;
    var amb = def.ambient, flAmt = def.flashAmt, fogD = def.fogD;
    var fogR = def.fog[0], fogG = def.fog[1], fogB = def.fog[2];
    var flick = 1 + 0.035 * Math.sin(t * 31) + 0.02 * Math.sin(t * 7.3);
    if (!L.isPool && Math.sin(t * 0.43 + Math.sin(t * 1.7)) > 0.992) flick *= 0.70;
    var x, y;
    for (x = 0; x < VW; x++) {
      var off = ((x - VW / 2 + 0.5) / (VW / 2)) * 0.80;
      var ang = Math.atan(off);
      var cone = Math.exp(-Math.pow(ang / 0.34, 2)) + 0.20 * Math.exp(-Math.pow(ang / 0.62, 2));
      colLight[x] = amb * flick * 0.92 + flAmt * cone * (1 + burst * 0.7) + burst * 1.05;
    }
    // --- floor and ceiling ---
    var rdx0 = dirX - planeX, rdy0 = dirY - planeY, rdx1 = dirX + planeX, rdy1 = dirY + planeY;
    var half = VH >> 1;
    var fTex = L.floorTex, cTex = L.ceilTex, lTex = L.lampTex;
    for (y = 0; y < VH; y++) {
      var isFloor = y > half;
      var pr = isFloor ? (y - half) : (half - y);
      if (pr < 1) pr = 1;
      var rowDist = (0.5 * VH) / pr;
      if (rowDist > 60) rowDist = 60;
      var stepX = rowDist * (rdx1 - rdx0) / VW, stepY = rowDist * (rdy1 - rdy0) / VW;
      var wxF = p.x + rowDist * rdx0, wyF = p.y + rowDist * rdy0;
      var fog = 1 - Math.exp(-rowDist * fogD), keep = 1 - fog;
      var fr = fogR * fog, fg = fogG * fog, fb = fogB * fog;
      var att = 1 / (1 + rowDist * rowDist * 0.035);
      var row = y * VW;
      for (x = 0; x < VW; x++) {
        var cellX = Math.floor(wxF), cellY = Math.floor(wyF);
        var tx = ((wxF - cellX) * TS) | 0, ty2 = ((wyF - cellY) * TS) | 0;
        if (tx < 0) tx = 0; if (tx >= TS) tx = TS - 1; if (ty2 < 0) ty2 = 0; if (ty2 >= TS) ty2 = TS - 1;
        var light = colLight[x] * att;
        var r, g, b, ti;
        if (isFloor) {
          ti = (ty2 * TS + tx) * 3;
          r = fTex[ti]; g = fTex[ti + 1]; b = fTex[ti + 2];
          if (L.isPool) {
            var wob = Math.sin(wxF * 4.2 + t * 1.7) + Math.sin(wyF * 3.7 - t * 1.3) + Math.sin((wxF + wyF) * 2.3 + t * 0.9);
            light *= 0.86 + 0.13 * wob;
            if (wob > 1.9) { r += 26; g += 38; b += 40; }
          }
        } else if (lTex && (cellX & 1) === 0 && (cellY & 1) === 0) {
          ti = (ty2 * TS + tx) * 3;
          r = lTex[ti]; g = lTex[ti + 1]; b = lTex[ti + 2];
          if (tx >= 18 && tx <= 109 && ty2 >= 18 && ty2 <= 109) {
            light = Math.max(light, 0.92 * flick * (1 + burst * 0.4));
          }
        } else {
          ti = (ty2 * TS + tx) * 3;
          r = cTex[ti]; g = cTex[ti + 1]; b = cTex[ti + 2];
        }
        var lk = light * keep;
        var rr = r * lk + fr, gg = g * lk + fg, bb = b * lk + fb;
        if (rr > 255) rr = 255; if (gg > 255) gg = 255; if (bb > 255) bb = 255;
        buf32[row + x] = 0xff000000 | ((bb | 0) << 16) | ((gg | 0) << 8) | (rr | 0);
        wxF += stepX; wyF += stepY;
      }
    }
    // --- walls ---
    for (x = 0; x < VW; x++) {
      var cameraX = 2 * x / VW - 1;
      var rayX = dirX + planeX * cameraX, rayY = dirY + planeY * cameraX;
      var mapX = p.x | 0, mapY = p.y | 0;
      var ddx = Math.abs(1 / rayX), ddy = Math.abs(1 / rayY);
      var stepMX = rayX < 0 ? -1 : 1, stepMY = rayY < 0 ? -1 : 1;
      var sideX = rayX < 0 ? (p.x - mapX) * ddx : (mapX + 1 - p.x) * ddx;
      var sideY = rayY < 0 ? (p.y - mapY) * ddy : (mapY + 1 - p.y) * ddy;
      var side = 0, cell = 0, guard = 0;
      while (guard++ < 80) {
        if (sideX < sideY) { sideX += ddx; mapX += stepMX; side = 0; } else { sideY += ddy; mapY += stepMY; side = 1; }
        if (mapX < 0 || mapY < 0 || mapX >= L.W || mapY >= L.H) { cell = 1; break; }
        cell = L.grid[mapY * L.W + mapX]; if (cell) break;
      }
      var perp = side === 0 ? (sideX - ddx) : (sideY - ddy);
      if (perp < 0.03) perp = 0.03;
      zbuf[x] = perp;
      var lineH = (VH / perp) | 0;
      var drawStart = (VH - lineH) >> 1, drawEnd = drawStart + lineH;
      var y0 = drawStart < 0 ? 0 : drawStart, y1 = drawEnd > VH ? VH : drawEnd;
      if (y1 <= y0) continue;
      var wallX = side === 0 ? p.y + perp * rayY : p.x + perp * rayX;
      wallX -= Math.floor(wallX);
      var texX = (wallX * TS) | 0;
      if ((side === 0 && rayX > 0) || (side === 1 && rayY < 0)) texX = TS - texX - 1;
      if (texX < 0) texX = 0; if (texX >= TS) texX = TS - 1;
      var tex = cell === 3 ? L.texDoor : cell === 2 ? L.texPillar : L.texWall;
      var step = TS / lineH;
      var texPos = (drawStart - VH / 2 + lineH / 2) * step;
      var cl = colLight[x] * (side === 1 ? 0.74 : 1);
      var attW = 1 / (1 + perp * perp * 0.035);
      var lightW = cl * attW;
      var fogW = 1 - Math.exp(-perp * fogD), keepW = 1 - fogW;
      var frW = fogR * fogW, fgW = fogG * fogW, fbW = fogB * fogW;
      for (y = y0; y < y1; y++) {
        var ty = texPos | 0; if (ty < 0) ty = 0; if (ty >= TS) ty = TS - 1;
        texPos += step;
        var tiw = (ty * TS + texX) * 3;
        var lkw = lightW * keepW;
        var rw = tex[tiw] * lkw + frW, gw = tex[tiw + 1] * lkw + fgW, bw = tex[tiw + 2] * lkw + fbW;
        if (rw > 255) rw = 255; if (gw > 255) gw = 255; if (bw > 255) bw = 255;
        buf32[y * VW + x] = 0xff000000 | ((bw | 0) << 16) | ((gw | 0) << 8) | (rw | 0);
      }
    }
    // --- sprites (far to near) ---
    var list = [];
    if (L.monster) {
      var m = L.monster;
      list.push({ spr: ENG.SPR.wire, x: m.x + Math.sin(m.animT * 1.7) * 0.028, y: m.y, w: 0.53, h: 0.985, off: 0, extra: 0.15, boost: m.freeze > 0 ? 1.8 : 1 });
    }
    if (L.tv) list.push({ spr: ENG.SPR.tv, x: L.tv.x, y: L.tv.y, w: 0.86, h: 0.70, off: 0, extra: 0.20, boost: 1 });
    for (var i = 0; i < L.tapes.length; i++) {
      var tp = L.tapes[i]; if (tp.taken) continue;
      list.push({ spr: ENG.SPR.tape, x: tp.x, y: tp.y, w: 0.27, h: 0.19, off: 0.16, extra: 0.50 + 0.13 * Math.sin(t * 4 + i * 2), boost: 1 });
    }
    list.sort(function (a, b) {
      var da = (a.x - p.x) * (a.x - p.x) + (a.y - p.y) * (a.y - p.y);
      var db = (b.x - p.x) * (b.x - p.x) + (b.y - p.y) * (b.y - p.y);
      return db - da;
    });
    for (var k = 0; k < list.length; k++) {
      var s = list[k]; if (!s.spr) continue;
      drawSprite(p, dirX, dirY, planeX, planeY, s.spr, s.x, s.y, s.w, s.h, s.off, s.extra, s.boost, fogD, fogR, fogG, fogB);
    }
    c2.putImageData(img, 0, 0);
    sctx.imageSmoothingEnabled = true;
    sctx.drawImage(cv, 0, 0, SW, SH);
  };
})();

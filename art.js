/* BACKROOMS: THE HUM — textures and canvas UI drawing (OSD, TV, grain) */
(function () {
  'use strict';

  var TS = 128;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function hash2(x, y) {
    var h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function vnoise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    var a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y) {
    return vnoise(x, y) * 0.58 + vnoise(x * 2.1 + 5, y * 2.1 + 3) * 0.28 + vnoise(x * 4.3 + 9, y * 4.3 + 7) * 0.14;
  }
  function texFn(fn) {
    var d = new Uint8Array(TS * TS * 3);
    for (var y = 0; y < TS; y++) for (var x = 0; x < TS; x++) {
      var c = fn(x, y); var i = (y * TS + x) * 3;
      d[i] = clamp(c[0], 0, 255); d[i + 1] = clamp(c[1], 0, 255); d[i + 2] = clamp(c[2], 0, 255);
    }
    return d;
  }
  function texCanvas(draw) {
    var cv = document.createElement('canvas'); cv.width = TS; cv.height = TS;
    var ctx = cv.getContext('2d'); draw(ctx);
    var im = ctx.getImageData(0, 0, TS, TS).data; var d = new Uint8Array(TS * TS * 3);
    for (var i = 0, j = 0; i < im.length; i += 4, j += 3) { d[j] = im[i]; d[j + 1] = im[i + 1]; d[j + 2] = im[i + 2]; }
    return d;
  }

  // ================= textures =================
  function wallpaper(edgeShade) {
    return texFn(function (x, y) {
      var stripe = Math.sin(x * Math.PI / 8);
      var n = fbm(x * 0.04 + 3.1, y * 0.04 + 7.7);
      var g = hash2(x * 7 + 1, y * 5 + 2);
      var b = 0.83 + 0.030 * stripe + 0.62 * (n - 0.5) + 0.07 * (g - 0.5);
      var damp = fbm(x * 0.022 + 20, y * 0.03 + 11);
      if (damp > 0.6) b -= (damp - 0.6) * 1.6;
      if (y > 104) b *= 0.93 - (y - 104) * 0.006;
      if (y < 10) b *= 0.9;
      if (edgeShade) { var e = Math.min(x, 127 - x); if (e < 14) b *= 0.60 + e * 0.028; }
      return [216 * b * 1.02, 198 * b, 106 * b];
    });
  }
  function carpet() {
    return texFn(function (x, y) {
      var g = hash2(x * 3 + 5, y * 3 + 9);
      var g2 = hash2(x * 13 + 1, y * 7 + 4);
      var n = fbm(x * 0.035 + 2, y * 0.035 + 4);
      var b = 0.77 + 0.16 * (g - 0.5) + 0.08 * (g2 - 0.5) + 0.55 * (n - 0.5);
      var damp = fbm(x * 0.02 + 30, y * 0.025 + 17);
      if (damp > 0.58) b -= (damp - 0.58) * 1.7;
      if ((x & 63) === 0 || (y & 63) === 0) b *= 0.90;
      return [184 * b, 166 * b, 98 * b];
    });
  }
  function ceilTile() {
    return texFn(function (x, y) {
      var gx = x & 63, gy = y & 63;
      var g = hash2(x * 5 + 11, y * 5 + 3);
      var b = 0.86 + 0.07 * (g - 0.5);
      var px = (x + ((y >> 3) & 1) * 4) % 8, py = y % 8;
      if (px === 2 && py === 2) b *= 0.84;
      if (gx === 0 || gy === 0) b *= 0.60;
      else if (gx === 1 || gy === 1) b *= 1.05;
      if (gx === 63 || gy === 63) b *= 0.82;
      return [202 * b, 192 * b, 132 * b];
    });
  }
  function ceilLamp() {
    return texFn(function (x, y) {
      var g = hash2(x + 3, y + 7);
      var inX = x >= 18 && x <= 109, inY = y >= 18 && y <= 109;
      if (inX && inY) {
        var dx = (x - 63.5) / 46, dy = (y - 63.5) / 46;
        var r = Math.sqrt(dx * dx + dy * dy);
        var v = 1.04 - 0.16 * r + 0.022 * Math.sin(x * 0.55) * Math.sin(y * 0.45) + 0.02 * (g - 0.5);
        return [clamp(254 * v, 0, 255), clamp(249 * v, 0, 255), clamp(203 * v, 0, 255)];
      }
      var b = 0.52 + 0.06 * (g - 0.5);
      if ((x & 63) === 0 || (y & 63) === 0) b *= 0.62;
      // soft light spill on frame
      var ex = Math.max(0, Math.max(18 - x, x - 109)), ey = Math.max(0, Math.max(18 - y, y - 109));
      var spill = Math.max(ex, ey);
      b += Math.max(0, 0.5 - spill * 0.02) * 0.7;
      return [196 * b, 188 * b, 124 * b];
    });
  }
  function poolTile(edgeShade) {
    return texFn(function (x, y) {
      var tx = x & 15, ty = y & 15, cx = x >> 4, cy = y >> 4;
      var tint = hash2(cx * 13 + 7, cy * 17 + 3);
      var g = hash2(x * 5 + 2, y * 5 + 6);
      var b = 0.86 + 0.07 * (tint - 0.5) + 0.04 * (g - 0.5);
      if (tx === 0 || ty === 0) b *= 0.62;
      else if (tx === 1 || ty === 1) b *= 1.04;
      var r = 228 * b, gg = 233 * b, bb = 210 * b;
      if (y > 90) { var k = (y - 90) / 38; r *= 1 - 0.30 * k; gg *= 1 - 0.11 * k; bb *= 1 - 0.17 * k; }
      if (edgeShade) {
        var e = Math.min(x, 127 - x);
        if (e < 20) { var kk = 0.58 + e * 0.021; r *= kk; gg *= kk; bb *= kk; }
        else if (x > 38 && x < 58) { r += 16; gg += 16; bb += 14; }
      }
      return [r, gg, bb];
    });
  }
  function poolFloor() {
    return texFn(function (x, y) {
      var tx = x & 15, ty = y & 15, cx = x >> 4, cy = y >> 4;
      var tint = hash2(cx * 11 + 5, cy * 19 + 2);
      var g = hash2(x * 5 + 1, y * 5 + 3);
      var n = fbm(x * 0.03 + 1, y * 0.03 + 8);
      var b = 0.83 + 0.10 * (tint - 0.5) + 0.04 * (g - 0.5) + 0.34 * (n - 0.5);
      if (tx === 0 || ty === 0) b *= 0.60;
      else if (tx === 1 || ty === 1) b *= 1.05;
      return [62 * b + 12, 206 * b, 178 * b];
    });
  }
  function poolCeil() {
    return texFn(function (x, y) {
      var g = hash2(x * 3 + 1, y * 3 + 4);
      var n = vnoise(x * 0.035, y * 0.035);
      var b = 0.86 + 0.05 * (g - 0.5) + 0.14 * (n - 0.5);
      if ((x & 63) === 0 || (y & 63) === 0) b *= 0.88;
      return [72 * b, 140 * b, 126 * b];
    });
  }
  function lobbyDoor() {
    return texCanvas(function (ctx) {
      ctx.fillStyle = '#b3a45e'; ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = 'rgba(60,52,20,0.25)'; for (var i = 0; i < 40; i++) { ctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); }
      ctx.fillStyle = '#554e37'; ctx.fillRect(12, 0, 104, 128);
      ctx.fillStyle = '#3b3629'; ctx.fillRect(18, 20, 92, 108);
      ctx.fillStyle = '#494333'; ctx.fillRect(24, 28, 80, 42); ctx.fillRect(24, 78, 80, 44);
      ctx.strokeStyle = '#28251b'; ctx.lineWidth = 3; ctx.strokeRect(24, 28, 80, 42); ctx.strokeRect(24, 78, 80, 44);
      ctx.fillStyle = '#6f6f69'; ctx.fillRect(20, 70, 88, 7);
      ctx.fillStyle = '#b9b9b2'; ctx.fillRect(20, 70, 88, 2);
      ctx.fillStyle = '#0c2a1b'; ctx.fillRect(34, 2, 60, 16);
      ctx.fillStyle = '#8dffc0'; ctx.font = 'bold 13px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('EXIT', 64, 10);
    });
  }
  function poolDoor() {
    return texCanvas(function (ctx) {
      ctx.fillStyle = '#9fb4ab'; ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = 'rgba(40,80,74,0.45)'; ctx.lineWidth = 2;
      for (var i = 0; i <= 128; i += 16) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 128); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(128, i); ctx.stroke(); }
      ctx.fillStyle = '#2c4446'; ctx.fillRect(14, 0, 100, 128);
      var gr = ctx.createLinearGradient(0, 0, 128, 0);
      gr.addColorStop(0, '#47666a'); gr.addColorStop(0.45, '#395459'); gr.addColorStop(1, '#253a3e');
      ctx.fillStyle = gr; ctx.fillRect(20, 22, 88, 106);
      ctx.fillStyle = '#1c2c30'; ctx.fillRect(20, 66, 88, 5); ctx.fillStyle = '#6e8d92'; ctx.fillRect(20, 66, 88, 1.5);
      ctx.fillStyle = '#8fa9ac'; ctx.fillRect(88, 76, 10, 4);
      ctx.fillStyle = '#d7d2c2'; ctx.font = 'bold 9px monospace'; ctx.textAlign = 'center'; ctx.fillText('SERVICE', 58, 44);
      ctx.fillStyle = '#0d2a1c'; ctx.fillRect(40, 2, 48, 16); ctx.fillStyle = '#8dffc0'; ctx.font = 'bold 12px monospace'; ctx.fillText('EXIT', 64, 14);
      ctx.fillStyle = 'rgba(20,40,38,0.5)';
      for (var j = 0; j < 8; j++) { ctx.beginPath(); ctx.arc(26 + (j % 2) * 76, 30 + Math.floor(j / 2) * 30, 2, 0, 7); ctx.fill(); }
      ctx.fillStyle = 'rgba(30,70,60,0.35)'; ctx.fillRect(20, 112, 88, 16);
    });
  }

  var ART = window.BR_ART = { TS: TS, tex: {} };

  ART.build = function () {
    ART.tex.wallpaper = wallpaper(false);
    ART.tex.lobbyWall = wallpaper(true);
    ART.tex.lobbyDoor = lobbyDoor();
    ART.tex.carpet = carpet();
    ART.tex.ceilTile = ceilTile();
    ART.tex.ceilLamp = ceilLamp();
    ART.tex.poolWall = poolTile(false);
    ART.tex.poolPillar = poolTile(true);
    ART.tex.poolDoor = poolDoor();
    ART.tex.poolFloor = poolFloor();
    ART.tex.poolCeil = poolCeil();
  };

  // ================= grain + vignette =================
  var noiseCv = document.createElement('canvas'); noiseCv.width = 240; noiseCv.height = 135;
  var noiseCtx = noiseCv.getContext('2d');
  var noiseData = noiseCtx.createImageData(240, 135);
  var noiseTick = 0;
  function updateNoise() {
    var d = noiseData.data;
    for (var i = 0; i < d.length; i += 4) { var v = (Math.random() * 255) | 0; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
    noiseCtx.putImageData(noiseData, 0, 0);
  }
  ART.grain = function (ctx, t, alpha) {
    if ((noiseTick++ & 1) === 0) updateNoise();
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(noiseCv, 0, 0, 960, 540);
    ctx.restore();
  };
  var vigCv = null;
  ART.vignette = function (ctx) {
    if (!vigCv) {
      vigCv = document.createElement('canvas'); vigCv.width = 960; vigCv.height = 540;
      var c = vigCv.getContext('2d');
      var g = c.createRadialGradient(480, 270, 180, 480, 270, 580);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.72, 'rgba(0,0,0,0.20)'); g.addColorStop(1, 'rgba(0,0,0,0.72)');
      c.fillStyle = g; c.fillRect(0, 0, 960, 540);
    }
    ctx.drawImage(vigCv, 0, 0);
  };

  // ================= OSD (camcorder overlay) =================
  function pad(n, l) { n = '' + n; while (n.length < l) n = '0' + n; return n; }
  ART.formatClock = function (sec) {
    sec = Math.floor(sec);
    var h = Math.floor(sec / 3600) % 12, m = Math.floor(sec / 60) % 60, s = sec % 60;
    return pad(h, 2) + ':' + pad(m, 2) + ':' + pad(s, 2);
  };
  ART.drawOSD = function (ctx, o) {
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 4; ctx.shadowOffsetX = 1; ctx.shadowOffsetY = 1;
    // top-left REC
    var blink = (o.t % 1.2) < 0.75;
    ctx.font = 'bold 24px "Courier New", monospace'; ctx.textAlign = 'left';
    if (blink) { ctx.fillStyle = '#ff3020'; ctx.beginPath(); ctx.arc(52, 44, 9, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#f4f0e2'; ctx.fillText('REC', 70, 45);
    ctx.font = 'bold 14px "Courier New", monospace'; ctx.fillStyle = 'rgba(244,240,226,0.85)';
    ctx.fillText('SP   HQ', 72, 68);
    // top-right date / clock
    ctx.textAlign = 'right'; ctx.font = 'bold 22px "Courier New", monospace'; ctx.fillStyle = '#f4f0e2';
    ctx.fillText('NOV 12 1996', 912, 44);
    ctx.font = 'bold 18px "Courier New", monospace';
    ctx.fillText('AM ' + ART.formatClock(o.clock), 912, 68);
    // bottom-left flash battery
    ctx.textAlign = 'left'; ctx.font = 'bold 18px "Courier New", monospace'; ctx.fillStyle = '#f4f0e2';
    ctx.fillText('FLASH', 48, 474);
    var bx = 118, by = 464, bw = 150, bh = 20;
    ctx.strokeStyle = '#f4f0e2'; ctx.lineWidth = 2; ctx.strokeRect(bx, by, bw, bh);
    ctx.fillStyle = '#f4f0e2'; ctx.fillRect(bx + bw + 2, by + 5, 5, 10);
    var frac = clamp(o.battery / 100, 0, 1);
    var col = frac > 0.45 ? '#7dffb0' : frac > 0.2 ? '#ffd25a' : '#ff4a3a';
    ctx.fillStyle = col;
    var seg = 10, gap = 3, sw = (bw - 8 - (seg - 1) * gap) / seg;
    for (var i = 0; i < seg; i++) if (frac > i / seg + 0.01) ctx.fillRect(bx + 4 + i * (sw + gap), by + 4, sw, bh - 8);
    // bottom-right tapes
    ctx.textAlign = 'right'; ctx.fillStyle = '#f4f0e2';
    ctx.fillText('TAPES ' + o.tapesFound + '/' + o.tapesTotal, 912, 466);
    ctx.fillStyle = 'rgba(244,240,226,0.82)'; ctx.font = 'bold 15px "Courier New", monospace';
    ctx.fillText('PLAYED ' + o.tapesPlayed + '/' + o.tapesTotal, 912, 488);
    // center prompt
    if (o.prompt) {
      ctx.shadowColor = 'rgba(0,0,0,0.9)';
      ctx.font = 'bold 20px "Courier New", monospace'; ctx.textAlign = 'center';
      var tw = ctx.measureText(o.prompt).width;
      ctx.fillStyle = 'rgba(6,6,8,0.72)'; ctx.fillRect(480 - tw / 2 - 18, 452, tw + 36, 34);
      ctx.strokeStyle = 'rgba(255,227,160,0.55)'; ctx.lineWidth = 1.5; ctx.strokeRect(480 - tw / 2 - 18, 452, tw + 36, 34);
      ctx.fillStyle = '#ffe9b8'; ctx.fillText(o.prompt, 480, 470);
    }
    // toast message
    if (o.msgT > 0 && o.msg) {
      ctx.font = 'bold 19px "Courier New", monospace'; ctx.textAlign = 'center';
      var a = clamp(o.msgT / 0.5, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(6,6,8,0.6)'; var mw = ctx.measureText(o.msg).width;
      ctx.fillRect(480 - mw / 2 - 14, 104, mw + 28, 32);
      ctx.fillStyle = '#fff0c8'; ctx.fillText(o.msg, 480, 121);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  };

  // ================= TV MODE =================
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
  function wrapLines(ctx, text, maxW) {
    var words = text.split(' '), lines = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var test = cur ? cur + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = words[i]; } else cur = test;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function cassetteIcon(ctx, cx, cy, s, label, dim) {
    ctx.save();
    ctx.translate(cx, cy); ctx.scale(s / 78, s / 44);
    ctx.globalAlpha = dim ? 0.4 : 1;
    // body
    ctx.fillStyle = '#141416'; rr(ctx, -39, -22, 78, 44, 5); ctx.fill();
    ctx.strokeStyle = '#3a3a40'; ctx.lineWidth = 1.5; ctx.stroke();
    // label
    ctx.fillStyle = '#e6dfc8'; rr(ctx, -31, -16, 50, 27, 2); ctx.fill();
    ctx.fillStyle = '#b23a26'; ctx.fillRect(-31, -16, 50, 5);
    ctx.fillStyle = '#2c3044'; ctx.fillRect(-27, -7, 30, 2.4); ctx.fillRect(-27, -2, 22, 2.4); ctx.fillRect(-27, 3, 16, 2.4);
    // reels
    ctx.fillStyle = '#0a0a0c'; ctx.beginPath(); ctx.arc(27, -8, 6, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(27, 8, 6, 0, 7); ctx.fill();
    ctx.fillStyle = '#8b8778'; ctx.beginPath(); ctx.arc(27, -8, 2.2, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(27, 8, 2.2, 0, 7); ctx.fill();
    if (label) {
      ctx.fillStyle = '#f4f0e0'; ctx.font = 'bold 11px "Courier New", monospace'; ctx.textAlign = 'center';
      ctx.fillText(label, -8, 0);
    }
    ctx.restore();
  }

  ART.TV_SLOTS = function (n) {
    var w = 96, gap = 14, total = n * w + (n - 1) * gap, x0 = (960 - total) / 2;
    var out = [];
    for (var i = 0; i < n; i++) out.push({ x: x0 + i * (w + gap), y: 466, w: w, h: 62 });
    return out;
  };

  ART.drawTV = function (ctx, tv) {
    var W = 960, H = 540;
    // room background
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0c1110'); bg.addColorStop(0.55, '#070b0a'); bg.addColorStop(1, '#030404');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    var glow = ctx.createRadialGradient(480, 240, 60, 480, 240, 560);
    glow.addColorStop(0, 'rgba(255, 190, 100, 0.10)'); glow.addColorStop(0.5, 'rgba(60, 110, 90, 0.05)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

    // top status
    ctx.save();
    ctx.font = 'bold 14px "Courier New", monospace'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#cfc3a2'; ctx.textAlign = 'left';
    ctx.fillText('ARCHIVE  ' + tv.found + ' FOUND  ·  ' + tv.played + ' PLAYED  ·  ' + tv.total + ' TAPES', 32, 26);
    ctx.textAlign = 'right'; ctx.fillStyle = tv.complete ? '#8dffb0' : '#9c9278';
    ctx.fillText(tv.complete ? (tv.levelKey === 'lobby' ? 'DOOR UNLOCKED — THE WAY DOWN' : 'DOOR UNLOCKED — THE WAY OUT') : 'CLICK A TAPE TO INSERT IT  ·  [ESC] STEP BACK', 928, 26);
    ctx.restore();

    // ---- cabinet ----
    ctx.save();
    var sh = ctx.createRadialGradient(480, 430, 40, 480, 430, 420);
    sh.addColorStop(0, 'rgba(0,0,0,0.55)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sh; ctx.fillRect(120, 380, 720, 160);
    // legs
    ctx.fillStyle = '#1c110a';
    rr(ctx, 205, 414, 46, 34, 5); ctx.fill();
    rr(ctx, 709, 414, 46, 34, 5); ctx.fill();
    // cabinet body
    var wood = ctx.createLinearGradient(0, 36, 0, 420);
    wood.addColorStop(0, '#6b4423'); wood.addColorStop(0.28, '#55341a'); wood.addColorStop(0.7, '#3c2311'); wood.addColorStop(1, '#24140a');
    ctx.fillStyle = wood; rr(ctx, 170, 36, 620, 384, 22); ctx.fill();
    // wood grain
    ctx.save(); rr(ctx, 170, 36, 620, 384, 22); ctx.clip();
    ctx.globalAlpha = 0.16; ctx.strokeStyle = '#160b04'; ctx.lineWidth = 2;
    for (var i = 0; i < 42; i++) {
      var gy = 40 + i * 9.4 + Math.sin(i * 1.7) * 3;
      ctx.beginPath(); ctx.moveTo(170, gy);
      for (var gx = 170; gx <= 790; gx += 40) ctx.lineTo(gx, gy + Math.sin(gx * 0.03 + i * 2.1) * 4);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // top bevel highlight
    var bev = ctx.createLinearGradient(0, 36, 0, 70);
    bev.addColorStop(0, 'rgba(255,210,150,0.28)'); bev.addColorStop(1, 'rgba(255,210,150,0)');
    ctx.fillStyle = bev; ctx.fillRect(170, 36, 620, 34);
    ctx.restore();
    // cabinet inner shadow border
    ctx.strokeStyle = 'rgba(10,5,2,0.8)'; ctx.lineWidth = 3; rr(ctx, 171.5, 37.5, 617, 381, 21); ctx.stroke();

    // ---- CRT bezel + screen ----
    ctx.fillStyle = '#15130f'; rr(ctx, 203, 78, 404, 274, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,160,0.12)'; ctx.lineWidth = 2; rr(ctx, 204, 79, 402, 272, 15); ctx.stroke();
    var sx = 220, sy = 95, sw = 370, shh = 240, sr = 26;
    ctx.save();
    rr(ctx, sx, sy, sw, shh, sr); ctx.clip();
    // CRT base
    var crt = ctx.createRadialGradient(sx + sw / 2, sy + shh / 2, 30, sx + sw / 2, sy + shh / 2, 260);
    crt.addColorStop(0, '#0d1a14'); crt.addColorStop(0.7, '#07100c'); crt.addColorStop(1, '#020504');
    ctx.fillStyle = crt; ctx.fillRect(sx, sy, sw, shh);
    var st = tv.state;
    var now = tv.t;
    // rolling static noise helper
    function crtNoise(alpha, seed) {
      ctx.save(); ctx.globalAlpha = alpha;
      for (var n = 0; n < 130; n++) {
        var nx = sx + Math.random() * sw, ny = sy + (((Math.random() * shh) - now * 160 * (seed || 1)) % shh + shh) % shh;
        var l = 120 + Math.random() * 120;
        ctx.fillStyle = 'rgb(' + (l * 0.6 | 0) + ',' + l + ',' + (l * 0.82 | 0) + ')';
        ctx.fillRect(nx, ny, 2 + Math.random() * 14, 1.4);
      }
      ctx.restore();
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';

    if (st === 'idle') {
      crtNoise(0.10, 1);
      if (tv.complete) {
        var pulse = 0.75 + 0.25 * Math.sin(now * 3.2);
        ctx.fillStyle = 'rgba(141,255,176,' + (0.90 * pulse) + ')';
        ctx.font = 'bold 25px "Courier New", monospace';
        ctx.fillText('ARCHIVE COMPLETE', sx + sw / 2, sy + 92);
        ctx.font = 'bold 17px "Courier New", monospace';
        ctx.fillStyle = 'rgba(230,255,236,' + (0.85 * pulse) + ')';
        ctx.fillText('EVERY TAPE HAS BEEN PLAYED', sx + sw / 2, sy + 126);
        ctx.fillStyle = 'rgba(141,255,176,0.92)';
        ctx.font = 'bold 19px "Courier New", monospace';
        ctx.fillText('▸ THE DOOR IS OPEN ◂', sx + sw / 2, sy + 176);
        ctx.font = 'bold 13px "Courier New", monospace'; ctx.fillStyle = 'rgba(200,230,210,0.7)';
        ctx.fillText('TAKE NOTHING WITH YOU', sx + sw / 2, sy + 208);
      } else {
        ctx.fillStyle = 'rgba(190,230,210,0.88)'; ctx.font = 'bold 21px "Courier New", monospace';
        if ((now % 1.4) < 1.0) ctx.fillText('NO SIGNAL', sx + sw / 2, sy + 86);
        ctx.font = 'bold 15px "Courier New", monospace'; ctx.fillStyle = 'rgba(160,200,184,0.8)';
        ctx.fillText('VORTAX VHS', sx + sw / 2, sy + 122);
        ctx.fillStyle = 'rgba(255,222,150,0.92)'; ctx.font = 'bold 16px "Courier New", monospace';
        ctx.fillText('▸ INSERT TAPE BELOW', sx + sw / 2, sy + 168);
        ctx.fillStyle = 'rgba(160,200,184,0.7)'; ctx.font = 'bold 13px "Courier New", monospace';
        ctx.fillText('SP 0:00:00   ' + (tv.played) + '/' + tv.total + ' PLAYED', sx + sw / 2, sy + 200);
      }
    } else if (st === 'insert' || st === 'static') {
      crtNoise(0.5, 2.5);
      ctx.fillStyle = '#e8e4d2'; ctx.font = 'bold 44px "Courier New", monospace';
      ctx.fillText('▐▌▐▌▐▌', sx + sw / 2, sy + shh / 2 - 10);
      ctx.font = 'bold 16px "Courier New", monospace'; ctx.fillStyle = '#b8d8c8';
      ctx.fillText('TRACKING...', sx + sw / 2, sy + shh / 2 + 38);
    } else if (st === 'play' && tv.cur) {
      // rolling dim bar
      var by = sy + ((now * 46) % (shh + 40)) - 20;
      var bar = ctx.createLinearGradient(0, by - 18, 0, by + 18);
      bar.addColorStop(0, 'rgba(160,255,200,0)'); bar.addColorStop(0.5, 'rgba(160,255,200,0.09)'); bar.addColorStop(1, 'rgba(160,255,200,0)');
      ctx.fillStyle = bar; ctx.fillRect(sx, by - 18, sw, 36);
      crtNoise(0.07, 1);
      // header
      ctx.textAlign = 'left'; ctx.font = 'bold 15px "Courier New", monospace'; ctx.fillStyle = '#8dffb0';
      ctx.fillText('PLAY ▶  ' + tv.cur.label + '  ' + tv.cur.title, sx + 16, sy + 20);
      ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(141,255,176,0.7)';
      ctx.fillText('SP', sx + sw - 14, sy + 20);
      // oscilloscope
      var wx0 = sx + 26, wx1 = sx + sw - 26, mid = sy + 118, amp = 30;
      ctx.strokeStyle = 'rgba(70,140,100,0.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(wx0, mid); ctx.lineTo(wx1, mid); ctx.stroke();
      ctx.strokeStyle = '#7dffb0'; ctx.lineWidth = 2; ctx.shadowColor = '#4dff9a'; ctx.shadowBlur = 8;
      ctx.beginPath();
      var N = 128;
      for (var k = 0; k < N; k++) {
        var v = tv.wave && tv.wave.length ? Math.max(-1, Math.min(1, ((tv.wave[k] - 128) / 128) * 3.6)) : (Math.sin(k * 0.35 + now * 7) * 0.4 + Math.sin(k * 0.9 + now * 11) * 0.18);
        var px = wx0 + (k / (N - 1)) * (wx1 - wx0);
        var py = mid + v * amp * 1.35;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke(); ctx.shadowBlur = 0;
      // timecode
      ctx.textAlign = 'left'; ctx.font = 'bold 12px "Courier New", monospace'; ctx.fillStyle = 'rgba(160,230,190,0.75)';
      ctx.fillText('00:00:' + pad(Math.floor(tv.cur.time), 2) + ' / 00:00:' + pad(Math.floor(tv.cur.dur || 0), 2), sx + 16, sy + shh - 16);
      // subtitles
      ctx.textAlign = 'center';
      ctx.font = 'bold 16px "Courier New", monospace';
      var lines = wrapLines(ctx, tv.cur.sub || '', sw - 40);
      ctx.fillStyle = 'rgba(4,10,7,0.72)';
      var ty0 = sy + shh - 92;
      ctx.fillRect(sx + 8, ty0 - 6, sw - 16, 16 * 1.35 * lines.length + 12);
      ctx.fillStyle = '#e9fff0';
      for (var li = 0; li < lines.length; li++) ctx.fillText(lines[li], sx + sw / 2, ty0 + 10 + li * 21.5);
    } else if (st === 'stop') {
      crtNoise(0.16, 1);
      ctx.fillStyle = '#d8e8de'; ctx.font = 'bold 34px "Courier New", monospace';
      ctx.fillText('STOP ■', sx + sw / 2, sy + shh / 2 - 8);
    }
    // screen glass reflection
    ctx.save();
    ctx.globalAlpha = 0.10; ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(sx + 18, sy); ctx.lineTo(sx + 120, sy); ctx.lineTo(sx + 30, sy + shh); ctx.lineTo(sx, sy + shh); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.restore(); // clip

    // ---- VHS slot ----
    ctx.fillStyle = '#191410'; rr(ctx, 262, 362, 286, 46, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,160,0.16)'; ctx.lineWidth = 1.5; rr(ctx, 263, 363, 284, 44, 7); ctx.stroke();
    ctx.fillStyle = '#070605'; rr(ctx, 274, 372, 262, 26, 4); ctx.fill();
    // flap
    var flapOpen = tv.state === 'insert' || tv.state === 'play' || tv.state === 'static';
    ctx.save();
    ctx.translate(274, 374); ctx.transform(1, 0, 0, flapOpen ? 0.25 : 1, 0, 0);
    var fl = ctx.createLinearGradient(0, 0, 0, 20); fl.addColorStop(0, '#3a352f'); fl.addColorStop(0.5, '#231f1b'); fl.addColorStop(1, '#15120f');
    ctx.fillStyle = fl; rr(ctx, 0, 0, 262, 20, 3); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(8, 2, 246, 2);
    ctx.restore();
    ctx.font = 'bold 12px "Courier New", monospace'; ctx.textAlign = 'left'; ctx.fillStyle = '#c8b48a';
    ctx.fillText('VHS', 556, 386);
    // slot LED
    ctx.fillStyle = flapOpen ? '#ff3a24' : '#3a2a14'; ctx.beginPath(); ctx.arc(540, 470 - 88, 0, 0, 7); ctx.fill();

    // ---- right control panel ----
    ctx.fillStyle = 'rgba(18,9,4,0.55)'; rr(ctx, 622, 84, 152, 316, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,220,160,0.10)'; ctx.lineWidth = 1.5; rr(ctx, 623, 85, 150, 314, 11); ctx.stroke();
    // power LED
    ctx.fillStyle = '#ff4a30'; ctx.shadowColor = '#ff3a20'; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(756, 102, 4.5, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#d8c9a8'; ctx.font = 'bold 11px "Courier New", monospace'; ctx.textAlign = 'left'; ctx.fillText('PWR', 716, 103);
    // brand plate
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; rr(ctx, 672, 256, 52, 22, 4); ctx.fill();
    ctx.fillStyle = '#d9c184'; ctx.font = 'bold 13px "Courier New", monospace'; ctx.textAlign = 'center'; ctx.fillText('VORTAX', 698, 268);
    // speaker grille
    for (var si = 0; si < 9; si++) {
      ctx.fillStyle = '#0d0806'; rr(ctx, 640, 118 + si * 13.4, 76, 6, 3); ctx.fill();
      ctx.fillStyle = 'rgba(255,220,170,0.10)'; ctx.fillRect(642, 118 + si * 13.4, 72, 1);
    }
    // knobs
    function knob(kx, ky, ang, label) {
      var kg = ctx.createRadialGradient(kx - 6, ky - 8, 3, kx, ky, 26);
      kg.addColorStop(0, '#f0e4c6'); kg.addColorStop(0.55, '#b9a682'); kg.addColorStop(1, '#5c4c33');
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.arc(kx + 2, ky + 3, 26, 0, 7); ctx.fill();
      ctx.fillStyle = kg; ctx.beginPath(); ctx.arc(kx, ky, 25, 0, 7); ctx.fill();
      ctx.strokeStyle = '#2a1c0e'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(kx + Math.cos(ang) * 19, ky + Math.sin(ang) * 19); ctx.stroke();
      ctx.strokeStyle = 'rgba(40,26,12,0.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(kx, ky, 25, 0, 7); ctx.stroke();
      ctx.fillStyle = '#cbb990'; ctx.font = 'bold 11px "Courier New", monospace'; ctx.textAlign = 'center';
      ctx.fillText(label, kx, ky + 40);
    }
    knob(660, 286, -2.2, 'VOL');
    knob(738, 286, -0.7, 'CH');
    // buttons
    for (var bi = 0; bi < 4; bi++) {
      var bxx = 640 + bi * 32;
      ctx.fillStyle = '#2a251f'; rr(ctx, bxx, 362, 24, 15, 3); ctx.fill();
      ctx.fillStyle = 'rgba(255,230,190,0.25)'; ctx.fillRect(bxx + 3, 364, 18, 2);
    }
    ctx.fillStyle = '#b9a680'; ctx.font = 'bold 10px "Courier New", monospace'; ctx.textAlign = 'center';
    ctx.fillText('PLAY  REW  FF  STOP', 698, 392);

    // ---- inserting cassette animation ----
    if (tv.state === 'insert') {
      var t = clamp(tv.animT / 0.85, 0, 1);
      var p = t * t * (3 - 2 * t);
      var slot = ART.TV_SLOTS(tv.tapes.length)[tv.sel >= 0 ? tv.sel : 0];
      var fx = slot.x + slot.w / 2, fy = slot.y + 31;
      var txp = 405, typ = 383;
      var cx2 = fx + (txp - fx) * p, cy2 = fy + (typ - fy) * p;
      var sc = 78 + (250 - 78) * p;
      cassetteIcon(ctx, cx2, cy2, sc, tv.sel >= 0 ? tv.tapes[tv.sel].label : '', false);
    }

    // ---- shelf ----
    var slots = ART.TV_SLOTS(tv.tapes.length);
    for (var k = 0; k < slots.length; k++) {
      var s = slots[k], tp = tv.tapes[k], hov = tv.hover === k;
      ctx.save();
      if (!tp.found) {
        ctx.strokeStyle = 'rgba(200,180,140,0.22)'; ctx.setLineDash([5, 5]); ctx.lineWidth = 1.5;
        rr(ctx, s.x + 8, s.y + 6, s.w - 16, 48, 6); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(200,180,140,0.35)'; ctx.font = 'bold 12px "Courier New", monospace'; ctx.textAlign = 'center';
        ctx.fillText('?', s.x + s.w / 2, s.y + 31);
        ctx.fillStyle = 'rgba(200,180,140,0.4)'; ctx.font = 'bold 11px "Courier New", monospace';
        ctx.fillText('TAPE ' + tp.label, s.x + s.w / 2, s.y + 68);
      } else {
        var lift = hov ? -5 : 0;
        if (hov) {
          var hg = ctx.createRadialGradient(s.x + s.w / 2, s.y + 30, 6, s.x + s.w / 2, s.y + 30, 58);
          hg.addColorStop(0, 'rgba(255, 210, 110, 0.35)'); hg.addColorStop(1, 'rgba(255, 210, 110, 0)');
          ctx.fillStyle = hg; ctx.fillRect(s.x - 8, s.y - 12, s.w + 16, 80);
        }
        cassetteIcon(ctx, s.x + s.w / 2, s.y + 30 + lift, 84, tp.label, false);
        ctx.fillStyle = hov ? '#ffe3a0' : '#cdbf9c'; ctx.font = 'bold 12px "Courier New", monospace'; ctx.textAlign = 'center';
        ctx.fillText(tp.played ? '✓ PLAYED' : 'TAPE ' + tp.label, s.x + s.w / 2, s.y + 68);
        if (tp.played) { ctx.fillStyle = '#7dffb0'; ctx.fillText('✓ PLAYED', s.x + s.w / 2, s.y + 68); }
      }
      ctx.restore();
    }
    ctx.restore();
  };

  // placeholder drawing hook (actual rotated/subtitle state is in game.js)
})();

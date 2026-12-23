/* BACKROOMS: THE HUM — game logic (state, flows, input, TV, AI, frame loop) */
(function () {
  'use strict';
  var STORY = window.BR_STORY, ART = window.BR_ART, AU = window.BR_AUDIO, ENG = window.BR_ENGINE;
  var SW = 960, SH = 540;
  var screen = document.getElementById('screen');
  var sctx = screen.getContext('2d');
  var overlay = document.getElementById('overlay');

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function w3() { return window.BR_W3D; }

  var G = {
    mode: 'boot', t: 0, last: 0, levelIdx: 0, lv: null, player: { x: 2.5, y: 2.5, a: 0 },
    keys: {}, bag: {}, stats: { flashes: 0, deaths: 0 }, playTime: 0,
    battery: 100, flashT: 0, flashCd: 0, burst: 0, kick: 0, walkT: 0, stepT: 0, msg: '', msgT: 0,
    bandStart: -10, bandTimer: 3, hadLock: false, sens: 0.0022, curSub: null, interact: null, pitch: 0,
    moving: false, running: false, deathT: 0, deathShown: false, endStage: '', bootErr: false, dripT: 2
  };
  var TV = null;

  function fmtTime(sec) { sec = Math.floor(sec); var m = Math.floor(sec / 60), s = sec % 60; return m + ':' + (s < 10 ? '0' : '') + s; }
  function subIndex(lines, frac) {
    var total = 0, ws = [];
    for (var i = 0; i < lines.length; i++) { var w = lines[i].split(/\s+/).length; ws.push(w); total += w; }
    var acc = 0; frac = clamp(frac, 0, 0.9999);
    for (var j = 0; j < lines.length; j++) { acc += ws[j] / total; if (frac < acc) return j; }
    return lines.length - 1;
  }
  function setSubEl(id, text) { var el = document.getElementById(id); if (el && el.textContent !== text) el.textContent = text; }
  function showOverlay(html, onclick) {
    overlay.innerHTML = html; overlay.classList.remove('hidden');
    overlay.onclick = onclick ? function (e) {
      if (e && e.target && e.target.closest && e.target.closest('button,a')) return;
      onclick(e);
    } : null;
  }
  function hideOverlay() { overlay.classList.add('hidden'); overlay.innerHTML = ''; overlay.onclick = null; }
  function requestLock() {
    if (screen.requestPointerLock) {
      try { var pr = screen.requestPointerLock(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {}
    }
  }
  function stopAudioForMenu() { AU.stopVoice(); AU.stopAmb(); AU.stopMonsterStatic(); AU.stopTvStatic(); }

  // ---------- title / intro / level cards ----------
  function showTitle() {
    G.mode = 'title'; G.curSub = null; TV = null;
    stopAudioForMenu();
    G.lv = ENG.buildLevel(STORY.levels[0]);
    G.player = { x: 3.5, y: 3.5, a: 0.4 }; G.pitch = 0;
    if (w3() && w3().initOk) { w3().buildLevel(G.lv); w3().setMode('title'); }
    var help = STORY.help.map(function (h) { return '<li>' + h + '</li>'; }).join('');
    showOverlay('<div class="titleCard"><div class="vhsTag">▶ PLAY&nbsp;&nbsp;SP&nbsp;&nbsp;0:00:00</div>' +
      '<h1>BACKROOMS<span>:</span><br>THE HUM</h1><p class="tag">' + STORY.tagline + '</p>' +
      '<div class="btnRow"><button class="btn" id="btnStart">▶ INSERT TAPE — START</button></div>' +
      '<details class="help"><summary>HOW TO PLAY</summary><ul>' + help + '</ul></details>' +
      '<p class="warn">Headphones recommended. Flashing lights, loud sounds and sudden scares. Real-time 3D with Blender models, skeletal animation, hand-made textures and voice lines by Fish Audio.</p></div>');
    document.getElementById('btnStart').addEventListener('click', function () { startIntro(); });
    screen.style.cursor = 'default';
  }

  function startIntro() {
    AU.init();
    if (AU.ctx && AU.ctx.state === 'suspended') { try { AU.ctx.resume(); } catch (e) {} }
    G.mode = 'intro'; G.curSub = null; G.bag = {}; G.stats = { flashes: 0, deaths: 0 }; G.playTime = 0;
    AU.stopTvStatic(); AU.stopMonsterStatic(); AU.startLobbyHum(); AU.setAmbGain(0.2);
    showOverlay('<div class="veil"><p class="kicker">FOUND FOOTAGE · 1996</p><h2>THE TAPE BEGINS</h2>' +
      '<p class="lead">' + STORY.introCard + '</p><p class="subtitle" id="subLine">' + STORY.introLines[0] + '</p>' +
      '<p class="small">CLICK OR PRESS ENTER TO SKIP</p></div>', function () { if (G.mode === 'intro') skipIntro(); });
    AU.playVoice(STORY.voices.intro.file, function () { if (G.mode === 'intro') beginLevel(0); }, function (buf) {
      if (AU.ctx) G.curSub = { lines: STORY.introLines, t0: AU.ctx.currentTime, dur: buf.duration };
    });
  }
  function skipIntro() { AU.stopVoice(); G.curSub = null; beginLevel(0); }

  function beginLevel(idx) {
    AU.stopVoice(); G.curSub = null; TV = null;
    G.levelIdx = idx;
    var def = STORY.levels[idx];
    G.lv = ENG.buildLevel(def);
    G.player = { x: G.lv.start.x, y: G.lv.start.y, a: G.lv.startA }; G.pitch = 0;
    G.burst = 0; G.flashT = 0; G.flashCd = 0; G.battery = 100; G.walkT = 0; G.stepT = 0; G.msg = ''; G.msgT = 0; G.kick = 0; G.hadLock = false;
    if (w3() && w3().initOk) { w3().buildLevel(G.lv); w3().setMode('paused'); }
    G.mode = 'levelcard';
    if (document.pointerLockElement) document.exitPointerLock();
    if (AU.ctx) {
      AU.setAmbGain(0.9, 0.2);
      if (def.key === 'lobby') AU.startLobbyHum(); else AU.startPoolAmb();
      AU.startMonsterStatic(); AU.setStatic(0);
    }
    showOverlay('<div class="veil"><p class="kicker">' + def.card + '</p><h2>' + def.cardTitle + '</h2>' +
      '<p class="lead">' + def.cardSub + '</p><p class="lead" style="color:#ffe3a0">' + def.intro + '</p>' +
      '<div class="btnRow"><button class="btn" id="btnGo">OPEN THE DOOR ▶</button></div>' +
      '<p class="small">AFTER YOU CLICK, THE MOUSE IS LOCKED FOR LOOKING · ESC TO PAUSE</p></div>');
    document.getElementById('btnGo').addEventListener('click', function () { startPlay(); });
    screen.style.cursor = 'default';
  }
  function startPlay() {
    if (G.mode !== 'levelcard' && G.mode !== 'paused' && G.mode !== 'dead') return;
    hideOverlay(); G.mode = 'play'; if (w3()) w3().setMode('play'); requestLock();
  }
  function pause() {
    if (G.mode !== 'play') return;
    G.mode = 'paused';
    if (document.pointerLockElement) document.exitPointerLock();
    G.hadLock = false;
    if (w3()) w3().setMode('paused');
    showOverlay('<div class="veil"><p class="kicker">TAPE PAUSED</p><h2>PAUSED</h2><p class="lead">Take a breath. The Wire waits.</p>' +
      '<div class="btnRow"><button class="btn" id="btnRes">▶ RESUME</button><button class="btn ghost" id="btnQuit">QUIT TO TITLE</button></div>' +
      '<p class="small">ESC OR P TO RESUME</p></div>');
    document.getElementById('btnRes').addEventListener('click', resumePlay);
    document.getElementById('btnQuit').addEventListener('click', function () { showTitle(); });
    screen.style.cursor = 'default';
  }
  function resumePlay() {
    if (G.mode !== 'paused') return;
    hideOverlay(); G.mode = 'play'; if (w3()) w3().setMode('play'); requestLock();
  }

  // ---------- death / respawn ----------
  function die() {
    if (G.mode !== 'play') return;
    G.mode = 'dead'; G.deathT = 0; G.deathShown = false; G.stats.deaths++;
    G.hadLock = false;
    if (document.pointerLockElement) document.exitPointerLock();
    AU.stopVoice(); AU.setStatic(0);
    if (w3() && w3().initOk) w3().startJumpscare(G);
    AU.playScream();
    screen.style.cursor = 'default';
  }
  function respawn() {
    if (G.mode !== 'dead') return;
    hideOverlay();
    var spot = ENG.nearestSafeSpot(G.lv);
    G.player.x = spot.x; G.player.y = spot.y;
    G.player.a = Math.atan2(G.lv.tv.y - spot.y, G.lv.tv.x - spot.x);
    ENG.resetMonster(G.lv);
    G.pitch = 0;
    if (w3() && w3().initOk) { w3().endJumpscare(); w3().setMode('play'); }
    G.burst = 0; G.flashT = 0; G.flashCd = 0; G.battery = 100; G.kick = 0;
    G.msg = 'THE TAPE CONTINUES'; G.msgT = 2.6;
    G.mode = 'play'; requestLock();
  }

  // ---------- ending ----------
  function statsHtml() {
    return '<div class="stats">TAPES PLAYED: 5 / 5<br>TIME IN THE HUM: ' + fmtTime(G.playTime) + '<br>CAMERA FLASHES: ' + G.stats.flashes + '<br>TIMES THE WIRE CAUGHT YOU: ' + G.stats.deaths + '</div>';
  }
  function startEnding() {
    G.mode = 'ending'; G.endStage = 'win1'; G.curSub = null; G.hadLock = false;
    if (document.pointerLockElement) document.exitPointerLock();
    AU.stopVoice(); AU.stopMonsterStatic(); AU.stopTvStatic(); AU.stopAmb();
    AU.setAmbGain(0.35);
    if (AU.ctx) AU.playEndingScore();
    showEndStage('win1');
    AU.playVoice(STORY.voices.win.file, function () { if (G.mode === 'ending' && G.endStage === 'win1') showEndStage('win2'); }, function (buf) {
      if (AU.ctx && G.mode === 'ending' && G.endStage === 'win1') G.curSub = { lines: STORY.win1Lines, t0: AU.ctx.currentTime, dur: buf.duration };
    });
  }
  function showEndStage(stage) {
    G.endStage = stage;
    if (stage === 'win1') {
      showOverlay('<div class="veil"><p class="kicker">LEVEL 2 — THE POOLROOMS · COMPLETE</p><h2>YOU ARE OUT</h2>' +
        '<p class="subtitle" id="subLine">' + STORY.win1Lines[0] + '</p><p class="small">CLICK TO CONTINUE</p></div>', function () {
          if (G.mode === 'ending' && G.endStage === 'win1') { AU.stopVoice(); G.curSub = null; showEndStage('win2'); }
        });
    } else if (stage === 'win2') {
      showOverlay('<div class="veil"><p class="kicker">THE TAPE ENDS</p><h2>THE HUM STOPS</h2>' +
        '<p class="subtitle" id="subLine">' + STORY.win2Lines[0] + '</p>' + statsHtml() +
        '<p class="tiny">CLICK TO CONTINUE</p></div>', function () {
          if (G.mode === 'ending' && G.endStage === 'win2') { AU.stopVoice(); G.curSub = null; showEndStage('final'); }
        });
      AU.playVoice(STORY.voices.win2.file, function () { if (G.mode === 'ending' && G.endStage === 'win2') showEndStage('final'); }, function (buf) {
        if (AU.ctx && G.mode === 'ending' && G.endStage === 'win2') G.curSub = { lines: STORY.win2Lines, t0: AU.ctx.currentTime, dur: buf.duration };
      });
    } else {
      G.curSub = null;
      showOverlay('<div class="veil"><p class="kicker">END OF THE ARCHIVE</p><h2>THE WIRE IS STILL RECORDING</h2>' +
        '<p class="lead">' + STORY.credits + '</p>' + statsHtml() +
        '<div class="btnRow"><button class="btn" id="btnAgain">↺ PLAY AGAIN</button><a class="btn ghost" style="text-decoration:none" href="https://buffyai.github.io/buffy-site/">MORE BY BUFFY</a></div>' +
        '<p class="tiny">BACKROOMS: THE HUM — MADE BY BUFFY</p></div>');
      document.getElementById('btnAgain').addEventListener('click', function () { location.reload(); });
    }
  }
  function updateVoiceSubs() {
    if (!G.curSub || !AU.ctx) return;
    var frac = (AU.ctx.currentTime - G.curSub.t0) / G.curSub.dur;
    setSubEl('subLine', G.curSub.lines[subIndex(G.curSub.lines, frac)]);
  }

  // ---------- TV mode ----------
  function updateTVCounts() {
    TV.found = 0; TV.played = 0;
    for (var i = 0; i < TV.tapes.length; i++) { if (TV.tapes[i].found) TV.found++; if (TV.tapes[i].played) TV.played++; }
    TV.total = TV.tapes.length; TV.complete = TV.played === TV.total;
  }
  function enterTV() {
    if (G.mode !== 'play') return;
    var lv = G.lv, def = lv.def;
    G.mode = 'tv'; G.hadLock = false;
    if (document.pointerLockElement) document.exitPointerLock();
    AU.setStatic(0);
    AU.setAmbGain(0.35, 0.2);
    TV = {
      state: 'idle', animT: 0, hover: -1, sel: -1, cur: null, wave: null, t: 0, levelKey: def.key,
      tapes: lv.tapes.map(function (t) { var d = STORY.tapes[t.id]; var st = G.bag[t.id]; return { id: t.id, label: d.label, title: d.title, found: st === 'found' || st === 'played', played: st === 'played' }; })
    };
    updateTVCounts();
    AU.startTvStatic();
    if (w3()) w3().setMode('tv');
    screen.style.cursor = 'default';
  }
  function exitTV() {
    if (G.mode !== 'tv') return;
    AU.stopVoice(); AU.stopTvStatic(); AU.setAmbGain(0.9, 0.2);
    if (AU.ctx) AU.startMonsterStatic();
    TV = null;
    G.mode = 'play';
    if (w3()) w3().setMode('play');
    G.msg = 'CLICK THE SCREEN TO LOOK AROUND AGAIN'; G.msgT = 3;
    screen.style.cursor = 'crosshair';
  }
  function startTapePlayback(idx) {
    var t = TV.tapes[idx]; if (!t || !t.found) return;
    var def = STORY.tapes[t.id];
    TV.state = 'play'; TV.animT = 0;
    AU.stopTvStatic();
    TV.cur = { label: def.label, title: def.title, by: def.by, lines: def.lines, sub: def.lines[0], time: 0, dur: 0, buf: null };
    AU.playVoice(def.file, function () { onTapeEnd(idx); }, function (buf) {
      if (TV && TV.cur) { TV.cur.buf = buf; TV.cur.dur = buf.duration; }
    });
  }
  function onTapeEnd(idx) {
    if (!TV || G.mode !== 'tv') return;
    var t = TV.tapes[idx];
    t.played = true; G.bag[t.id] = 'played';
    updateTVCounts();
    TV.state = 'stop'; TV.animT = 0;
    if (TV.complete) AU.sfx.chimeOpen(); else AU.sfx.stopClick();
    if (AU.ctx) AU.startTvStatic();
  }
  function updateTV(dt) {
    if (!TV) return;
    TV.t += dt; TV.animT += dt;
    var c = AU.ctx;
    if (TV.state === 'insert') {
      if (TV.animT > 0.85) { TV.state = 'static'; TV.animT = 0; AU.sfx.clunk(); }
    } else if (TV.state === 'static') {
      if (TV.animT > 0.6) startTapePlayback(TV.sel);
    } else if (TV.state === 'play') {
      var v = AU.curVoice;
      if (TV.cur && v && v.buf === TV.cur.buf && c) {
        TV.cur.time = c.currentTime - v.t0; TV.cur.dur = v.dur;
        TV.cur.sub = TV.cur.lines[subIndex(TV.cur.lines, TV.cur.time / v.dur)];
        if (AU.analyser) { AU.analyser.getByteTimeDomainData(AU.wave); TV.wave = AU.wave; }
      }
    } else if (TV.state === 'stop') {
      if (TV.animT > 0.95) { TV.state = 'idle'; TV.sel = -1; TV.cur = null; TV.wave = null; }
    }
  }
  function tvPos(e) {
    var r = screen.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * SW, y: (e.clientY - r.top) / r.height * SH };
  }
  function tvHoverAt(mx, my) {
    if (!TV || TV.state !== 'idle') return -1;
    var slots = ART.TV_SLOTS(TV.tapes.length);
    for (var i = 0; i < slots.length; i++) { var s = slots[i]; if (mx >= s.x && mx <= s.x + s.w && my >= s.y && my <= s.y + s.h + 22) return i; }
    return -1;
  }

  // ---------- interaction / flash ----------
  function findInteract() {
    var lv = G.lv, p = G.player, best = null, bestD = 1e9;
    for (var i = 0; i < lv.tapes.length; i++) {
      var tp = lv.tapes[i]; if (tp.taken) continue;
      var d = Math.hypot(tp.x - p.x, tp.y - p.y);
      if (d < 1.05 && d < bestD) { bestD = d; best = { kind: 'tape', i: i, label: STORY.tapes[tp.id].label }; }
    }
    var dTv = Math.hypot(lv.tv.x - p.x, lv.tv.y - p.y);
    if (dTv < 1.95 && dTv < bestD) { bestD = dTv; best = { kind: 'tv' }; }
    var dDoor = Math.hypot(lv.door.x - p.x, lv.door.y - p.y);
    if (dDoor < 2.05 && dDoor < bestD) { bestD = dDoor; best = { kind: 'door' }; }
    return best;
  }
  function promptText() {
    var it = G.interact; if (!it) return '';
    if (it.kind === 'tape') return '[E] TAKE TAPE ' + it.label;
    if (it.kind === 'tv') return '[E] USE THE VINTAGE TV';
    var done = G.lv.tapes.every(function (t) { return G.bag[t.id] === 'played'; });
    return done ? '[E] ' + G.lv.def.exitOpenText.toUpperCase() : '[E] TRY THE DOOR';
  }
  function interact() {
    var it = G.interact; if (!it || G.mode !== 'play') return;
    if (it.kind === 'tape') {
      var tp = G.lv.tapes[it.i]; tp.taken = true; G.bag[tp.id] = 'found';
      AU.sfx.pickup();
      G.msg = 'TAPE ' + STORY.tapes[tp.id].label + ' COLLECTED — PLAY IT ON THE TV'; G.msgT = 3.4;
    } else if (it.kind === 'tv') { enterTV(); }
    else if (it.kind === 'door') {
      var done = G.lv.tapes.every(function (t) { return G.bag[t.id] === 'played'; });
      if (!done) { AU.sfx.doorLocked(); G.msg = G.lv.def.exitLockedText.toUpperCase(); G.msgT = 3.6; }
      else {
        AU.sfx.doorOpen();
        if (G.levelIdx + 1 < STORY.levels.length) beginLevel(G.levelIdx + 1);
        else startEnding();
      }
    }
  }
  function doFlash() {
    if (G.mode !== 'play') return;
    if (G.flashCd > 0 || G.flashT > 0) return;
    if (G.battery < 20) { G.msg = 'FLASH IS RECHARGING...'; G.msgT = 1.4; return; }
    G.battery -= 20; G.flashT = 0.24; G.flashCd = 0.5; G.burst = 1; G.kick = 1; G.stats.flashes++;
    AU.sfx.flash();
    var lv = G.lv, m = lv.monster, p = G.player;
    var dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy);
    if (d < 10.5 && ENG.los(lv, p.x, p.y, m.x, m.y)) {
      var ang = Math.atan2(dy, dx) - p.a; ang = Math.atan2(Math.sin(ang), Math.cos(ang));
      if (Math.abs(ang) < 0.9) {
        m.freeze = 4.4; m.aware = 0; m.path = []; m.state = 'frozen'; m.wasChase = false;
        AU.sfx.stun();
        G.msg = 'THE WIRE FREEZES IN THE FLASH'; G.msgT = 1.8;
      }
    }
  }

  // ---------- monster AI ----------
  function updateMonster(dt) {
    var lv = G.lv, m = lv.monster, p = G.player;
    m.animT += dt;
    if (m.freeze > 0) {
      m.freeze -= dt;
      if (m.freeze <= 0) { m.aware = 1.2; m.pathT = 0; m.state = 'roam'; }
      return;
    }
    var dx = p.x - m.x, dy = p.y - m.y, dist = Math.hypot(dx, dy);
    var sees = dist < 10 && ENG.los(lv, m.x, m.y, p.x, p.y);
    var noiseR = G.moving ? (G.running ? 6.5 : 3.2) : 0.8;
    if (sees) m.aware = Math.max(m.aware, dist < 4 ? 3.2 : 1.7);
    if (dist < noiseR) m.aware = Math.max(m.aware, 1.3);
    if (m.aware > 0) m.aware -= dt;
    var chase = m.aware > 0 || sees;
    if (chase && !m.wasChase) AU.sfx.sting();
    m.wasChase = chase;
    m.state = chase ? 'chase' : 'roam';
    var speed = chase ? 2.0 : 1.05;
    if (lv.isPool) speed *= 0.94;
    m.pathT -= dt;
    if (m.pathT <= 0 || !m.path.length) {
      m.pathT = 0.45;
      m.path = chase ? ENG.pathToPlayer(lv, p) : ENG.roamPath(lv, p);
    }
    if (m.path.length) {
      var n = m.path[0];
      var ddx = n.x - m.x, ddy = n.y - m.y, dd = Math.hypot(ddx, ddy);
      if (dd < 0.14) m.path.shift();
      else { var mv = Math.min(dd, speed * dt); m.x += ddx / dd * mv; m.y += ddy / dd * mv; }
    }
    if (dist < 0.56) die();
  }

  // ---------- play update ----------
  function updatePlay(dt) {
    var p = G.player, lv = G.lv, def = lv.def, k = G.keys;
    G.playTime += dt;
    var fwd = ((k.KeyW || k.ArrowUp) ? 1 : 0) - ((k.KeyS || k.ArrowDown) ? 1 : 0);
    var str = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
    var turn = (k.ArrowRight ? 1 : 0) - (k.ArrowLeft ? 1 : 0);
    p.a += turn * 2.3 * dt;
    var moving = !!(fwd || str);
    var running = !!(k.ShiftLeft || k.ShiftRight) && moving;
    if (moving) {
      var len = Math.hypot(fwd, str); fwd /= len; str /= len;
      var sp = running ? 3.5 : 2.45; if (def.key === 'pool') sp *= 0.9;
      var cdx = Math.cos(p.a), cdy = Math.sin(p.a);
      var mx = (cdx * fwd - cdy * str) * sp * dt, my = (cdy * fwd + cdx * str) * sp * dt;
      if (ENG.canWalk(lv, p.x + mx, p.y, 0.24)) p.x += mx;
      if (ENG.canWalk(lv, p.x, p.y + my, 0.24)) p.y += my;
    }
    G.moving = moving; G.running = running;
    if (moving) {
      G.walkT += dt * (running ? 10.5 : 7.2);
      G.stepT -= dt * (running ? 1.5 : 1);
      if (G.stepT <= 0) {
        G.stepT = 0.42;
        if (def.key === 'pool') { AU.sfx.stepWater(); G.dripT -= 0.4; } else AU.sfx.stepCarpet();
      }
    }
    if (G.flashT > 0) G.flashT -= dt;
    else if (G.battery < 100) G.battery = Math.min(100, G.battery + dt * 4.4);
    if (G.flashCd > 0) G.flashCd -= dt;
    G.burst *= Math.exp(-dt * 9);
    if (G.kick > 0) G.kick *= Math.exp(-dt * 11);
    if (G.msgT > 0) G.msgT -= dt;
    G.bandTimer -= dt;
    if (G.bandTimer <= 0) { G.bandTimer = 3.5 + Math.random() * 4.5; G.bandStart = G.t; }
    G.interact = findInteract();
    updateMonster(dt);
    if (G.mode !== 'play') return;
    var m = lv.monster;
    var md = Math.hypot(m.x - p.x, m.y - p.y);
    AU.setStatic(m.freeze > 0 ? 0.012 : Math.pow(clamp(1 - md / 9, 0, 1), 2) * 0.30);
    if (def.key === 'pool' && AU.ctx) {
      G.dripT -= dt;
      if (G.dripT <= 0) { G.dripT = 1.0 + Math.random() * 3.2; AU.sfx.drip(); }
    }
  }

  // ---------- drawing ----------
  var wireCv = null;
  function wireCanvas() {
    if (wireCv) return wireCv;
    var s = ENG.SPR.wire; if (!s) return null;
    wireCv = document.createElement('canvas'); wireCv.width = s.w; wireCv.height = s.h;
    var cx = wireCv.getContext('2d');
    var im = cx.createImageData(s.w, s.h);
    new Uint32Array(im.data.buffer).set(s.data);
    cx.putImageData(im, 0, 0);
    return wireCv;
  }
  function drawWorld(dt, kind) {
    var w = w3();
    if (w && w.initOk) w.render(G, dt, kind);
    sctx.clearRect(0, 0, SW, SH);
    ART.grain(sctx, G.t, 0.055);
    ART.vignette(sctx);
  }
  function drawPlayHUD() {
    var lv = G.lv, t = G.t;
    sctx.clearRect(0, 0, SW, SH);
    if (G.flashT > 0) {
      var fv = clamp(G.flashT / 0.24, 0, 1);
      sctx.fillStyle = 'rgba(255,252,235,' + (0.26 * fv) + ')'; sctx.fillRect(0, 0, SW, SH);
    }
    var found = 0, played = 0;
    for (var i = 0; i < lv.tapes.length; i++) { var st = G.bag[lv.tapes[i].id]; if (st) found++; if (st === 'played') played++; }
    ART.drawOSD(sctx, {
      t: t, clock: 3 * 3600 + 12 * 60 + 44 + G.playTime, battery: G.battery,
      tapesFound: found, tapesPlayed: played, tapesTotal: lv.tapes.length,
      prompt: promptText(), msg: G.msg, msgT: G.msgT
    });
    ART.grain(sctx, t, 0.05);
    ART.vignette(sctx);
  }
  function drawTVFrame() {
    if (!TV) return;
    ART.drawTV(sctx, TV);
    ART.grain(sctx, G.t, 0.05);
    ART.vignette(sctx);
  }
  function drawDeath(dt) {
    G.deathT += dt;
    var t = G.deathT;
    if (t < 1.25) {
      var w = w3();
      if (w && w.initOk && w.level()) w.renderDeath(G, dt);
      sctx.clearRect(0, 0, SW, SH);
      var pk = Math.max(0, 1 - t / 1.25);
      if (Math.random() < 0.35) { sctx.fillStyle = 'rgba(255,30,20,' + (0.20 * pk) + ')'; sctx.fillRect(0, 0, SW, SH); }
      if (Math.random() < 0.2) { sctx.fillStyle = 'rgba(255,255,245,' + (0.10 * pk) + ')'; sctx.fillRect(0, 0, SW, SH); }
      ART.grain(sctx, G.t, 0.13);
      ART.vignette(sctx);
      overlay.classList.add('hidden');
    } else {
      sctx.fillStyle = '#000'; sctx.fillRect(0, 0, SW, SH);
      ART.grain(sctx, G.t, 0.16);
      ART.vignette(sctx);
      if (!G.deathShown) {
        G.deathShown = true;
        showOverlay('<div class="veil"><p class="kicker" style="color:#ff6a55">RECORDING STOPPED · THE TAPE CUTS OUT</p>' +
          '<h2 style="color:#ff5a44;text-shadow:0 0 26px rgba(255,40,20,0.65)">IT FOUND YOU</h2>' +
          '<p class="lead">' + STORY.deathLines.join(' ') + '</p>' +
          '<div class="btnRow"><button class="btn" id="btnRespawn">▶ RESPAWN AT THE TELEVISION</button></div>' +
          '<p class="small">YOUR PLAYED TAPES ARE KEPT</p></div>');
        document.getElementById('btnRespawn').addEventListener('click', respawn);
      }
    }
  }

  // ---------- frame loop ----------
  function updateTitleAttract() {
    G.player.x = 3.5; G.player.y = 3.5;
    G.player.a = 0.15 + Math.sin(G.t * 0.085) * 1.1;
    G.pitch = 0.02 + Math.sin(G.t * 0.06) * 0.03;
    G.burst = 0.10;
  }
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = (now - G.last) / 1000; G.last = now;
    if (!(dt > 0) || dt > 0.05) dt = 0.016;
    G.t += dt;
    var m = G.mode;
    if (m === 'title') {
      updateTitleAttract();
      drawWorld(dt, 'title');
    } else if (m === 'play') {
      updatePlay(dt);
      if (G.mode === 'play') { drawWorld(dt, 'play'); drawPlayHUD(); }
    } else if (m === 'tv') {
      updateTV(dt);
      drawTVFrame();
    } else if (m === 'dead') {
      drawDeath(dt);
    } else if (m === 'intro' || m === 'ending') {
      sctx.fillStyle = '#000'; sctx.fillRect(0, 0, SW, SH);
      ART.grain(sctx, G.t, 0.08);
      updateVoiceSubs();
    } else if (m === 'paused' || m === 'levelcard') {
      drawWorld(0, 'paused');
    }
  }

  // ---------- input ----------
  screen.addEventListener('mousemove', function (e) {
    if (G.mode === 'play') {
      if (document.pointerLockElement === screen) { G.player.a += e.movementX * G.sens; G.pitch = clamp(G.pitch - e.movementY * G.sens, -1.1, 1.1); }
    } else if (G.mode === 'tv' && TV) {
      var pos = tvPos(e);
      TV.hover = tvHoverAt(pos.x, pos.y);
      screen.style.cursor = (TV.hover >= 0 && TV.tapes[TV.hover].found && TV.state === 'idle') ? 'pointer' : 'default';
    }
  });
  screen.addEventListener('mousedown', function (e) {
    if (G.mode === 'play') {
      if (document.pointerLockElement !== screen) { G.hadLock = true; requestLock(); }
    } else if (G.mode === 'tv' && TV) {
      var pos = tvPos(e);
      var h = tvHoverAt(pos.x, pos.y);
      if (h >= 0 && TV.tapes[h].found && TV.state === 'idle') {
        TV.sel = h; TV.state = 'insert'; TV.animT = 0; TV.hover = -1;
        AU.stopTvStatic();
        AU.sfx.insertClick();
      }
    }
  });
  document.addEventListener('pointerlockchange', function () {
    if (document.pointerLockElement === screen) G.hadLock = true;
    else if (G.mode === 'play' && G.hadLock) { G.hadLock = false; pause(); }
  });
  window.addEventListener('keydown', function (e) {
    var c = e.code;
    if (G.mode === 'play') {
      if (e.repeat) return;
      if (c === 'KeyF') { doFlash(); e.preventDefault(); return; }
      if (c === 'KeyE') { interact(); e.preventDefault(); return; }
      if (c === 'Escape') { if (!document.pointerLockElement) pause(); return; }
      if (c === 'KeyP') { if (!document.pointerLockElement) pause(); else if (document.exitPointerLock) document.exitPointerLock(); return; }
      G.keys[c] = true;
      if (c === 'ArrowUp' || c === 'ArrowDown' || c === 'ArrowLeft' || c === 'ArrowRight' || c === 'Space' || c === 'Tab') e.preventDefault();
    } else if (G.mode === 'tv') {
      if ((c === 'Escape' || c === 'KeyE') && !e.repeat) exitTV();
    } else if (G.mode === 'paused') {
      if ((c === 'Escape' || c === 'KeyP' || c === 'Enter') && !e.repeat) resumePlay();
    } else if (G.mode === 'levelcard') {
      if ((c === 'Enter' || c === 'Space') && !e.repeat) { var b = document.getElementById('btnGo'); if (b) b.click(); }
    } else if (G.mode === 'intro') {
      if ((c === 'Enter' || c === 'Space') && !e.repeat) skipIntro();
    } else if (G.mode === 'ending') {
      if ((c === 'Enter' || c === 'Space') && !e.repeat && overlay.onclick) overlay.onclick();
    } else if (G.mode === 'dead') {
      if (c === 'Enter' && !e.repeat && G.deathShown) { var b2 = document.getElementById('btnRespawn'); if (b2) b2.click(); }
    }
  });
  window.addEventListener('keyup', function (e) { delete G.keys[e.code]; });
  window.addEventListener('blur', function () { G.keys = {}; });

  // ---------- boot ----------
  function boot() {
    ART.build();
    var started = false;
    function start() {
      if (started) return; started = true;
      var w = w3();
      if (!w || !w.initOk) {
        G.bootErr = true;
        showOverlay('<div class="veil"><h2>WEBGL IS NOT AVAILABLE</h2><p class="lead">This game needs WebGL for its 3D graphics. Open it in a current desktop browser and turn hardware acceleration on.</p></div>');
        return;
      }
      w.loadModels(function (err) {
        if (err) {
          G.bootErr = true;
          showOverlay('<div class="veil"><h2>SOMETHING IS WRONG</h2><p class="lead">' + err + '</p></div>');
          return;
        }
        G.lv = ENG.buildLevel(STORY.levels[0]);
        G.player = { x: 3.5, y: 3.5, a: 0.4 }; G.pitch = 0;
        showTitle();
        requestAnimationFrame(function (n) { G.last = n; requestAnimationFrame(frame); });
      });
    }
    if (w3()) start(); else window.addEventListener('br-w3d-ready', start, { once: true });
  }

  // debug / test hook
  window.__BR = {
    G: G, STORY: STORY,
    tv: function () { return TV; },
    give: function (id) { G.bag[id] = 'found'; var lv = G.lv; for (var i = 0; i < lv.tapes.length; i++) if (lv.tapes[i].id === id) lv.tapes[i].taken = true; },
    tp: function (x, y, a) { G.player.x = x; G.player.y = y; if (a !== undefined) G.player.a = a; },
    skipIntro: skipIntro, beginLevel: beginLevel, startPlay: startPlay, pause: pause, exitTV: exitTV, enterTV: enterTV,
    flash: doFlash, interact: interact, die: die, ending: startEnding, respawn: respawn,
    w3: w3
  };

  boot();
})();

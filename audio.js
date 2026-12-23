/* BACKROOMS: THE HUM — audio (WebAudio synthesis + Fish Audio voice playback) */
(function () {
  'use strict';

  var AU = window.BR_AUDIO = {
    ctx: null, master: null, amb: null, sfxBus: null, voiceBus: null, analyser: null, wave: null,
    noiseBuf: null, buffers: {}, loading: {}, curVoice: null, ambNodes: null, ambGain: null, ambMode: null,
    staticNodes: null, tvStaticNodes: null
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  AU.init = function () {
    if (AU.ctx) { if (AU.ctx.state === 'suspended' && AU.ctx.resume) { try { AU.ctx.resume(); } catch (e) {} } return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { AU.ctx = new AC(); } catch (e) { AU.ctx = null; return; }
    var c = AU.ctx;
    AU.master = c.createGain(); AU.master.gain.value = 0.85; AU.master.connect(c.destination);
    AU.amb = c.createGain(); AU.amb.gain.value = 0.9; AU.amb.connect(AU.master);
    AU.sfxBus = c.createGain(); AU.sfxBus.gain.value = 1.0; AU.sfxBus.connect(AU.master);
    AU.voiceBus = c.createGain(); AU.voiceBus.gain.value = 1.0; AU.voiceBus.connect(AU.master);
    AU.analyser = c.createAnalyser(); AU.analyser.fftSize = 256; AU.analyser.smoothingTimeConstant = 0.55;
    AU.voiceBus.connect(AU.analyser);
    AU.wave = new Uint8Array(AU.analyser.frequencyBinCount);
    var len = Math.floor(c.sampleRate * 2);
    var nb = c.createBuffer(1, len, c.sampleRate);
    var nd = nb.getChannelData(0);
    for (var i = 0; i < len; i++) nd[i] = Math.random() * 2 - 1;
    AU.noiseBuf = nb;
  };

  AU.setAmbGain = function (v, tc) {
    if (!AU.ctx) return;
    AU.amb.gain.setTargetAtTime(v, AU.ctx.currentTime, tc || 0.3);
  };

  // ---------- simple generators ----------
  function tone(freq, dur, gain, type, when, slideTo, dest) {
    var c = AU.ctx; if (!c) return;
    var t0 = c.currentTime + (when || 0);
    var o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + Math.min(0.02, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest || AU.sfxBus);
    o.start(t0); o.stop(t0 + dur + 0.06);
  }
  function noiseBurst(dur, gain, ftype, f0, f1, q, when, dest) {
    var c = AU.ctx; if (!c) return;
    var t0 = c.currentTime + (when || 0);
    var s = c.createBufferSource(); s.buffer = AU.noiseBuf; s.loop = true;
    var f = c.createBiquadFilter(); f.type = ftype || 'lowpass';
    f.frequency.setValueAtTime(f0, t0);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    if (q) f.Q.value = q;
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(dest || AU.sfxBus);
    s.start(t0, Math.random()); s.stop(t0 + dur + 0.06);
  }

  // ---------- ambience ----------
  AU.stopAmb = function () {
    if (AU.ambNodes) { AU.ambNodes.forEach(function (n) { try { n.stop(); } catch (e) {} }); AU.ambNodes = null; }
    AU.ambMode = null;
  };
  AU.startLobbyHum = function () {
    AU.stopAmb();
    var c = AU.ctx; if (!c) return;
    var g = c.createGain(); g.gain.value = 0.11; g.connect(AU.amb);
    var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 430; lp.connect(g);
    var o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 60;
    var g1 = c.createGain(); g1.gain.value = 0.42; o1.connect(g1); g1.connect(lp);
    var o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.value = 120;
    var g2 = c.createGain(); g2.gain.value = 0.30; o2.connect(g2); g2.connect(lp);
    var o3 = c.createOscillator(); o3.type = 'sine'; o3.frequency.value = 180;
    var g3 = c.createGain(); g3.gain.value = 0.16; o3.connect(g3); g3.connect(lp);
    var n = c.createBufferSource(); n.buffer = AU.noiseBuf; n.loop = true;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3600; bp.Q.value = 1.2;
    var ng = c.createGain(); ng.gain.value = 0.030; n.connect(bp); bp.connect(ng); ng.connect(AU.amb);
    var lfo = c.createOscillator(); lfo.frequency.value = 0.37;
    var lg = c.createGain(); lg.gain.value = 0.011; lfo.connect(lg); lg.connect(ng.gain);
    [o1, o2, o3, n, lfo].forEach(function (o) { o.start(); });
    AU.ambNodes = [o1, o2, o3, n, lfo];
    AU.ambMode = 'lobby';
  };
  AU.startPoolAmb = function () {
    AU.stopAmb();
    var c = AU.ctx; if (!c) return;
    var g = c.createGain(); g.gain.value = 0.10; g.connect(AU.amb);
    var n = c.createBufferSource(); n.buffer = AU.noiseBuf; n.loop = true;
    var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 290;
    n.connect(lp); lp.connect(g);
    var n2 = c.createBufferSource(); n2.buffer = AU.noiseBuf; n2.loop = true; n2.playbackRate.value = 0.72;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1050; bp.Q.value = 0.7;
    var g2 = c.createGain(); g2.gain.value = 0.018; n2.connect(bp); bp.connect(g2); g2.connect(AU.amb);
    n.start(); n2.start();
    AU.ambNodes = [n, n2];
    AU.ambMode = 'pool';
  };

  // ---------- monster static loop ----------
  AU.startMonsterStatic = function () {
    AU.stopMonsterStatic();
    var c = AU.ctx; if (!c) return;
    var n = c.createBufferSource(); n.buffer = AU.noiseBuf; n.loop = true;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2300; bp.Q.value = 2.4;
    var g = c.createGain(); g.gain.value = 0;
    n.connect(bp); bp.connect(g); g.connect(AU.sfxBus); n.start();
    AU.staticNodes = { n: n, g: g };
  };
  AU.stopMonsterStatic = function () {
    if (AU.staticNodes) { try { AU.staticNodes.n.stop(); } catch (e) {} AU.staticNodes = null; }
  };
  AU.setStatic = function (v) {
    if (!AU.ctx || !AU.staticNodes) return;
    AU.staticNodes.g.gain.setTargetAtTime(v, AU.ctx.currentTime, 0.12);
  };

  // ---------- TV static loop ----------
  AU.startTvStatic = function () {
    AU.stopTvStatic();
    var c = AU.ctx; if (!c) return;
    var n = c.createBufferSource(); n.buffer = AU.noiseBuf; n.loop = true; n.playbackRate.value = 1.6;
    var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2900; bp.Q.value = 0.6;
    var g = c.createGain(); g.gain.value = 0.035;
    n.connect(bp); bp.connect(g); g.connect(AU.sfxBus); n.start();
    AU.tvStaticNodes = n;
  };
  AU.stopTvStatic = function () {
    if (AU.tvStaticNodes) { try { AU.tvStaticNodes.stop(); } catch (e) {} AU.tvStaticNodes = null; }
  };

  // ---------- voice ----------
  AU.loadVoice = function (file, cb) {
    if (AU.buffers[file]) { cb(null, AU.buffers[file]); return; }
    if (AU.loading[file]) { AU.loading[file].push(cb); return; }
    AU.loading[file] = [cb];
    if (!AU.ctx) { var q = AU.loading[file]; delete AU.loading[file]; q.forEach(function (f) { f('no audio'); }); return; }
    fetch(file).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); }).then(function (ab) {
      return new Promise(function (res, rej) { AU.ctx.decodeAudioData(ab, res, rej); });
    }).then(function (buf) {
      AU.buffers[file] = buf;
      var cbs = AU.loading[file]; delete AU.loading[file];
      cbs.forEach(function (f) { f(null, buf); });
    }).catch(function (err) {
      var cbs = AU.loading[file]; delete AU.loading[file];
      cbs.forEach(function (f) { f(err); });
    });
  };
  AU.stopVoice = function () {
    if (AU.curVoice) { var v = AU.curVoice; AU.curVoice = null; try { v.src.onended = null; v.src.stop(); } catch (e) {} }
  };
  AU.playVoice = function (file, onEnded, onBuf) {
    AU.stopVoice();
    var c = AU.ctx;
    if (!c) { if (onEnded) setTimeout(onEnded, 5200); return; }
    AU.loadVoice(file, function (err, buf) {
      if (err || !buf) { if (onEnded) setTimeout(onEnded, 6500); return; }
      if (onBuf) onBuf(buf);
      var src = c.createBufferSource(); src.buffer = buf; src.connect(AU.voiceBus);
      var v = { src: src, buf: buf, t0: c.currentTime, dur: buf.duration };
      AU.curVoice = v;
      src.onended = function () { if (AU.curVoice === v) { AU.curVoice = null; if (onEnded) onEnded(); } };
      src.start();
    });
  };

  // ---------- sfx ----------
  var S = AU.sfx = {};
  S.stepCarpet = function () { noiseBurst(0.09, 0.085, 'lowpass', 340, 130); tone(68, 0.07, 0.045, 'sine'); };
  S.stepWater = function () { noiseBurst(0.24, 0.12, 'bandpass', 1500, 650, 0.8); noiseBurst(0.12, 0.07, 'highpass', 2600); tone(210, 0.09, 0.028, 'sine', 0, 120); };
  S.drip = function () { tone(1050, 0.11, 0.05, 'sine', 0, 520); tone(1040, 0.09, 0.02, 'sine', 0.16, 560); tone(1020, 0.07, 0.008, 'sine', 0.30, 600); };
  S.flash = function () { noiseBurst(0.05, 0.20, 'highpass', 3200); tone(2400, 0.32, 0.045, 'sawtooth', 0, 620); tone(120, 0.3, 0.10, 'sine', 0, 70); };
  S.pickup = function () { tone(640, 0.08, 0.07, 'triangle'); tone(960, 0.13, 0.06, 'triangle', 0.07); noiseBurst(0.04, 0.05, 'highpass', 2500); };
  S.doorLocked = function () { tone(130, 0.16, 0.11, 'square', 0, 92); tone(98, 0.2, 0.09, 'square', 0.13, 80); };
  S.doorOpen = function () { noiseBurst(0.7, 0.12, 'bandpass', 260, 110, 1.3); tone(58, 0.9, 0.22, 'sine', 0, 38); tone(240, 0.25, 0.05, 'triangle', 0.1, 120); };
  S.insertClick = function () { noiseBurst(0.05, 0.14, 'highpass', 1800); tone(180, 0.06, 0.09, 'square', 0, 120); };
  S.clunk = function () { tone(95, 0.16, 0.24, 'sine', 0, 48); noiseBurst(0.07, 0.14, 'lowpass', 520); tone(140, 0.5, 0.035, 'sawtooth', 0.08, 185); };
  S.stopClick = function () { noiseBurst(0.05, 0.12, 'lowpass', 900); tone(210, 0.07, 0.07, 'square', 0, 150); };
  S.sting = function () { tone(920, 0.55, 0.075, 'sawtooth', 0, 170); noiseBurst(0.65, 0.15, 'bandpass', 2600, 1300, 2.6); tone(64, 0.8, 0.16, 'sine', 0, 42); };
  S.stun = function () { tone(1700, 0.45, 0.035, 'sine', 0, 2700); tone(2600, 0.3, 0.02, 'sine', 0.05, 1400); };
  S.chimeOpen = function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.5, 0.06, 'triangle', i * 0.1); }); };

  // ---------- the death scream (blood-curdling, fully synthesised) ----------
  AU.playScream = function () {
    var c = AU.ctx; if (!c) return;
    var t0 = c.currentTime + 0.01, dur = 2.7;
    var out = c.createGain(); out.gain.value = 0.0001;
    var shaper = c.createWaveShaper(); var curve = new Float32Array(1024);
    for (var i = 0; i < 1024; i++) { var x = i / 512 - 1; curve[i] = Math.tanh(x * 3.4); }
    shaper.curve = curve; shaper.connect(out); out.connect(AU.sfxBus);
    // envelope with panic tremor
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.exponentialRampToValueAtTime(0.62, t0 + 0.035);
    for (var k = 0; k < 22; k++) {
      var tt = t0 + 0.12 + k * 0.112;
      var lvl = 0.58 * Math.exp(-k * 0.078) * (0.70 + 0.30 * Math.sin(k * 1.9 + 0.4));
      out.gain.linearRampToValueAtTime(Math.max(0.02, lvl), tt);
    }
    out.gain.linearRampToValueAtTime(0.0001, t0 + dur);
    // echo
    var dl = c.createDelay(1.0); dl.delayTime.value = 0.17;
    var fb = c.createGain(); fb.gain.value = 0.33;
    var wet = c.createGain(); wet.gain.value = 0.42;
    out.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(AU.sfxBus);
    // formants
    function mkFormant(f0, path, q, g) {
      var b = c.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = q;
      b.frequency.setValueAtTime(f0, t0);
      for (var p = 0; p < path.length; p++) b.frequency.linearRampToValueAtTime(path[p][0], t0 + path[p][1]);
      var gg = c.createGain(); gg.gain.value = g; b.connect(gg); gg.connect(shaper);
      return b;
    }
    var F1 = mkFormant(800, [[960, 0.25], [720, 0.9], [540, 2.3]], 3.5, 1.0);
    var F2 = mkFormant(1250, [[2350, 0.3], [1900, 1.0], [1220, 2.3]], 4.5, 0.85);
    var F3 = mkFormant(2900, [[3300, 0.5], [2800, 2.0]], 6.0, 0.45);
    function voice(base, gain, mul) {
      var o = c.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(base * mul, t0);
      o.frequency.exponentialRampToValueAtTime(base * 2.15 * mul, t0 + 0.17);
      o.frequency.exponentialRampToValueAtTime(base * 1.9 * mul, t0 + 0.58);
      o.frequency.exponentialRampToValueAtTime(base * 1.35 * mul, t0 + 1.35);
      o.frequency.exponentialRampToValueAtTime(base * 0.70 * mul, t0 + 2.4);
      var lfo = c.createOscillator(); lfo.type = 'sine';
      lfo.frequency.setValueAtTime(9.5, t0); lfo.frequency.linearRampToValueAtTime(6, t0 + 1.6);
      var lg = c.createGain();
      lg.gain.setValueAtTime(base * 0.055, t0); lg.gain.linearRampToValueAtTime(base * 0.095, t0 + 0.8); lg.gain.linearRampToValueAtTime(base * 0.02, t0 + 2.3);
      lfo.connect(lg); lg.connect(o.frequency);
      var og = c.createGain(); og.gain.value = gain; o.connect(og);
      og.connect(F1); og.connect(F2); og.connect(F3); og.connect(shaper);
      o.start(t0); o.stop(t0 + dur + 0.1); lfo.start(t0); lfo.stop(t0 + dur + 0.1);
    }
    voice(330, 1.0, 1.0);
    voice(342, 0.5, 1.0);
    voice(322, 0.4, 1.04);
    // noise scream layer
    var ns = c.createBufferSource(); ns.buffer = AU.noiseBuf; ns.loop = true;
    var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1500;
    var ng = c.createGain();
    ng.gain.setValueAtTime(0.0001, t0);
    ng.gain.exponentialRampToValueAtTime(0.55, t0 + 0.03);
    for (var n = 0; n < 18; n++) {
      ng.gain.linearRampToValueAtTime(Math.max(0.015, 0.46 * Math.exp(-n * 0.14) * (0.6 + 0.4 * Math.sin(n * 2.3))), t0 + 0.1 + n * 0.125);
    }
    ng.gain.linearRampToValueAtTime(0.0001, t0 + 2.5);
    ns.connect(hp); hp.connect(ng); ng.connect(shaper); ns.start(t0, 0.3); ns.stop(t0 + 2.8);
    // sub rumble
    tone(60, 2.2, 0.34, 'sine', 0.01, 36, out);
  };

  // ---------- the ending score (warm, wistful pad + soft bells + drone) ----------
  AU.playEndingScore = function () {
    var c = AU.ctx; if (!c) return;
    var out = c.createGain(); out.gain.value = 0.17; out.connect(AU.master);
    var dl = c.createDelay(1.0); dl.delayTime.value = 0.42;
    var fb = c.createGain(); fb.gain.value = 0.36; var wet = c.createGain(); wet.gain.value = 0.5;
    out.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(AU.master);
    var t0 = c.currentTime + 0.4;
    function pad(freqs, ts, dur, g) {
      freqs.forEach(function (f) {
        [0.997, 1.003].forEach(function (dt) {
          var o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f * dt;
          var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 850;
          var gg = c.createGain();
          gg.gain.setValueAtTime(0.0001, t0 + ts);
          gg.gain.linearRampToValueAtTime(g, t0 + ts + 2.2);
          gg.gain.setValueAtTime(g, t0 + ts + dur - 2.2);
          gg.gain.linearRampToValueAtTime(0.0001, t0 + ts + dur);
          o.connect(lp); lp.connect(gg); gg.connect(out);
          o.start(t0 + ts); o.stop(t0 + ts + dur + 0.1);
        });
      });
    }
    function note(freq, ts, dur, g) {
      [[1, 'triangle', g], [2, 'sine', g * 0.30], [3, 'sine', g * 0.11]].forEach(function (cfg) {
        var o = c.createOscillator(); o.type = cfg[1]; o.frequency.value = freq * cfg[0];
        var gg = c.createGain();
        gg.gain.setValueAtTime(0.0001, t0 + ts);
        gg.gain.exponentialRampToValueAtTime(Math.max(0.0002, cfg[2]), t0 + ts + 0.02);
        gg.gain.exponentialRampToValueAtTime(0.0001, t0 + ts + dur);
        o.connect(gg); gg.connect(out);
        o.start(t0 + ts); o.stop(t0 + ts + dur + 0.05);
      });
    }
    pad([130.81, 196.00, 261.63, 329.63], 0.0, 6.2, 0.16);
    pad([110.00, 164.81, 220.00, 261.63], 4.8, 6.2, 0.15);
    pad([87.31, 130.81, 174.61, 220.00], 9.6, 6.2, 0.15);
    pad([98.00, 146.83, 196.00, 246.94], 14.4, 6.2, 0.15);
    pad([130.81, 196.00, 261.63, 329.63], 19.2, 8.5, 0.16);
    var mel = [[0.6, 659.25], [1.4, 783.99], [2.2, 523.25], [3.2, 659.25], [4.4, 440.00], [5.4, 523.25], [6.6, 659.25], [8.0, 493.88],
      [9.2, 440.00], [10.4, 523.25], [11.6, 659.25], [13.0, 587.33], [14.6, 493.88], [15.8, 440.00], [17.0, 392.00], [18.4, 493.88],
      [20.0, 523.25], [21.2, 659.25], [22.6, 783.99], [24.4, 1046.50]];
    mel.forEach(function (n) { note(n[1], n[0], 1.8, 0.11); });
    var o = c.createOscillator(); o.type = 'sine'; o.frequency.value = 55;
    var dg = c.createGain();
    dg.gain.setValueAtTime(0.0001, t0); dg.gain.linearRampToValueAtTime(0.12, t0 + 3); dg.gain.linearRampToValueAtTime(0.0001, t0 + 30);
    o.connect(dg); dg.connect(AU.master); o.start(t0); o.stop(t0 + 31);
  };
})();

/* BACKROOMS: THE HUM — real 3D renderer (Three.js + Blender GLB models with skeletal animation) */
import * as THREE from 'three';
import { GLTFLoader } from './vendor/loaders/GLTFLoader.js';
import * as SkeletonUtils from './vendor/utils/SkeletonUtils.js';

(function () {
  'use strict';
  var ART = window.BR_ART;
  var WH = 1.0, EYE = 0.56;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(t) { return t * t * (3 - 2 * t); }

  var W = window.BR_W3D = { ready: false, models: {}, initOk: false, kind: 'title' };

  var renderer = null, glCanvas = null, cam = null, vmCam = null, vmScene = null, vmHolder = null, vmFlash = null;
  var scene = null, hemi = null, spot = null, flashLight = null;
  var wire = null, mixer = null, actions = {}, curAnim = '', wireMats = [], wireBaseEm = [];
  var lastMx = 0, lastMz = 0, lastA = 0, lastPitch = 0, swayX = 0, swayY = 0;
  var crtCanvas = null, crtTex = null, crtT = 0, crtMat = null;
  var level = null;
  var js = null;
  var glowYellow = null;

  // ---------- helpers ----------
  function glowTexture(r, g, b) {
    var c = document.createElement('canvas'); c.width = 64; c.height = 64;
    var x = c.getContext('2d');
    var gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',0.95)');
    gr.addColorStop(0.35, 'rgba(' + r + ',' + g + ',' + b + ',0.45)');
    gr.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function rawTexture(key) {
    var d = ART.tex[key], TS = ART.TS || 128;
    var rgba = new Uint8Array(TS * TS * 4);
    for (var y = 0; y < TS; y++) {
      var sy = TS - 1 - y;
      for (var x = 0; x < TS; x++) {
        var si = (sy * TS + x) * 3, di = (y * TS + x) * 4;
        rgba[di] = d[si]; rgba[di + 1] = d[si + 1]; rgba[di + 2] = d[si + 2]; rgba[di + 3] = 255;
      }
    }
    var t = new THREE.DataTexture(rgba, TS, TS, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    t.anisotropy = 4; t.needsUpdate = true;
    return t;
  }
  function texMat(key, opts) {
    var t = rawTexture(key);
    return new THREE.MeshStandardMaterial(Object.assign({ map: t, roughness: 0.88, metalness: 0.0 }, opts || {}));
  }

  function init() {
    glCanvas = document.getElementById('gl');
    if (!glCanvas) return;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, powerPreference: 'high-performance' });
    } catch (e) { renderer = null; return; }
    renderer.setPixelRatio(1);
    renderer.setSize(960, 540, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    cam = new THREE.PerspectiveCamera(64, 16 / 9, 0.03, 60);
    cam.rotation.order = 'YXZ';
    // viewmodel scene (separate pass so it never clips into walls)
    vmScene = new THREE.Scene();
    vmCam = new THREE.PerspectiveCamera(35, 16 / 9, 0.01, 10);
    vmScene.add(new THREE.HemisphereLight(0xfff0d8, 0x2a2c22, 1.25));
    var dl = new THREE.DirectionalLight(0xfff0d8, 1.8); dl.position.set(-0.5, 0.9, 0.6); vmScene.add(dl);
    var fl = new THREE.DirectionalLight(0x86a8ff, 0.65); fl.position.set(0.8, 0.2, 0.4); vmScene.add(fl);
    vmHolder = new THREE.Group(); vmScene.add(vmHolder);
    vmFlash = new THREE.PointLight(0xfff8e0, 0, 3, 1.5); vmFlash.position.set(-0.14, 0.1, -0.25); vmScene.add(vmFlash);
    glowYellow = glowTexture(255, 205, 110);
    W.renderer = renderer;
    W.initOk = true;
  }

  // ---------- model loading ----------
  function loadModels(cb) {
    var loader = new GLTFLoader();
    var files = { wire: 'models/wire.glb', tv: 'models/tv.glb', tape: 'models/tape.glb', vm: 'models/viewmodel.glb' };
    var keys = Object.keys(files), left = keys.length, err = null;
    keys.forEach(function (k) {
      loader.load(files[k], function (g) {
        W.models[k] = g;
        if (k === 'vm') {
          var vmRoot = g.scene;
          vmRoot.rotation.x = Math.PI / 2;
          vmRoot.scale.setScalar(0.75);
          vmHolder.add(vmRoot);
          var vbb = new THREE.Box3().setFromObject(vmHolder);
          W.vmDbg = { sc: vmRoot.scale.x, rx: +vmRoot.rotation.x.toFixed(2), fov: vmCam.fov, min: vbb.min.toArray().map(function (v) { return +v.toFixed(2); }), max: vbb.max.toArray().map(function (v) { return +v.toFixed(2); }) };
        }
        if (--left === 0) { W.ready = true; cb(err); }
      }, undefined, function () { err = err || ('Could not load ' + files[k]); if (--left === 0) cb(err); });
    });
  }

  // ---------- level building ----------
  function disposeScene() {
    js = null; wire = null; mixer = null; actions = {}; curAnim = ''; wireMats = []; wireBaseEm = [];
    if (scene) {
      scene.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
        if (o.material) { var ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(function (m) { if (m && m !== crtMat) m.dispose(); }); }
      });
    }
    scene = null; level = null; hemi = null; spot = null; flashLight = null;
  }

  function drawCRT(now) {
    var c = crtCanvas.getContext('2d'); var w = crtCanvas.width, h = crtCanvas.height;
    c.fillStyle = '#04130e'; c.fillRect(0, 0, w, h);
    for (var y = 0; y < h; y += 2) {
      c.fillStyle = 'rgba(110,240,190,' + (0.06 + Math.random() * 0.16) + ')'; c.fillRect(0, y, w, 1);
    }
    for (var i = 0; i < 12; i++) {
      var yy = (Math.random() * h) | 0;
      c.fillStyle = 'rgba(200,255,235,' + (0.22 + Math.random() * 0.4) + ')';
      c.fillRect(Math.random() * w * 0.5, yy, w * (0.15 + Math.random() * 0.6), 1 + ((Math.random() * 2) | 0));
    }
    var roll = ((now * 40) % (h + 24)) - 12;
    c.fillStyle = 'rgba(160,255,220,0.12)'; c.fillRect(0, roll, w, 10);
    c.fillStyle = 'rgba(160,255,220,0.55)'; c.font = 'bold 11px monospace'; c.fillText('PLAY \u25B6', 8, 15);
    c.fillStyle = 'rgba(160,255,220,0.35)'; c.fillText('SP  0:00:00', 8, h - 8);
    if (crtTex) crtTex.needsUpdate = true;
  }

  function buildLevel(lv) {
    disposeScene();
    if (!renderer) return;
    var def = lv.def, Wd = lv.W, Hd = lv.H, grid = lv.grid, isPool = lv.isPool;
    scene = new THREE.Scene();
    var fogCol = new THREE.Color(def.fog[0] / 255, def.fog[1] / 255, def.fog[2] / 255).multiplyScalar(2.1);
    scene.background = fogCol;
    scene.fog = new THREE.FogExp2(fogCol, isPool ? 0.058 : 0.056);
    var hemiBase = isPool ? 0.98 : 0.92;
    hemi = new THREE.HemisphereLight(isPool ? 0xdcf6f2 : 0xfff2cc, isPool ? 0x144040 : 0x5a4c24, hemiBase);
    scene.add(hemi);

    var wallCells = [], pillarCells = [], openCells = [];
    for (var y = 0; y < Hd; y++) for (var x = 0; x < Wd; x++) {
      var ch = def.map[y][x], g = grid[y * Wd + x];
      if (ch === '#') wallCells.push([x, y]); else if (ch === 'P') pillarCells.push([x, y]);
      if (g === 0) openCells.push([x, y]);
    }
    var m4 = new THREE.Matrix4();
    // walls
    var wallMat = texMat(def.tex.wall, { roughness: 0.92 });
    var wallMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, WH, 1), wallMat, wallCells.length);
    wallCells.forEach(function (c, i) { m4.makeTranslation(c[0] + 0.5, WH / 2, c[1] + 0.5); wallMesh.setMatrixAt(i, m4); });
    wallMesh.instanceMatrix.needsUpdate = true; scene.add(wallMesh);
    // pillars
    if (pillarCells.length) {
      var pillarMat = texMat(def.tex.pillar, { roughness: 0.78 });
      var pillarMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.62, WH, 0.62), pillarMat, pillarCells.length);
      pillarCells.forEach(function (c, i) { m4.makeTranslation(c[0] + 0.5, WH / 2, c[1] + 0.5); pillarMesh.setMatrixAt(i, m4); });
      pillarMesh.instanceMatrix.needsUpdate = true; scene.add(pillarMesh);
    }
    // floor
    var floorMat = texMat(isPool ? 'poolFloor' : 'carpet', isPool ? { roughness: 0.22, metalness: 0.3 } : { roughness: 0.95 });
    floorMat.map.repeat.set(Wd, Hd);
    var floor = new THREE.Mesh(new THREE.PlaneGeometry(Wd, Hd), floorMat);
    floor.rotation.x = -Math.PI / 2; floor.position.set(Wd / 2, 0, Hd / 2); scene.add(floor);
    // pool water overlay (shimmering layer)
    var waterMat = null;
    if (isPool) {
      waterMat = new THREE.MeshStandardMaterial({ color: 0x6fd0d6, transparent: true, opacity: 0.20, roughness: 0.08, metalness: 0.55, depthWrite: false });
      var water = new THREE.Mesh(new THREE.PlaneGeometry(Wd, Hd), waterMat);
      water.rotation.x = -Math.PI / 2; water.position.set(Wd / 2, 0.02, Hd / 2); scene.add(water);
    }
    // ceiling
    var ceilMat = texMat(isPool ? 'poolCeil' : 'ceilTile', { roughness: 0.9 });
    ceilMat.map.repeat.set(Wd, Hd);
    var ceil = new THREE.Mesh(new THREE.PlaneGeometry(Wd, Hd), ceilMat);
    ceil.rotation.x = Math.PI / 2; ceil.position.set(Wd / 2, WH, Hd / 2); scene.add(ceil);

    // lamps / lights
    var lampCands = [];
    for (var i = 0; i < openCells.length; i++) {
      var c = openCells[i];
      if (!isPool && c[0] % 3 === 1 && c[1] % 3 === 1) lampCands.push(c);
      else if (isPool && c[0] % 4 === 2 && c[1] % 4 === 2) lampCands.push(c);
    }
    if (!isPool && lampCands.length) {
      var lampTex = rawTexture('ceilLamp');
      var lampMat = new THREE.MeshBasicMaterial({ map: lampTex, toneMapped: false });
      var lampMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.34, 0.34), lampMat, lampCands.length);
      var rot = new THREE.Matrix4().makeRotationX(Math.PI / 2);
      lampCands.forEach(function (c, k) { m4.makeTranslation(c[0] + 0.5, WH - 0.006, c[1] + 0.5).multiply(rot); lampMesh.setMatrixAt(k, m4); });
      lampMesh.instanceMatrix.needsUpdate = true; scene.add(lampMesh);
    }
    var step = Math.max(1, Math.ceil(lampCands.length / 12));
    for (var li = 0; li < lampCands.length; li += step) {
      var lc = lampCands[li];
      var pl = new THREE.PointLight(isPool ? 0xa8f0ea : 0xffe2a6, isPool ? 5.0 : 5.6, isPool ? 6.5 : 6.0, 1.3);
      pl.position.set(lc[0] + 0.5, WH - 0.14, lc[1] + 0.5); scene.add(pl);
    }

    // TV on a small table
    var tv = lv.tv;
    var tableMat = new THREE.MeshStandardMaterial({ color: 0x3a2a17, roughness: 0.8 });
    var tvRy = isPool ? 0.36 : -2.78;
    var table = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.15, 0.5), tableMat);
    table.position.set(tv.x, 0.075, tv.y); table.rotation.y = tvRy; scene.add(table);
    var tvRoot = W.models.tv.scene.clone(true);
    tvRoot.scale.setScalar(0.36);
    tvRoot.position.set(tv.x, 0.15, tv.y);
    tvRoot.rotation.y = tvRy;
    crtCanvas = crtCanvas || document.createElement('canvas'); crtCanvas.width = 160; crtCanvas.height = 104;
    if (!crtTex) { crtTex = new THREE.CanvasTexture(crtCanvas); crtTex.colorSpace = THREE.SRGBColorSpace; }
    crtMat = new THREE.MeshBasicMaterial({ map: crtTex, fog: false, toneMapped: false });
    var flap = tvRoot.getObjectByName('VHSFlap'), knobL = tvRoot.getObjectByName('knobL'), knobR = tvRoot.getObjectByName('knobR');
    tvRoot.traverse(function (o) { if (o.name === 'CRT') o.material = crtMat; });
    scene.add(tvRoot);
    var tvLight = new THREE.PointLight(0x86ffd0, 1.4, 2.4, 1.6);
    tvLight.position.set(tv.x + Math.sin(tvRy) * 0.28, 0.44, tv.y + Math.cos(tvRy) * 0.28); scene.add(tvLight);
    drawCRT(0);

    // tapes
    var crateMat = new THREE.MeshStandardMaterial({ color: 0x2c2013, roughness: 0.85 });
    var tapes = lv.tapes.map(function (tp, k) {
      var crate = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.2), crateMat);
      crate.position.set(tp.x, 0.1, tp.y); crate.rotation.y = k * 0.5 + 0.2; scene.add(crate);
      var pivot = new THREE.Group(); pivot.position.set(tp.x, 0.30, tp.y);
      var root = W.models.tape.scene.clone(true);
      root.scale.setScalar(0.135); root.rotation.x = -Math.PI / 2;
      pivot.add(root); pivot.rotation.y = k * 1.3;
      var spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowYellow, color: 0xffc870, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
      spr.scale.set(0.7, 0.7, 1); spr.position.y = 0.0; pivot.add(spr);
      scene.add(pivot);
      return { tp: tp, pivot: pivot, spr: spr, phase: k * 2.1 };
    });

    // exit door
    var door = lv.door;
    var dMat = texMat(def.tex.door, { roughness: 0.55, metalness: 0.35 });
    var frameMat = new THREE.MeshStandardMaterial({ color: isPool ? 0x7d8588 : 0x5a1f12, roughness: 0.55, metalness: 0.45 });
    var doorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.9, 0.09), [frameMat, frameMat, frameMat, frameMat, dMat, dMat]);
    var doorRoot = new THREE.Group(); doorRoot.position.set(door.x, 0, door.y); doorRoot.rotation.y = Math.PI / 2;
    doorMesh.position.y = 0.455; doorRoot.add(doorMesh);
    var frameTop = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.05, 0.14), frameMat); frameTop.position.y = 0.925; doorRoot.add(frameTop);
    scene.add(doorRoot);
    var doorLight = new THREE.PointLight(0xff3a26, 2.2, 2.8, 2);
    doorLight.position.set(door.x - 0.32, 0.62, door.y); scene.add(doorLight);

    // monster
    if (W.models.wire) {
      wire = SkeletonUtils.clone(W.models.wire.scene);
      var bb = new THREE.Box3().setFromObject(wire);
      var natH = Math.max(0.1, bb.max.y - bb.min.y);
      wire.scale.setScalar(0.93 / natH);
      wire.position.set(lv.monster.x, 0, lv.monster.y);
      wireMats = []; wireBaseEm = [];
      wire.traverse(function (o) {
        if (o.isMesh) {
          o.material = o.material.clone(); o.frustumCulled = false;
          wireMats.push(o.material);
          wireBaseEm.push(o.material.emissive ? o.material.emissive.getHex() : 0);
        }
      });
      mixer = new THREE.AnimationMixer(wire);
      actions = {};
      W.models.wire.animations.forEach(function (clip) { actions[clip.name] = mixer.clipAction(clip); });
      curAnim = ''; lastMx = lv.monster.x; lastMz = lv.monster.y;
      scene.add(wire);
    }

    // camera + lights
    if (!cam) cam = new THREE.PerspectiveCamera(64, 16 / 9, 0.03, 60);
    cam.rotation.order = 'YXZ';
    cam.fov = 64; cam.updateProjectionMatrix();
    scene.add(cam);
    spot = new THREE.SpotLight(0xfff1d0, 12, 24, 0.58, 0.85, 1.0);
    spot.position.set(0.10, -0.09, 0.02); spot.target.position.set(0.0, -0.06, -4);
    cam.add(spot); cam.add(spot.target);
    flashLight = new THREE.PointLight(0xfff6dc, 0, 14, 1.6); flashLight.position.set(0, 0.03, 0.04); cam.add(flashLight);

    level = { lv: lv, isPool: isPool, floorMat: floorMat, waterMat: waterMat, tapes: tapes, tv: { root: tvRoot, light: tvLight, flap: flap, knobL: knobL, knobR: knobR },
      door: { root: doorRoot, mesh: doorMesh, light: doorLight, openT: 0 }, hemiBase: hemiBase };
  }

  function setMode(kind) {
    W.kind = kind;
    if (glCanvas) glCanvas.style.visibility = (kind === 'tv') ? 'hidden' : 'visible';
  }

  function applyFov(fov) {
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }

  // ---------- per-frame update + render ----------
  function render(G, dt, kind) {
    if (!renderer || !scene || !level) return;
    var p = G.player, lv = level.lv, t = G.t, isPlay = (kind === 'play');
    var mv = G.moving ? 1 : 0.22, rn = G.running ? 1.35 : 1;
    var k = G.kick || 0;
    var bob = isPlay ? Math.sin(G.walkT * 2.0) * 0.010 * mv * rn : 0;
    applyFov(64);
    cam.position.set(p.x, EYE + bob - k * 0.02, p.y);
    cam.rotation.set((G.pitch || 0) + k * 0.03 + (isPlay ? Math.sin(G.walkT) * 0.004 * mv : 0), -(p.a + Math.PI / 2), k * 0.02 + (isPlay ? Math.sin(G.walkT * 0.5) * 0.004 * mv : 0));

    var fv = (isPlay && G.flashT > 0) ? clamp(G.flashT / 0.24, 0, 1) : 0;
    spot.intensity = (isPlay ? 12 : 10) * (1 + 1.7 * fv);
    flashLight.intensity = 34 * fv;
    hemi.intensity = level.hemiBase * (1 + 0.55 * fv) * (kind === 'title' ? 1.15 : 1);

    // CRT + TV + knobs
    crtT -= dt;
    if (crtT <= 0) { crtT = 0.085; drawCRT(t); }
    var tv = level.tv;
    tv.light.intensity = 1.1 + Math.sin(t * 41) * 0.22 + Math.random() * 0.2;
    if (tv.knobL) tv.knobL.rotation.z = Math.sin(t * 0.4) * 0.5;
    if (tv.knobR) tv.knobR.rotation.z = Math.cos(t * 0.3) * 0.6;
    if (tv.flap) tv.flap.rotation.x = 0.14 + Math.sin(t * 2.1) * 0.015;

    // tapes
    for (var i = 0; i < level.tapes.length; i++) {
      var tp = level.tapes[i];
      if (tp.tp.taken) { tp.pivot.visible = false; continue; }
      tp.pivot.rotation.y += dt * 0.9;
      tp.pivot.position.y = 0.31 + Math.sin(t * 2.2 + tp.phase) * 0.022;
      tp.spr.material.opacity = 0.40 + 0.18 * Math.sin(t * 3 + tp.phase);
    }

    // water shimmer
    if (level.isPool) {
      level.floorMat.map.offset.set(Math.sin(t * 0.22) * 0.02 + Math.sin(t * 0.71) * 0.006, Math.cos(t * 0.17) * 0.02 + Math.sin(t * 0.53) * 0.006);
      if (level.waterMat) level.waterMat.opacity = 0.17 + 0.05 * Math.sin(t * 1.7);
    }

    // door state
    var allPlayed = lv.tapes.every(function (t2) { return G.bag[t2.id] === 'played'; });
    var dr = level.door;
    if (allPlayed && dr.openT < 1) dr.openT = Math.min(1, dr.openT + dt * 0.8);
    if (!allPlayed) dr.openT = 0;
    dr.mesh.position.y = 0.455 + smooth(dr.openT) * 0.86;
    dr.light.color.setHex(allPlayed ? 0x4dff8c : 0xff3a26);
    dr.light.intensity = (allPlayed ? 3.2 : 1.8) + Math.sin(t * (allPlayed ? 2.5 : 5)) * 0.6;

    // monster
    if (wire && mixer && !js) {
      var m = lv.monster;
      wire.position.set(m.x, 0, m.y);
      var dx = p.x - m.x, dz = p.y - m.y, dist = Math.hypot(dx, dz);
      var spd = Math.hypot(m.x - lastMx, m.y - lastMz) / Math.max(dt, 0.001);
      var wantYaw = wire.rotation.y;
      if (m.freeze > 0) wantYaw = Math.atan2(p.x - m.x, p.y - m.y);
      else if (spd > 0.2 && dt > 0) wantYaw = Math.atan2(m.x - lastMx, m.y - lastMz);
      else if (dist < 6) wantYaw = Math.atan2(dx, dz);
      var dyw = wantYaw - wire.rotation.y; dyw = Math.atan2(Math.sin(dyw), Math.cos(dyw));
      wire.rotation.y += dyw * Math.min(1, dt * 6);
      var want = m.freeze > 0 ? 'Idle' : (m.state === 'chase' ? 'Stalk' : 'Walk');
      if (want !== curAnim && actions[want]) {
        var na = actions[want];
        na.reset(); na.setEffectiveWeight(1); na.setEffectiveTimeScale(1); na.fadeIn(0.22).play();
        if (curAnim && actions[curAnim]) actions[curAnim].fadeOut(0.22);
        curAnim = want;
      }
      if (curAnim && actions[curAnim]) actions[curAnim].timeScale = (m.freeze > 0 ? 0 : (m.state === 'chase' ? 1.3 : 0.85));
      if (m.freeze <= 0) mixer.update(dt);
      var em = 0.40 + 0.25 * Math.sin(t * 24);
      for (var j = 0; j < wireMats.length; j++) {
        var wm = wireMats[j]; if (!wm.emissive) continue;
        if (m.freeze > 0) { wm.emissive.setHex(0x9fb8e0); wm.emissiveIntensity = em; }
        else { wm.emissive.setHex(wireBaseEm[j]); wm.emissiveIntensity = 1; }
      }
      lastMx = m.x; lastMz = m.y;
    }

    renderer.autoClear = true;
    renderer.render(scene, cam);

    // viewmodel pass
    if (isPlay && vmHolder) {
      var bx = Math.cos(G.walkT) * 0.024 * mv * rn + Math.sin(t * 1.3) * 0.004;
      var by = -Math.abs(Math.sin(G.walkT)) * 0.022 * mv * rn + Math.sin(t * 1.7) * 0.0035;
      var da = p.a - lastA; da = Math.atan2(Math.sin(da), Math.cos(da));
      swayX += (clamp(-da * 0.9, -0.06, 0.06) - swayX) * Math.min(1, dt * 10);
      swayY += (clamp(-((G.pitch || 0) - lastPitch) * 0.9, -0.05, 0.05) - swayY) * Math.min(1, dt * 10);
      lastA = p.a; lastPitch = G.pitch || 0;
      vmHolder.position.set(0.075 + bx * 0.8 + swayX, 0.022 + by * 0.8 + swayY + k * 0.03, 0.02 + k * 0.07);
      vmHolder.rotation.set(-k * 0.16 + by * 3.2, -swayX * 1.6, bx * 2.2 + k * 0.05);
      vmFlash.intensity = fv * 7.0;
      renderer.autoClear = false; renderer.clearDepth();
      renderer.render(vmScene, vmCam);
      renderer.autoClear = true;
    }
  }

  // ---------- death jumpscare (3D lunge) ----------
  function startJumpscare(G) {
    if (!wire || !level || !renderer) { js = null; return; }
    var p = G.player, m = G.lv.monster;
    js = { t: 0, px: p.x, pz: p.y, pa: p.a, pitch: G.pitch || 0, mx0: m.x, mz0: m.y, d0: Math.hypot(m.x - p.x, m.y - p.y) };
    if (actions.Lunge) {
      var a = actions.Lunge;
      a.reset(); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.timeScale = 1.2; a.setEffectiveWeight(1);
      if (curAnim && actions[curAnim]) actions[curAnim].fadeOut(0.08);
      a.fadeIn(0.05).play(); curAnim = 'Lunge';
    }
  }
  function endJumpscare() {
    js = null;
    if (wire) wire.position.y = 0;
    for (var j = 0; j < wireMats.length; j++) { var wm = wireMats[j]; if (wm.emissive) { wm.emissive.setHex(wireBaseEm[j]); wm.emissiveIntensity = 1; } }
    if (actions.Lunge) actions.Lunge.stop();
    curAnim = '';
  }
  function renderDeath(G, dt) {
    if (!renderer || !scene || !level || !js) return;
    js.t += dt; var t = js.t;
    var u = clamp(t / 0.9, 0, 1), e = 1 - Math.pow(1 - u, 3);
    var fx = Math.cos(js.pa), fz = Math.sin(js.pa);
    var d = clamp(Math.min(js.d0, 2.6) * (1 - e) + 0.62 * e, 0.55, 3.2);
    var mx = js.px + fx * d, mz = js.pz + fz * d;
    if (wire) {
      wire.position.set(mx, 0.02 * e, mz);
      wire.rotation.y = Math.atan2(js.px - mx, js.pz - mz);
    }
    if (mixer) mixer.update(dt);
    for (var j = 0; j < wireMats.length; j++) { var wm = wireMats[j]; if (wm.emissive) { wm.emissive.setHex(0xff3014); wm.emissiveIntensity = 0.45 + 0.55 * Math.abs(Math.sin(t * 46)); } }
    applyFov(64 - 10 * e);
    var jx = (Math.random() - 0.5) * 0.05 * (0.4 + e), jy = (Math.random() - 0.5) * 0.04 * (0.4 + e);
    cam.position.set(js.px + jx, EYE + jy - 0.03 * e, js.pz + jzJitter(js, e));
    cam.rotation.set(0, 0, 0);
    cam.lookAt(mx, 0.78 + 0.06 * e, mz);
    cam.rotation.z = Math.sin(t * 58) * 0.05;
    spot.intensity = 10 + 5 * e;
    flashLight.intensity = (Math.random() < 0.5 ? 1 : 0.3) * 12 * (1 - 0.3 * e);
    hemi.intensity = 0.42 + 0.2 * Math.sin(t * 38);
    renderer.autoClear = true;
    renderer.render(scene, cam);
  }
  function jzJitter(js, e) { return (Math.random() - 0.5) * 0.05 * (0.4 + e); }

  W.loadModels = loadModels;
  W.buildLevel = buildLevel;
  W.setMode = setMode;
  W.render = render;
  W.renderDeath = renderDeath;
  W.startJumpscare = startJumpscare;
  W.endJumpscare = endJumpscare;
  W.level = function () { return level; };

  init();
  window.dispatchEvent(new Event('br-w3d-ready'));
})();

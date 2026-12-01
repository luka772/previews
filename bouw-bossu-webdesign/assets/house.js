// Bouw Bossu · a house that bricklays itself under your scroll.
import * as THREE from 'three';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

export function createHouse(canvas, opts = {}) {
  const mobile = innerWidth < 760;
  const RM = opts.reduced;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.5 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.localClippingEnabled = true;

  const scene = new THREE.Scene();
  const BG_NIGHT = new THREE.Color('#161B1F'), BG_DUSK = new THREE.Color('#1E2833');
  scene.background = BG_NIGHT.clone();
  scene.fog = new THREE.Fog(scene.background, 30, 75);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;

  const camera = new THREE.PerspectiveCamera(mobile ? 44 : 30, 1, 0.1, 200);

  // ---------- light ----------
  const hemi = new THREE.HemisphereLight('#CBD6E4', '#3A332D', 0.75); scene.add(hemi);
  const sun = new THREE.DirectionalLight('#FFE7C8', 2.4);
  sun.position.set(14, 20, 12); sun.castShadow = true;
  const S = sun.shadow; S.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  Object.assign(S.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 60 }); S.bias = -0.0006; S.normalBias = 0.02;
  scene.add(sun);
  const rim = new THREE.DirectionalLight('#8FB3FF', 0.6); rim.position.set(-15, 8, -12); scene.add(rim);
  const inner = [new THREE.PointLight('#FFC98A', 0, 14, 1.6), new THREE.PointLight('#FFC98A', 0, 12, 1.6)];
  inner[0].position.set(-0.8, 1.6, 2.5); inner[1].position.set(0.4, 4.3, 2.8); inner.forEach(l => scene.add(l));

  // ---------- dimensions ----------
  const W = 7.6, D = 11, H = 5.1;               // width (gable), depth, eave height
  const BL = 0.44, BH = 0.14, BD = 0.22, PL = 0.465, PH = 0.155; // brick + pitch
  const courses = Math.round(H / PH);
  const peakY = H + W / 2;

  // openings per wall (in wall-local u = along wall, y)
  const openings = {
    front: [ { u0: -3.0, u1: 0.4, y0: 0.0, y1: 2.75, kind: 'glass', mull: 3 }, { u0: 1.3, u1: 2.55, y0: 0.0, y1: 2.45, kind: 'door' },
             { u0: -1.35, u1: 1.35, y0: 3.3, y1: 4.95, kind: 'glass', mull: 2 }, { u0: -0.5, u1: 0.5, y0: 6.0, y1: 7.25, kind: 'glass' } ],
    back:  [ { u0: -3.0, u1: 3.0, y0: 0.0, y1: 2.75, kind: 'glass', mull: 4 }, { u0: -1.0, u1: 1.0, y0: 3.4, y1: 4.9, kind: 'glass' } ],
    left:  [ { u0: -3.2, u1: -1.6, y0: 3.4, y1: 4.8, kind: 'glass' }, { u0: 0.8, u1: 2.4, y0: 0.9, y1: 2.5, kind: 'glass' } ],
    right: [ { u0: -2.6, u1: -0.4, y0: 0.9, y1: 2.5, kind: 'glass', mull: 2 }, { u0: 1.6, u1: 3.2, y0: 3.4, y1: 4.8, kind: 'glass' } ],
  };
  // walls: origin, direction of u, outward normal, length, gable?
  const walls = {
    front: { o: new THREE.Vector3(0, 0, D / 2), u: new THREE.Vector3(1, 0, 0), n: new THREE.Vector3(0, 0, 1), half: W / 2, gable: true },
    back:  { o: new THREE.Vector3(0, 0, -D / 2), u: new THREE.Vector3(-1, 0, 0), n: new THREE.Vector3(0, 0, -1), half: W / 2, gable: true },
    left:  { o: new THREE.Vector3(-W / 2, 0, 0), u: new THREE.Vector3(0, 0, 1), n: new THREE.Vector3(-1, 0, 0), half: D / 2 - BD, gable: false },
    right: { o: new THREE.Vector3(W / 2, 0, 0), u: new THREE.Vector3(0, 0, -1), n: new THREE.Vector3(1, 0, 0), half: D / 2 - BD, gable: false },
  };
  const rnd = mulberry(7);
  const items = []; // {kind, tp, tq, ts, sp, sq, d, dur}

  // ---------- bricks ----------
  const palette = ['#8E4A35', '#9C5A3F', '#7A3E2E', '#A8674A', '#6E3A2C', '#94523B', '#85614F', '#B07052'].map(c => new THREE.Color(c));
  const brickData = [];
  const SLAB = 0.32;
  for (const [name, w] of Object.entries(walls)) {
    const totalC = w.gable ? Math.ceil((peakY - 0.02) / PH) : courses;
    for (let c = 0; c < totalC; c++) {
      const y0 = c * PH, yc = y0 + BH / 2;
      let half = w.half;
      if (w.gable && yc > H) { half = W / 2 - (yc + BH / 2 - H) - 0.02; if (half < BL * 0.3) continue; }
      const off = (c % 2) ? PL / 2 : 0;
      for (let u = -half - PL + off; u < half; u += PL) {
        let segs = [[Math.max(u, -half), Math.min(u + BL, half)]];
        for (const o of openings[name]) {
          if (yc + BH / 2 <= o.y0 + 0.01 || yc - BH / 2 >= o.y1 - 0.01) continue;
          segs = segs.flatMap(([a, b]) => (b <= o.u0 || a >= o.u1) ? [[a, b]] : [[a, Math.min(b, o.u0)], [Math.max(a, o.u1), b]].filter(([x, y]) => y - x > 0.04));
        }
        for (const [a, b] of segs) {
          if (b - a < 0.04) continue;
          const mid = (a + b) / 2, len = b - a;
          const p = w.o.clone().addScaledVector(w.u, mid).addScaledVector(w.n, -BD / 2); p.y = SLAB + yc;
          const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), w.u);
          const jit = new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - .5) * .01, (rnd() - .5) * .012, (rnd() - .5) * .01));
          q.multiply(jit);
          brickData.push({ p, q, s: new THREE.Vector3(len / BL, 1, 1), c: palette[(rnd() * palette.length) | 0].clone().offsetHSL(0, (rnd() - .5) * .05, (rnd() - .5) * .06), y: yc });
        }
      }
    }
  }
  const brickGeo = new RoundedBoxGeometry(BL, BH, BD, 2, 0.018);
  const brickMat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 });
  const bricks = new THREE.InstancedMesh(brickGeo, brickMat, brickData.length);
  bricks.castShadow = bricks.receiveShadow = true;
  brickData.forEach((b, i) => {
    bricks.setColorAt(i, b.c);
    const sp = new THREE.Vector3((rnd() - .5) * 40, 2 + rnd() * 16, (rnd() - .65) * 30);
    const sq = new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6.3, rnd() * 6.3, rnd() * 6.3));
    items.push({ mesh: bricks, i, tp: b.p, tq: b.q, ts: b.s, sp, sq, d: 0.07 + (b.y / peakY) * 0.42 + rnd() * 0.035, dur: 0.07, spin: (rnd() - .5) });
  });
  scene.add(bricks);

  // ---------- mortar backing: grows with the courses ----------
  const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  const mortarMat = new THREE.MeshStandardMaterial({ color: '#7F786E', roughness: 1, clippingPlanes: [clip], side: THREE.DoubleSide });
  for (const [name, w] of Object.entries(walls)) {
    const sh = new THREE.Shape();
    const hl = w.gable ? W / 2 - 0.04 : w.half;
    sh.moveTo(-hl, 0); sh.lineTo(hl, 0); sh.lineTo(hl, H); if (w.gable) sh.lineTo(0, peakY); sh.lineTo(-hl, H); sh.closePath();
    for (const o of openings[name]) { const hp = new THREE.Path(); hp.moveTo(o.u0, o.y0); hp.lineTo(o.u1, o.y0); hp.lineTo(o.u1, o.y1); hp.lineTo(o.u0, o.y1); hp.closePath(); sh.holes.push(hp); }
    const g = new THREE.ExtrudeGeometry(sh, { depth: BD - 0.05, bevelEnabled: false });
    const m = new THREE.Mesh(g, mortarMat); m.receiveShadow = true;
    const basis = new THREE.Matrix4().makeBasis(w.u, new THREE.Vector3(0, 1, 0), w.n);
    m.quaternion.setFromRotationMatrix(basis);
    m.position.copy(w.o).addScaledVector(w.n, -(BD - 0.025)); m.position.y = SLAB;
    scene.add(m);
  }

  // ---------- slab ----------
  const slab = new THREE.Mesh(new THREE.BoxGeometry(W + 0.5, SLAB, D + 0.5), new THREE.MeshStandardMaterial({ color: '#8F918D', roughness: .95 }));
  slab.position.y = SLAB / 2; slab.receiveShadow = slab.castShadow = true; scene.add(slab);
  // inner floor (catches the warm light)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W - .5, D - .5), new THREE.MeshStandardMaterial({ color: '#C9B89E', roughness: .6 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = SLAB + 0.01; floor.receiveShadow = true; scene.add(floor);
  const floor2 = floor.clone(); floor2.position.y = SLAB + 3.15; scene.add(floor2);

  // ---------- roof tiles ----------
  const tileGeo = new RoundedBoxGeometry(0.42, 0.035, 0.37, 1, 0.01);
  const tileMat = new THREE.MeshStandardMaterial({ roughness: .55, metalness: .15 });
  const over = 0.35, slopeLen = (W / 2 + over) * Math.SQRT2, rows = Math.ceil(slopeLen / 0.31), cols = Math.ceil((D + 0.7) / 0.4);
  const tiles = new THREE.InstancedMesh(tileGeo, tileMat, rows * cols * 2);
  tiles.castShadow = tiles.receiveShadow = true;
  let ti = 0;
  for (const side of [-1, 1]) {
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const s = slopeLen - (r + .5) * 0.31; // distance from ridge
      const x = side * (s / Math.SQRT2), y = SLAB + peakY - s / Math.SQRT2 + 0.17;
      const z = -(D + 0.7) / 2 + (c + .5) * 0.4 + ((r % 2) ? .2 : 0) - .1;
      const tp = new THREE.Vector3(x, y, z);
      const tq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -side * Math.PI / 4));
      tq.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0));
      const col = new THREE.Color('#2B2F33').offsetHSL(0, 0, (rnd() - .5) * .05);
      tiles.setColorAt(ti, col);
      items.push({ mesh: tiles, i: ti, tp, tq: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -side * Math.PI / 4)), ts: new THREE.Vector3(1, 1, 1),
        sp: new THREE.Vector3(side * (8 + rnd() * 14), 12 + rnd() * 10, (rnd() - .5) * 28), sq: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6)),
        d: 0.52 + (r / rows) * 0.16 + rnd() * 0.03, dur: 0.06, spin: 0 });
      ti++;
    }
  }
  tiles.count = ti; scene.add(tiles);
  // ridge + roof deck (hidden under tiles, fades in)
  const deckMat = new THREE.MeshStandardMaterial({ color: '#1E2226', roughness: .8, transparent: true, opacity: 0 });
  for (const side of [-1, 1]) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + .05, 0.12, D + 0.7), deckMat);
    deck.position.set(side * (W / 2 + over) / 2, SLAB + peakY - (W / 2 + over) / 2 + 0.05, 0); deck.rotation.z = -side * Math.PI / 4; deck.castShadow = true; scene.add(deck);
  }

  // ---------- windows + door (whole groups fly in) ----------
  const alu = new THREE.MeshStandardMaterial({ color: '#16191B', roughness: .35, metalness: .6 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#1A2430', roughness: .04, metalness: .9, emissive: new THREE.Color('#FFC88E'), emissiveIntensity: 0, envMapIntensity: 1.4 });
  const oak = new THREE.MeshStandardMaterial({ color: '#8C6239', roughness: .7 });
  const groups = [];
  for (const [name, w] of Object.entries(walls)) {
    const basis = new THREE.Matrix4().makeBasis(w.u, new THREE.Vector3(0, 1, 0), w.n);
    const q = new THREE.Quaternion().setFromRotationMatrix(basis);
    for (const o of openings[name]) {
      const g = new THREE.Group();
      const ow = o.u1 - o.u0, oh = o.y1 - o.y0, f = 0.08, dep = 0.12;
      const bar = (x, y, sw, shh) => { const m = new THREE.Mesh(new THREE.BoxGeometry(sw, shh, dep), alu); m.position.set(x, y, 0); m.castShadow = true; g.add(m); };
      bar(0, oh / 2 - f / 2, ow, f); bar(0, -oh / 2 + f / 2, ow, f); bar(-ow / 2 + f / 2, 0, f, oh); bar(ow / 2 - f / 2, 0, f, oh);
      if (o.kind === 'door') {
        const p = new THREE.Mesh(new THREE.BoxGeometry(ow - 2 * f, oh - f, .06), oak); p.position.set(0, -f / 2, -.02); g.add(p);
        const h = new THREE.Mesh(new THREE.BoxGeometry(.04, 1.1, .05), alu); h.position.set(ow / 2 - .25, 0, .05); g.add(h);
      } else {
        const gl = new THREE.Mesh(new THREE.PlaneGeometry(ow - f, oh - f), glassMat); gl.position.z = -.02; g.add(gl);
        for (let k = 1; k < (o.mull || 1); k++) bar(-ow / 2 + (ow * k) / (o.mull), 0, f * .8, oh);
      }
      const tp = w.o.clone().addScaledVector(w.u, (o.u0 + o.u1) / 2).addScaledVector(w.n, -0.07); tp.y = SLAB + (o.y0 + o.y1) / 2;
      g.position.copy(tp); g.quaternion.copy(q); scene.add(g);
      groups.push({ g, tp, tq: q.clone(), sp: tp.clone().addScaledVector(w.n, 9).add(new THREE.Vector3(0, 6, 0)), d: 0.69 + rnd() * .07, dur: .07 });
    }
  }

  // ---------- driveway + terrace pavers ----------
  const paverGeo = new RoundedBoxGeometry(0.58, 0.07, 0.28, 1, 0.012);
  const pavers = new THREE.InstancedMesh(paverGeo, new THREE.MeshStandardMaterial({ roughness: .9 }), 900);
  pavers.receiveShadow = true; let pi = 0;
  const lay = (x0, x1, z0, z1, d0) => { for (let z = z0, row = 0; z < z1; z += 0.3, row++) for (let x = x0 + (row % 2 ? .3 : 0); x < x1 - .3; x += 0.6) {
    if (pi >= 900) return;
    pavers.setColorAt(pi, new THREE.Color('#7C7E7B').offsetHSL(0, 0, (rnd() - .5) * .06));
    items.push({ mesh: pavers, i: pi, tp: new THREE.Vector3(x + .29, 0.035, z + .14), tq: new THREE.Quaternion(), ts: new THREE.Vector3(1, 1, 1),
      sp: new THREE.Vector3(x * 2 + (rnd() - .5) * 6, 8 + rnd() * 6, z + 10 + rnd() * 6), sq: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6)),
      d: d0 + ((z - z0) / (z1 - z0)) * 0.08 + rnd() * .02, dur: .05, spin: 0 }); pi++; } };
  lay(1.1, 3.9, D / 2 + .3, D / 2 + 7.5, 0.79);          // oprit
  lay(-3.9, 0.6, D / 2 + .3, D / 2 + 2.7, 0.8);          // terras
  pavers.count = pi; scene.add(pavers);

  // ---------- ground ----------
  const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 64), new THREE.MeshStandardMaterial({ color: '#262C30', roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

  // ---------- camera path ----------
  const look = new THREE.Vector3(0, 3.4, 1.5);
  const keys = mobile ? [
    [0.00, [19, 11, 34], [0, 5.4, 0]], [0.30, [-15, 7, 25], [0, 3.4, 0]], [0.60, [16, 13, 23], [0, 4.6, 0]], [0.82, [10, 3.6, 29], [0, 3.4, 2]], [1.0, [6, 3, 30], [0, 4.6, 2]],
  ] : [
    [0.00, [18, 10, 30], [0, 5, 0]], [0.30, [-16, 6.5, 22], [0, 3.2, 0]], [0.60, [15, 12, 20], [0, 4.2, 0]], [0.82, [10, 3.2, 24], [0, 3.4, 2]], [1.0, [7, 2.6, 25], [-0.4, 4.3, 2]],
  ];
  const v = (a) => new THREE.Vector3(...a);
  function camAt(p) {
    let k = 0; while (k < keys.length - 2 && p > keys[k + 1][0]) k++;
    const [p0, c0, l0] = keys[k], [p1, c1, l1] = keys[k + 1];
    const t = smooth(clamp((p - p0) / (p1 - p0)));
    return [v(c0).lerp(v(c1), t), v(l0).lerp(v(l1), t)];
  }

  // ---------- state ----------
  const dummy = new THREE.Object3D();
  let progress = RM ? 1 : 0, shown = -1, mouse = { x: 0, y: 0 }, mx = 0, my = 0, alive = true;
  const tmpP = new THREE.Vector3(), tmpQ = new THREE.Quaternion();
  function apply(T, time) {
    const idleAmp = 1 - clamp(T / 0.12);
    for (const it of items) {
      const a = clamp((T - it.d) / it.dur);
      if (a >= 1) { dummy.position.copy(it.tp); dummy.quaternion.copy(it.tq); }
      else {
        const e = easeOut(a);
        tmpP.copy(it.sp);
        if (it.spin) { tmpP.y += Math.sin(time * .6 + it.i) * .35 * idleAmp; tmpP.x += Math.cos(time * .4 + it.i * 1.7) * .25 * idleAmp; }
        dummy.position.lerpVectors(tmpP, it.tp, e);
        dummy.position.y += Math.sin(e * Math.PI) * 1.2;
        tmpQ.copy(it.sq); if (it.spin) tmpQ.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(time * .2 * it.spin, time * .3 * it.spin, 0)));
        dummy.quaternion.slerpQuaternions(tmpQ, it.tq, e);
      }
      dummy.scale.copy(it.ts);
      dummy.updateMatrix(); it.mesh.setMatrixAt(it.i, dummy.matrix);
    }
    bricks.instanceMatrix.needsUpdate = tiles.instanceMatrix.needsUpdate = pavers.instanceMatrix.needsUpdate = true;
    // mortar follows the highest finished course
    const laid = clamp((T - 0.07) / 0.45) * peakY + SLAB;
    clip.constant = T >= 0.6 ? 99 : laid - 0.9;
    deckMat.opacity = clamp((T - .54) / .04);
    slab.scale.y = Math.max(.001, clamp((T - .02) / .05)); slab.position.y = SLAB * slab.scale.y / 2; slab.visible = slab.scale.y > .03;
    floor.visible = T > .06; floor2.visible = T > .34;
    for (const gr of groups) { const a = easeOut(clamp((T - gr.d) / gr.dur)); gr.g.position.lerpVectors(gr.sp, gr.tp, a); gr.g.visible = a > 0; gr.g.rotation.set(0, 0, 0); gr.g.quaternion.copy(gr.tq); }
    // lights on
    const L = clamp((T - .88) / .08);
    glassMat.emissiveIntensity = L * .8; inner.forEach(l => l.intensity = L * 22);
    sun.intensity = 2.4 - L * 1.3; hemi.intensity = .75 - L * .3;
    scene.background.copy(BG_NIGHT).lerp(BG_DUSK, L); scene.fog.color.copy(scene.background);
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();
  addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth - .5; mouse.y = e.clientY / innerHeight - .5; }, { passive: true });

  const clock = new THREE.Clock();
  let visible = true;
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(canvas);
  function loop() {
    if (!alive) return;
    requestAnimationFrame(loop);
    if (!visible) return;
    const t = clock.getElapsedTime();
    shown += (progress - shown) * (RM ? 1 : 0.12);
    if (Math.abs(progress - shown) < 1e-4) shown = progress;
    apply(shown, RM ? 0 : t);
    const [cp, lp] = camAt(shown);
    mx += (mouse.x - mx) * .05; my += (mouse.y - my) * .05;
    const orbit = RM ? 0 : (1 - clamp(shown / .1)) * Math.sin(t * .15) * 2.5;
    camera.position.set(cp.x + mx * 2.2 + orbit, cp.y - my * 1.2, cp.z);
    if (mobile) camera.position.multiplyScalar(1);
    camera.lookAt(lp);
    renderer.render(scene, camera);
  }
  loop();
  return { set(p) { progress = clamp(p); }, get bricks() { return brickData.length; }, destroy() { alive = false; renderer.dispose(); } };
}

function clamp(v, a = 0, b = 1) { return Math.min(b, Math.max(a, v)); }
function smooth(t) { return t * t * (3 - 2 * t); }
function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

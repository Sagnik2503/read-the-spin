/* The 3D world: hall, table, ball, jointed players and cameras.
   Everything is drawn as a function of clip time T, so replays and scrubbing are exact. */
(function () {
  'use strict';
  const TT = window.TT, P = TT.phys, C = P.C, { clamp, DEG } = P, T3 = window.THREE;
  const V = (x, y, z) => new T3.Vector3(x, y, z), UP = V(0, 1, 0);
  const ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
  const COL = { hall: 0x0f3a3f, floor: 0x123f41, court: 0x17514f, barrier: 0x0c2e34, table: 0x0f43c4, you: 0xffc83d, cpu: 0xff6b5e, dark: 0x17252b, skin1: 0xe9ac82, skin2: 0x8d5836 };
  const SPIN = { top: '#ff7a3d', back: '#52d6ff', side: '#ffe14d', none: '#ffffff' };

  const renderer = new T3.WebGLRenderer({ canvas: document.getElementById('view'), antialias: true });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T3.PCFSoftShadowMap; renderer.toneMapping = T3.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.2;
  const scene = new T3.Scene(); scene.background = new T3.Color(COL.hall); scene.fog = new T3.Fog(COL.hall, 10, 27);
  const cam = new T3.PerspectiveCamera(38, 1, 0.05, 60);
  scene.add(new T3.HemisphereLight(0xfff6ea, 0x5a6d66, 0.85));
  const sun = new T3.DirectionalLight(0xfff1dd, 2.5); sun.position.set(-2.4, 7, 2.2); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4.5, bottom: -4.5, near: 1, far: 14 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.018; sun.shadow.radius = 5; scene.add(sun);
  // A cool light from high behind each player draws a thin bright edge round hair and shoulders.
  for (const [x, z, k] of [[3.2, 6.5, 0.95], [2.6, -6.5, 0.95]]) { const l = new T3.DirectionalLight(0xbfe4ff, k); l.position.set(x, 4.2, z); scene.add(l); }
  // Low, warm fill from over the table, so faces are never in the dark.
  for (const z of [-1, 1]) { const l = new T3.DirectionalLight(0xffe9d2, 0.55); l.position.set(0.8, 2.6, -3 * z); l.target.position.set(0, 1, 2 * z); scene.add(l, l.target); }
  // What shiny things reflect: a dim hall with rows of soft light panels overhead.
  { const e = new T3.Scene(), put = (w, h, d, c, k, p) => { const m = new T3.Mesh(new T3.BoxGeometry(w, h, d), new T3.MeshBasicMaterial({ color: new T3.Color(c).multiplyScalar(k), side: T3.DoubleSide })); m.position.set(...p); e.add(m); }; put(20, 9, 20, 0x6b7472, 0.5, [0, 3.5, 0]); put(19, 0.1, 19, 0x4d7a74, 0.45, [0, -0.9, 0]); for (const x of [-5, 0, 5]) for (const z of [-6, 0, 6]) put(3, 0.1, 1.2, 0xfff6e8, 9, [x, 6.5, z]); for (const z of [-9, 9]) put(14, 1.6, 0.1, 0xcfe9ff, 1.6, [0, 4, z]);
    const g = new T3.PMREMGenerator(renderer); scene.environment = g.fromScene(e, 0.03).texture; g.dispose(); }

  const mat = (c, r, e) => new T3.MeshStandardMaterial({ color: c, roughness: r == null ? 0.82 : r, envMapIntensity: e == null ? 0.45 : e });
  const add = (geo, m, p, parent, shadow) => { const o = new T3.Mesh(geo, m); if (p) o.position.set(...p); o.castShadow = shadow !== false; o.receiveShadow = true; (parent || scene).add(o); return o; };
  const box = (x, y, z) => new T3.BoxGeometry(x, y, z), sph = (r) => new T3.SphereGeometry(r, 24, 18);

  // ---- hall and table ----
  { const f = add(new T3.PlaneGeometry(60, 60), mat(COL.floor), null, null, false), c = add(new T3.PlaneGeometry(6.4, 11), mat(COL.court), [0, 0.003, 0], null, false); f.rotation.x = c.rotation.x = -Math.PI / 2;
    // Barriers with printed panels, as at a tournament.
    const print = (t) => { const v = document.createElement('canvas'); v.width = 512; v.height = 216; const q = v.getContext('2d'); q.fillStyle = '#0c2e34'; q.fillRect(0, 0, 512, 216); q.fillStyle = '#164a50'; q.fillRect(0, 196, 512, 20); q.fillStyle = '#5f9b97'; q.font = '600 46px Lexend, system-ui, sans-serif'; q.textAlign = 'center'; q.fillText(t, 256, 122); const x = new T3.CanvasTexture(v); x.colorSpace = T3.SRGBColorSpace; return new T3.MeshStandardMaterial({ map: x, roughness: 0.9 }); };
    const plainB = mat(COL.barrier), named = print('READ THE SPIN'), wall = (x, z, side, m) => { const o = add(box(1.7, 0.72, 0.05), side ? [plainB, plainB, plainB, plainB, m, m] : [plainB, plainB, plainB, plainB, m, m], [x, 0.36, z]); if (side) o.rotation.y = side * Math.PI / 2; };
    for (let i = -2; i <= 2; i++) { wall(i * 1.75, -5.6, 0, i % 2 ? plainB : named); wall(i * 1.75, 8.6, 2, i % 2 ? plainB : named); } for (let i = -3; i <= 3; i++) { wall(-4.1, i * 1.75, 1, i % 2 ? plainB : named); wall(8.4, i * 1.75, -1, plainB); }
    // Room, lights and quiet, dark stands: depth without anything bright behind the ball.
    const room = new T3.Mesh(new T3.BoxGeometry(44, 11, 44), new T3.MeshBasicMaterial({ color: 0x0d3338, side: T3.BackSide })); room.position.y = 5.3; scene.add(room);
    const lit = new T3.MeshBasicMaterial({ color: 0xf4fbf6, fog: false }); for (const x of [-3.6, 0, 3.6]) for (const z of [-6.5, -2.2, 2.2, 6.5]) { const o = new T3.Mesh(new T3.PlaneGeometry(2.2, 0.36), lit); o.rotation.x = Math.PI / 2; o.position.set(x, 8.4, z); scene.add(o); }
    const step = mat(0x123f45), seats = []; for (let r = 0; r < 5; r++) { add(box(17, 0.42 * (r + 1), 0.9), step, [0, 0.21 * (r + 1), -8.6 - r * 0.9], null, false); add(box(0.9, 0.42 * (r + 1), 17), step, [-7.4 - r * 0.9, 0.21 * (r + 1), 0], null, false); for (let i = 0; i < 22; i++) { const k = -8 + i * 0.76, y = 0.42 * (r + 1), j = Math.sin(i * 12.9 + r * 78.2) * 0.12; if (Math.sin(i * 7.7 + r * 3.1) > -0.55) seats.push([k + j, y, -8.7 - r * 0.9]); if (Math.sin(i * 5.3 + r * 9.4) > -0.55) seats.push([-7.5 - r * 0.9, y, k + j]); } }
    const fans = new T3.InstancedMesh(new T3.CapsuleGeometry(0.17, 0.36, 4, 10), mat(0xffffff, 0.95), seats.length), heads = new T3.InstancedMesh(new T3.SphereGeometry(0.105, 12, 10), mat(0xffffff, 0.95), seats.length), fm = new T3.Matrix4(), tone = [0x1b464b, 0x21424d, 0x333c45, 0x1d3c45, 0x39423f, 0x1f4c49], skin = [0x43413c, 0x363632, 0x4c4943];
    seats.forEach((q, i) => { fans.setMatrixAt(i, fm.makeTranslation(q[0], q[1] + 0.36, q[2])); fans.setColorAt(i, new T3.Color(tone[(i * 7) % 6])); heads.setMatrixAt(i, fm.makeTranslation(q[0], q[1] + 0.81, q[2])); heads.setColorAt(i, new T3.Color(skin[(i * 5) % 3])); }); scene.add(fans, heads); scene.traverse((o) => { if (o.material === step) o.receiveShadow = false; });
    // Umpire's table with a flip scoreboard.
    add(box(0.5, 0.03, 0.95), mat(0x2b5f66), [-3.35, 0.7, 0]); for (const z of [-0.4, 0.4]) add(box(0.4, 0.68, 0.03), mat(COL.dark), [-3.35, 0.34, z]); for (const z of [-0.16, 0.16]) add(box(0.03, 0.2, 0.24), mat(0xb9c7c4), [-3.3, 0.82, z], null, false);
    add(box(1.525, 0.03, 2.74), mat(COL.table, 0.72, 0.3), [0, C.H - 0.015, 0]);
    const wl = new T3.MeshBasicMaterial({ color: 0xffffff }), ln = (x, z, w, d) => add(box(w, 0.002, d), wl, [x, C.H + 0.001, z], null, false);
    ln(0, 1.36, 1.525, 0.02); ln(0, -1.36, 1.525, 0.02); ln(0.7525, 0, 0.02, 2.74); ln(-0.7525, 0, 0.02, 2.74); ln(0, 0, 0.004, 2.74);
    add(box(1.4, 0.05, 2.5), mat(0x173f8c), [0, C.H - 0.055, 0]);
    const leg = mat(COL.dark, 0.5), rub = mat(0x0b1316); for (const x of [-0.6, 0.6]) for (const z of [-1.05, 1.05]) add(box(0.05, 0.7, 0.05), leg, [x, 0.35, z]);
    for (const z of [-0.2, 0.2]) { add(box(1.24, 0.05, 0.05), leg, [0, 0.13, z]); for (const x of [-0.6, 0.6]) { add(box(0.05, 0.6, 0.05), leg, [x, 0.42, z]); const w = add(new T3.CylinderGeometry(0.062, 0.062, 0.035, 20), rub, [x, 0.062, z]); w.rotation.z = Math.PI / 2; } } for (const x of [-0.6, 0.6]) add(box(0.04, 0.04, 2.1), leg, [x, 0.6, 0]);
    // Floor markings around the court.
    for (const x of [-3.15, 3.15]) add(box(0.05, 0.004, 10.9), mat(0x5fa39c), [x, 0.005, 0], null, false); for (const z of [-5.4, 5.4]) add(box(6.35, 0.004, 0.05), mat(0x5fa39c), [0, 0.005, z], null, false);
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 86; const g = cv.getContext('2d'); g.strokeStyle = 'rgba(8,20,26,.62)'; g.lineWidth = 1.5;
    for (let i = 0; i <= 1024; i += 10) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 86); g.stroke(); } for (let i = 0; i <= 86; i += 10) { g.beginPath(); g.moveTo(0, i); g.lineTo(1024, i); g.stroke(); }
    const net = new T3.Mesh(new T3.PlaneGeometry(1.83, C.NET), new T3.MeshBasicMaterial({ map: new T3.CanvasTexture(cv), transparent: true, side: T3.DoubleSide })); net.position.set(0, C.H + C.NET / 2, 0); scene.add(net);
    add(box(1.83, 0.014, 0.008), wl, [0, C.H + C.NET - 0.007, 0]); for (const x of [-0.915, 0.915]) add(box(0.02, 0.2, 0.03), mat(COL.dark), [x, C.H + 0.06, 0]); }

  // Where feet and table legs meet the floor the light is shut out: a soft dark patch that fades as the foot lifts.
  const shadeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 4, 64, 64, 64); r.addColorStop(0, 'rgba(2,16,18,1)'); r.addColorStop(0.35, 'rgba(2,16,18,.62)'); r.addColorStop(0.7, 'rgba(2,16,18,.18)'); r.addColorStop(1, 'rgba(2,16,18,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new T3.CanvasTexture(c); })();
  const shade = (w, d, o, parent) => { const m = new T3.Mesh(new T3.PlaneGeometry(w, d), new T3.MeshBasicMaterial({ map: shadeTex, transparent: true, opacity: o, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.rotation.order = 'YXZ'; m.rotation.x = -Math.PI / 2; m.position.y = 0.0065; m.renderOrder = 1; (parent || scene).add(m); return m; };
  shade(2.6, 3.9, 0.5); for (const x of [-0.6, 0.6]) for (const z of [-1.05, 1.05]) shade(0.24, 0.24, 0.8).position.set(x, 0.0068, z);

  // ---- balls ----
  const ballTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#ff5a3c'; g.fillRect(0, 0, 64, 128); g.fillRect(128, 0, 64, 128); const t = new T3.CanvasTexture(c); t.colorSpace = T3.SRGBColorSpace; return t; })();
  function makeBall() {
    const g = new T3.Group(), m = new T3.Mesh(sph(C.R), new T3.MeshStandardMaterial({ map: ballTex, roughness: 0.5, emissive: 0xffffff, emissiveMap: ballTex, emissiveIntensity: 0.45 })); m.castShadow = true;
    const rm = new T3.MeshBasicMaterial({ color: 0xffffff }), ring = new T3.Group(), th = Math.PI * 1.5, a = new T3.Mesh(new T3.TorusGeometry(0.068, 0.0062, 8, 44, th), rm), c = new T3.Mesh(new T3.ConeGeometry(0.019, 0.042, 14), rm); c.position.set(Math.cos(th) * 0.068, Math.sin(th) * 0.068, 0); c.rotation.z = th; ring.add(a, c); g.add(m, ring); scene.add(g); return { g, m, ring, rm };
  }
  const balls = [makeBall(), makeBall(), makeBall()], ball = balls[0]; balls.forEach((b) => (b.g.visible = false));

  const N = 220, dotMesh = (r) => { const m = new T3.InstancedMesh(sph(r), new T3.MeshBasicMaterial(), N); m.frustumCulled = false; for (let i = 0; i < N; i++) m.setColorAt(i, new T3.Color(1, 1, 1)); m.count = 0; scene.add(m); return m; };
  const dots = dotMesh(0.012), paths = [dotMesh(0.0105), dotMesh(0.0105), dotMesh(0.0105)], M4 = new T3.Matrix4(), K0 = new T3.Color();
  function setPaths(list) { paths.forEach((m, j) => { const s = list && list[j]; let k = 0; if (s) for (let t = s.from || 0; t < s.end && k < N; t += s.gap || 0.016) { const f = P.at(s.sim.frames, t); M4.makeTranslation(f[0], f[1], f[2]); m.setMatrixAt(k, M4); m.setColorAt(k, K0.set(s.color)); k++; } m.count = k; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }); }

  const flat = (r0, r1, c, o) => { const m = new T3.Mesh(new T3.RingGeometry(r0, r1, 44), new T3.MeshBasicMaterial({ color: c, transparent: true, opacity: o || 1, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); return m; };
  const marks = { aim: flat(0.05, 0.078, 0xffe14d), land: flat(0.03, 0.06, 0xff6b5e), good: flat(0.03, 0.06, 0x7dffb0), spot: flat(0.24, 0.3, 0xffe14d) };

  function orient(sim) { // integrated once per flight, so rotation can be scrubbed
    if (sim.q) return sim.q; const q = new T3.Quaternion(), d = new T3.Quaternion(), ax = V(0, 0, 0), f = sim.frames; sim.q = [q.clone()];
    for (let i = 1; i < f.length; i++) { const s = f[i].s, w = Math.hypot(s[6], s[7], s[8]); if (w > 0.01) { ax.set(s[6] / w, s[7] / w, s[8] / w); d.setFromAxisAngle(ax, w * (f[i].t - f[i - 1].t)); q.premultiply(d).normalize(); } sim.q.push(q.clone()); } return sim.q;
  }

  // ---- players ----
  const M = TT.motion, { ease: ease5, mix: lerp } = M, serveRoot = M.serveRoot;
  // The palm rests still, lifts, releases; the ball rises about 35 cm (the rules ask for 16) and falls to contact.
  const TOSS = 0.62, LIFT = 0.16, tossY = (a, y) => { const y0 = y + 0.25, v = (y - y0 + 4.905 * TOSS * TOSS) / TOSS; if (a <= TOSS) { const t = TOSS - a; return y0 + v * t - 4.905 * t * t; } const q = clamp((TOSS + LIFT - a) / LIFT, 0, 1); return y0 - (v * LIFT) / 2 * (1 - q * q); };

  const WOOD = mat(0xe0b57c, 0.55), DARKWOOD = mat(0x6d3b1f, 0.6), TAPE = mat(0x1c2a44, 0.6), RED = mat(0xc4121f, 0.66, 0.35), BLACK = mat(0x0c0e10, 0.66, 0.35);
  /* Racket frame: -z is the tip, +y the forehand (red) side, +x the edge that is on top in a neutral grip. */
  function makeBat(parent) {
    const g = new T3.Group(), put = (geo, m) => { const o = add(geo, m, null, g); return o; }; parent.add(g);
    const plate = (sh, t, y, m) => { const q = new T3.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false, curveSegments: 40 }); q.rotateX(Math.PI / 2); q.translate(0, y + t / 2, 0); return put(q, m); }; // drawn in x, z
    const blade = new T3.Shape(); blade.absarc(0, 0, 0.0785, Math.PI * 0.5 + 0.42, Math.PI * 2.5 - 0.42, false); blade.bezierCurveTo(0.018, 0.078, 0.0135, 0.082, 0.0125, 0.094); blade.lineTo(-0.0125, 0.094); blade.bezierCurveTo(-0.0135, 0.082, -0.018, 0.078, -0.032, 0.0717);
    const rubber = new T3.Shape(), c = 0.56; rubber.absarc(0, 0, 0.0772, Math.PI * 0.5 + c, Math.PI * 2.5 - c, false); rubber.closePath(); plate(blade, 0.0062, 0, WOOD); plate(rubber, 0.0037, 0.00495, RED); plate(rubber, 0.0037, -0.00495, BLACK);
    { const pts = []; for (let i = 0; i <= 60; i++) { const a = Math.PI * 0.5 + 0.5 + (i / 60) * (Math.PI * 2 - 1); pts.push(V(Math.cos(a) * 0.0783, 0, Math.sin(a) * 0.0783)); } const t = put(new T3.TubeGeometry(new T3.CatmullRomCurve3(pts), 90, 0.0032, 6, false), TAPE); t.scale.y = 0.95; } // edge tape
    const ring = (z, w, d) => { const p = []; for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2, u = Math.cos(a), v = Math.sin(a); p.push([Math.sign(u) * Math.pow(Math.abs(u), 0.72) * w, Math.sign(v) * Math.pow(Math.abs(v), 0.72) * d, z]); } return p; };
    const rows = [[0.076, 0.0118, 0.0062], [0.079, 0.0138, 0.0112], [0.1, 0.0136, 0.0114], [0.13, 0.0139, 0.0115], [0.155, 0.0155, 0.0122], [0.176, 0.0172, 0.0128], [0.1785, 0.016, 0.0118]], pos = [], ix = [], n = 28; rows.forEach((r) => ring(...r).forEach((q) => pos.push(...q))); for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + ((i + 1) % n); ix.push(a, b, a + n, b, b + n, a + n); } for (const [j, f] of [[0, 1], [rows.length - 1, 0]]) { const k = pos.length / 3; pos.push(0, 0, rows[j][0]); for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + ((i + 1) % n); f ? ix.push(k, b, a) : ix.push(k, a, b); } }
    const hg = new T3.BufferGeometry(); hg.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); hg.setIndex(ix); hg.computeVertexNormals(); put(hg, DARKWOOD); for (const y of [0.0112, -0.0112]) { const l = put(box(0.008, 0.0018, 0.07), WOOD); l.position.set(0, y * 1.03, 0.125); } return g;
  }
  const basis = (n, tip, back) => { const z = tip.clone().negate(), y = n.clone().multiplyScalar(back ? -1 : 1); return [y.clone().cross(z), y, z]; };
  function aimBat(b, c, n, tip, back) { b.position.copy(c); b.quaternion.setFromRotationMatrix(M4.makeBasis(...basis(n, tip, back))); }

  let clipNow = null; // the clip being drawn
  const smooth3 = (a, b) => { const l = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; return M.unit(l); };
  // While the shot is undecided the racket waits at the back; in live play it is already starting forward when the ball is there to be hit.
  const SPAN = 0.0076; // measured half-stance in cm, fitted to these legs
  const WAIT = -0.2, prepAt = (a, live) => (a < WAIT ? a : live ? WAIT + 0.1 * ease5((a - WAIT) / -WAIT) : WAIT);

  /* A player. Everything inside works in the player's own space, as a right-hander; a left-hander is the mirror image. */
  class Figure {
    constructor(o) {
      this.o = o; const g = (this.g = new T3.Group()); scene.add(g); if (o.cpu) g.rotation.y = Math.PI;
      this.body = new TT.body.Body(g, o.cpu ? 'cpu' : 'you'); this.bat = makeBat(g); this.shades = [shade(0.24, 0.42, 0.9, g), shade(0.24, 0.42, 0.9, g), shade(1.3, 1.1, 0.38, g)];
      const am = new T3.MeshBasicMaterial({ color: 0xffe14d }); this.arrow = new T3.Group(); this.arrow.add(new T3.Mesh(new T3.CylinderGeometry(0.006, 0.006, 1, 12), am), new T3.Mesh(new T3.ConeGeometry(0.02, 0.05, 18), am)); g.add(this.arrow); this.arrow.visible = false;
      this.glow = new T3.Mesh(new T3.RingGeometry(0.021, 0.027, 40), new T3.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0, depthWrite: false, side: T3.DoubleSide })); this.bat.add(this.glow); this.glow.rotation.x = -Math.PI / 2; // where on the rubber the ball meets the racket
      this.torso = { position: V(0, 1.2, 2) }; this.spot = V(0, 1, 2); // chest and racket, in this player's space but not mirrored
    }
    // The stroke as js/motion.js wants it: right-handed, and built for where the feet will be at contact.
    plan(st, moves, h) {
      const r = place(moves, st.t), id = h + '|' + r.x.toFixed(3) + '|' + r.z.toFixed(3); if (st._id === id) return st._m; const f = (a) => (h < 0 ? [-a[0], a[1], a[2]] : a.slice()); st._id = id;
      return (st._m = M.build({ p: f(st.p), n: f(st.n), V: f(st.V), wing: st.wing, spot: st.spot, serve: st.serve, type: st.type, shot: st.shot }, { x: r.x * h, z: r.z }));
    }
    /* Feet stay planted until it is their turn to step. Each pattern is a list of steps per foot: [start, end, how much of the way, sideways and depth detour].
       near = the foot on the side you move to; order follows published footwork guides (see README). Returns [free foot, racket foot]; each point is the ball of the foot. */
    feet(moves, strokes, T, root) {
      const h = this.o.hand(), rx = root.x * h; let mv = null, st = null; for (const m of moves) if (m.t0 <= T && T < m.t1 + 0.1) mv = m; for (const q of strokes) if (T > q.t - (q.serve ? 1.7 : 0.6) && T < q.t + 0.72) st = q;
      const plan = st && this.plan(st, moves, h), I0 = M.IDLE_FEET, gap = plan ? Math.hypot(plan.feet[0] - I0[0], plan.feet[1] - I0[1]) * SPAN + Math.abs(plan.turn) * 0.8 * DEG * 0.12 : 0, first = st && st.wing === 'B' ? 0 : 1;
      // From the ready stance into the stroke's stance and back: one foot, then the other, each with a small lift.
      const own = [0, 1].map((i) => { if (!st) return { w: 0, up: 0 }; const a = T - st.t - (i === first ? 0 : 0.11), k = st.serve ? 1 : ease5((a + 0.56) / 0.17), o = ease5((a - (st.serve ? 0.16 : 0.34)) / 0.2); return { w: k * (1 - o), up: Math.min(0.055, gap * 0.4) * (Math.sqrt(Math.sin(k * Math.PI)) + Math.sqrt(Math.sin(o * Math.PI))) }; });
      const out = st && st.wing === 'F' && !st.serve ? 0.3 : 0, base = (i, x, z) => { const w = own[i].w, q = i ? 1 : -1; return V(x + q * (plan ? lerp(I0[0], plan.feet[0], w) : I0[0]) * SPAN, 0, z + q * (plan ? lerp(I0[1], plan.feet[1], w) : I0[1]) * SPAN); }, live = moves.live && moves.live.length, ty = (i) => (plan ? plan.turn * 0.8 * DEG * own[i].w : 0) - (i ? 0.3 + out * own[i].w : -0.26);
      if (!mv || live) { const wk = live ? root.walk || 0 : 0, mo = live ? clamp(root.sp || 0, 0, 1) : 0; return [0, 1].map((i) => { const f = base(i, rx, root.z), ph = wk * 9 + i * Math.PI; f.x += Math.cos(ph) * 0.08 * mo; f.y = Math.max(0, Math.sin(ph)) * 0.06 * mo + own[i].up; f.turn = ty(i); return f; }); }
      const o = place(moves, mv.t0, moves.indexOf(mv)), x0 = o.x * h, z0 = o.z, x1 = mv.x1 * h, z1 = mv.z1, dx = x1 - x0, dist = Math.hypot(dx, z1 - z0), side = Math.sign(dx) || 1, near = mv.foot === 'stepin' || mv.foot === 'stepback' ? 1 : mv.foot === 'pivot' ? 0 : Math.abs(dx) > 0.08 ? (dx > 0 ? 1 : 0) : 1, k = (T - mv.t0) / Math.max(0.05, mv.t1 - mv.t0);
      const S = { onestep: [[[0, 0.75, 1]], [[0.5, 1.04, 1]]], shuffle: [[[0.16, 0.74, 1]], [[0, 0.3, 0.32], [0.56, 1.04, 1]]], crossover: [[[0, 0.2, 0.06], [0.48, 0.98, 1]], [[0.12, 0.6, 1.1, 0, -0.2], [0.82, 1.06, 1]]], stepin: [[[0.18, 0.82, 1, 0, -0.1], [0.86, 1.06, 1]], [[0, 0.32, 0.3], [0.62, 1.04, 1]]], stepback: [[[0, 0.52, 1]], [[0.4, 1, 1]]], pivot: [[[0.06, 0.64, 1]], [[0.44, 1, 1]]] }[mv.foot] || [[[0, 0.6, 1]], [[0.4, 1, 1]]];
      return [0, 1].map((i) => { let f = 0, ox = 0, oz = 0, up = 0; for (const [a, b, to, x, z] of S[i === near ? 0 : 1]) { if (k <= a) break; const q = ease((k - a) / (b - a)); up = Math.sin(q * Math.PI) * 0.085 * Math.min(1, dist * Math.abs(to - f) * 4 + 0.1); f = lerp(f, to, q); ox = lerp(ox, (x || 0) * side, q); oz = lerp(oz, z || 0, q); }
        const p = base(i, lerp(x0, x1, f) + ox, lerp(z0, z1, f) + oz); p.y = Math.max(up, own[i].up); p.turn = ty(i); return p; });
    }
    // When a step is cut short, each foot goes on from where it is with a quick low step.
    settle(ft, moves, T) {
      let mv = null; for (const m of moves) if (m.t0 <= T && T < m.t1 + 0.1) mv = m; const w = this.wf, cont = w && w.clip === clipNow && T > w.T - 0.04 && T - w.T < 0.1; if (w && !cont && Math.abs(T - w.T) > 1e-6) this.fj = null;
      const raw = ft.map((f) => f.clone()); if (cont && (w.mv !== mv || w.n !== moves.length || raw.some((f, i) => f.distanceTo(w.raw[i]) > 0.03 + 11 * (T - w.T)))) { const d = ft.map((f, i) => { const v = w.p[i].clone().sub(f); v.turn = w.p[i].turn - f.turn; return v; }); this.fj = d.some((v) => v.length() > 0.004 || Math.abs(v.turn) > 0.01) ? { T: Math.min(T, w.T), d, clip: clipNow } : null; }
      const J = this.fj; if (J && J.clip === clipNow && T >= J.T) { const k = (T - J.T) / 0.2, q = 1 - ease5(k); if (k < 1) ft.forEach((f, i) => { const v = J.d[i], g = Math.hypot(v.x, v.z); f.x += v.x * q; f.z += v.z * q; f.y = Math.max(0, f.y + v.y * q) + (g > 0.006 ? Math.pow(Math.max(0, Math.sin(Math.min(1, k) * Math.PI)), 0.5) * Math.min(0.05, 0.012 + g * 0.3) : 0); f.turn += v.turn * q; }); }
      this.wf = { T, mv, raw, n: moves.length, clip: clipNow, p: ft.map((f) => { const v = f.clone(); v.turn = f.turn; return v; }) }; return ft;
    }
    // One leg: the heel lifts and rolls over the toes when the knee is driving forward or the leg would be too short.
    leg(a, f, heel) {
      const B = M.BONE, most = (B.thigh + B.shin) * 0.992, at = (d) => { const R = M.mul(M.RY(f.turn / DEG), M.RX(-d)); return { R, n: M.app(R, 0, B.ankle[0], B.ankle[1], [f.x, f.y + 0.02, f.z]), d }; }; let q = at(heel);
      { const e = Math.max(0, M.len(M.sub(q.n, a)) - most); if (e > 0) { q = at(Math.max(heel, Math.min(44, heel + e * 420))); let drag = 0; for (let i = 0; i < 4; i++) { const far = M.len(M.sub(q.n, a)) - most; if (far <= 0) break; const dx = a[0] - q.n[0], dz = a[2] - q.n[2], g = Math.hypot(dx, dz) || 1, m = Math.min(g, (far * M.len(M.sub(q.n, a))) / g); q.n = [q.n[0] + (dx / g) * m, q.n[1], q.n[2] + (dz / g) * m]; drag += m; } q.n[1] += Math.min(0.05, Math.sqrt(drag) * 0.12); } } // it is picked up, not dragged // still too far: the foot is drawn in rather than the leg stretched
      let v = M.sub(q.n, a), l = M.len(v); if (l > most) { v = v.map((c) => (c * most) / l); l = most; } const u = v.map((c) => c / l), x = (l * l + B.thigh ** 2 - B.shin ** 2) / (2 * l), y = Math.sqrt(Math.max(0, B.thigh ** 2 - x * x)), fw = M.app(M.RY(f.turn / DEG), 0, 0.12, -1), t = M.dot(fw, u), p = M.unit(fw.map((c, i) => c - u[i] * t));
      const n = a.map((c, i) => c + v[i]); return { a, k: a.map((c, i) => c + u[i] * x + p[i] * y), n, x: smooth3(p, u), foot: q.R, toe: q.d };
    }
    pose(moves, strokes, T, arrows, look, other) {
      const h = this.o.hand(), root = place(moves, T), at = { x: root.x * h, z: root.z }, B = M.BONE; this.g.scale.x = h;
      let st = null; for (const s of strokes) if (T > s.t - (s.serve ? 1.7 : 0.6) && T < s.t + 0.72) st = s; const a = st ? T - st.t : 0, plan = st && this.plan(st, moves, h);
      const env = st ? ease5((a + (st.serve ? 1.7 : 0.6)) / (st.serve ? 0.22 : 0.27)) * (1 - ease5((a - 0.3) / 0.4)) : 0;
      // Standing by: a light bounce. Split step: a small hop as the opponent strikes, landing low and ready to push off either way.
      let hop = 0, sink = Math.sin(T * 7) * 0.9; for (const o of other || []) { const d = T - o.t; if (d > -0.17 && d < 0.32) { hop = Math.sin(clamp((d + 0.17) / 0.2, 0, 1) * Math.PI) * 0.05 * (1 - env); sink -= Math.sin(clamp((d - 0.03) / 0.29, 0, 1) * Math.PI) * 6; } }
      let q = M.IDLE.slice(); q[2] += sink * (1 - env); q[13] += Math.sin(T * 7 + 1) * 1.5 * (1 - env); if (plan) { const s = plan.at(st.prep ? prepAt(a, st.live) : a); q = q.map((v, i) => lerp(v, s[i], env)); }
      // A stroke can be chosen late. Carry on from where every joint really is and close the gap before contact, instead of jumping to the new swing.
      { const own = plan || 'idle', was = this.was; if (was && was.own !== own && was.clip === clipNow && T > was.T - 0.04 && T - was.T < 0.1) this.join = { own, clip: clipNow, T: Math.min(T, was.T), d: st && st.t > T ? clamp(st.t - was.T - 0.012, 0.03, 0.26) : 0.26, q: q.map((v, i) => was.q[i] - v) }; const j = this.join, w = j && j.own === own && j.clip === clipNow && T >= j.T ? 1 - ease5((T - j.T) / j.d) : 0; if (w) q = q.map((v, i) => v + j.q[i] * w); this.was = { own, clip: clipNow, T, q: q.slice() }; }

      const grip = plan ? plan.grip * (st.serve ? 1 - ease5((a - 0.22) / 0.3) : 1) : 0, G = M.gripAt(grip), t = M.trunk(q), move = [at.x, hop, at.z]; for (const s of t.spine) s[0] = [s[0][0] + move[0], s[0][1] + move[1], s[0][2] + move[2]]; t.hip = t.spine[0][0]; t.C = t.spine[4][0];
      const palm = st && st.serve && a < 0.1; if (palm) this.toss(q, t, st, a, h); const A = M.arm(t.T, t.C, q, 7, 1), L = M.arm(t.T, t.C, q, 14, -1), bat = M.racket(A, G); A.rot = q[9]; A.pro = q[11]; L.rot = q[16]; L.pro = q[18]; this.wristBend = Math.hypot(q[12], q[13] + 8); this.q = q;
      TT.body.toM4(M4, bat.c, bat.R); this.bat.position.setFromMatrixPosition(M4); this.bat.quaternion.setFromRotationMatrix(M4); this.spot.set(bat.c[0] * h, bat.c[1], bat.c[2]); this.torso.position.set(t.C[0] * h, t.C[1] - 0.1, t.C[2]);

      // Feet and legs. The back foot drives up on its toes as the hips come through.
      const ft = this.settle(this.feet(moves, strokes, T, root), moves, T), drive = plan && !st.serve && st.wing === 'F' ? ease((q[3] + 12) / 34) * 24 * env : 0, side = (s) => M.app(t.P, B.hip * s, 0, 0, t.hip); ft.forEach((f) => (f.y += hop));
      const legs = [this.leg(side(1), ft[1], 7 + drive + ft[1].y * 160), this.leg(side(-1), ft[0], 7 + ft[0].y * 160)]; // always a little on the balls of the feet
      ft.forEach((f, i) => { const m = this.shades[i], B1 = B.ankle[1] * 0.45; m.position.set(f.x + Math.sin(f.turn) * B1, 0.0068, f.z + Math.cos(f.turn) * B1); m.rotation.y = f.turn; m.material.opacity = 0.9 * Math.exp(-f.y * 14); }); this.shades[2].position.set(t.hip[0], 0.0066, t.hip[2]);
      let hy = q[4] * 0.35, hp = 6; if (look) { const e = [look.x * h - t.C[0], look.y - t.C[1] - 0.36, look.z - t.C[2]], fl = Math.hypot(e[0], e[2]); hy = Math.atan2(-e[0], -e[2]) / DEG; if (e[2] > 0.1) hy = q[4]; hp = clamp(-Math.atan2(e[1], Math.max(0.25, fl)) / DEG, -18, 42); } hy = clamp(hy, q[4] - 72, q[4] + 72); // eyes on the ball
      const face = M.mul(M.RY(hy), M.RX(-hp));

      // Hands: loose in the backswing, firm at contact. The serving grip slides back to the rally grip afterwards.
      const firm = st ? Math.exp(-(((a + 0.01) / 0.075) ** 2)) * env : 0, G2 = TT.hand.between; let hold = ['shake', 'loose', 0]; if (plan && plan.grip) hold = a < 0.2 && plan.grip === 1 ? ['swing', 'pinch', 0.25 + 0.75 * firm] : ['shake', 'swing', grip]; else if (st && st.serve) hold = ['loose', 'fore', 0.4 + 0.6 * firm]; else if (st && a > 0.3) hold = ['shake', 'loose', env * 0.8]; else if (st) hold = ['loose', st.wing === 'B' ? 'back' : 'fore', firm];
      const flat = palm ? 1 - ease5((a + TOSS) / 0.3) : 0, rest = flat > 0 ? ['soft', 'flat', flat] : ['soft', 'fist', 0.35 * env + 0.45 * firm]; let fingers = [G2(...hold), G2(...rest)];
      { const w = this.wh; if (w && w.clip === clipNow && T > w.T && T - w.T < 0.1) { const k = 1 - Math.exp(-(T - w.T) / 0.035); fingers = fingers.map((h, i) => h.map((f, j) => f.map((v, n) => lerp(w.f[i][j][n], v, k)))); } this.wh = { clip: clipNow, T, f: fingers }; } // fingers never snap from one grip to the next
      this.body.set(TT.body.frames(t, [A, L], legs, face, look ? [look.x * h, look.y, look.z] : null, fingers));

      this.arrow.visible = this.glow.visible = false; const show = st && arrows ? ease5((a + 0.13) / 0.08) * (1 - ease5((a - 0.06) / 0.1)) : 0;
      if (show > 0.01) { const m = (v) => V(v[0] * h, v[1], v[2]), d = m(st.V).normalize(), Ln = 0.2 * show, o = m(st.p).addScaledVector(d, 0.05), ar = this.arrow; ar.visible = true; ar.position.copy(o).addScaledVector(d, Ln / 2); ar.quaternion.setFromUnitVectors(UP, d); ar.children[0].scale.set(show, Ln, show); ar.children[1].position.y = Ln / 2 + 0.03 * show; ar.children[1].scale.setScalar(show);
        this.glow.visible = true; this.glow.position.set(plan.meet[0], plan.side * 0.0076, plan.meet[1]); this.glow.material.opacity = show * 0.95; this.glow.scale.setScalar(1.5 - 0.5 * show); }
    }
    // The free arm in a serve: an open, flat palm under the ball, a lift, then out of the way.
    toss(q, t, st, a, h) {
      const held = -a > TOSS, y = held ? tossY(-a, st.p[1]) : tossY(TOSS, st.p[1]) + 0.05 * ease5((a + TOSS) / 0.12), away = ease5((a + TOSS - 0.04) / 0.34); if (away >= 1) return; const c = [st.p[0] * h, y - 0.034, st.p[2]], like = q.slice(); like[14] = 48; like[15] = 4; like[16] = 22; like[17] = 62; like[18] = -76; like[19] = -8; like[20] = -6;
      const s = M.solve(like, M.FREE, (x) => { const b = M.arm(t.T, t.C, x, 14, -1), p = M.app(b.H, 0.012, -0.066, 0.002, b.W); return [(p[0] - c[0]) * 500, (p[1] - c[1]) * 500, (p[2] - c[2]) * 500, (b.H[0]) * 14, (b.H[3] - 1) * 14, (b.H[6]) * 14]; }, { steps: 18 });
      for (const i of M.FREE) q[i] = lerp(s[i], q[i], away);
    }
    // Streak left by the blade, so the path of the hand can be seen.
    streak(T, on) {
      const R = this.rib || (this.rib = makeStreak()), q = R.q; if (!on || (q.length && (T < q[q.length - 1].T - 1e-6 || T - q[q.length - 1].T > 0.12))) q.length = 0; if (!on) { R.m.visible = false; return; }
      this.bat.updateWorldMatrix(true, false); if (!q.length || T > q[q.length - 1].T) q.push({ T, a: this.bat.localToWorld(V(0, 0, -0.08)), b: this.bat.localToWorld(V(0, 0, 0.0)) }); while (q.length && (T - q[0].T > 0.17 || q.length > 90)) q.shift();
      const P3 = R.g.attributes.position, K4 = R.g.attributes.color; q.forEach((e, i) => { P3.setXYZ(i * 2, e.a.x, e.a.y, e.a.z); P3.setXYZ(i * 2 + 1, e.b.x, e.b.y, e.b.z); const o = Math.pow(1 - (T - e.T) / 0.17, 1.4); K4.setXYZW(i * 2, 1, 0.9, 0.55, 0.5 * o); K4.setXYZW(i * 2 + 1, 1, 0.9, 0.55, 0.04 * o); }); P3.needsUpdate = K4.needsUpdate = true; R.g.setDrawRange(0, Math.max(0, q.length - 1) * 6); R.m.visible = q.length > 2;
    }
  }
  function makeStreak() { const n = 92, g = new T3.BufferGeometry(), ix = []; for (let i = 0; i < n - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix); g.setAttribute('position', new T3.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('color', new T3.BufferAttribute(new Float32Array(n * 8), 4)); const m = new T3.Mesh(g, new T3.MeshBasicMaterial({ vertexColors: true, transparent: true, side: T3.DoubleSide, depthWrite: false })); m.frustumCulled = false; scene.add(m); return { g, m, q: [] }; }

  function place(moves, T, n) {
    const lv = moves.live;
    if (n == null && lv && lv.length && T >= lv[0].t) { let i = 0, j = lv.length - 1; if (T >= lv[j].t) return lv[j]; while (j - i > 1) { const m = (i + j) >> 1; if (lv[m].t <= T) i = m; else j = m; } const k = (T - lv[i].t) / (lv[j].t - lv[i].t || 1), a = lv[i], b = lv[j]; return { x: lerp(a.x, b.x, k), z: lerp(a.z, b.z, k), walk: a.walk, sp: a.sp }; }
for (let i = (n == null ? moves.length : n) - 1; i >= 0; i--) { const m = moves[i]; if (T >= m.t1) return { x: m.x1, z: m.z1 }; if (T >= m.t0) { const o = place(moves, T, i), k = ease5((T - m.t0) / (m.t1 - m.t0)); return { x: lerp(o.x, m.x1, k), z: lerp(o.z, m.z1, k) }; } } return moves.start; // a new move takes over smoothly from an unfinished one
  }

  let hand = 1;
  const you = new Figure({ shirt: COL.you, skin: COL.skin1, hair: 0x4a2618, lip: 0xb9604e, trim: 0xffffff, dark: 0x1d2c36, bun: true, headband: true, hand: () => hand }), cpu = new Figure({ cpu: true, shirt: COL.cpu, skin: COL.skin2, hair: 0x17110f, lip: 0x6b3527, trim: 0xffffff, dark: 0x1d2c36, hand: () => 1 });
  const still = makeBat(scene); still.visible = false; // the lone racket in the spin explainer

  // ---- draw a clip at time T ----
  function ballAt(clip, T) {
    let sg = null; for (const s of clip.segs) if (s.t0 <= T) sg = s;
    if (!sg) { const f = clip.segs[0], s = f.sim.frames[0].s, a = f.t0 - T; if (clip.serve) return { s: [s[0], tossY(a, s[1]), s[2], 0, 0, 0, 0, 0, 0], q: null }; if (a > 0.45) return null; return { s: [s[0], s[1] - a * 0.5 + 1.1 * a * a, s[2] - Math.sign(s[2]) * a * 1.7, 0, 0, 0, 0, 0, 0], q: null }; }
    const t = T - sg.t0, q = orient(sg.sim); return { s: P.at(sg.sim.frames, t), q: q[clamp(Math.round(t / 0.004), 0, q.length - 1)], sg, t };
  }
  function spinColour(s) { const top = Math.abs(s[6]), side = Math.abs(s[7]) * 1.05; if (Math.max(top, side) < 8 * C.RPS) return SPIN.none; return side > top ? SPIN.side : s[6] * Math.sign(s[5] || 1) > 0 ? SPIN.top : SPIN.back; }
  function showBall(b, s, q, reveal, colour) {
    b.g.visible = true; b.g.position.set(s[0], s[1], s[2]); if (q) b.m.quaternion.copy(q); const w = Math.hypot(s[6], s[7], s[8]); b.ring.visible = !!reveal && w > 7 * C.RPS; if (b.ring.visible) { b.ring.quaternion.setFromUnitVectors(V(0, 0, 1), V(s[6] / w, s[7] / w, s[8] / w)); b.rm.color.set(colour || spinColour(s)); }
  }
  function draw(clip, T, o) {
    you.g.visible = cpu.g.visible = !clip.explain; still.visible = !!clip.bat; balls.forEach((b) => (b.g.visible = false));
    if (clip.explain) { you.streak(0, false); cpu.streak(0, false); let k = 0; clip.explain.forEach((e, i) => { const t = clamp(T, 0, e.end); showBall(balls[i], P.at(e.sim.frames, t), orient(e.sim)[clamp(Math.round(t / 0.004), 0, e.sim.frames.length - 1)], true, e.color); for (let u = 0; u < t && k < N; u += 0.02) { const f = P.at(e.sim.frames, u); M4.makeTranslation(f[0], f[1], f[2]); dots.setMatrixAt(k, M4); dots.setColorAt(k++, K0.set(e.color)); } }); dots.count = k; dots.instanceMatrix.needsUpdate = dots.instanceColor.needsUpdate = true; if (clip.bat) aimBat(still, V(...clip.bat.p), V(...clip.bat.n).normalize(), V(0, -clip.bat.n[2], clip.bat.n[1]).normalize(), false); return; }
    const b = ballAt(clip, T), eye = b && b.s[1] > 0.1 ? V(b.s[0], b.s[1], b.s[2]) : null; clipNow = clip; you.pose(clip.P, clip.prep ? clip.ps.concat(clip.prep) : clip.ps, T, o.arrows, eye, clip.as); cpu.pose(clip.A, clip.as, T, o.arrows, eye && V(-eye.x, eye.y, -eye.z), clip.ps); you.streak(T, o.streak); cpu.streak(T, o.streak); if (b) showBall(ball, b.s, b.q, o.reveal && !!b.sg);
    let k = 0; for (let i = 0; i < clip.segs.length; i++) { const s = clip.segs[i], end = Math.min(T, clip.segs[i + 1] ? clip.segs[i + 1].t0 : 1e9, s.t0 + s.sim.end); if (T - s.t0 > 2 && clip.segs.length > 2 && i < clip.segs.length - 2) continue; for (let t = 0; s.t0 + t < end && k < N; t += 0.018) { const f = P.at(s.sim.frames, t); M4.makeTranslation(f[0], f[1], f[2]); dots.setMatrixAt(k, M4); dots.setColorAt(k++, K0.set(o.trail && i === clip.segs.length - 1 ? o.trail : o.reveal ? spinColour(f) : '#ffffff')); } }
    dots.count = o.dots === false ? 0 : k; dots.instanceMatrix.needsUpdate = dots.instanceColor.needsUpdate = true;
  }
  // Numbered footprints: where each foot lands on the way to the ball.
  const prints = Array.from({ length: 6 }, () => { const sh = new T3.Shape(); sh.absellipse(0, 0, 0.052, 0.135, 0, Math.PI * 2); const m = new T3.Mesh(new T3.ShapeGeometry(sh, 24), new T3.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false })); m.rotation.order = 'YXZ'; m.visible = false; scene.add(m); return m; });
  function footprints(clip) {
    if (clip.prints) return clip.prints; const out = [], st = clip.ps[0], m = clip.P[0]; let was = [0, 0]; if (st && m) for (let T = m.t0 - 0.02; T < Math.min(st.t + 0.12, m.t1 + 0.1); T += 0.006) { const f = you.feet(clip.P, [], T, place(clip.P, T)).map((v) => ({ x: v.x * hand, y: v.y, z: v.z, turn: v.turn * hand })); if (hand < 0) f.reverse(); f.forEach((q, i) => { if (was[i] > 0.012 && q.y <= 0.006) out.push({ T, i, x: q.x, z: q.z, turn: q.turn }); was[i] = q.y <= 0.006 ? 0 : Math.max(was[i], q.y); }); } return (clip.prints = out.slice(0, 6));
  }
  function showPrints(clip, T) { const L = clip ? footprints(clip) : []; prints.forEach((m, k) => { const q = L[k]; m.visible = !!q && T >= q.T; if (!m.visible) return; m.position.set(q.x, 0.008 + k * 0.0006, q.z); m.rotation.set(-Math.PI / 2, q.turn, 0); m.material.color.set(q.i ? 0xffc83d : 0x7fe3ff); }); return L.filter((q) => T >= q.T); }
  function mark(name, p) { const m = marks[name]; m.visible = !!p; if (p) m.position.set(p.x, p.y == null ? C.H + 0.004 : p.y, p.z); }

  // ---- cameras: position, look-at, field of view ----
  let focus = 'you'; const around = (a, r, y) => { const f = focus === 'cpu' ? cpu : you, s = focus === 'cpu' ? -1 : 1, t = f.torso.position, x = t.x * s, z = t.z * s; return [V(x + Math.sin(a) * r * s, y, z - Math.cos(a) * r * s), V(x, 0.84, z), 38]; };
  let GV = null; const VIEWS = {
    play: () => [V(1.55 * hand, 2.45, 4.95), V(0.05 * hand, 0.72, -0.25), 38], watch: () => [V(0.55, 1.62, 1.5), V(cpu.g.visible ? -cpu.torso.position.x * 0.8 : 0, 1.0, -1.7), 34],
    side: () => [V(5.3, 1.75, 0.15), V(0, 0.82, 0.05), 38], result: () => [V(4.5, 2.3, 2.3), V(0, 0.8, -0.15), 38], top: () => [V(0, 7.4, 0.02), V(0, 0, 0), 38], opponent: () => [V(-1.2, 2.1, -4.9), V(0, 0.8, 0.4), 38],
    // Close on the meeting point itself, from the open side of the racket.
    contact: () => { const q = clipNow && clipNow.ps[clipNow.ps.length - 1]; if (!q) return VIEWS.grip(); const c = V(...q.p), f = V(...q.n), side = V(-f.z, 0, f.x).normalize().multiplyScalar(q.wing === 'B' ? -hand : hand); return [c.clone().addScaledVector(f, 0.52).addScaledVector(side, 0.44).add(V(0, 0.16, 0)), c, 34]; },
    // From behind and above the feet, standing still, so every step shows.
    feet: () => { const m = clipNow && clipNow.P[0], t = m ? { x: (m.x0 + m.x1) / 2, z: (m.z0 + m.z1) / 2 } : you.torso.position; return [V(t.x - 0.5 * hand, 1.9, t.z + 3.1), V(t.x, 0.72, t.z - 0.1), 38]; },
    body: () => { const t = you.torso.position; return [V(t.x + 2.75 * hand, 1.35, t.z - 1.0), V(t.x, 0.8, t.z - 0.2), 38]; }, front: () => { const t = you.torso.position; return [V(t.x + 1.1 * hand, 1.75, t.z - 2.7), V(t.x, 0.86, t.z), 38]; }, grip: () => { const b = you.spot, d = GV || V(-0.35 * hand, 0.3, -0.75); return [b.clone().add(d), b.clone().add(V(0, -0.02, 0.05)), 34]; }, // Review: round whichever player is being looked at.
    rboth: () => [V(4.6, 1.7, 0.2), V(0, 0.8, 0), 44],
    rfront: () => around(0.16, 2.75, 1.35), rside: () => around(Math.PI / 2 * (focus === 'cpu' ? 1 : hand), 2.9, 1.15), rback: () => around(Math.PI, 2.9, 1.55), explain: () => [V(4.3, 1.9, 1.9), V(0, 0.86, 0.25), 38], racket: () => [V(2.2, 1.35, 1.9), V(0, 1.02, 0.55), 38], hero: () => [V(-3.1, 1.7, 3.5), V(0.1, 0.85, 0.1), 38],
  };
  const cur = { p: V(1.55, 2.45, 4.95), l: V(0, 0.72, -0.25), f: 38 }; let view = 'hero', orb = null, pad = { r: 0, b: 0 }, padNow = { r: 0, b: 0 }, W = 1, H = 1;
  const top = () => (W <= 820 ? 104 : 60);
  function setView(v, cut) { if (view !== v || orb) { view = v; orb = null; if (cut) camera(1, true); } }
  function camera(dt, hard) {
    let p, l, f = 38; if (view === 'free' && orb) { l = orb.t; p = V(Math.sin(orb.a) * Math.cos(orb.b), Math.sin(orb.b), Math.cos(orb.a) * Math.cos(orb.b)).multiplyScalar(orb.r).add(l); hard = true; } else { [p, l, f] = VIEWS[view](); const wide = { result: 1.2, side: 1.3, explain: 1.2, hero: 1.5, racket: 1.05, play: 0.95, grip: 0.5, contact: 0.5, body: 0.95, front: 0.95, rfront: 0.9, rside: 0.95, rboth: 1.9, rback: 0.9, feet: 1.5 }[view] || 0.75; p.sub(l).multiplyScalar(clamp(Math.max(wide / ((W - pad.r) / H), 0.62 / (Math.max(150, H - pad.b - top()) / H)), 1, 2.6)).add(l); } // step back until the action fits the space the cards leave free
    const k = hard ? 1 : 1 - Math.exp(-dt * 4.2); cur.p.lerp(p, k); cur.l.lerp(l, k); cur.f = lerp(cur.f, f, k); padNow.r = lerp(padNow.r, pad.r, k); padNow.b = lerp(padNow.b, pad.b, k); cam.fov = cur.f; cam.setViewOffset(W, H, padNow.r / 2, (padNow.b - top()) / 2, W, H); cam.position.copy(cur.p); cam.lookAt(cur.l); cam.updateMatrixWorld();
  }
  function orbit(dx, dy, zoom) { if (!orb) { const d = cur.p.clone().sub(cur.l), r = d.length(); orb = { t: cur.l.clone(), r, a: Math.atan2(d.x, d.z), b: Math.asin(d.y / r) }; view = 'free'; } orb.a -= dx * 0.006; orb.b = clamp(orb.b + dy * 0.005, 0.04, 1.5); orb.r = clamp(orb.r * (zoom || 1), 0.8, 10); }
  // Stand anywhere: look at a point from an angle round it (0 = from the near end), a height angle and a distance.
  function orbitTo(p, a, b, r) { orb = { t: V(p.x, p.y, p.z), a, b, r }; view = 'free'; }
  const ray = new T3.Raycaster(); function pickPoint(nx, ny, y) { ray.setFromCamera({ x: nx, y: ny }, cam); const o = V(0, 0, 0); return ray.ray.intersectPlane(new T3.Plane(UP, -y), o) ? o : null; }
  function project(x, y, z) { const v = V(x, y, z).project(cam); return { x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H, ok: v.z < 1 }; }
  function render(dt) {
    const el = renderer.domElement, w = el.clientWidth, h = el.clientHeight, pr = Math.min(2, devicePixelRatio || 1); if (!w || !h) return;
    if (el.width !== Math.floor(w * pr) || el.height !== Math.floor(h * pr)) { renderer.setPixelRatio(pr); renderer.setSize(w, h, false); cam.aspect = w / h; W = w; H = h; } camera(dt); if (view === 'watch') you.g.visible = false; if (view === 'front') cpu.g.visible = false; if (view === 'rfront') (focus === 'cpu' ? you : cpu).g.visible = false; // never stand in front of the serve
    const near = view === 'grip' || view === 'contact'; balls.forEach((b) => b.m.scale.setScalar(near ? 1 : 1.45)); renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H); renderer.render(scene, cam);
    // Second, small picture that follows the racket hand.
    if (inset) { const f = inset.who === 'cpu' ? cpu : you, q = inset, was = f.g.visible; f.g.visible = true; f.bat.updateWorldMatrix(true, false); const c0 = f.bat.localToWorld(V(0, 0, 0.06)), c = (insetAt = !insetAt || insetAt.distanceTo(c0) > 0.6 ? c0 : insetAt.lerp(c0, 1 - Math.exp(-dt * 9))), sg = inset.who === 'cpu' ? -1 : 1, hd = inset.who === 'cpu' ? 1 : hand; cam2.aspect = q.w / q.h; cam2.updateProjectionMatrix(); insetFrom(f, c, sg, hd, dt); cam2.position.copy(c).add(insetOff); cam2.lookAt(c); const rings = balls.map((b) => b.ring.visible); balls.forEach((b) => { b.m.scale.setScalar(1); b.ring.visible = false; });
      renderer.setScissorTest(true); renderer.setScissor(q.x, H - q.y - q.h, q.w, q.h); renderer.setViewport(q.x, H - q.y - q.h, q.w, q.h); renderer.render(scene, cam2); renderer.setScissorTest(false); f.g.visible = was; balls.forEach((b, i) => (b.ring.visible = rings[i])); }
  }
  const cam2 = new T3.PerspectiveCamera(36, 1, 0.05, 40); let inset = null, insetAt = null, insetOff = null, insetWho = null, insetPick = 0;
  // The small picture looks at the racket hand from wherever the player's own body is not in the way.
  const LOOKS = [[-0.42, 0.2, -0.72], [0.42, 0.22, -0.7], [0, 0.42, -0.74], [0.74, 0.24, -0.36], [-0.72, 0.26, -0.4]];
  function insetFrom(f, c, sg, hd, dt) {
    const parts = ['head', 'chest', 'spine1', 'pelvis', 'uaR', 'uaL', 'f0R', 'f0L', 'haL'].map((n) => { const p = f.body.f[n][0]; return [f.g.localToWorld(V(p[0], p[1] + (n === 'head' ? 0.1 : 0), p[2])), n === 'chest' || n === 'spine1' || n === 'pelvis' ? 0.2 : n === 'head' ? 0.14 : 0.08]; }), off = (l) => V(l[0] * hd * sg, l[1], l[2] * sg);
    const score = LOOKS.map((l, i) => { const o = off(l), L = o.length(); let m = 0.12; for (const [p, r] of parts) { const d = p.clone().sub(c), t = clamp(d.dot(o) / (L * L), 0.14, 1.1); m = Math.min(m, d.addScaledVector(o, -t).length() - r); } return m - i * 0.004 + (i === insetPick ? 0.03 : 0); }); insetPick = score.indexOf(Math.max(...score));
    const o = off(LOOKS[insetPick]); if (insetWho !== f || !insetOff) { insetOff = o; insetWho = f; } else insetOff.lerp(o, 1 - Math.exp(-dt * 5)).setLength(0.86);
  }
  TT.hand.warm();
  // What the player's joints are doing at time T of a stroke: angles in degrees, turning speeds in degrees a second, racket speed in m/s.
  function bodyNow(clip, T) {
    const st = clip.ps[clip.ps.length - 1]; if (!st || st.prep) return null; const m = you.plan(st, clip.P, hand), G = M.gripAt(m.grip), a = clamp(T - st.t, st.serve ? -0.9 : -0.55, 0.42), e = 0.006, q = m.at(a), u = m.at(a - e), v = m.at(a + e), w = (i) => Math.abs(v[i] - u[i]) / (2 * e), c = M.fk(u, G).bat.c, d = M.fk(v, G).bat.c;
    return { hips: [q[3], w(3)], chest: [q[4], w(4)], elbow: [180 - q[10], w(10)], wrist: [q[12], Math.hypot(w(12), w(13), w(11) * 0.6)], speed: M.len(M.sub(d, c)) / (2 * e) };
  }
  scene.traverse((o) => { for (const m of [].concat(o.material || [])) if (m.isMeshBasicMaterial && !m.map && m.fog !== false && !m.vertexColors && m.side !== T3.BackSide) m.toneMapped = false; }); // marks keep their exact colours
  // Work out every stroke of a clip beforehand, so a long rally never has to stop and think.
  function prime(c) { for (const s of c.ps) you.plan(s, c.P, hand); for (const s of c.as) cpu.plan(s, c.A, 1); }
  TT.scene = { prime, setFocus: (f) => (focus = f), bodyNow, VIEWS, SERVE: M.SERVE, showPrints, setInset: (q) => (inset = q), draw, render, setView, orbit, orbitTo, setPaths, mark, pickPoint, project, ballAt, place, SPIN, serveRoot, setHand: (h) => (hand = h), setPad: (r, b) => (pad = { r, b }), get view() { return view; }, figures: { you, cpu }, gripFrom: (x, y, z) => (GV = x == null ? null : V(x, y, z)), el: renderer.domElement };
})();

/* The players' bodies. The people are skinned, photo-textured models made with MakeHuman (CC0), packed in js/people.js by tools/build_people.py.
   This file lays their bones along the skeleton worked out in js/motion.js. Each bone gets the movement that carries it from the pose the person was
   modelled in to the pose of this moment. Long bones that twist (upper arm, forearm) are split so the skin turns gradually along them, and a half-turned
   bone at every elbow and knee keeps the joint round when it bends. */
(function () {
  'use strict';
  const TT = window.TT, T3 = window.THREE, M = TT.motion, H = TT.hand, P = TT.people, { app, mul, unit, sub, dot, BONE, RX, RY } = M, DEG = Math.PI / 180, J = P.joints, I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], cols = (x, y, z) => [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]], tr = (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
  const toM4 = (m, o, R) => m.set(R[0], R[1], R[2], o[0], R[3], R[4], R[5], o[1], R[6], R[7], R[8], o[2], 0, 0, 0, 1);
  const flip = ([p, R]) => [[-p[0], p[1], p[2]], [R[0], -R[1], -R[2], -R[3], R[4], R[5], -R[6], R[7], R[8]]]; // the same bone on the other side of the body
  // The smallest turn that takes direction a to direction b.
  const turn = (a, b) => { const v = cross(a, b), c = dot(a, b), k = 1 / (1 + c); return [v[0] * v[0] * k + c, v[0] * v[1] * k - v[2], v[0] * v[2] * k + v[1], v[1] * v[0] * k + v[2], v[1] * v[1] * k + c, v[1] * v[2] * k - v[0], v[2] * v[0] * k - v[1], v[2] * v[1] * k + v[0], v[2] * v[2] * k + c]; };
  const qa = new T3.Quaternion(), qb = new T3.Quaternion(), ma = new T3.Matrix4(), O = [0, 0, 0], midway = (m, n, k) => { qa.setFromRotationMatrix(toM4(ma, O, m)); qb.setFromRotationMatrix(toM4(ma, O, n)); const e = ma.makeRotationFromQuaternion(qa.slerp(qb, k)).elements; return [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]]; };

  // The upper thigh follows the hips more than the knee, so shorts do not wring.
  const upperThigh = (P0, T) => { const d = app(tr(P0), -T[1], -T[4], -T[7]); return midway(mul(P0, turn([0, -1, 0], unit(d))), T, 0.35); };

  // ---- the pose the people were modelled in, in the same terms as a pose in js/motion.js ----
  const MODEL = (() => {
    const f = {}, S = J.R_UpperArm, E = J.R_Forearm, W = J.R_Hand, y = unit(sub(S, E)), y2 = unit(sub(E, W)), d = sub(W, E), k = dot(d, y), z = unit(sub(y.map((v) => v * k), d)), x = cross(y, z), U = cols(x, y, z), F = cols(x, y2, cross(x, y2));
    const a = turn([0, -1, 0], unit(sub(E, S))), rot = (() => { const m = mul(tr(a), U); return Math.atan2(m[2], m[0]) / DEG; })(), pro = (() => { const m = mul(tr(F), H.FRAME); return Math.atan2(m[2], m[0]) / DEG; })();
    Object.assign(f, { pelvis: [J.Pelvis, I3], spine: [J.Spine, I3], spine1: [J.Spine1, I3], chest: [J.Spine2, I3], neck: [J.Neck, I3], head: [J.Head, I3], eyeR: [J.REye, I3], eyeL: [J.LEye, I3] });
    f.clR = [J.R_Clavicle, I3]; f.uaR = [S, mul(a, RY(rot * 0.3))]; f.ubR = [S, mul(a, RY(rot * 0.85))]; f.elR = [E, midway(f.ubR[1], F, 0.5)]; f.f0R = [E, F]; f.f1R = [E, mul(F, RY(pro * 0.5))]; f.f2R = [E, mul(F, RY(pro))]; f.haR = [W, H.FRAME];
    const a0 = J.R_Thigh, kn = J.R_Calf, an = J.R_Foot, t = sub(J.R_Toe0, an), out = Math.atan2(t[0], -t[2]) / DEG, foot = RY(-out), ax = unit([foot[0], 0, foot[6]]), limb = (a, b) => { const v = unit(sub(a, b)), q = unit(sub(ax, v.map((c) => c * dot(ax, v)))); return cols(q, v, cross(q, v)); };
    f.thR = [a0, limb(a0, kn)]; f.tuR = [a0, upperThigh(I3, f.thR[1])]; f.caR = [kn, limb(kn, an)]; f.knR = [kn, midway(f.thR[1], f.caR[1], 0.5)]; f.foR = [an, foot]; f.toR = [app(foot, 0, -BONE.ankle[0], -BONE.ankle[1], an), foot];
    H.MODEL.forEach((q, i) => q.forEach(([p, R], k) => (f['gR' + i + k] = [app(H.FRAME, p[0], p[1], p[2], W), mul(H.FRAME, R)])));
    for (const n of Object.keys(f)) { if (/R$/.test(n) && n !== 'eyeR') f[n.slice(0, -1) + 'L'] = flip(f[n]); if (n.startsWith('gR')) f['gL' + n.slice(2)] = flip(f[n]); } return f;
  })();
  const BACK = P.bones.map((n) => toM4(new T3.Matrix4(), ...MODEL[n]).invert()), CLAV = sub(J.R_Clavicle, J.Spine2), CLDIR = unit(sub(J.R_UpperArm, J.R_Clavicle)), EYE = sub(J.REye, J.Head);

  /* Place every bone. t: trunk; arms: [racket, free] with their "rot" and "pro" angles; legs the same way round:
     { a: hip joint, k: knee, n: ankle, x: knee axis, foot: 3x3, toe: bend of the toes in degrees }; look: head turn as a 3x3; see: the point the eyes follow; hands: finger angles. */
  function frames(t, arms, legs, look, see, hands) {
    const f = {}, no = app(t.T, 0, BONE.neck[0], BONE.neck[1], t.C), nk = midway(t.T, look, 0.45), ho = app(nk, 0, BONE.head[0], BONE.head[1], no); f.pelvis = t.spine[0]; f.spine = t.spine[1]; f.spine1 = t.spine[2]; f.chest = [t.C, t.T]; f.neck = [no, nk]; f.head = [ho, look];
    for (const s of [1, -1]) { const e = app(look, EYE[0] * s, EYE[1], EYE[2], ho); let R = look; if (see) { const d = unit(sub(see, e)), l = app(tr(look), d[0], d[1], d[2]), c = (v, a) => Math.max(-a, Math.min(a, v)); R = mul(look, mul(RY(c(Math.atan2(-l[0], -l[2]) / DEG, 28)), RX(c(Math.asin(l[1]) / DEG, 20)))); } f[s > 0 ? 'eyeR' : 'eyeL'] = [e, R]; }
    arms.forEach((a, i) => {
      const s = i ? -1 : 1, n = i ? 'L' : 'R', co = app(t.T, CLAV[0] * s, CLAV[1], CLAV[2], t.C), d = unit(app(tr(t.T), ...sub(a.S, co))); f['cl' + n] = [co, mul(t.T, turn([CLDIR[0] * s, CLDIR[1], CLDIR[2]], d))];
      f['ua' + n] = [a.S, mul(a.U0, RY(a.rot * s * 0.3))]; f['ub' + n] = [a.S, mul(a.U0, RY(a.rot * s * 0.85))]; f['f0' + n] = [a.E, a.F]; f['el' + n] = [a.E, midway(f['ub' + n][1], a.F, 0.5)]; f['f1' + n] = [a.E, mul(a.F, RY(a.pro * s * 0.5))]; f['f2' + n] = [a.E, mul(a.F, RY(a.pro * s))]; f['ha' + n] = [a.W, a.H];
      H.bones(hands[i]).forEach((q, g) => q.forEach((b, k) => { const [p, R] = i ? flip(b) : b; f['g' + n + g + k] = [app(a.H, p[0], p[1], p[2], a.W), mul(a.H, R)]; }));
    });
    legs.forEach((l, i) => { const n = i ? 'L' : 'R', y = unit(sub(l.a, l.k)), y2 = unit(sub(l.k, l.n)); const T = cols(l.x, y, cross(l.x, y)); f['th' + n] = [l.a, T]; f['tu' + n] = [l.a, upperThigh(t.P, T)]; f['ca' + n] = [l.k, cols(l.x, y2, cross(l.x, y2))]; f['kn' + n] = [l.k, midway(T, f['ca' + n][1], 0.5)]; f['fo' + n] = [l.n, l.foot]; f['to' + n] = [app(l.foot, 0, -BONE.ankle[0], -BONE.ankle[1], l.n), mul(l.foot, RX(l.toe || 0))]; }); return f;
  }

  const raw = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
  const pic = (s, colour) => { const im = new Image(), t = new T3.Texture(im); im.onload = () => (t.needsUpdate = true); im.src = 'data:image/webp;base64,' + s; if (colour) t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 8; return t; };
  // Light goes a little way into skin and comes out red, so the edge between light and shade is soft and warm.
  const LOOK = { skin: 0.56, cloth: 0.88 }, soft = (m) => { m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', T3.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', 'vec3 wrap = vec3( 0.34, 0.13, 0.07 ); vec3 irradiance = saturate( ( dot( geometryNormal, directLight.direction ) + wrap ) / ( 1.0 + wrap ) ) * directLight.color;')); }; return m; };
  function person(q) {
    const g = new T3.BufferGeometry(), pos = new Float32Array(raw(q.pos, Int16Array)).map((v) => v / 15000); g.setAttribute('position', new T3.BufferAttribute(pos, 3)); g.setAttribute('normal', new T3.BufferAttribute(raw(q.nor, Int8Array), 3, true)); g.setAttribute('uv', new T3.BufferAttribute(raw(q.uv, Uint16Array), 2, true)); g.setAttribute('skinIndex', new T3.BufferAttribute(raw(q.si, Uint8Array), 4)); g.setAttribute('skinWeight', new T3.BufferAttribute(raw(q.sw, Uint8Array), 4, true)); g.setIndex(new T3.BufferAttribute(raw(q.idx, Uint16Array), 1));
    let at = 0; q.parts.forEach((n, i) => { if (n) g.addGroup(at, n, i); at += n; });
    const X = q.tex, L = LOOK, set = (m, map, nor, k) => { m.map = pic(map, true); if (nor) { m.normalMap = pic(nor); m.normalScale.set(k, k); } return m; }, cloth = (map, nor) => set(new T3.MeshPhysicalMaterial({ roughness: L.cloth, sheen: 0.45, sheenRoughness: 0.55, sheenColor: 0x8a8f90, side: T3.DoubleSide, envMapIntensity: 0.8 }), map, nor, 1.25);
    const skin = soft(set(new T3.MeshPhysicalMaterial({ roughness: L.skin, specularIntensity: 0.55, clearcoat: 0.06, clearcoatRoughness: 0.42 }), X.skin, X.skinN, 0.8)), hair = set(new T3.MeshStandardMaterial({ alphaTest: 0.12, alphaToCoverage: true, side: T3.DoubleSide, roughness: 0.7, envMapIntensity: 0.45 }), X.hair), eyes = set(new T3.MeshStandardMaterial({ alphaTest: 0.5, roughness: 0.12, envMapIntensity: 1.1 }), X.eyes);
    return [g, [skin, cloth(X.shirt, X.shirtN), cloth(X.shorts, X.shortsN), set(new T3.MeshStandardMaterial({ roughness: 0.68 }), X.shoes), hair, eyes]];
  }

  class Body {
    constructor(parent, who) {
      const [g, mats] = person(P[who]); this.bones = P.bones.map(() => { const b = new T3.Bone(); b.matrixAutoUpdate = false; parent.add(b); return b; });
      const m = (this.mesh = new T3.SkinnedMesh(g, mats)); m.bind(new T3.Skeleton(this.bones, this.bones.map(() => new T3.Matrix4())), new T3.Matrix4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; parent.add(m);
    }
    set(f) { this.f = f; P.bones.forEach((n, i) => { const b = this.bones[i]; toM4(b.matrix, ...f[n]).multiply(BACK[i]); b.matrixWorldNeedsUpdate = true; }); }
  }
  TT.body = { Body, frames, MODEL, toM4 };
})();

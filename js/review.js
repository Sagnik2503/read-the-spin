/* Review players: watch either player do every movement from any side, at any speed.
   Nothing here is drawn specially. The clips come from the same coach, physics and strokes as the game (G.kit), and the far player's clip is a near player's clip turned round. */
(function () {
  'use strict';
  const TT = window.TT, G = TT.game, K = TT.coach, P = TT.phys, S3 = TT.scene, kit = G.kit;
  const MOVES = [['ready', 'Ready'], ['fh', 'Forehand topspin'], ['bh', 'Backhand topspin'], ['push', 'Push'], ['nospin', 'No-spin'], ['block', 'Block'], ['serve', 'Serve'], ['foot', 'Footwork']];
  const SAY = { ready: 'Low, on the balls of the feet, racket above the table. A small hop as the opponent hits.', fh: 'Load the back leg, turn hips then chest, whip the forearm, brush up and forward.', bh: 'Starts by the waist with the elbow forward. Forearm and wrist unfold up and forward.', push: 'Open racket slides forward and down under the ball: backspin.', nospin: 'Looks like the push, but the racket goes flat through the ball: hardly any spin.', block: 'Slightly closed racket, almost no backswing.', serve: 'Open palm, ball up at least 16 cm, struck as it falls, then straight back to ready.', foot: 'Side steps to a wide ball, hit, then back to the middle.', rally: 'Both players, one long exchange. A new one starts when it ends.' };
  const R = (TT.review = { who: 'you', move: 'fh', view: 'front', speed: 1, loop: true, MOVES, SAY, VIEWS: [['front', 'Front'], ['side', 'Side'], ['back', 'Back'], ['game', 'Game']] });

  // The ball each movement answers: [topspin, speed, depth, placement for forehand or backhand, shot].
  const BALLS = { fh: [30, 7.5, 1.14, 0.3, 'loop'], bh: [25, 7.2, 1.14, -0.36, 'loop'], push: [-42, 5.2, 0.62, -0.3, 'push'], nospin: [-42, 5.2, 0.62, -0.3, 'float'], block: [70, 9.5, 1.14, -0.32, 'block'] };
  const flat = (c) => { c.segs.forEach((s) => { s.sim.q = null; }); return c; };
  function near(move) {
    const h = G.save.hand, home = K.home(h);
    if (move === 'serve') { const o = G.serve; G.serve = { type: 'pendulum', ver: 'back', power: 0.7, depth: 0.42, x: -0.2, high: 0.93 }; const c = kit.serveClip().c; G.serve = o; c.end = 1.15; return c; }
    if (move === 'foot') { const b = K.makeBall({ kind: 'stroke', top: 30, side: 0, speed: 6.5, x: 0.62 * h, z: 1.12, fromX: 0 }), to = K.idealStance(P.at(b.sim.frames, K.timeAt(b, 0.9)), 'F', h); kit.demoBall(b, 'loop', null, 'shuffle', { x: to.x - 0.85 * h, z: to.z }); G.clip.end = Math.max(G.clip.end, G.clip.ps[0].t + 1); return G.clip; }
    const q = BALLS[move === 'ready' ? 'fh' : move], b = K.makeBall({ kind: 'stroke', top: q[0], side: 0, speed: q[1], z: q[2], x: q[3] * h, fromX: 0 }), w = q[3] < 0 ? 'B' : 'F', r = kit.demoBall(b, q[4] === 'float' ? 'push' : q[4], null, null, home, w), c = G.clip;
    if (q[4] === 'float') { // no-spin: the push's swing, but the racket goes the way the face points, so it presses instead of brushing
      const st = c.ps[0], s = P.at(b.sim.frames, r.t), f = K.flatHit(s, r.pose, h); st.n = f.n; st.V = f.V; st.shot = 'push'; c.segs[c.segs.length - 1].sim = f.sim; }
    if (move === 'ready') { c.ps = []; c.P = Object.assign([], { start: c.P.start }); c.segs.length = 1; c.start = -1.5; c.end = Math.min(b.tb - 0.02, 0.5); } else c.end = Math.max(c.end, r.t + 0.95);
    return c;
  }
  // Turn a whole clip round, so that what the near player did is done by the far one.
  function turned(c) {
    const h = G.save.hand, other = (st) => Object.assign({}, st, h < 0 ? { wing: st.wing === 'F' ? 'B' : 'F' } : null);
    return Object.assign({}, c, { segs: c.segs.map((s) => ({ t0: s.t0, sim: Object.assign({}, s.sim, { q: null, frames: s.sim.frames.map((f) => ({ t: f.t, s: P.flip(f.s) })), events: s.sim.events.map((e) => Object.assign({}, e, e.s ? { s: P.flip(e.s) } : null)) }) })), P: c.A, ps: c.as.map(other), A: c.P, as: c.ps });
  }
  // One long exchange, played by the same code that answers the player in a match.
  function rally() {
    const h = G.save.hand; for (let go = 0; go < 12; go++) {
      let b = kit.ballFrom(() => K.makeSpec({ top: [30, 55], side: 0, speed: [6.5, 8], depth: 'long' }, h)), at = K.home(h); if (!b) continue; const c = kit.clipFor(b); let n = 0, free = 0; // free: when the last step back to the middle is done, so steps never cut into each other
      for (; n < 9; n++) {
        const wing = K.autoWing(P.at(b.sim.frames, b.tPeak)[0], h), x = 0.45 * (Math.random() * 2 - 1); let r = null;
        for (const o of K.options(b, wing, h).filter((q) => q.fit > 0.3 && !['lob', 'fish', 'chop', 'smash'].includes(q.id)).slice(0, 4)) { const q = K.resolve(b, K.perfect(b, o.id, wing, h, at, { x, z: o.shot.z })); if (q.out.result === 'in' && !q.whiff) { r = q; break; } } if (!r) break;
        const t = b.t0 + r.t, m = K.home(h), go0 = Math.min(Math.max(b.t0 + 0.12, free + 0.02), t - 0.3), now = S3.place(c.P, go0); c.P.push({ t0: go0, t1: t - 0.05, x0: now.x, z0: now.z, x1: r.body.x, z1: r.body.z, foot: K.bestFoot(now, r.body, r.wing, h) }, { t0: t + 0.18, t1: t + 0.56, x0: r.body.x, z0: r.body.z, x1: m.x, z1: m.z, foot: K.bestFoot(r.body, m, 'B', h) }); at = r.body; free = t + 0.56;
        c.ps.push({ t, p: r.real.slice(0, 3), n: r.pose.n, V: r.pose.V, spot: r.spot, wing: r.wing, shot: r.shot.id }); c.segs.push({ t0: t, sim: r.sim }); const nb = kit.cpuReply(c, r, t); c.end = t + (r.out.e ? r.out.e.t : 0.8) + 0.35; if (!nb) break; b = nb; c.end = nb.t0 + nb.sim.end;
        if (nb.out.result !== 'in' || nb.tLow - nb.tb < 0.05) { n++; break; }
      }
      if (n >= 5 || (go > 8 && n > 1)) return c;
    } return null;
  }

  R.build = () => {
    const h = G.save.hand; let c; S3.setPaths(null);
    if (R.move === 'rally') c = rally() || near('fh'); else if (R.who === 'you') c = near(R.move); else { G.save.hand = 1; try { c = near(R.move); } finally { G.save.hand = h; } c = turned(c); }
    G.clip = flat(c); G.recap = [c.start, c.end]; G.T = c.start; G.speed = R.speed; S3.prime(c);
  };
  R.set = (k, v) => { R[k] = v; if (k === 'move' || k === 'who') { R.build(); G.playing = true; } if (k === 'speed') G.speed = v; R.aim(); };
  R.aim = () => { S3.setFocus(R.who); S3.setView(R.view === 'game' ? 'play' : R.move === 'rally' && R.view === 'side' ? 'rboth' : 'r' + R.view); };
  R.end = () => { if (!R.loop) { G.T = G.recap[1]; G.playing = false; return; } if (R.move === 'rally') R.build(); else G.T = G.recap[0]; };
  R.open = () => { G.phase = 'review'; R.build(); G.playing = true; R.aim(); TT.ui.render(); };
})();

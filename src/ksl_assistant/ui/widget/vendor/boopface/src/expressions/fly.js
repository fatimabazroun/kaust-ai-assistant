// 0.10 expressions fly-left / fly-right / fly-up / fly-down, loaded on first use by
// boopface-more-expressions.js. One player per face (create). The motion is the
// approved prototype's (local-only/fly-expression, final 2026-12-01), unchanged.
// ctx.busy(): is any other player of the same face still moving.
export function create(ctx) {
  let raf = 0;
  const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const outQuint = t => 1 - Math.pow(1 - t, 5);
  const TAU = Math.PI * 2;

  // ---- settings ----
  // Left/right (mirror images) = the user's final settings (2026-12-01), kept at
  // the top level. Up and down each have their own set, S.up and S.down (they
  // are not mirror images: the antenna sits on top). Both started from the same
  // values); the sliders and the 眼睛/力度/抖动 rows edit the set of the chosen
  // direction only, so neither pair changes the other.
  const AXIS_KEYS = ['turn', 'stretch', 'eye3d', 'gap', 'lidTop', 'lidBot', 'eyes', 'force', 'shake'];
  const FINAL = { show: 'both', dir: -1, turn: 5, stretch: 54, eye3d: 12, gap: -2, lidTop: 28, lidBot: 50, eyes: 'squint', force: 1, shake: 1, windlines: 0, skin: 'black', speed: 1, bg: 1 };
  // Up and down: the user's final settings (2026-12-01), each its own.
  const FINAL_UP = { turn: 5, stretch: 20, eye3d: 20, gap: -2, lidTop: 62, lidBot: 7, eyes: 'squint', force: 1, shake: 1 };
  const FINAL_DOWN = { turn: 5, stretch: 20, eye3d: 30, gap: -2, lidTop: 57, lidBot: 16, eyes: 'squint', force: 1, shake: 1 };
  const S = { ...FINAL, up: { ...FINAL_UP }, down: { ...FINAL_DOWN } };
  const save = () => {};

  // Directions: -1 左, 1 右, 'up' 上, 'down' 下. u = unit vector of the flight
  // (screen: y down), n = across it.
  const DIRS = { '-1': [-1, 0], '1': [1, 0], up: [0, -1], down: [0, 1] };
  const vec = d => DIRS[String(d)] || DIRS['1'];
  const isV = d => d === 'up' || d === 'down';
  const setOf = d => (d === 'up' ? S.up : d === 'down' ? S.down : S); // parameter set of a direction
  const TURN_MAX = d => (isV(d) ? 15 : 22);   // the 3D head turns at most 22° sideways, 15° up/down

  const faces = [];

  // ---- eye poses: the component's own pose format ----
  const IDLE = { w: 54, h: 58, rx: 27, topY: -36, bottomY: 36, topAL: 0, topAR: 0, bottomAL: 0, bottomAR: 0, scale: 1 };
  function flyPose(d) {
    const P = setOf(d), [ux] = vec(d);
    if (P.eyes === 'small') return { ...IDLE, w: 34, h: 36, rx: 18 };               // the small round eye (before surprise)
    // Lids from the 上眼皮 / 下眼皮 sliders: how open, 100 = fully open, 0 = shut to the middle.
    const topY = -36 * P.lidTop / 100, bottomY = 36 * P.lidBot / 100;
    if (P.eyes === 'slant') { const a = 14 * (ux || 0); return { ...IDLE, topY, bottomY, topAL: a, topAR: a }; } // lids at an angle, like angry's
    return { ...IDLE, topY, bottomY };                                              // squinting with effort
  }
  // 3D: the turn's perspective and the stretch make the eyes look bigger along
  // the flight than the flat ones, so they are drawn a little smaller that way
  // (.9 measured with no stretch; the stretch adds up to 4.5%).
  function eyes3d(pose, d) {
    const k = .9 / (1 + .045 * setOf(d).stretch / 100);
    return isV(d) ? { ...pose, h: pose.h * k } : { ...pose, w: pose.w * k, rx: pose.rx * k };
  }
  const morphAll = (pose, ms, d = null) => faces.forEach(f => f.el._startMorph(d != null && f.is3d ? eyes3d(pose, d) : pose, ms, outQuint));

  // ---- timing ----
  const ONCE_MS = 3200, WINDUP_MS = 200;
  const RESET_MS = 260, PAUSE_MS = 260;  // switching rule: ease back, pause, then start

  let K = 0, KV = 0, F = 0, clock = 0, last = performance.now();
  let run = null, resetUntil = 0, pendingStart = null, nextTug = 0, flyDir = S.dir, posed = false;
  const PF = () => setOf(flyDir); // the set of the direction now flying

  function prepare() {
    for (const { el } of faces) {
      el.noteActivity?.();
      el._boredRoutine = null; el._look.x = el._look.y = 0;
      if (el._wanderTarget) el._wanderTarget.x = el._wanderTarget.y = 0;
      el._expressionLock = true; el._nextBlinkAt = Infinity; el._blinkAnim = null; el._blink = 1;
    }
  }
  function start(hold) {
    prepare();
    const busy = run || Math.abs(K) > .02 || F > .02 || posed;
    run = null;
    if (busy) { morphAll(IDLE, 140); posed = false; resetUntil = clock + RESET_MS; pendingStart = { at: clock + RESET_MS + PAUSE_MS, hold }; }
    else begin(hold);
  }
  function begin(hold) {
    run = { start: clock, hold, eyed: false }; flyDir = S.dir; nextTug = clock + WINDUP_MS + 700; pendingStart = null;
    morphAll({ ...IDLE, w: 46, h: 50, rx: 23 }, 160); // brief gather during the wind-up
  }
  function stop() { if (run) end(); pendingStart = null; setHold(false); }
  function end() {
    run = null; posed = false; morphAll(IDLE, 300);
    setTimeout(() => { if (run || pendingStart || ctx.busy()) return; for (const { el } of faces) { el._expressionLock = false; el._releaseExpressionLock?.(); el._nextBlinkAt = performance.now() + 900; } }, 700);
  }
  function targetK() {
    if (!run) return 0;
    const ms = clock - run.start;
    if (ms < WINDUP_MS) return -.22;
    if (!run.eyed) { run.eyed = true; posed = true; morphAll(flyPose(flyDir), 180, flyDir); }
    if (!run.hold && ms > WINDUP_MS + ONCE_MS) { end(); return 0; }
    const g = .07 * Math.sin(ms / 1000 * TAU * .9) + .05 * Math.sin(ms / 1000 * TAU * 1.7 + 1.3); // gusts
    return PF().force * (1 + g);
  }
  function step(dt) {
    clock += dt;
    if (pendingStart && clock >= pendingStart.at) begin(pendingStart.hold);
    const tK = targetK(), resetting = clock < resetUntil;
    const k = resetting ? 420 : 170, d = resetting ? 41 : 12.5, s = dt / 1000;
    KV += (-(K - tK) * k - KV * d) * s; K += KV * s;
    // Tugs: every so often it yanks harder, as if trying to break free.
    if (run && clock >= nextTug && clock - run.start > WINDUP_MS) { KV += 2.6 * PF().force; nextTug = clock + 650 + Math.random() * 500; }
    const fT = run && clock - run.start > WINDUP_MS ? 1 : 0;
    F = lerp(F, fT * clamp(Math.max(K, 0) / Math.max(PF().force, .1), 0, 1.2), 1 - Math.exp(-dt / (fT ? 140 : 90)));
  }

  let cur = { kp: 0, kn: 0, t: 0, jx: 0, jy: 0, u: [1, 0], n: [0, 1], fl: 0, P: S };
  const isActive = () => Math.abs(K) > .003 || F > .003 || run || pendingStart;

  // ---- the 3D head: its own turn toward the flight, eyes looking ahead,
  // buffeted by the wind. Sideways = yaw, up/down = pitch (> 0 looks up). ----
  function pose3d() {
    if (!isActive()) return null;
    const { kp, kn, t, u: [ux, uy], fl, P } = cur;
    const T = P.turn / 19, g = clamp(kp, 0, 1) * Math.min(1, .75 * T), turn = P.turn * kp + 18 * kn * T;
    const wobY = fl * 1.8 * Math.sin(TAU * 5.3 * t + .6), wobP = fl * 1.4 * Math.sin(TAU * 6.7 * t + 2.2);
    if (uy) return { yaw: wobY, pitch: clamp(-uy * turn + wobP, -15, 15), gazeX: 0, gazeY: uy * g };
    return { yaw: clamp(ux * turn + wobY, -22, 22), pitch: wobP, gazeX: ux * g, gazeY: -.15 * kp };
  }
  function hook3d(f) {
    const v = f.el._view3dState, av = v?.avatar;
    if (!av || av.__fly) return;
    const orig = av.pose.bind(av);
    av.pose = p => {
      const mine = pose3d(); if (!mine) return orig(p);
      // The expression lock would straighten the turn (as for the official new expressions).
      const el = f.el, lock = el._expressionLock, hc = el._headCenteringUntil;
      el._expressionLock = false; el._headCenteringUntil = 0;
      // The 3D head only bends its outline while a drag is running, and a
      // running drag also turns it to face the viewer. Here it must bend and
      // stay turned: the "is it being touched" check (read first) sees no drag,
      // the outline bend (read after) sees the pull.
      const real = el._dragJelly, idle = { active: false, returning: false }, bendJ = { ...real, active: false, returning: true };
      let reads = 0;
      Object.defineProperty(el, '_dragJelly', { configurable: true, get: () => (reads++ < 2 ? idle : bendJ) });
      try { return orig(mine); } finally {
        delete el._dragJelly; el._dragJelly = real;
        el._expressionLock = lock; el._headCenteringUntil = hc;
      }
    };
    av.__fly = true;
  }

  function apply() {
    const P = PF(), [ux, uy] = vec(flyDir), [nx, ny] = [Math.abs(uy), Math.abs(ux)]; // across: down for left/right (as approved), right for up/down
    const kp = Math.max(K, 0), kn = Math.min(K, 0), t = clock / 1000, fl = F * P.shake;
    const L = P.stretch / 100; // 拉长: share of the hand-drag maximum (pull 25, stretch .055)
    const jx = fl * 1.3 * (Math.sin(TAU * 7.3 * t) + .6 * Math.sin(TAU * 11.7 * t + .7));
    const jy = fl * 1.7 * (Math.sin(TAU * 8.6 * t + 1) + .5 * Math.sin(TAU * 13.4 * t + 2.1));
    cur = { kp, kn, t, jx, jy, u: [ux, uy], n: [nx, ny], fl, P };
    for (const f of faces) {
      if (f.is3d) hook3d(f);
      hookAntenna(f);
      const el = f.el, j = el._dragJelly;
      if (j.active) continue; // a real drag by the user wins
      // 3D eyes, through the component's per-eye offsets (read during its draw,
      // so the 3D copy gets them):
      //  - sideways, the turn narrows the front eye around its own centre, which
      //    would open the gap between the eyes; in a real turn the gap shrinks,
      //    so the front eye is brought in toward the other one;
      //  - 眼位: both eyes further toward the front rim; 眼距: apart / together.
      if (f.is3d) {
        const m = el._eyeMicro, k = clamp(kp, 0, 1);
        if (isActive()) {
          if (uy) {
            m.lX = -P.gap / 2 * k; m.rX = P.gap / 2 * k; m.lY = m.rY = uy * P.eye3d * k;
          } else {
            const front = ux > 0 ? 'r' : 'l', back = ux > 0 ? 'l' : 'r', push = ux * P.eye3d * k, g = ux * P.gap / 2 * k;
            m[front + 'X'] = -ux * 11 * (P.turn / 19) * k + push + g; m[back + 'X'] = push - g; m.lY = m.rY = 0;
          }
        } else if (f.driving) m.lX = m.rX = m.lY = m.rY = 0;
      }
      if (isActive()) {
        f.driving = true; j.returning = false;
        // The back is pulled out behind it like a tail, the way a hand drag
        // pulls it (same pull, same limit); stretched backwards, anchored at the
        // front. The pull quivers in the wind.
        const back = f.is3d ? 80 : 72, pull = kp > 0 ? Math.min(25, 25 * L * kp) : 0;
        const along = pull + fl * 1.4 * Math.sin(TAU * 9 * t), across = fl * 1.8 * Math.sin(TAU * 10.3 * t + .8);
        j.hotX = 120 - ux * back; j.hotY = 122 - uy * back;
        j.pullX = -ux * along + nx * across; j.pullY = -uy * along + ny * across;
        j.angle = Math.atan2(uy, ux); j.anchorX = 50 + ux * 31; j.anchorY = 50 + uy * 31;
        j.stretch = clamp(.055 * L * kp + .03 * kn + (f.is3d ? 0 : fl * .004 * Math.sin(TAU * 8 * t)), -.035, .055);
        j.shear = 0;
        j.x = ux * 5.2 * clamp(K, -1, 1); j.y = uy * 5.2 * clamp(K, -1, 1);
        // Moves toward the flight and shakes in the wind (like its shake
        // gesture). Level: no lean (user).
        const hm = el._headMotion; hm.style.transformBox = 'view-box'; hm.style.transformOrigin = '120px 128px';
        const x = ux * 10 * K + jx, y = uy * 10 * K + (uy ? 0 : -2 * kp) + jy;
        const sq = 1 + .04 * kn, jel = fl * .004 * Math.sin(TAU * 11 * t);
        hm.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${(sq + jel).toFixed(4)}, ${(1 - jel).toFixed(4)})`;
      } else if (f.driving) {
        f.driving = false; el._headMotion.style.transform = ''; el._finishDragReturn(null);
      }
      el._resumeFrames?.();
    }
  }

  // ---- after each draw: flat eyes pressed toward the front rim (as if the face
  // turned that way); antenna blown back (both views) ----
  function installDraw(f) {
    const R = f.R;
    const shiftEye = (side, dx, dy) => {
      const g = R.getElementById(side + 'Eye'), m = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(g?.getAttribute('transform') || ''); if (!m) return;
      g.setAttribute('transform', `translate(${(+m[1] + dx).toFixed(2)} ${(+m[2] + dy).toFixed(2)})`);
    };
    const scaleAttr = (side, attr, s) => { const b = R.getElementById(side + 'Base'); if (b) b.setAttribute(attr, (+b.getAttribute(attr) * s).toFixed(2)); };
    const lid = (side, dy) => { const top = R.getElementById(side + 'Top'); if (!top) return; const y = +top.getAttribute('y') + 90 + dy, a = /rotate\(([-\d.]+)/.exec(top.getAttribute('transform') || '')?.[1] || 0; top.setAttribute('y', (y - 90).toFixed(2)); top.setAttribute('transform', `rotate(${a} 0 ${y.toFixed(2)})`); };
    const baseDraw = f.el._draw.bind(f.el);
    f.el._draw = now => {
      baseDraw(now);
      if (!f.driving) return;
      const { kp, kn, t, u: [ux, uy], fl, P } = cur, k = clamp(kp, 0, 1), T = P.turn / 19;
      if (!f.is3d) {
        for (const side of ['left', 'right']) {
          const sx = side === 'right' ? 1 : -1, ph = side === 'right' ? 0 : 1.7;
          const tremX = fl * .8 * Math.sin(TAU * 12.5 * t + ph), tremY = fl * .9 * Math.sin(TAU * 14.1 * t + ph + .5);
          if (uy) {
            // Up/down: both eyes slide toward the top/bottom rim and flatten a
            // little (the face tipped that way); 眼距 spreads them sideways.
            shiftEye(side, sx * P.gap / 2 * k + tremX, uy * (30 * T * kp + 10 * kn + P.eye3d * k) + tremY); // + 眼位 (up/down: both views)
            scaleAttr(side, 'ry', 1 - .15 * T * k);
          } else {
            // Sideways: the eyes slide toward the front rim, the front one narrower.
            const lead = sx === ux;
            shiftEye(side, ux * ((lead ? 25 : 35) * T * kp + 10 * kn + (lead ? 1 : -1) * P.gap / 2 * k) + tremX, -4 * kp + tremY);
            scaleAttr(side, 'rx', 1 - (lead ? .22 : .08) * T * k);
          }
          if (P.eyes !== 'small') lid(side, fl * 1.4 * Math.sin(TAU * 13 * t + (sx > 0 ? 0 : 2)));
        }
      }
    };
  }

  // Antenna: blown back. Only its drawn spot moves, not its spring. The offset is
  // added as the antenna module writes the spot (before the 3D head copies it
  // in the same draw), so both views get it. Flying up the ball is in front, so
  // it is only pressed down a little; flying down the top is the tail, pulled up
  // toward the ball, so the ball rides up with it.
  function antennaOffset(f) {
    if (!f.driving) return [0, 0];
    const { kp, t, u: [ux, uy], fl, P } = cur, L = P.stretch / 100;
    // The approved left/right 3D version had a still antenna (the old way of
    // moving it never reached the 3D copy); kept that way.
    if (f.is3d && !uy) return [0, 0];
    const bx = -ux * 7 * kp, by = uy ? (uy < 0 ? 3 * kp : -(7 + 12 * L) * kp) : 2 * kp;
    return [bx + fl * 1.6 * Math.sin(TAU * 10.7 * t + .4), by + fl * 1.2 * Math.sin(TAU * 9.4 * t + 1.9)];
  }
  function hookAntenna(f) {
    const dot = f.el._antennaDot; if (!dot || dot.__fly) return;
    const set = dot.setAttribute.bind(dot);
    dot.setAttribute = (name, value) => {
      if (name === 'cx' || name === 'cy') { const [ox, oy] = antennaOffset(f); value = (+value + (name === 'cx' ? ox : oy)).toFixed(2); }
      return set(name, value);
    };
    dot.__fly = true;
  }

  function frame(now) {
    const dt = Math.min(40, now - last) * S.speed; last = now;
    let left = dt; while (left > 0) { const s = Math.min(8, left); step(s); left -= s; }
    for (let k = faces.length - 1; k >= 0; k--) if (!faces[k].el.isConnected) faces.splice(k, 1);
    apply();
    raf = running() || active() ? requestAnimationFrame(frame) : 0;
  }

  function setHold() {}
  function attach(el) {
    if (el.__flyFace) return;
    const f = { el, get is3d() { return String(el.getAttribute('view') || el._viewWanted || '2d').trim().toLowerCase() === '3d'; } /* setView('3d') sets no attribute (Studio) */, R: el.shadowRoot, driving: false };
    el.__flyFace = f; faces.push(f); installDraw(f);
  }
  // dir: 'left' | 'right' | 'up' | 'down'
  function play(dir, hold = false) { wake(); S.dir = dir === 'left' ? -1 : dir === 'right' ? 1 : dir; start(hold); }
  const isFlying = () => !!(run || pendingStart);

  // Is it still moving, and hand the face back at once (no ease) so
  // another expression can start without two of them driving the same face.
  const active = () => isActive();
  function release() {
    run = null; pendingStart = null; K = KV = F = 0; posed = false; resetUntil = 0;
    for (const f of faces) {
      if (!f.driving) continue;
      f.driving = false;
      const el = f.el; el._headMotion.style.transform = ''; el._finishDragReturn?.(null);
      const m = el._eyeMicro; if (m) m.lX = m.rX = m.lY = m.rY = 0;
      el._startMorph?.(IDLE, 120, x => x);
    }
  }

  const running = () => !!(run || pendingStart);
  return { attach, play, stop: (...a) => { wake(); return stop(...a); }, active, release, running };
}

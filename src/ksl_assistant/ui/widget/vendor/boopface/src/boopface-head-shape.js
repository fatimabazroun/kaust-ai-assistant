// Head shapes for BoopFace (0.10). Loaded on first use by
// boopface-head-shape-loader.js, which both builds include.
// setHeadShape(name, { petals, sides }) swaps the head outline, the eye placement,
// the 3D body profile and the antenna rule of one face. The geometry and the
// presets are exported from the prototype local-only/head-shapes
// (tools/export-studio.py), so they match it exactly.
import BoopFace from './boopface-extension-host.js';
import { flattenHeadPoints } from './boopface-geometry.js';
import { ensureDefaultGeometry } from './boopface-head-roundness.js';
import { C, roundedPolygon, regular, fit, fitMass, fitLike, stretchY, flower, cloud, ghost, flame, catHead, pear, helmet, dome } from './boopface-head-shape-geometry.js';
import PRESETS from './boopface-head-shape-presets.js';

const proto = BoopFace.prototype;
proto._headShapeReal = true;
const S = PRESETS.shapes, PETAL = { 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight' }, POLY = { 3: 'tri', 4: 'quad', 5: 'penta', 6: 'hexa' };
const petalSet = n => PRESETS.petals[PETAL[n]] || PRESETS.petals.five;
const polySet = n => PRESETS.poly[POLY[n]] || PRESETS.poly.hexa;

// ---------- the original head: square ↔ round ----------
let RAW = null;
function rawOutline() {
  if (RAW) return RAW;
  const t = document.createElement('boop-face');
  if (!t.shadowRoot?.getElementById('headShape')) t._renderShell?.();
  const d = t.shadowRoot?.getElementById('headShape')?.getAttribute('d') || '';
  const n = (d.match(/-?\d*\.?\d+/g) || []).map(Number);
  RAW = []; for (let i = 0; i + 1 < n.length; i += 2) RAW.push({ x: n[i], y: n[i + 1] });
  return RAW;
}
function superellipse(points, exponent) {
  const xs = points.map(p => p.x), ys = points.map(p => p.y), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const hw = (Math.max(...xs) - Math.min(...xs)) / 2, hh = (Math.max(...ys) - Math.min(...ys)) / 2;
  return points.map(p => { const a = Math.atan2(p.y - cy, p.x - cx), c = Math.cos(a), s = Math.sin(a); const r = 1 / Math.pow(Math.pow(Math.abs(c) / hw, exponent) + Math.pow(Math.abs(s) / hh, exponent), 1 / exponent); return { x: cx + c * r, y: cy + s * r }; });
}
const mix = (a, b, t) => a.map((p, i) => ({ x: p.x + (b[i].x - p.x) * t, y: p.y + (b[i].y - p.y) * t }));
// 原版 gets smaller as it gets squarer: 100 % at roundness 50, 1 % less every 5
// steps, 90 % at 0. Only the head outline; the eyes keep their size and place.
const originalScale = round => 1 - Math.max(0, 50 - round) / 500;
const scaleAbout = (pts, k) => k === 1 ? pts : pts.map(q => ({ x: 120 + (q.x - 120) * k, y: 120 + (q.y - 120) * k }));

// ---------- the shapes (same builds as the prototype) ----------
// antenna: 'optional' = the antenna switch works; 'none' = never an antenna.
const clampN = (v, a, b, d) => Math.max(a, Math.min(b, Math.round(v ?? d)));
const SHAPES = {
  original: { antenna: 'optional' },
  flower: { antenna: 'none', build: o => { const n = clampN(o.petals, 4, 8, 5), P = petalSet(n); return fitMass(flower(n, P.lobe, P.soft, 0), P.size); }, look: () => ({ slab: 5 }) },
  polygon: { antenna: 'none', build: o => { const P = polySet(clampN(o.sides, 3, 6, 6)); return fit(roundedPolygon(regular(clampN(o.sides, 3, 6, 6), P.rot), P.round, P.corner), P.size, P.dy); },
    look: o => polySet(clampN(o.sides, 3, 6, 6)) },
  pillow: { antenna: 'none', build: () => fit(flower(4, .27, 3, 45), 192), look: () => ({ slab: 2 }) },
  cloud: { antenna: 'none', build: () => { const p = S.cloud; return fit(cloud(p.top, p.side, p.spread, p.soft), p.size); } },
  ghost: { antenna: 'none', build: () => { const p = S.ghost; return fit(ghost(p.length, p.hem, p.soft), p.size); } },
  bot: { antenna: 'optional', build: () => { const p = { round: 100, corner: 0, ...S.bot }, w = 100, h = 100 * p.height; return fit(roundedPolygon([{ x: C - w, y: C - h }, { x: C + w, y: C - h }, { x: C + w, y: C + h }, { x: C - w, y: C + h }], h * p.round / 100, p.corner), p.size); } },
  fire: { antenna: 'none', build: (o, lean = 0) => { const p = S.fire; return fitLike(flame(p.mid * p.drop, p.sideTip * p.drop, p.width, p.soft, lean * p.leanAmt, p.spread, p.notch), flame(1.18, 1.36, p.width, p.soft, 0), p.size); } },
  cat: { antenna: 'none', build: () => fit(catHead(S.cat), S.cat.size) },
  water: { antenna: 'none', build: () => fit(stretchY(pear(S.water), S.water.tall), S.water.size) },
  alien: { antenna: 'none', build: () => fit(stretchY(pear(S.alien).map(q => ({ x: q.x, y: 240 - q.y })).reverse(), S.alien.tall), S.alien.size) },
  helmet: { antenna: 'none', build: () => fit(helmet(S.helmet), S.helmet.size) },
  'retro-bot': { antenna: 'optional', build: () => fit(dome(S['retro-bot']), S['retro-bot'].size) },
};
// eyeY / eyeS / slab of a shape: its saved values (the polygon: its count's set).
const lookOf = (name, o) => ({ eyeY: 0, eyeS: 1, slab: 2, ...(S[name] || {}), ...(SHAPES[name].look?.(o) || {}) });

function outline(name, opts, face) {
  if (name !== 'original') return SHAPES[name].build(opts);
  const round = Number.isFinite(face._shapeRound) ? face._shapeRound : 50, raw = rawOutline();
  let pts = raw;
  if (round < 50) pts = mix(raw, superellipse(raw, 10), (50 - round) / 50);
  else if (round > 50) pts = mix(raw, superellipse(raw, 2), (round - 50) / 50);
  return scaleAbout(face._antennaShown() ? flattenHeadPoints(pts) : pts, originalScale(round));
}
function ensureEyeWrap(root) {
  let wrap = root.getElementById('shapeEyes');
  if (!wrap) {
    const left = root.getElementById('leftEye'), right = root.getElementById('rightEye');
    wrap = document.createElementNS('http://www.w3.org/2000/svg', 'g'); wrap.id = 'shapeEyes';
    left.parentElement.insertBefore(wrap, left); wrap.append(left, right);
  }
  return wrap;
}
// ---------- eye styles bound to a head: 猫耳 → cat eyes, 外星人 → alien eyes ----------
// While any expression runs the style eases back to plain eyes (expressions were
// made for them), and returns after; a blink keeps it. One inner group per eye
// holds the style, so the eye's own moves (on #leftEye / #rightEye) stay untouched.
const EYE_FOR = { alien: 'alien' }, styled = new Set();
function applyEyeStyle(el, style) {
  const root = el.shadowRoot, NS = 'http://www.w3.org/2000/svg';
  el._eyeStyle = style; el._eyeStyleMix ??= 1;
  for (const side of ['left', 'right']) {
    const eye = root?.getElementById(side + 'Eye'); if (!eye) continue;
    let inner = root.getElementById(side + 'EyeStyle');
    if (!inner) { inner = document.createElementNS(NS, 'g'); inner.id = side + 'EyeStyle'; inner.append(...eye.childNodes); eye.append(inner); }

  }
  if (style !== 'normal') styled.add(el);
  drawEyeStyle(el);
}
function inExpression(el) {
  return !!(el._expressionLock || (el._state && el._state !== 'idle') || el._sleeping || el._waitingFx || el._voiceFx || el._voiceShown
    || el._randomFx || el._loveFx || el._inspectFx || el._failureFx);
}
// An expression starts: plain eyes at once (no morphing between the two kinds of
// eye while it plays). It ends: the style comes back only after half a second of
// calm, so a short gap inside an expression does not bring it back.
function stepEyeStyle(el) {
  const now = performance.now(), m = el._eyeStyleMix ?? 1;
  if (inExpression(el)) { el._calmSince = 0; if (m !== 0) { el._eyeStyleMix = 0; drawEyeStyle(el); } return; }
  el._calmSince ||= now;
  if (m >= 1 || now - el._calmSince < 500) return;
  el._eyeStyleMix = m > .995 ? 1 : m + (1 - m) * .1;
  drawEyeStyle(el);
}
function drawEyeStyle(el) {
  const root = el.shadowRoot, style = el._eyeStyle || 'normal', m = el._eyeStyleMix ?? 1;
  for (const [side, sg] of [['left', 1], ['right', -1]]) {
    const inner = root?.getElementById(side + 'EyeStyle');
    // 外星人眼: outer ends up, inner ends down, a little slimmer
    const t = style === 'alien' && m > .001 ? `rotate(${(-24 * sg * m).toFixed(2)}) scale(${(1 + .06 * m).toFixed(4)} ${(1 + .22 * m).toFixed(4)})` : '';
    if (inner && (inner.getAttribute('transform') || '') !== t) { if (t) inner.setAttribute('transform', t); else inner.removeAttribute('transform'); }
  }
  // Tilted eyes: the lids (kept just outside each eye until a blink) would tilt
  // too and reach into the other eye, so while the style shows they are clipped
  // to the eye itself (the eye is 54×58; plain eyes keep the 80×108 clip).
  const clip = root?.querySelector('#eyeMaskClip rect'), tight = style !== 'normal' && m > .001;
  if (clip && (clip.getAttribute('width') === '62') !== tight) {
    for (const [k, v] of Object.entries(tight ? { x: -31, y: -34, width: 62, height: 68 } : { x: -40, y: -54, width: 80, height: 108 })) clip.setAttribute(k, v);
  }
}
(function eyeStyleTick() {
  for (const el of styled) {
    if (!el.isConnected) { styled.delete(el); continue; }
    stepEyeStyle(el);
    if (el._eyeStyle === 'normal' && el._eyeStyleMix === 1) styled.delete(el);
  }
  requestAnimationFrame(eyeStyleTick);
})();

const hashText = t => { let x = 7; for (const c of t) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x; };

proto._antennaShown = function() { return String(this.getAttribute('antenna') ?? '').trim().toLowerCase() !== 'false'; };

/** Head shape: one of HEAD_SHAPES; opts.petals (花朵, 4–8), opts.sides (多边形, 3–6). */
proto.setHeadShape = function(name = 'original', opts = {}) {
  const asked = String(name ?? '').trim().toLowerCase() || 'original';
  if (!Object.hasOwn(SHAPES, asked)) throw new Error(`Unknown BoopFace head shape: ${name}. Use one of ${Object.keys(SHAPES).join(', ')}.`);
  name = asked;
  const s = SHAPES[name], root = this.shadowRoot;
  this._shapeName = name; this._shapeOpts = { ...opts };
  if (!this._headShape || !root) return this;
  // Keep the original outline first, so the face can go back to it exactly.
  ensureDefaultGeometry(this);
  // Shapes without an antenna never show one. The page's own antenna setting is
  // kept and comes back with a shape that can wear it.
  if (s.antenna === 'none') {
    if (!this._shapeHidAntenna) { this._shapeHidAntenna = true; this._antennaBeforeShape = this.getAttribute('antenna'); }
    this.setAttribute('antenna', 'false');
  } else if (this._shapeHidAntenna) {
    this._shapeHidAntenna = false;
    if (this._antennaBeforeShape == null) this.removeAttribute('antenna'); else this.setAttribute('antenna', this._antennaBeforeShape);
  }
  const repaint = () => {
    // A skin painted for the old outline is painted again.
    if (this._lastShapeD !== undefined && this._lastShapeD !== this._baseHeadPathD) { const skin = this._skinName !== undefined ? this.getSkin() : this.getAttribute('skin'); if (skin) { this.setSkin(null); this.setSkin(skin); } }
    this._lastShapeD = this._baseHeadPathD;
    if (name === 'fire') leaning.add(this); else leaning.delete(this);
    applyEyeStyle(this, EYE_FOR[name] || 'normal');
    this._resumeFrames?.();
  };
  const round = Number.isFinite(this._shapeRound) ? this._shapeRound : 50, k = name === 'original' ? originalScale(round) : 1;
  if (name === 'original' && this._antennaShown()) {
    // The official head (the component's own roundness), smaller as it gets squarer.
    baseRoundness.call(this, round);
    const wrap = ensureEyeWrap(root);
    this.dataset.slab = '2';
    if (k === 1) { wrap.removeAttribute('transform'); this._shapeCapture = null; this._shapeAntennaDy = 0; repaint(); return this; }
    const top0 = Math.min(...this._baseHeadPoints.map(q => q.y)), pts = scaleAbout(this._baseHeadPoints, k);
    this._baseHeadPoints = pts; this._baseHeadPathD = this._pointsToPath(pts); this._headShape.setAttribute('d', this._baseHeadPathD);
    wrap.removeAttribute('transform');
    this._shapeAntennaDy = .94 * (Math.min(...pts.map(q => q.y)) - top0);
    this._shapeCapture = { points: pts, eyeTransform: null };
    repaint();
    return this;
  }
  const pts = outline(name, opts, this), L = name === 'original' ? { slab: 2 } : lookOf(name, opts);
  this._headFlattenedR32 = true; // the antenna module must not flatten it again
  this._baseHeadPoints = pts.map(p => ({ ...p }));
  this._baseHeadPathD = this._pointsToPath(pts);
  this._lean = 0; this._leanShown = 0;
  if (this._dragJelly?.active || this._dragJelly?.returning) this._applyHeadDeform?.();
  else this._headShape.setAttribute('d', this._baseHeadPathD);
  // Eyes: one wrapper group, moved / scaled for the shape.
  const wrap = ensureEyeWrap(root);
  const eyeT = name === 'original' ? '' : `translate(120 ${126 + (L.eyeY || 0)}) scale(${L.eyeS || 1}) translate(-120 -126)`;
  if (!eyeT) wrap.removeAttribute('transform'); else if (wrap.getAttribute('transform') !== eyeT) wrap.setAttribute('transform', eyeT);
  // Antenna sits just above this head's top.
  const near = pts.filter(q => Math.abs(q.x - 120) < 8), top = Math.min(...(near.length ? near : pts).map(q => q.y));
  this._shapeAntennaDy = name === 'original' ? 0 : (7.2 + .94 * top - 23.4) - 12;
  // 3D: body profile, and the outline + eyes for the hidden skin painter.
  this.dataset.slab = String(L.slab || 2);
  this._shapeCapture = { points: pts, eyeTransform: eyeT || null, decorate: el => { applyEyeStyle(el, EYE_FOR[name] || 'normal'); el._eyeStyleMix = 0; drawEyeStyle(el); } }; // the 3D copy is taken with plain eyes (its merged-eye plate is a still copy)
  // The 3D head rebuilds when this number changes.
  this._headRoundness = 1000 + hashText(name + JSON.stringify(opts) + this._baseHeadPathD) % 100000;
  repaint();
  return this;
};
proto.getHeadShape = function() { return this._shapeName || 'original'; };
// The 3D head uses _headRoundness as its rebuild key on other shapes; the
// roundness a page set stays what getHeadRoundness() reports.
const baseGetRoundness = proto.getHeadRoundness;
proto.getHeadRoundness = function() {
  if (this._shapeName && this._shapeName !== 'original') return Number.isFinite(this._shapeRound) ? this._shapeRound : 50;
  return baseGetRoundness.call(this);
};

// 火苗 leans with the gaze: looking right bends the tips a little to the left
// (they trail behind), and back. Only the outline changes, every frame.
const leaning = new Set();
(function leanTick() {
  for (const el of leaning) {
    if (!el.isConnected || el._shapeName !== 'fire') { leaning.delete(el); continue; }
    const target = Math.max(-1, Math.min(1, -(el._look?.x || 0) / 36)), lean = (el._lean || 0) + (target - (el._lean || 0)) * .18;
    el._lean = lean;
    if (Math.abs(lean - (el._leanShown ?? 0)) < .004) continue;
    el._leanShown = lean;
    const pts = SHAPES.fire.build({}, lean);
    el._baseHeadPoints = pts; el._baseHeadPathD = el._pointsToPath(pts);
    if (!(el._dragJelly?.active || el._dragJelly?.returning)) el._headShape.setAttribute('d', el._baseHeadPathD);
  }
  requestAnimationFrame(leanTick);
})();

// The roundness slider shapes only the original head; on other shapes it is
// remembered for when the face goes back to the original.
const baseRoundness = proto.setHeadRoundness;
proto.setHeadRoundness = function(value = 50) {
  this._shapeRound = Math.max(0, Math.min(100, Number(value) || 0));
  if (this._shapeName) return this.setHeadShape(this._shapeName, this._shapeOpts);
  return baseRoundness.call(this, value);
};

/** The outline of a shape (points in the 240 box), e.g. for picker icons. Not for 原版. */
export const headShapeOutline = (name, opts = {}) => (SHAPES[name]?.build ? SHAPES[name].build(opts) : null);
export const HEAD_SHAPES = Object.freeze(Object.keys(SHAPES));
export const HEAD_SHAPE_ANTENNA = Object.freeze(Object.fromEntries(Object.entries(SHAPES).map(([k, s]) => [k, s.antenna])));
export default BoopFace;

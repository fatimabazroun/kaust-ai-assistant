// Iridescent ring (replica of Jakub Wuzik's "Home" button, X 2026-03-09), zero dependencies:
// one small WebGL fragment shader per canvas. The ring follows any star-shaped outline given as
// Fourier coefficients of its radius (circle = [1]); the avatar passes its live head outline.
const N = 48; // harmonics for the outline (Lanczos-smoothed, so the corners don't ripple)

const FRAG = `
precision highp float;
uniform vec2 uRes; uniform vec2 uC; uniform float uR0; uniform float uT; uniform float uRot;
uniform float uCos[${N + 1}]; uniform float uSin[${N + 1}];
uniform float uW, uWob, uGap, uStripe, uHi, uGlow, uWarm, uSat, uDark, uLvl, uSpin, uFlow, uSpread, uVar;
const float TAU = 6.2831853;
float shapeR(float a) {
  float r = uCos[0];
  for (int k = 1; k <= ${N}; k++) { float fk = float(k); r += uCos[k] * cos(fk * a) + uSin[k] * sin(fk * a); }
  return r;
}
vec3 hue(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
vec3 disp(float s) {   // s < 0 cool side, s > 0 warm side, 0 = the light itself
  float h = s > 0.0 ? 0.15 - s * 0.16 : 0.5 - s * 0.14;
  return hue(fract(h));
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 q = (p - uC) / uR0;
  float r = length(q);
  float th = atan(q.y, q.x);            // screen angle, grows clockwise (y down)
  float a = th - uRot;                  // angle on the shape
  float t = uT;
  // the loop wobbles and drifts a little, like a twisted wire seen in 3D
  float wob = uWob * (0.55 * sin(2.0 * a + t * 0.8 * uFlow) + 0.35 * sin(3.0 * a - t * 1.13 * uFlow + 1.3)
            + 0.2 * sin(5.0 * a + t * 1.7 * uFlow + 2.1));   // no centre drift: the ring stays on the head
  float ringR = shapeR(a) + uGap + wob;
  float phA = t * TAU / 5.0 * uSpin - 2.4;   // same as ph1 below: the ring is thicker where it's lit
  float dA = atan(sin(th - phA), cos(th - phA)), dB = atan(sin(th - phA - 3.14159), cos(th - phA - 3.14159));
  float litW = exp(-dA * dA / 0.5) + 0.7 * exp(-dB * dB / 0.5);
  float w = uW / uR0 * (1.0 + uVar * sin(2.0 * a + t * 0.9 * uFlow + 0.5)) * (1.0 + 0.6 * uVar * litW) * (1.0 + 0.25 * uLvl);   // even width; uVar = how much it may vary
  float d = r - ringR;
  float u = d / w;
  float aa = 1.2 / (uR0 * w);
  float band = sqrt(clamp(1.0 - u * u, 0.0, 1.0)) * (1.0 - smoothstep(1.0 - aa, 1.0 + aa, abs(u)));   // soft, rounded profile
  // Two specular lights travel clockwise (roughly opposite each other). Each one is white in the
  // middle and splits into colour on both sides (red/orange one way, blue the other), like light
  // dispersed by a glass ring. Away from them the ring is mostly dark with a faint iridescence.
  float ph1 = t * TAU / 5.0 * uSpin - 2.4;
  float ph2 = ph1 + 3.14159 + 0.5 * sin(t * 0.7 * uFlow);
  float e1 = 0.75 + 0.25 * sin(t * TAU / 5.0 * uSpin + 0.3);
  float e2 = 0.55 + 0.4 * sin(t * TAU / 5.0 * uSpin + 2.6);
  float d1 = atan(sin(th - ph1), cos(th - ph1));
  float d2 = atan(sin(th - ph2), cos(th - ph2));
  float sg = 0.25 + 0.6 * uSpread;                       // how far the colour runs from each light
  float L1 = exp(-d1 * d1 / (sg * sg)) * e1, L2 = exp(-d2 * d2 / (sg * sg)) * e2;
  float W1 = exp(-d1 * d1 / (0.05 + 0.06 * sg)) * e1, W2 = exp(-d2 * d2 / (0.05 + 0.06 * sg)) * e2;   // white cores
  // hue runs with the angle away from each light; thin stripes across the band shift it a little
  // dispersion: warm (yellow → orange → red → magenta) on one side of each light, cool
  // (cyan → blue → violet) on the other; thin stripes across the band nudge the hue
  float s1 = clamp(d1 / sg, -1.6, 1.6) + u * uStripe * 0.08, s2 = clamp(-d2 / sg, -1.6, 1.6) + u * uStripe * 0.08;
  vec3 c1 = disp(s1), c2 = disp(s2);
  c1 = clamp(mix(vec3(dot(c1, vec3(0.333))), c1, uSat), 0.0, 1.0);
  c2 = clamp(mix(vec3(dot(c2, vec3(0.333))), c2, uSat), 0.0, 1.0);
  // faint iridescence everywhere else
  float sb = u * uStripe * 0.5 + a * (5.0 / TAU) + t * 0.08 * uSpin;
  vec3 base = 0.5 + 0.5 * cos(TAU * (sb + vec3(0.0, 0.33, 0.67))); base.g *= 0.8;
  float dark = smoothstep(0.25, 0.95, 0.5 + 0.5 * sin(a * 2.0 - t * 0.7 * uFlow + 1.0));
  vec3 col = base * (1.0 - uDark) * (0.6 + 0.4 * (1.0 - dark)) * band;
  col += (c1 * L1 + c2 * L2) * 2.0 * band * (1.0 + 0.6 * uLvl);
  col += vec3(1.0, 0.98, 0.94) * (W1 + W2) * uHi * band * 1.6;
  // glow: warm halo around the lights, white bloom at their cores
  float reach = 0.03 + 0.3 * uGlow * (1.0 + 0.5 * uLvl);
  float g = exp(-abs(d) / reach);
  float gw = exp(-abs(d) / (reach * 0.5));
  vec3 warm = mix(vec3(1.0), vec3(1.0, 0.5, 0.2), uWarm);
  col += warm * g * (L1 + L2) * 0.35 * uGlow + vec3(1.0) * gw * (W1 + W2) * 0.9 * uHi * uGlow;
  col = min(col, 1.0);
  gl_FragColor = vec4(col, max(max(col.r, col.g), col.b));
}`;
const VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';

export function circleShape() { const c = new Array(N + 1).fill(0), s = new Array(N + 1).fill(0); c[0] = 1; return { cos: c, sin: s, r0: 1, cx: 0, cy: 0 }; }

// Outline polygon (points in any units) → Fourier radius coefficients, normalised to mean radius 1.
export function shapeFromPoints(pts) {
  let cx = 0, cy = 0; for (const [x, y] of pts) { cx += x; cy += y; } cx /= pts.length; cy /= pts.length;
  const polar = pts.map(([x, y]) => [Math.atan2(y - cy, x - cx), Math.hypot(x - cx, y - cy)]).sort((p, q) => p[0] - q[0]);
  const M = 512, table = new Float64Array(M);
  for (let i = 0; i < M; i++) {
    const a = -Math.PI + (i / M) * 2 * Math.PI;
    let j = polar.findIndex(p => p[0] >= a); if (j < 0) j = 0;
    const p1 = polar[j], p0 = polar[(j - 1 + polar.length) % polar.length];
    let a0 = p0[0], a1 = p1[0]; if (a1 < a0) a1 += 2 * Math.PI; let aa = a; if (aa < a0) aa += 2 * Math.PI;
    const k = a1 > a0 ? (aa - a0) / (a1 - a0) : 0;
    table[i] = p0[1] + (p1[1] - p0[1]) * Math.min(1, Math.max(0, k));
  }
  const cos = [], sin = [];
  for (let k = 0; k <= N; k++) {
    let c = 0, s = 0;
    for (let i = 0; i < M; i++) { const a = -Math.PI + (i / M) * 2 * Math.PI; c += table[i] * Math.cos(k * a); s += table[i] * Math.sin(k * a); }
    const sig = k ? Math.sin(Math.PI * k / (N + 1)) / (Math.PI * k / (N + 1)) : 1;
    cos.push((k ? 2 : 1) * c / M * sig); sin.push((k ? 2 : 1) * s / M * sig);
  }
  const r0 = cos[0];
  return { cos: cos.map(v => v / r0), sin: sin.map(v => v / r0), r0, cx, cy };
}

export class Ring {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false, alpha: true });
    if (!gl) { this.ok = false; return; }
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = this.pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); gl.useProgram(pr);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = {}; for (const n of ['uRes', 'uC', 'uR0', 'uT', 'uRot', 'uCos', 'uSin', 'uW', 'uWob', 'uGap', 'uStripe', 'uHi', 'uGlow', 'uWarm', 'uSat', 'uDark', 'uLvl', 'uSpin', 'uFlow', 'uSpread', 'uVar']) this.u[n] = gl.getUniformLocation(pr, n);
    this.ok = true; this.shape = circleShape(); this._shapeDirty = true;
  }
  setShape(shape) { this.shape = shape; this._shapeDirty = true; }
  // geom: {cx, cy, r0, rot} in CSS px inside the canvas; p: look params (CSS px where noted)
  draw(t, geom, p, dpr) {
    if (!this.ok) return;
    const gl = this.gl, c = this.canvas;
    gl.viewport(0, 0, c.width, c.height);
    const u = this.u;
    if (this._shapeDirty) { gl.uniform1fv(u.uCos, this.shape.cos); gl.uniform1fv(u.uSin, this.shape.sin); this._shapeDirty = false; }
    gl.uniform2f(u.uRes, c.width, c.height);
    gl.uniform2f(u.uC, geom.cx * dpr, geom.cy * dpr);
    gl.uniform1f(u.uR0, geom.r0 * dpr);
    gl.uniform1f(u.uT, t); gl.uniform1f(u.uRot, geom.rot || 0);
    gl.uniform1f(u.uW, p.width * dpr); gl.uniform1f(u.uWob, p.wobble); gl.uniform1f(u.uGap, p.gap);
    gl.uniform1f(u.uStripe, p.stripe); gl.uniform1f(u.uHi, p.hi); gl.uniform1f(u.uGlow, p.glow);
    gl.uniform1f(u.uWarm, p.warm); gl.uniform1f(u.uSat, p.sat); gl.uniform1f(u.uDark, p.dark);
    gl.uniform1f(u.uLvl, p.lvl || 0); gl.uniform1f(u.uSpin, p.spin); gl.uniform1f(u.uFlow, p.flow); gl.uniform1f(u.uSpread, p.spread ?? .6); gl.uniform1f(u.uVar, p.vary ?? .12);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

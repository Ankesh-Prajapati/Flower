"use strict";
// Bouquets: browser port of lily_bouquet.py, plus extra bouquets built from the same parts.
// Same pipeline as the Python: a point cloud is lit, splatted into a grid of text cells
// (nearest depth wins), and every cell is drawn as a tinted code glyph.

/* ---------------- settings (values from lily_bouquet.py) ---------------- */
const WIDTH = 1080;                     // reference canvas width the sizes below are tuned for
const FPS = 30;
const LOOP_SECONDS = 11.0;
const START_ANGLE = 30.0;
const BACKGROUND = 5;

const INTRO_SECONDS = 4.0, INTRO_FLIGHT = 0.22, INTRO_DOTS = 40000, INTRO_DOT_SIZE = 2.6;
const INTRO_TURNS = 1.3, INTRO_GLOW = 0.14, BLOOM_START = 0.52, BLOOM_END = 1.0;

const ROSE_SIZE = 0.43, LEAF_COUNT = 26, BREATH = 0.05;
const BUTTERFLY_SPAN = 1.35, BUTTERFLY_FLAPS = 30;

const CLOSEUP_ZOOM = 2.3, CLOSEUP_TIMES = [0.16, 0.42, 0.62, 0.88], CLOSEUP_SLOWDOWN = 0.62;
// web: every bouquet gets the lily close-up: it looks at the upper-front of the flower dome (the spot
// the Python's hero lily sits in, but on the rotation axis so it never drifts) and zooms until the
// flowers fill about two thirds of the width (up to the Python's 2.3x on desktop, gentler on phones)
const FOCUS = [0, 1.0, 0], DOME_SPAN = 5.0, MIN_CLOSEUP = 1.25;
const CAMERA_TILT = 30.0, CAMERA_DISTANCE = 17.0, VIEW_WIDTH = 6.7, CENTER_HEIGHT = 1.05;
const FIT_WIDTH = 7.2;      // web: world units kept visible across (a bit over VIEW_WIDTH so phones never clip the wrap)
const VIEW_HEIGHT = 9.6;    // web: world units kept visible vertically, so wide screens fit the whole bouquet

// web: 7px cells (Python 10px) so flowers stay readable when the camera is far; DENSITY draws more of the
// close-up geometry at that distance so the smaller cells stay filled.
const CELL_SCALE = 0.7, DENSITY = 1 / (CELL_SCALE * CELL_SCALE);
const CHAR_SIZE = 10 * CELL_SCALE, LINE_HEIGHT = 0.95, CELL_FILL = 0.56, BRIGHTNESS = 1.22, OUTLINE = 0.55, PREVIEW_DETAIL = 0.45;
const CELL_REF = 6;         // glyph width (px) of the 10px font on the 1080px canvas: fixes point density
const MAX_PIXELS = 2.2e6;   // web: render budget, high-dpi / huge screens render smaller and upscale
const FADE_MS = 450;        // web: bouquet switch fade (matches the CSS transition)

const LILY_WHITE = [255, 242, 248], LILY_PINK = [250, 98, 168], LILY_DEEP = [214, 14, 100];
const LILY_SPOT = [122, 0, 44], LILY_THROAT = [190, 216, 84];
const PETAL_SHADOW = [236, 128, 184];
const FILAMENT_COLOR = [224, 226, 172], ANTHER_COLOR = [164, 60, 16], STIGMA_COLOR = [150, 70, 110];
const ROSE_PINK = [244, 150, 150], ROSE_PINK_DARK = [128, 34, 52];
const ROSE_CREAM = [250, 230, 188], ROSE_CREAM_DARK = [146, 98, 56];
const ROSE_BLUE = [128, 164, 255], ROSE_BLUE_DARK = [16, 26, 96];
const ROSE_SKY = [186, 212, 255], ROSE_SKY_DARK = [46, 72, 150];
const LEAF_LIGHT = [104, 158, 74], LEAF_DARK = [16, 46, 26];
const PAPER_LIGHT = [246, 164, 184], PAPER_DARK = [150, 62, 92];
const RIBBON_LIGHT = [255, 236, 226], RIBBON_DARK = [176, 120, 124];
const MORPHO_LIGHT = [120, 222, 255], MORPHO_BLUE = [26, 120, 246], MORPHO_EDGE = [22, 34, 84];
const DUST_COLOR = [150, 226, 255];

const USERNAME = "Ankesh";
const HUD_SIZE = 25, HUD_MARGIN = 56;
const HUD_COLOR = "rgb(190,190,190)", HUD_DIM = "rgb(130,130,130)";
const FONT = 'Consolas, "JetBrains Mono", "Courier New", "DejaVu Sans Mono", Menlo, monospace';

const [EMPTY_M, LILY_M, STAMEN_M, ROSE_M, LEAF_M, PAPER_M, RIBBON_M, WING_M, DEW_M] = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const [BREATH_M, DISC_M, SUN_M, DAISY_M, BLOSSOM_M, TULIP_M, ORCHID_M] = [9, 10, 11, 12, 13, 14, 15];
// web: each cell shows a character whose density follows the cell's brightness (light -> dense),
// instead of the Python's code words, so the eye reads the flower and not the text.
const RAMP = " .:-=+*o%#@";

const TAU = Math.PI * 2;
const PAPER_GRAIN = 1.5;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const DOME = [0, -0.45, 0];
const KEY_LIGHT = unit([-0.50, 0.68, 0.54]);
const RIM_LIGHT = unit([0.80, 0.35, 0.10]);
//               none lily stam rose leaf papr ribn wing dew  brth disc sun  daisy blsm tulp orch
const SHINE   = [0, 0.13, 0.25, 0.04, 0.12, 0.10, 0.38, 0.30, 0.20, 0.10, 0.05, 0.08, 0.12, 0.15, 0.14, 0.16];
const AMBIENT = [0, 0.50, 0.54, 0.42, 0.38, 0.60, 0.58, 0.66, 0.62, 0.62, 0.45, 0.36, 0.56, 0.44, 0.42, 0.44];
const STEPS = 320;

/* ---------------- math helpers ---------------- */
function unit(v) {
  const l = Math.max(Math.hypot(v[0], v[1], v[2]), 1e-9);
  return [v[0] / l, v[1] / l, v[2] / l];
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const rad = (d) => d * Math.PI / 180;
const clip01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const trunc = Math.trunc;
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function smoothstep(lo, hi, x) {
  x = clip01((x - lo) / (hi - lo));
  return x * x * (3 - 2 * x);
}

function linspace(a, b, n, endpoint = true) {
  const out = new Float64Array(n);
  const d = endpoint ? (n > 1 ? (b - a) / (n - 1) : 0) : (b - a) / n;
  for (let i = 0; i < n; i++) out[i] = a + i * d;
  if (endpoint && n > 1) out[n - 1] = b;
  return out;
}

function interp(x, xp, fp) {
  const n = xp.length;
  if (x <= xp[0]) return fp[0];
  if (x >= xp[n - 1]) return fp[n - 1];
  let i = 1;
  while (x > xp[i]) i++;
  return fp[i - 1] + (x - xp[i - 1]) / (xp[i] - xp[i - 1]) * (fp[i] - fp[i - 1]);
}

function direction(polar, azimuth) {
  return [Math.sin(polar) * Math.sin(azimuth), Math.cos(polar), Math.sin(polar) * Math.cos(azimuth)];
}

// 3x3 row-major; rows are (side, axis, other) like the Python flower_frame.
function flowerFrame(axis, spin) {
  const ref = Math.abs(axis[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0];
  const side = unit(cross(ref, axis));
  const other = cross(side, axis);
  const c = Math.cos(spin), s = Math.sin(spin);
  return [c * side[0] + s * other[0], c * side[1] + s * other[1], c * side[2] + s * other[2],
    axis[0], axis[1], axis[2],
    c * other[0] - s * side[0], c * other[1] - s * side[1], c * other[2] - s * side[2]];
}

function matMul(a, b) {
  const o = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  }
  return o;
}
const transpose = (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
// row vector @ matrix
const rowMul = (p, m) => [p[0] * m[0] + p[1] * m[3] + p[2] * m[6], p[0] * m[1] + p[1] * m[4] + p[2] * m[7],
  p[0] * m[2] + p[1] * m[5] + p[2] * m[8]];

/* ---------------- randomness ---------------- */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gauss(rand) {
  let u = 0;
  while (u === 0) u = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * rand());
}

// Seeded generator with the numpy calls the builders use.
class Rng {
  constructor(seed) { this.rand = mulberry32(seed); }
  random() { return this.rand(); }
  uniform(lo, hi) { return lo + (hi - lo) * this.rand(); }
  randoms(n) { return Float64Array.from({ length: n }, () => this.rand()); }
  uniforms(lo, hi, n) { return Float64Array.from({ length: n }, () => this.uniform(lo, hi)); }
  normal() { return gauss(this.rand); }
}

// Values recorded from the Python generators (layout.js), replayed in the same order: the lily bouquet
// comes out exactly like lily_bouquet.py. Ranges are ignored (the recorded values are already scaled).
class Replay {
  constructor(values) { this.v = values; this.i = 0; }
  random() {
    if (this.i >= this.v.length) throw new Error("layout.js is out of date: regenerate it");
    return this.v[this.i++];
  }
  uniform() { return this.random(); }
  randoms(n) { return Float64Array.from({ length: n }, () => this.random()); }
  uniforms(lo, hi, n) { return this.randoms(n); }
}

function randomBall(seed, n) {
  const rand = mulberry32(seed), out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) out.set(unit([gauss(rand), gauss(rand), gauss(rand)]), i * 3);
  return out;
}

/* ---------------- geometry helpers ---------------- */
function bezier(p, n) {
  const out = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) : 0, u = 1 - t;
    const w = [u * u * u, 3 * t * u * u, 3 * t * t * u, t * t * t];
    for (let k = 0; k < 3; k++) out[i * 3 + k] = w[0] * p[0][k] + w[1] * p[1][k] + w[2] * p[2][k] + w[3] * p[3][k];
  }
  return out;
}

function resample(path, n) {
  const m = path.length / 3, out = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = n > 1 ? i * (m - 1) / (n - 1) : 0;
    const j = Math.min(Math.floor(u), m - 2), f = u - j;
    for (let k = 0; k < 3; k++) out[i * 3 + k] = path[j * 3 + k] * (1 - f) + path[(j + 1) * 3 + k] * f;
  }
  return out;
}

function pathLength(path) {
  let total = 0;
  for (let i = 3; i < path.length; i += 3) {
    total += Math.hypot(path[i] - path[i - 3], path[i + 1] - path[i - 2], path[i + 2] - path[i - 1]);
  }
  return total;
}

// np.gradient direction along a polyline, normalized.
function tangents(c) {
  const n = c.length / 3, out = new Float64Array(n * 3);
  for (let i = 0; i < n; i++) {
    const a = Math.max(i - 1, 0), b = Math.min(i + 1, n - 1);
    out.set(unit([c[b * 3] - c[a * 3], c[b * 3 + 1] - c[a * 3 + 1], c[b * 3 + 2] - c[a * 3 + 2]]), i * 3);
  }
  return out;
}

function sheetNormals(p, R, C) {
  const out = new Float32Array(R * C * 3);
  for (let r = 0; r < R; r++) {
    const r0 = Math.max(r - 1, 0), r1 = Math.min(r + 1, R - 1);
    for (let c = 0; c < C; c++) {
      const c0 = Math.max(c - 1, 0), c1 = Math.min(c + 1, C - 1);
      const a = (r1 * C + c) * 3, b = (r0 * C + c) * 3, d = (r * C + c1) * 3, e = (r * C + c0) * 3;
      const g0 = [p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]];
      const g1 = [p[d] - p[e], p[d + 1] - p[e + 1], p[d + 2] - p[e + 2]];
      out.set(unit(cross(g0, g1)), (r * C + c) * 3);
    }
  }
  return out;
}

function spreadOrder(R, C) {
  const out = new Float64Array(R * C);
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) out[r * C + c] = (r * 0.7548776662 + c * 0.5698402910) % 1;
  return out;
}
const flatOrder = (n) => Float64Array.from({ length: n }, (_, i) => (i * 0.6180339887) % 1);

function arraySplit(n, parts) {
  const out = [], size = Math.floor(n / parts), extra = n % parts;
  let start = 0;
  for (let i = 0; i < parts; i++) {
    const end = start + size + (i < extra ? 1 : 0);
    out.push([start, end]);
    start = end;
  }
  return out;
}

function keepOnly(keep, stride, arr) {
  let n = 0;
  for (let i = 0; i < keep.length; i++) n += keep[i];
  const out = new arr.constructor(n * stride);
  for (let i = 0, j = 0; i < keep.length; i++) {
    if (!keep[i]) continue;
    for (let k = 0; k < stride; k++) out[j * stride + k] = arr[i * stride + k];
    j++;
  }
  return out;
}

class Points {
  constructor() { this.parts = []; this.done = []; this.chunks = []; this.raw = []; this.total = 0; }

  // material: one id for the whole part, or an Int8Array with one per point
  add(pos, nrm, color, material, order) {
    const n = pos.length / 3;
    let col = color;
    if (color.length === 3 && n !== 1) {
      col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set(color, i * 3);
    }
    this.parts.push({ pos, nrm, color: col, material, order, n });
  }

  close(axis = [0, 0, 0], hidden = -1) {
    this.raw = this.parts.map((p) => p.pos);
    const n = this.parts.reduce((s, p) => s + p.n, 0);
    const order = new Float64Array(n), src = new Int32Array(n), part = new Int32Array(n);
    let o = 0;
    this.parts.forEach((p, k) => {
      for (let i = 0; i < p.n; i++, o++) { order[o] = p.order[i]; src[o] = i; part[o] = k; }
    });
    const rank = Uint32Array.from({ length: n }, (_, i) => i).sort((a, b) => order[a] - order[b] || a - b);
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), color = new Float32Array(n * 3);
    const material = new Int8Array(n);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let j = 0; j < n; j++) {
      const p = this.parts[part[rank[j]]], i = src[rank[j]];
      for (let k = 0; k < 3; k++) {
        const v = p.pos[i * 3 + k];
        pos[j * 3 + k] = v;
        nrm[j * 3 + k] = p.nrm[i * 3 + k];
        color[j * 3 + k] = p.color[i * 3 + k];
        if (v < lo[k]) lo[k] = v;
        if (v > hi[k]) hi[k] = v;
      }
      material[j] = typeof p.material === "number" ? p.material : p.material[i];
    }
    const center = n ? [0, 1, 2].map((k) => 0.5 * (lo[k] + hi[k])) : [0, 0, 0];
    let radius = 0;
    for (let j = 0; j < n; j++) {
      radius = Math.max(radius, Math.hypot(pos[j * 3] - center[0], pos[j * 3 + 1] - center[1], pos[j * 3 + 2] - center[2]));
    }
    this.parts = [];
    this.done.push({ pos, nrm, color, material });
    this.chunks.push({ start: this.total, count: n, center, radius, axis, hidden });
    this.total += n;
  }

  build() {
    const cat = (key, Type, stride) => {
      const out = new Type(this.total * stride);
      let o = 0;
      for (const d of this.done) { out.set(d[key], o); o += d[key].length; }
      return out;
    };
    return { pos: cat("pos", Float32Array, 3), nrm: cat("nrm", Float32Array, 3), color: cat("color", Float32Array, 3),
      material: cat("material", Int8Array, 1), chunks: this.chunks };
  }
}

function tube(path, radius, spacing) {
  const n = Math.max(3, trunc(pathLength(path) / spacing));
  const center = resample(path, n);
  const profile = Array.isArray(radius) ? radius : [radius];
  const knots = linspace(0, 1, profile.length);
  const r = Float64Array.from({ length: n }, (_, i) => profile.length === 1 ? profile[0] : interp(n > 1 ? i / (n - 1) : 0, knots, profile));
  const m = Math.max(6, trunc(TAU * Math.max(...r) / spacing));
  const tan = tangents(center);
  const pos = new Float32Array(n * m * 3), nrm = new Float32Array(n * m * 3);
  for (let i = 0; i < n; i++) {
    const t = [tan[i * 3], tan[i * 3 + 1], tan[i * 3 + 2]];
    const side = unit(cross(t, [0.31, 0.22, 0.92])), up = cross(side, t);
    for (let j = 0; j < m; j++) {
      const a = TAU * j / m, ca = Math.cos(a), sa = Math.sin(a), o = (i * m + j) * 3;
      for (let k = 0; k < 3; k++) {
        const v = side[k] * ca + up[k] * sa;
        nrm[o + k] = v;
        pos[o + k] = center[i * 3 + k] + v * r[i];
      }
    }
  }
  return { pos, nrm, R: n, C: m };
}

/* ---------------- arrangement ---------------- */
// Python arrange(): hero flowers on rings, fillers packed greedily in the gaps (and baby's breath after that).
function arrange(bouquet, rng) {
  const heroes = [];
  for (const [count, polar, turn] of bouquet.rings) {
    for (let k = 0; k < count; k++) {
      heroes.push(direction(rad(polar + rng.uniform(-3, 3)), TAU * k / count + rad(turn + rng.uniform(-4, 4))));
    }
  }
  const spots = [];
  for (let i = 0; i < 9000; i++) {
    const s = unit([rng.normal(), rng.normal(), rng.normal()]);
    if (s[1] > Math.cos(rad(93.0))) spots.push(s);
  }
  const near = (s, list, angle) => list.some((o) => dot(s, o) >= Math.cos(angle));
  const clear = spots.filter((s) => !near(s, heroes, bouquet.heroClear));
  const fill = [];
  for (const s of clear) if (!near(s, fill, bouquet.fillGap)) fill.push(s);
  const breath = [];
  if (bouquet.breath) {
    const fillers = bouquet.fill.kind === "roses" || bouquet.fill.kind === "daisies" ? fill : [];
    const gap = bouquet.breathGap ?? 0.17;
    for (const s of clear) if (!near(s, fillers, bouquet.fillGap * 0.62) && !near(s, breath, gap)) breath.push(s);
  }
  return { heroes, fill, breath };
}

/* ---------------- static bouquet parts ---------------- */
function visibleFromOutside(pos, size) {
  const n = pos.length / 3, seen = new Uint8Array(n);
  const views = [[0, 0]];
  for (const polar of [0.45, 0.90, 1.35]) for (let k = 0; k < 10; k++) views.push([polar, TAU * k / 10]);
  const x = new Float64Array(n), depth = new Float64Array(n), y = new Float64Array(n);
  for (const [polar, azimuth] of views) {
    const f = flowerFrame(direction(polar, azimuth), 0);
    let xmin = Infinity, ymin = Infinity;
    for (let i = 0; i < n; i++) {
      const px = pos[i * 3], py = pos[i * 3 + 1], pz = pos[i * 3 + 2];
      x[i] = px * f[0] + py * f[1] + pz * f[2];
      depth[i] = px * f[3] + py * f[4] + pz * f[5];
      y[i] = px * f[6] + py * f[7] + pz * f[8];
      xmin = Math.min(xmin, x[i]);
      ymin = Math.min(ymin, y[i]);
    }
    const cell = new Int32Array(n);
    let colMax = 0;
    for (let i = 0; i < n; i++) colMax = Math.max(colMax, Math.floor((x[i] - xmin) / size));
    let cellMax = 0;
    for (let i = 0; i < n; i++) {
      cell[i] = Math.floor((y[i] - ymin) / size) * (colMax + 1) + Math.floor((x[i] - xmin) / size);
      cellMax = Math.max(cellMax, cell[i]);
    }
    const top = new Float64Array(cellMax + 1).fill(-Infinity);
    for (let i = 0; i < n; i++) top[cell[i]] = Math.max(top[cell[i]], depth[i]);
    for (let i = 0; i < n; i++) if (depth[i] >= top[cell[i]] - 0.04) seen[i] = 1;
  }
  return seen;
}

function buildRose(points, axis, light, dark, spin, spacing, heroDirs, kept) {
  const F = flowerFrame(axis, spin);
  const origin = [DOME[0] + axis[0] * 1.6, DOME[1] + axis[1] * 1.6, DOME[2] + axis[2] * 1.6];
  const petals = 17, coverLo = Math.cos(0.50), coverHi = Math.cos(0.18);
  // web: each rose its own size, each petal its own shade, edges rolled slightly darker (hashed from
  // the spin, so no random values are consumed and the layout stays the Python one)
  const hash = (x) => Math.abs(Math.sin(x * 12.9898 + spin * 78.233) * 43758.5453) % 1;
  const grow = 0.90 + 0.20 * hash(1.7);
  for (let k = 0; k < petals; k++) {
    const shade = 0.86 + 0.16 * hash(k + 3.1);
    const q = k / (petals - 1);
    const reach = ROSE_SIZE * (0.95 + 0.22 * q), span = 1.35 - 0.50 * q;
    const ns = Math.max(6, trunc(0.75 * reach / spacing));
    const nu = Math.max(6, trunc(2 * span * ROSE_SIZE * (0.25 + 0.75 * q) / spacing));
    const S = linspace(0.25, 1, ns), U = linspace(-1, 1, nu);
    const lean = rad(3 + 62 * q ** 1.15), sl = Math.sin(lean), cl = Math.cos(lean);
    const pos = new Float32Array(ns * nu * 3), col = new Float32Array(ns * nu * 3);
    for (let i = 0; i < ns; i++) for (let j = 0; j < nu; j++) {
      const s = S[i], u = U[j], o = (i * nu + j) * 3;
      const curl = 0.55 * q * smoothstep(0.62, 1, s);
      const edge = 1 - 0.20 * Math.abs(u) ** 2.6;
      const radius = 0.035 + 0.11 * q + reach * s * edge * sl * 0.80 + 0.11 * curl + 0.03 * u * (1 - 0.4 * q);
      const height = reach * s * edge * cl * (1 - 0.12 * q) - 0.09 * curl + 0.06 * (1 - q);
      const angle = GOLDEN * k + u * span;
      const lx = radius * Math.cos(angle), ly = height, lz = radius * Math.sin(angle);
      for (let a = 0; a < 3; a++) pos[o + a] = origin[a] + (lx * F[a] + ly * F[3 + a] + lz * F[6 + a]) * grow;
      const tone = smoothstep(0.62, 1, s) * (0.85 + 0.15 * q) + 0.08 * Math.sin(k * 2.1);
      const c = mix(dark, light, clip01(tone));
      const d = unit([pos[o] - DOME[0], pos[o + 1] - DOME[1], pos[o + 2] - DOME[2]]);
      let cover = -Infinity;
      for (const l of heroDirs) cover = Math.max(cover, dot(d, l));
      const f = (1 - 0.28 * smoothstep(coverLo, coverHi, cover)) * (1 - 0.45 * smoothstep(0.70, 1.22, radius / ROSE_SIZE))
        * shade * (1 - 0.20 * smoothstep(0.70, 1.0, Math.abs(u)) * smoothstep(0.4, 1.0, s));
      col[o] = c[0] * f; col[o + 1] = c[1] * f; col[o + 2] = c[2] * f;
    }
    const nrm = sheetNormals(pos, ns, nu), order = spreadOrder(ns, nu);
    if (kept) {
      const keep = kept[k];
      points.add(keepOnly(keep, 3, pos), keepOnly(keep, 3, nrm), keepOnly(keep, 3, col), ROSE_M, keepOnly(keep, 1, order));
    } else {
      points.add(pos, nrm, col, ROSE_M, order);
    }
  }
  points.close(axis, -0.60);
}

function roseVisibility(spacing) {
  const sample = new Points(), up = [0, 1, 0];
  buildRose(sample, up, ROSE_PINK, ROSE_PINK_DARK, 0, spacing, [up], null);
  const all = new Float32Array(sample.raw.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of sample.raw) { all.set(p, o); o += p.length; }
  const seen = visibleFromOutside(all, spacing * 2);
  const out = [];
  o = 0;
  for (const p of sample.raw) { out.push(seen.subarray(o, o + p.length / 3)); o += p.length / 3; }
  return out;
}

// hole: the leaf dome is left open around each filler flower (no hole when there are no fillers).
function buildLeaves(points, rng, spacing, fillDirs, heroDirs, hole = 0.20) {
  const count = trunc(TAU * 2 * 1.56 ** 2 / (1.3 * spacing) ** 2);
  const dirs = [], cols = [], nearest = [], leafNrm = [], leafLift = [];
  for (let i = 0; i < count; i++) {
    const h = 1 - 2 * (i + 0.5) / count;
    if (!(h > -0.37)) continue;
    const t = GOLDEN * i, ring = Math.sqrt(1 - h * h);
    const d = [ring * Math.sin(t), h, ring * Math.cos(t)];
    const turn = Math.atan2(d[0], d[2]), polar = Math.acos(d[1]);
    // web: foliage texture, so the dome reads as layered leaves where it shows between flowers:
    // leaf-sized ripples tilt the normals and lift the surface, with extra light/dark leaf tones
    const a1 = Math.sin(31 * turn + 7 * polar) * Math.sin(29 * polar + 11 * turn);
    const a2 = Math.sin(23 * turn - 19 * polar), a3 = Math.cos(37 * polar - 13 * turn);
    const tone = 0.28 + 0.22 * Math.sin(9 * turn + 14 * polar) * Math.sin(17 * polar - 4 * turn) + 0.16 * a1 + 0.08 * a2;
    const c = mix(LEAF_DARK, LEAF_LIGHT, tone);
    let best = 0, bestDot = -Infinity;
    fillDirs.forEach((r, k) => { const v = dot(d, r); if (v > bestDot) { bestDot = v; best = k; } });
    dirs.push(d); cols.push([c[0] * 0.6, c[1] * 0.6, c[2] * 0.6]); nearest.push(best);
    leafNrm.push(unit([d[0] + 0.45 * a2, d[1] + 0.45 * a3, d[2] + 0.45 * a1]));
    leafLift.push(0.035 * (a1 + 0.5 * a2));
  }
  const limit = hole > 0 ? Math.cos(hole) : Infinity;
  fillDirs.forEach((axis, k) => {
    const pick = [];
    for (let i = 0; i < dirs.length; i++) if (nearest[i] === k && dot(dirs[i], axis) < limit) pick.push(i);
    if (!pick.length) return;
    const pos = new Float32Array(pick.length * 3), nrm = new Float32Array(pick.length * 3), col = new Float32Array(pick.length * 3);
    pick.forEach((i, j) => {
      const d = dirs[i];
      for (let a = 0; a < 3; a++) {
        pos[j * 3 + a] = DOME[a] + d[a] * (1.56 + leafLift[i]);
        nrm[j * 3 + a] = leafNrm[i][a];
        col[j * 3 + a] = cols[i][a];
      }
    });
    points.add(pos, nrm, col, LEAF_M, flatOrder(pick.length));
    points.close(axis, -0.45);
  });

  const heroLimit = Math.cos(0.36);
  for (let k = 0; k < LEAF_COUNT; k++) {
    const azimuth = TAU * (k + rng.uniform(-0.3, 0.3)) / LEAF_COUNT;
    const axis = direction(rad(rng.uniform(58, 86)), azimuth);
    if (Math.max(...heroDirs.map((l) => dot(l, axis))) > heroLimit) continue;
    let side = unit(cross(axis, [0, 1, 0]));
    const jitter = rng.uniform(-0.5, 0.5), bend = cross(axis, side);
    side = unit([side[0] + jitter * bend[0], side[1] + jitter * bend[1], side[2] + jitter * bend[2]]);
    const length = rng.uniform(0.95, 1.25), width = rng.uniform(0.13, 0.19);
    leafBlade(points, axis, side, length, width, rng.uniform(-0.1, 0.1), spacing, 1.45, 0.22);
  }
}

// One pointed leaf from the dome outwards along axis; curl bends it back away from the bouquet.
function leafBlade(points, axis, side, length, width, toneShift, spacing, start, curl) {
  const back = cross(side, axis);
  const ns = Math.max(8, trunc(length / spacing)), nv = Math.max(5, trunc(2 * width / spacing));
  const S = linspace(0, 1, ns), V = linspace(-1, 1, nv);
  const pos = new Float32Array(ns * nv * 3), col = new Float32Array(ns * nv * 3);
  for (let i = 0; i < ns; i++) for (let j = 0; j < nv; j++) {
    const s = S[i], v = V[j], o = (i * nv + j) * 3;
    const w = width * Math.max(Math.sin(Math.PI * s ** 0.8), 0) ** 0.8;
    const along = start + length * s, across = w * v, lift = curl * s * s + 0.05 * Math.abs(v);
    for (let a = 0; a < 3; a++) pos[o + a] = DOME[a] + axis[a] * along + side[a] * across + back[a] * lift;
    const tone = clip01(0.35 + 0.45 * s - 0.35 * Math.exp(-((v / 0.22) ** 2)) + toneShift);
    col.set(mix(LEAF_DARK, LEAF_LIGHT, tone), o);
  }
  points.add(pos, sheetNormals(pos, ns, nv), col, LEAF_M, spreadOrder(ns, nv));
  points.close();
}

// Tulip-style leaves: long narrow blades pushing up between the flower heads.
function buildBlades(points, rng, spacing, dirs, length = [0.80, 1.10], width = [0.07, 0.10]) {
  for (const axis of dirs) {
    const side = unit(cross(axis, [rng.uniform(-1, 1), 1, rng.uniform(-1, 1)]));
    leafBlade(points, axis, side, rng.uniform(...length), rng.uniform(...width), rng.uniform(0.0, 0.25),
      spacing, 1.50, rng.uniform(0.05, 0.14));
  }
}

// Orchid sprays: thin green stems rising above the flowers, each ending in a pale green bud
// with a pink blush at the tip. Only from the upper half of the dome.
function buildBuds(points, rng, spacing, dirs) {
  for (const d of dirs) {
    if (d[1] < Math.cos(rad(58))) continue;
    const lean = unit([d[0], d[1] + 0.6, d[2]]), reach = rng.uniform(0.65, 1.05);
    const p0 = DOME.map((o, k) => o + d[k] * 1.55), p2 = p0.map((o, k) => o + lean[k] * reach);
    const p1 = p0.map((o, k) => o + (d[k] * 0.6 + lean[k] * 0.4) * reach * 0.5);
    const stem = tube(bezier([p0, p1, p1, p2], 12), 0.010, spacing);
    points.add(stem.pos, stem.nrm, [74, 128, 48], LEAF_M, spreadOrder(stem.R, stem.C));
    const tip = unit([p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]]);
    const side = unit(cross(tip, [0.3, 0.2, 0.9])), up = cross(side, tip);
    const len = rng.uniform(0.09, 0.13), r = len * 0.38, n = Math.max(30, trunc(4 * Math.PI * r * len / (spacing * spacing)));
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const h = 1 - 2 * (i + 0.5) / n, ring = Math.sqrt(1 - h * h), a = GOLDEN * i, t = (h + 1) / 2;
      const taper = r * ring * (1 - 0.35 * t);
      for (let k = 0; k < 3; k++) {
        pos[i * 3 + k] = p2[k] + tip[k] * len * (h + 1) + (side[k] * Math.cos(a) + up[k] * Math.sin(a)) * taper;
        nrm[i * 3 + k] = tip[k] * h + (side[k] * Math.cos(a) + up[k] * Math.sin(a)) * ring;
      }
      col.set(mix([196, 222, 164], [236, 196, 220], smoothstep(0.6, 1.0, t)), i * 3);
    }
    points.add(pos, nrm, col, BREATH_M, flatOrder(n));
    points.close(d, -0.45);
  }
}

// Baby's breath: clusters of tiny white florets in the gaps between the fillers.
function buildBreath(points, rng, spacing, dirs) {
  for (const d of dirs) {
    const side = unit(cross(d, [0.3, 0.9, 0.2])), up = cross(d, side);
    const pos = [], nrm = [], col = [];
    for (let f = 0; f < 11; f++) {   // airy: few small florets spread wide, with dark gaps between them
      const a = rng.uniform(0, TAU), rr = 0.22 * Math.sqrt(rng.random());
      const lift = 1.66 + rng.uniform(0, 0.18) - 0.6 * rr * rr;
      const r = 0.020 * rng.uniform(0.75, 1.2), n = Math.max(10, trunc(4 * Math.PI * r * r / (spacing * spacing)));
      const shade = rng.uniform(0.70, 1.0);
      const c = [DOME[0] + d[0] * lift + (side[0] * Math.cos(a) + up[0] * Math.sin(a)) * rr,
        DOME[1] + d[1] * lift + (side[1] * Math.cos(a) + up[1] * Math.sin(a)) * rr,
        DOME[2] + d[2] * lift + (side[2] * Math.cos(a) + up[2] * Math.sin(a)) * rr];
      for (let i = 0; i < n; i++) {
        const h = 1 - 2 * (i + 0.5) / n, ring = Math.sqrt(1 - h * h), t = GOLDEN * i;
        const v = [ring * Math.cos(t), h, ring * Math.sin(t)];
        pos.push(c[0] + v[0] * r, c[1] + v[1] * r, c[2] + v[2] * r);
        nrm.push(...v);
        col.push(250 * shade, 250 * shade, 242 * shade);
      }
    }
    points.add(Float32Array.from(pos), Float32Array.from(nrm), Float32Array.from(col), BREATH_M, flatOrder(pos.length / 3));
    points.close(d, -0.45);
  }
}

function buildPaper(points, spacing, light, dark, rim) {
  const stops = [0.0, 0.10, 0.16, 0.50, 0.78, 1.0, 1.2];
  const radii = [0.95, 0.42, 0.36, 1.34, 2.16, 2.76, 3.18];
  const heights = [-5.15, -4.42, -4.10, -2.10, -0.80, 0.02, 0.52];
  [[5, 0.2, 0.0], [6, 0.75, 0.09]].forEach(([corners, turn, gap], layer) => {
    const A = linspace(0, TAU, trunc(TAU * 2.5 / spacing), false), S = linspace(0, 1, trunc(6.4 / spacing));
    const R = S.length, C = A.length;
    const pos = new Float32Array(R * C * 3), col = new Float32Array(R * C * 3);
    const Q = new Float64Array(R * C), keep = new Uint8Array(R * C);
    const order = spreadOrder(R, C);
    for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) {
      const a = A[j], s = S[i], idx = i * C + j, o = idx * 3;
      const wedge = Math.abs(((a / TAU * corners + turn) % 1) * 2 - 1);
      const q = s * (0.84 + (0.25 - 0.05 * layer) * wedge ** 1.2);
      const fold = Math.sin(a * corners * 3 + 1.4 * layer) + 0.5 * Math.sin(a * corners * 5 + 2.0);
      let r = interp(q, stops, radii) + gap * smoothstep(0.2, 0.8, q);
      r *= 1 + 0.040 * fold * smoothstep(0.02, 0.35, q) * (1 - 0.45 * q) + 0.05 * fold * smoothstep(0.12, 0.0, q);
      const y = interp(q, stops, heights) - 0.10 * layer * smoothstep(0.3, 0.9, q);
      pos[o] = r * Math.sin(a); pos[o + 1] = y; pos[o + 2] = r * Math.cos(a);
      const tone = 0.62 + 0.10 * fold + 0.22 * smoothstep(0.35, 1.0, s) - 0.45 * Math.exp(-(((q - 0.14) / 0.06) ** 2));
      col.set(mix(mix(dark, light, clip01(tone)), rim, 0.75 * smoothstep(0.975, 0.99, s)), o);
      Q[idx] = q;
      keep[idx] = (order[idx] * 7.0) % 1.0 < 1.15 * r / 2.9 ? 1 : 0;
    }
    const nrm = sheetNormals(pos, R, C);
    for (const [r0, r1] of arraySplit(R, 14)) {
      for (const [c0, c1] of arraySplit(C, 24)) {
        const ids = [];
        let qSum = 0;
        for (let i = r0; i < r1; i++) for (let j = c0; j < c1; j++) {
          const idx = i * C + j;
          qSum += Q[idx];
          if (keep[idx]) ids.push(idx);
        }
        const n = ids.length;
        const p = new Float32Array(n * 3), nn = new Float32Array(n * 3), cc = new Float32Array(n * 3), oo = new Float64Array(n);
        ids.forEach((idx, k) => {
          p.set(pos.subarray(idx * 3, idx * 3 + 3), k * 3);
          nn.set(nrm.subarray(idx * 3, idx * 3 + 3), k * 3);
          cc.set(col.subarray(idx * 3, idx * 3 + 3), k * 3);
          oo[k] = order[idx];
        });
        let middle = 0;
        for (let j = c0; j < c1; j++) middle += A[j];
        middle /= c1 - c0;
        const inner = qSum / ((r1 - r0) * (c1 - c0)) < 0.70;
        points.add(p, nn, cc, PAPER_M, oo);
        points.close(inner ? [Math.sin(middle), 0, Math.cos(middle)] : [0, 0, 0], -0.15);
      }
    }
  });
}

function buildRibbon(points, spacing, light, dark) {
  const A = linspace(0, TAU, trunc(TAU * 0.5 / spacing), false);
  const H = linspace(-1, 1, Math.max(6, trunc(0.34 / spacing)));
  const band = new Float32Array(H.length * A.length * 3), bandCol = new Float32Array(H.length * A.length * 3);
  for (let i = 0; i < H.length; i++) for (let j = 0; j < A.length; j++) {
    const h = H[i], r = 0.44 + 0.03 * Math.cos(h * 2.5), o = (i * A.length + j) * 3;
    band[o] = r * Math.sin(A[j]); band[o + 1] = -4.22 + 0.17 * h; band[o + 2] = r * Math.cos(A[j]);
    bandCol.set(mix(dark, light, 0.80 + 0.2 * Math.sin(h * 9)), o);
  }
  points.add(band, sheetNormals(band, H.length, A.length), bandCol, RIBBON_M, spreadOrder(H.length, A.length));

  const front = [0, -4.20, 0.52];
  for (const sign of [-1, 1]) {
    const loop = bezier([[0, 0, 0], [sign * 0.85, 0.80, 0.16], [sign * 1.45, -0.25, 0.20], [0, 0, 0.10]], 60);
    const tail = bezier([[0, 0, 0.05], [sign * 0.20, -0.35, 0.22], [sign * 0.28, -0.75, 0.20], [sign * 0.62, -1.22, 0.30]], 40);
    for (const [path, width, isLoop] of [[loop, 0.17, true], [tail, 0.13, false]]) {
      const n = trunc(pathLength(path) / spacing);
      const T = linspace(0, 1, n), center = resample(path, n), tan = tangents(center);
      const V = linspace(-1, 1, Math.max(6, trunc(2 * width / spacing)));
      const grid = new Float32Array(n * V.length * 3), col = new Float32Array(n * V.length * 3);
      for (let i = 0; i < n; i++) {
        const t = T[i];
        const flat = unit(cross([tan[i * 3], tan[i * 3 + 1], tan[i * 3 + 2]], [0, 0, 1]));
        const across = unit([0.75 * flat[0], 0.75 * flat[1], 0.75 * flat[2] + 0.66]);
        const pinch = isLoop ? smoothstep(1.0, 0.7, t) : 1.0;
        const w = width * (0.35 + 0.65 * smoothstep(0, 0.3, t) * pinch);
        for (let j = 0; j < V.length; j++) {
          const o = (i * V.length + j) * 3;
          for (let a = 0; a < 3; a++) grid[o + a] = front[a] + center[i * 3 + a] + across[a] * w * V[j];
          col.set(mix(dark, light, clip01(0.55 + 0.45 * Math.abs(V[j]) + 0.2 * Math.sin(5 * t))), o);
        }
      }
      points.add(grid, sheetNormals(grid, n, V.length), col, RIBBON_M, spreadOrder(n, V.length));
    }
  }
  const ball = randomBall(1, 900), knot = new Float32Array(900 * 3);
  for (let i = 0; i < 900; i++) {
    knot[i * 3] = front[0] + ball[i * 3] * 0.13;
    knot[i * 3 + 1] = front[1] + ball[i * 3 + 1] * 0.15;
    knot[i * 3 + 2] = front[2] + 0.08 + ball[i * 3 + 2] * 0.11;
  }
  points.add(knot, ball, light, RIBBON_M, flatOrder(900));
  points.close();
}

/* ---------------- flowers that bloom (Python Lilies, generalized) ---------------- */
function surface(s, v, width, wavePhase, shapePow) {
  const shape = Math.max(Math.sin(Math.PI * (0.07 + 0.93 * s) ** shapePow), 0) ** 0.80;
  const sv = Math.sign(v), av = Math.abs(v);
  const wave = 17 * s + wavePhase + 1.2 * sv;
  const lift = (0.17 * v * v - 0.055 * Math.exp(-((v / 0.16) ** 2))) * shape * width / 0.29
    + 0.050 * Math.sin(wave) * av ** 2.5 * shape;
  const tiltV = -(0.80 * v + 0.55 * sv * Math.exp(-(((av - 0.12) / 0.14) ** 2)) + 0.10 * Math.sin(v * 30) * (1 - v * v));
  const tiltS = -0.48 * Math.cos(wave) * av ** 2.5;
  return [shape, lift, tiltV, tiltS];
}

function lilyColor(s, v) {
  const av = Math.abs(v);
  const edge = 0.80 + 0.06 * Math.sin(23 * s + 2.0 * Math.sign(v)) - 0.22 * smoothstep(0.55, 1.0, s);
  const blush = smoothstep(edge + 0.14, edge - 0.40, av) * (0.25 + 0.75 * smoothstep(1.04, 0.62, s));
  let c = mix(LILY_WHITE, LILY_PINK, blush);
  const heart = Math.exp(-((v / (0.46 - 0.22 * s)) ** 2)) * smoothstep(1.02, 0.50, s);
  c = mix(c, LILY_DEEP, 0.80 * heart);
  const vein = 0.5 + 0.5 * Math.cos(v * 30.0 * (1.0 - 0.15 * s));
  c = mix(c, LILY_DEEP, 0.20 * vein ** 3 * blush);
  const rib = Math.exp(-((v / 0.055) ** 2)) * smoothstep(0.95, 0.60, s);
  c = mix(c, LILY_WHITE, 0.28 * rib);
  const nectar = smoothstep(0.30, 0.12, s) * Math.exp(-((v / 0.30) ** 2));
  c = mix(c, LILY_WHITE, 0.55 * smoothstep(0.26, 0.10, s));
  c = mix(c, LILY_THROAT, nectar);
  const f = 0.60 + 0.40 * smoothstep(0.0, 0.20, s);
  return [c[0] * f, c[1] * f, c[2] * f];
}

// Plain petal: base -> body -> tip colour, faint veins, darker at the very base.
function petalPaint(base, body, tip, veins) {
  return (s, v) => {
    let c = mix(base, body, smoothstep(0.0, 0.35, s));
    c = mix(c, tip, smoothstep(0.55, 1.0, s));
    const f = (1 - 0.10 * (0.5 + 0.5 * Math.cos(v * veins)) ** 4) * (0.60 + 0.40 * smoothstep(0.0, 0.20, s));
    return [c[0] * f, c[1] * f, c[2] * f];
  };
}

const LILY = {
  material: LILY_M, petals: 6, length: 1.22, widths: [0.33, 0.22], freckles: [46, 30], dew: 4,
  shapePow: 0.95, base: 0.05, rise: 1.80, sizes: [0.95, 1.06], color: lilyColor, center: "stamens",
  closed: [24, 14, 4, -4, -10, -15], opened: [[22, 38, 56, 76, 108, 158], [26, 43, 64, 88, 124, 176]],
};
const BLOSSOM = {
  // sits above the rose tops (rise) so rose petals never poke through; soft white keeps its shading
  material: BLOSSOM_M, petals: 5, length: 0.62, widths: [0.30, 0.28], freckles: [0, 0], dew: 2,
  shapePow: 1.7, base: 0.05, rise: 1.98, sizes: [0.92, 1.08],
  color: petalPaint([176, 192, 120], [232, 230, 226], [224, 224, 236], 14), center: "disc",
  jitter: { tilt: 0.25, phi: 6, width: 0.12, droop: [0.0, 0.07], twist: 0.30, tone: [0.84, 1.02] },
  disc: { radius: 0.075, dome: 0.035, inner: [214, 170, 40], outer: [250, 214, 90] },
  closed: [8, 4, 0, -4, -8, -10], opened: [[35, 50, 64, 78, 92, 104], [38, 53, 67, 81, 95, 107]],
};
const SUNFLOWER = {
  // two rings of broad ray petals that droop a little at the tips, around a dark spiral seed disc
  // like the reference photos: ~20 broad, long, pointed petals in bright lemon-gold around a small
  // dark disc (about a third of the flower) with a golden-brown ring; petals flare out, tips curl a little
  material: SUN_M, petals: 20, length: 0.54, widths: [0.088, 0.080], freckles: [0, 0], dew: 0,
  shapePow: 1.0, base: 0.19, rise: 1.80, sizes: [0.84, 0.96],
  color: petalPaint([176, 104, 6], [230, 178, 18], [242, 198, 46], 26), center: "disc",
  jitter: { tilt: 0.22, phi: 5, width: 0.16, droop: [-0.02, 0.10], twist: 0.40, tone: [0.82, 1.04], grooves: 0.18,
    rise: [1.70, 2.00] },
  disc: { radius: 0.20, dome: 0.04, inner: [24, 14, 6], outer: [70, 40, 12], rim: [156, 104, 24], spiral: true,
    bracts: [[66, 112, 40], [30, 70, 24]] },
  closed: [10, 5, 0, -5, -10, -14], opened: [[72, 82, 90, 96, 100, 106], [66, 76, 86, 92, 96, 102]],
};
const DAISY = {
  material: DAISY_M, petals: 16, length: 0.30, widths: [0.050, 0.046], freckles: [0, 0], dew: 0,
  shapePow: 1.0, base: 0.11, rise: 1.60, sizes: [0.85, 1.10],
  color: petalPaint([226, 226, 196], [255, 255, 252], [255, 250, 248], 20), center: "disc",
  disc: { radius: 0.12, dome: 0.05, inner: [222, 150, 10], outer: [252, 204, 40] },
  closed: [10, 5, 0, -5, -10, -14], opened: [[60, 70, 80, 88, 94, 98], [64, 74, 84, 92, 98, 102]],
};

const TULIP = {
  // egg-shaped heads: petals flare from the base, then curve back in at the tip (like the reference photo)
  material: TULIP_M, petals: 6, length: 0.56, widths: [0.27, 0.25], freckles: [0, 0], dew: 1,
  shapePow: 1.5, base: 0.05, rise: 1.92, sizes: [0.98, 1.16], coarser: 1.6,
  jitter: { tilt: 0.22, phi: 5, width: 0.10, droop: [-0.03, 0.02], twist: 0.22, tone: [0.84, 1.04] },
  palette: [
    petalPaint([170, 188, 140], [232, 232, 226], [242, 242, 238], 10), // soft white (keeps its shading)
    petalPaint([70, 8, 40], [150, 18, 82], [196, 52, 124], 10),         // deep magenta-purple
  ],
  center: "disc", disc: { radius: 0.07, dome: 0.05, inner: [40, 30, 30], outer: [86, 64, 40], material: STAMEN_M },
  closed: [14, 8, 2, -4, -8, -12], opened: [[30, 26, 16, 6, -4, -14], [34, 30, 20, 10, 0, -10]],
};
const ORCHID = {
  // dendrobium orchid: kind 0 = three sepals (top + lower pair), kind 1 = two slightly broader petals
  // to the sides, all magenta-purple fading to white at the base; deep magenta lip with a pale throat
  material: ORCHID_M, length: 0.44, lengths: [0.44, 0.42], widths: [0.13, 0.19], shapePows: [1.3, 1.6],
  layout: [[90, 0], [218, 0], [322, 0], [18, 1], [162, 1]],
  freckles: [0, 0], dew: 0, base: 0.05, rise: 1.80, sizes: [0.88, 1.10], coarser: 1.25,
  jitter: { tilt: 0.35, phi: 6, width: 0.12, droop: [0.0, 0.06], twist: 0.35, tone: [0.84, 1.05] },
  palette: [
    orchidPaint([246, 228, 244], [196, 26, 132], [170, 14, 110], [130, 0, 80]),  // magenta
    orchidPaint([246, 232, 246], [176, 30, 150], [150, 18, 128], [110, 0, 90]),  // purple
    orchidPaint([250, 238, 248], [214, 60, 160], [196, 40, 140], [140, 10, 100]), // lighter pink
  ],
  center: "lip", lip: { color: [150, 8, 96], dark: [96, 0, 56], callus: [250, 236, 246], column: [252, 246, 240] },
  closed: [20, 10, 0, -8, -14, -18], opened: [[64, 78, 88, 94, 98, 102], [60, 74, 86, 92, 96, 100]],
};
const OPEN_ROSE = {
  material: ROSE_M, petals: 8, length: 0.40, widths: [0.22, 0.20], freckles: [0, 0], dew: 1,
  shapePow: 1.6, base: 0.06, rise: 1.68, sizes: [0.92, 1.08],
  color: petalPaint([90, 8, 20], [200, 26, 44], [232, 60, 70], 10),
  center: "disc", disc: { radius: 0.11, dome: 0.10, inner: [70, 4, 14], outer: [150, 16, 32], material: ROSE_M },
  closed: [4, 0, -4, -8, -12, -14], opened: [[18, 26, 36, 46, 56, 66], [34, 46, 60, 74, 88, 100]],
};

// Centre disc (sunflower seeds / daisy eye), local frame with the flower axis = +y.
// Seeds sit on the golden-angle spiral; with disc.spiral the 13/21 parastichy families are shaded so
// the spirals show, disc.rim is the golden ring of open florets, disc.bracts the green leaves behind.
function discGeometry(disc, spacing) {
  const R = disc.radius, n = Math.max(40, trunc(Math.PI * R * R / (spacing * spacing)));
  const pos = [], nrm = [], color = [], material = [];
  for (let i = 0; i < n; i++) {
    const q = Math.sqrt((i + 0.5) / n), r = R * q, a = GOLDEN * i;
    const slope = 2 * disc.dome * q / R;
    // disc.rim: the open florets at the edge stand up in a ring; each seed is a small bump (normal jitter)
    const ridge = disc.rim ? 0.03 * Math.exp(-(((q - 0.9) / 0.08) ** 2)) : 0;
    const bump = disc.spiral ? 0.45 : 0;
    pos.push(r * Math.cos(a), 0.02 + disc.dome * (1 - q * q) + ridge, r * Math.sin(a));
    nrm.push(...unit([slope * Math.cos(a) + bump * Math.cos(i * 2.4), 1, slope * Math.sin(a) + bump * Math.sin(i * 3.7)]));
    let c = mix(disc.inner, disc.outer, smoothstep(0.25, 1.0, q));
    if (disc.ring) c = mix(c, disc.ring, Math.exp(-(((q - 0.22) / 0.08) ** 2)));
    if (disc.rim) c = mix(c, disc.rim, smoothstep(0.74, 0.92, q));
    const grain = disc.spiral
      ? 0.70 + 0.15 * Math.cos(TAU * i / 13) + 0.15 * Math.cos(TAU * i / 21)
      : 0.80 + 0.20 * (0.5 + 0.5 * Math.sin(i * 2.399));
    color.push(c[0] * grain, c[1] * grain, c[2] * grain);
    material.push(disc.material ?? DISC_M);
  }
  if (disc.bracts) {
    const count = 22, len = 0.16, nt = Math.max(5, trunc(len / spacing)), nv = 5;
    for (let b = 0; b < count; b++) {
      const a = TAU * (b + 0.5) / count, out = [Math.cos(a), 0, Math.sin(a)], across = [-Math.sin(a), 0, Math.cos(a)];
      for (let i = 0; i < nt; i++) for (let j = 0; j < nv; j++) {
        const t = i / (nt - 1), v = (j / (nv - 1)) * 2 - 1, w = 0.045 * (1 - t) ** 0.8;
        const r = R * 0.9 + len * t, y = -0.015 - 0.05 * t - 0.05 * t * t;
        pos.push(out[0] * r + across[0] * v * w, y, out[2] * r + across[2] * v * w);
        nrm.push(...unit([0.35 * out[0], -1, 0.35 * out[2]]));
        color.push(...mix(disc.bracts[0], disc.bracts[1], t));
        material.push(LEAF_M);
      }
    }
  }
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), color: Float32Array.from(color),
    material: Int8Array.from(material) };
}

// Orchid lip (labellum) + column, local frame with the flower axis = +y; the lip hangs towards -z,
// between the two lower sepals.
function lipGeometry(lip, spacing) {
  const nt = Math.max(8, trunc(0.30 / spacing)), nv = Math.max(7, trunc(0.30 / spacing));
  const T = linspace(0, 1, nt), V = linspace(-1, 1, nv);
  const grid = new Float32Array(nt * nv * 3), col = new Float32Array(nt * nv * 3);
  for (let i = 0; i < nt; i++) for (let j = 0; j < nv; j++) {
    const t = T[i], v = V[j], o = (i * nv + j) * 3;
    // three lobes: two side lobes curl up near the base, the middle lobe reaches out
    const w = 0.05 + 0.10 * Math.sin(Math.PI * Math.min(1, t * 1.3)) + 0.03 * smoothstep(0.7, 1, t);
    grid[o] = v * w;
    grid[o + 1] = 0.05 + 0.11 * v * v * (1 - t) - 0.05 * t * t;
    grid[o + 2] = -(0.03 + 0.25 * t);
    const callus = Math.exp(-((v / 0.35) ** 2)) * smoothstep(0.60, 0.15, t);
    const vein = (0.5 + 0.5 * Math.cos(v * 22)) ** 4;
    let c = mix(lip.color, lip.dark, 0.35 * vein);
    c = mix(c, lip.callus, callus);
    col.set(c, o);
  }
  const lipN = sheetNormals(grid, nt, nv);
  const m = 160, pos = [...grid], nrm = [...lipN], color = [...col];
  for (let i = 0; i < m; i++) {   // column: small white nub in the middle, leaning up
    const h = 1 - 2 * (i + 0.5) / m, ring = Math.sqrt(1 - h * h), a = GOLDEN * i;
    const v = [ring * Math.cos(a), h, ring * Math.sin(a)];
    pos.push(v[0] * 0.035, 0.08 + v[1] * 0.03, 0.03 + v[2] * 0.06);
    nrm.push(...v);
    color.push(...lip.column);
  }
  const n = pos.length / 3;
  return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), color: Float32Array.from(color),
    material: new Int8Array(n).fill(ORCHID_M) };
}

// Orchid petal: blushed base, fine veins radiating out, paler edge.
function orchidPaint(base, body, edge, vein) {
  return (s, v) => {
    let c = mix(base, body, smoothstep(0.0, 0.45, s));
    c = mix(c, edge, 0.6 * smoothstep(0.78, 1.0, Math.max(s, Math.abs(v))));
    c = mix(c, vein, 0.35 * (0.5 + 0.5 * Math.cos(v * 26)) ** 6 * (1 - smoothstep(0.45, 1.0, s)));
    const f = 0.75 + 0.25 * smoothstep(0.0, 0.15, s);
    return [c[0] * f, c[1] * f, c[2] * f];
  };
}

class Hero {
  constructor(spec, axes, spacing, rng) {
    this.spec = spec;
    spacing *= spec.coarser ?? 1;   // bouquets with many heads use fewer points per head
    this.count = axes.length;
    // spec.jitter: per-head tilt and per-petal droop/twist/size/shade from their own generator,
    // so flowers without it (the Python lilies) still replay exactly
    this.jitter = spec.jitter ? new Rng(97 + axes.length) : null;
    if (this.jitter) {
      axes = axes.map((a) => {
        const side = unit(cross(a, [0.3, 0.9, 0.1])), up = cross(a, side), t = spec.jitter.tilt;
        const u = this.jitter.uniform(-t, t), w = this.jitter.uniform(-t, t);
        return unit([a[0] + side[0] * u + up[0] * w, a[1] + side[1] * u + up[1] * w, a[2] + side[2] * u + up[2] * w]);
      });
    }
    this.frames = axes.map((a) => flowerFrame(a, rng.uniform(0, TAU)));
    // jitter.rise: heads stand at different heights, so neighbours read as separate flowers
    const rises = axes.map(() => (this.jitter && spec.jitter.rise ? this.jitter.uniform(...spec.jitter.rise) : spec.rise));
    this.origins = axes.map((a, i) => [DOME[0] + a[0] * rises[i], DOME[1] + a[1] * rises[i], DOME[2] + a[2] * rises[i]]);
    this.size = rng.uniforms(spec.sizes[0], spec.sizes[1], this.count);
    this.offset = rng.uniforms(0, TAU, this.count);

    const f = { flower: [], key: [], cos: [], sin: [], across: [], lift: [], tv: [], ts: [], color: [], material: [] };
    this.chunks = [];
    const centerOf = (i, along) => this.origins[i].map((o, k) => o + axes[i][k] * along);
    let start = 0;
    axes.forEach((axis, flower) => {
      const parts = [];
      for (let k = 0; k < this.petalCount(); k++) {
        parts.push(this.petal(flower, k, rng, spacing));
        if (spec.dew) parts.push(this.dew(flower, k, rng, spacing));
      }
      const refs = [];
      parts.forEach((p, pi) => { for (let i = 0; i < p.n; i++) refs.push([p.order[i], pi, i, refs.length]); });
      refs.sort((a, b) => a[0] - b[0] || a[3] - b[3]);
      for (const [, pi, i] of refs) {
        const p = parts[pi];
        f.flower.push(flower); f.key.push(p.key[i]); f.cos.push(p.cos); f.sin.push(p.sin);
        f.across.push(p.across[i]); f.lift.push(p.lift[i]); f.tv.push(p.tv[i]); f.ts.push(p.ts[i]);
        f.color.push(p.color[i * 3], p.color[i * 3 + 1], p.color[i * 3 + 2]); f.material.push(p.material);
      }
      this.chunks.push({ start, count: refs.length, center: centerOf(flower, 0.37 * spec.length),
        radius: spec.base + spec.length + 0.08, axis, hidden: -0.75 });
      start += refs.length;
    });
    this.petals = start;
    this.flower = Uint8Array.from(f.flower);
    this.key = Int32Array.from(f.key);
    this.cosPhi = Float32Array.from(f.cos);
    this.sinPhi = Float32Array.from(f.sin);
    this.across = Float32Array.from(f.across);
    this.lift = Float32Array.from(f.lift);
    this.tiltV = Float32Array.from(f.tv);
    this.tiltS = Float32Array.from(f.ts);

    const center = spec.center === "stamens" ? this.stamens(spacing * 1.35)
      : spec.center === "lip" ? lipGeometry(spec.lip, spacing) : discGeometry(spec.disc, spacing);
    this.centerPos = center.pos;
    this.centerNrm = center.nrm;
    this.nCenter = center.pos.length / 3;
    const centerRadius = spec.center === "stamens" ? 0.70 : spec.center === "lip" ? 0.40 : spec.disc.radius + 0.30;
    axes.forEach((axis, flower) => {
      this.chunks.push({ start, count: this.nCenter, center: centerOf(flower, spec.center === "stamens" ? 0.45 : 0.05),
        radius: centerRadius, axis, hidden: -0.75 });
      start += this.nCenter;
    });
    const total = start;
    this.color = new Float32Array(total * 3);
    this.color.set(f.color);
    this.material = new Int8Array(total);
    this.material.set(f.material);
    this.owner = new Uint8Array(total);
    this.owner.set(this.flower);
    for (let l = 0; l < this.count; l++) {
      const o = this.petals + l * this.nCenter;
      this.color.set(center.color, o * 3);
      this.material.set(center.material, o);
      this.owner.fill(l, o, o + this.nCenter);
    }

    const s = linspace(0, 1, STEPS + 1), knots = [0, 0.2, 0.4, 0.6, 0.8, 1.0];
    this.closed = Float64Array.from(s, (x) => interp(x, knots, spec.closed));
    this.opened = spec.opened.map((v) => Float64Array.from(s, (x) => interp(x, knots, v)));
    const n = this.count * 2 * (STEPS + 1);
    this.curve = { sin: new Float32Array(n), cos: new Float32Array(n), r: new Float32Array(n), h: new Float32Array(n) };
    this.bloom = new Float64Array(this.count);
  }

  // Petal arrangement: evenly spaced and alternating two kinds (lily: petal/sepal), or an explicit
  // layout of [angle in degrees, kind] for flowers that are not radial (orchids).
  petalCount() { return this.spec.layout ? this.spec.layout.length : this.spec.petals; }
  kindOf(k) { return this.spec.layout ? this.spec.layout[k][1] : k % 2; }
  phiOf(k) { return this.spec.layout ? rad(this.spec.layout[k][0]) : TAU * k / this.spec.petals; }
  lengthOf(kind) { return this.spec.lengths ? this.spec.lengths[kind] : this.spec.length; }

  petal(flower, k, rng, spacing) {
    const spec = this.spec, kind = this.kindOf(k), length = this.lengthOf(kind);
    this.wavePhase = rng.uniform(0, TAU);
    const J = spec.jitter, jr = this.jitter;
    const scale = J ? jr.uniform(1 - J.width, 1 + J.width) : 1, droop = J ? jr.uniform(...J.droop) : 0;
    const twist = J ? jr.uniform(-J.twist, J.twist) : 0, tone = J ? jr.uniform(...J.tone) : 1;
    this.phiShift = J ? rad(jr.uniform(-J.phi, J.phi)) : 0;
    const width = spec.widths[kind] * scale;
    const ns = trunc(length / spacing), nv = Math.max(7, trunc(2 * width / spacing));
    const S = linspace(0, 1, ns), V = linspace(-1, 1, nv), n = ns * nv;
    const freckles = spec.freckles[kind];
    const fs = Float64Array.from(rng.randoms(freckles), (x) => 0.16 + 0.48 * x ** 0.9);
    const fv = rng.uniforms(-0.70, 0.70, freckles), fsize = rng.uniforms(0.010, 0.018, freckles);
    const p = this.part(flower, k, n, spec.material, spreadOrder(ns, nv));
    for (let i = 0; i < ns; i++) for (let j = 0; j < nv; j++) {
      const s = S[i], v = V[j];
      let [shape, lift, tiltV, tiltS] = surface(s, v, width, this.wavePhase, spec.shapePows ? spec.shapePows[kind] : spec.shapePow);
      let color = this.paint(flower)(s, v, kind);
      if (freckles) {
        let best = 0, peak = 0;
        for (let q = 0; q < freckles; q++) {
          const ds = (s - fs[q]) * length / 1.5, dv = (v - fv[q]) * width;
          const b = Math.exp(-(ds * ds + dv * dv) / (fsize[q] * fsize[q]));
          if (b > peak) { peak = b; best = q; }
        }
        const ds = (s - fs[best]) * length / 1.5, dv = (v - fv[best]) * width;
        lift += 0.014 * peak;
        tiltV += 0.9 * peak * dv / fsize[best];
        tiltS += 0.9 * peak * ds / fsize[best];
        color = mix(color, LILY_SPOT, 0.92 * Math.min(1.25 * peak, 1));
      }
      const across = v * shape * width;
      if (J) {
        // droop bends the petal back towards its tip, twist rolls it; normals follow (tilt = -slope)
        lift += droop * s * s + twist * across * s;
        tiltS -= 2 * droop * s / length;
        tiltV -= twist * s;
        if (J.grooves) tiltV += J.grooves * Math.sin(v * Math.PI * 4);   // fine lengthwise grooves
        color = [color[0] * tone, color[1] * tone, color[2] * tone];
      }
      this.store(p, i * nv + j, s, across, lift, tiltV, tiltS, color);
    }
    return p;
  }

  dew(flower, k, rng, spacing) {
    const spec = this.spec, kind = this.kindOf(k), width = spec.widths[kind], drops = spec.dew, length = this.lengthOf(kind);
    const shapePow = spec.shapePows ? spec.shapePows[kind] : spec.shapePow;
    const atS = rng.uniforms(0.34, 0.90, drops), atV = rng.uniforms(-0.75, 0.75, drops), radius = rng.uniforms(0.016, 0.034, drops);
    const m = Math.max(5, trunc(2 * 0.034 / (spacing * 0.8)));
    const G = linspace(-1, 1, m), disc = [];
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) if (Math.hypot(G[i], G[j]) <= 1) disc.push([G[i], G[j]]);
    const n = drops * disc.length;
    const p = this.part(flower, k, n, DEW_M, Float64Array.from({ length: n }, (_, i) => i / n));
    let idx = 0;
    for (let d = 0; d < drops; d++) {
      const [shape, lift] = surface(atS[d], atV[d], width, this.wavePhase, shapePow);
      const base = this.paint(flower)(atS[d], atV[d], kind);
      for (const [a, b] of disc) {
        const s = clip01(atS[d] + a * radius[d] / length);
        const dome = Math.sqrt(Math.max(1 - a * a - b * b, 0));
        const c = mix(base, [255, 250, 255], 0.12 + 0.50 * smoothstep(0.2, 1.0, -a)), shade = 0.74 + 0.26 * dome;
        this.store(p, idx++, s, atV[d] * shape * width + b * radius[d], lift + 0.008 + 0.75 * radius[d] * dome,
          1.1 * b, 1.1 * a, [c[0] * shade, c[1] * shade, c[2] * shade]);
      }
    }
    return p;
  }

  // Petal colouring: one function, or a palette cycled per flower (mixed tulips, orchids).
  paint(flower) {
    const p = this.spec.palette;
    if (!p) return this.spec.color;
    const hash = Math.abs(Math.sin(flower * 12.9898 + 4.1) * 43758.5453) % 1;   // scattered, not striped by ring
    return p[Math.floor(hash * p.length)];
  }

  part(flower, k, n, material, order) {
    const phi = this.phiOf(k) + (this.phiShift || 0);
    return { n, material, order, row: flower * 2 + this.kindOf(k), cos: Math.cos(phi), sin: Math.sin(phi),
      key: new Int32Array(n), across: new Float32Array(n), lift: new Float32Array(n),
      tv: new Float32Array(n), ts: new Float32Array(n), color: new Float32Array(n * 3) };
  }

  store(p, i, s, across, lift, tiltV, tiltS, color) {
    p.key[i] = p.row * (STEPS + 1) + Math.round(s * STEPS);
    p.across[i] = across; p.lift[i] = lift; p.tv[i] = tiltV; p.ts[i] = tiltS;
    p.color.set(color, i * 3);
  }

  stamens(spacing) {
    const points = new Points(), up = [0, 1, 0];
    for (let k = 0; k < 7; k++) {
      const angle = TAU * (k + 0.5) / 6, isPistil = k === 6;
      const out = [Math.cos(angle), 0, Math.sin(angle)];
      const reach = isPistil ? 0.90 : 0.72, spread = isPistil ? 0.14 : 0.46;
      const at = (u, o) => [up[0] * u + out[0] * o, up[1] * u + out[1] * o, up[2] * u + out[2] * o];
      const path = bezier([at(0.05, 0), at(reach * 0.4, 0.17 * spread), at(reach * 0.8, 0.38 * spread), at(reach, spread)], 24);
      const end = [path[69], path[70], path[71]];
      const t = tube(path, isPistil ? [0.022, 0.018, 0.020] : [0.018, 0.013, 0.009], spacing * 0.8);
      points.add(t.pos, t.nrm, FILAMENT_COLOR, STAMEN_M, spreadOrder(t.R, t.C));
      if (isPistil) {
        const ball = randomBall(2, 900), pos = new Float32Array(900 * 3);
        for (let i = 0; i < 900; i++) {
          const bx = ball[i * 3], by = ball[i * 3 + 1], bz = ball[i * 3 + 2];
          const lobes = 1 + 0.22 * Math.cos(3 * Math.atan2(bz, bx));
          pos[i * 3] = end[0] + bx * 0.058 * lobes;
          pos[i * 3 + 1] = end[1] + by * 0.035 * lobes;
          pos[i * 3 + 2] = end[2] + bz * 0.058 * lobes;
        }
        points.add(pos, ball, STIGMA_COLOR, STAMEN_M, flatOrder(900));
      } else {
        const along = linspace(-1, 1, 14), tangent = cross(up, out), bar = new Float64Array(14 * 3);
        for (let i = 0; i < 14; i++) {
          for (let a = 0; a < 3; a++) bar[i * 3 + a] = end[a] + 0.100 * along[i] * tangent[a] - 0.030 * along[i] ** 2 * up[a];
        }
        const b = tube(bar, [0.016, 0.036, 0.040, 0.036, 0.016], spacing * 0.7);
        points.add(b.pos, b.nrm, ANTHER_COLOR, STAMEN_M, spreadOrder(b.R, b.C));
      }
    }
    points.close();
    return points.build();
  }

  curves(bloom) {
    const N = STEPS + 1, c = this.curve, base = this.spec.base;
    this.bloom.set(bloom);
    for (let flower = 0; flower < this.count; flower++) {
      for (let kind = 0; kind < 2; kind++) {
        const row = (flower * 2 + kind) * N, open = this.opened[kind], step = this.lengthOf(kind) / STEPS;
        let sumS = 0, sumC = 0;
        for (let i = 0; i < N; i++) {
          const th = rad(this.closed[i] + (open[i] - this.closed[i]) * bloom[flower]);
          const sn = Math.sin(th), cs = Math.cos(th);
          sumS += sn; sumC += cs;
          c.sin[row + i] = sn; c.cos[row + i] = cs;
          c.r[row + i] = Math.max(base + sumS * step, 0.01);
          c.h[row + i] = sumC * step;
        }
      }
    }
  }

  // Position of hero point j: local @ M[flower] + O[flower]  (M = frame @ turn, O = origin @ turn).
  pos(j, M, O, out) {
    let flower, lx, ly, lz;
    if (j < this.petals) {
      const c = this.curve, key = this.key[j], lift = this.lift[j];
      flower = this.flower[j];
      const radial = c.r[key] - lift * c.cos[key], height = c.h[key] + lift * c.sin[key];
      const across = this.across[j] * (0.55 + 0.45 * this.bloom[flower]), cp = this.cosPhi[j], sp = this.sinPhi[j];
      lx = radial * cp - across * sp; ly = height; lz = radial * sp + across * cp;
    } else {
      const i = j - this.petals;
      flower = (i / this.nCenter) | 0;
      const pt = (i - flower * this.nCenter) * 3, g = 0.35 + 0.65 * this.bloom[flower];
      lx = this.centerPos[pt] * g * g; ly = this.centerPos[pt + 1] * g; lz = this.centerPos[pt + 2] * g * g;
    }
    const s = this.size[flower], m = flower * 9, b = flower * 3;
    lx *= s; ly *= s; lz *= s;
    out[0] = lx * M[m] + ly * M[m + 3] + lz * M[m + 6] + O[b];
    out[1] = lx * M[m + 1] + ly * M[m + 4] + lz * M[m + 7] + O[b + 1];
    out[2] = lx * M[m + 2] + ly * M[m + 5] + lz * M[m + 8] + O[b + 2];
  }

  normal(j, M, out) {
    let flower, lx, ly, lz, norm = false;
    if (j < this.petals) {
      const c = this.curve, key = this.key[j];
      flower = this.flower[j];
      const sn = c.sin[key], cs = c.cos[key], along = this.tiltS[j], side = this.tiltV[j];
      const radial = along * sn - cs, height = sn + along * cs, cp = this.cosPhi[j], sp = this.sinPhi[j];
      lx = radial * cp - side * sp; ly = height; lz = radial * sp + side * cp;
      norm = true;
    } else {
      const i = j - this.petals;
      flower = (i / this.nCenter) | 0;
      const pt = (i - flower * this.nCenter) * 3;
      lx = this.centerNrm[pt]; ly = this.centerNrm[pt + 1]; lz = this.centerNrm[pt + 2];
    }
    const m = flower * 9;
    let x = lx * M[m] + ly * M[m + 3] + lz * M[m + 6];
    let y = lx * M[m + 1] + ly * M[m + 4] + lz * M[m + 7];
    let z = lx * M[m + 2] + ly * M[m + 5] + lz * M[m + 8];
    if (norm) {
      const l = Math.max(Math.hypot(x, y, z), 1e-9);
      x /= l; y /= l; z /= l;
    }
    out[0] = x; out[1] = y; out[2] = z;
  }

  // Freeze fully open flowers into static points (used for filler daisies).
  bake(points) {
    this.curves(new Float64Array(this.count).fill(1));
    const M = Float64Array.from(this.frames.flat()), O = Float64Array.from(this.origins.flat());
    const p = [0, 0, 0];
    for (let flower = 0; flower < this.count; flower++) {
      const ids = [];
      for (let j = 0; j < this.petals; j++) if (this.flower[j] === flower) ids.push(j);
      for (let i = 0; i < this.nCenter; i++) ids.push(this.petals + flower * this.nCenter + i);
      const n = ids.length, pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3);
      const col = new Float32Array(n * 3), mat = new Int8Array(n);
      ids.forEach((j, k) => {
        this.pos(j, M, O, p); pos.set(p, k * 3);
        this.normal(j, M, p); nrm.set(p, k * 3);
        col.set(this.color.subarray(j * 3, j * 3 + 3), k * 3);
        mat[k] = this.material[j];
      });
      points.add(pos, nrm, col, mat, flatOrder(n));
      points.close(this.frames[flower].slice(3, 6), -0.45);
    }
  }
}

/* ---------------- bouquets ---------------- */
const BOUQUETS = {
  lilies: {
    label: "Pink lilies", title: "Pink lilies & roses", hero: LILY, python: true,
    fill: { kind: "roses", palettes: [[ROSE_PINK, ROSE_PINK_DARK], [ROSE_CREAM, ROSE_CREAM_DARK]], ratio: 0.40 },
    paper: [PAPER_LIGHT, PAPER_DARK, [255, 226, 232]], ribbon: [RIBBON_LIGHT, RIBBON_DARK],
    // F major: Fmaj7 - Dm7 - Bbmaj7 - C (MIDI notes); chimes from the F major pentatonic
    music: { chords: [[53, 57, 60, 64], [50, 53, 57, 60], [46, 50, 53, 57], [48, 52, 55, 60]],
      scale: [65, 67, 69, 72, 74, 77, 79, 81, 84],
      // elegant: soft strings + slow harp arpeggios
      pad: { wave: "sawtooth", cutoff: 650, level: 0.010, attack: 2.4 },
      lead: { play: "arp", inst: "harp", step: 0.42, level: 0.030, octave: 12 } },
  },
  blue: {
    label: "Blue roses", title: "Blue roses & white blossoms", hero: BLOSSOM, seed: 11,
    rings: [[3, 24, 30], [6, 64, 0]], heroClear: 0.36, fillGap: 0.40, breath: true,
    fill: { kind: "roses", palettes: [[ROSE_BLUE, ROSE_BLUE_DARK], [ROSE_SKY, ROSE_SKY_DARK]], ratio: 0.30 },
    paper: [[236, 240, 250], [70, 86, 136], [255, 255, 255]], ribbon: [[250, 250, 255], [118, 132, 180]],
    butterfly: [[240, 246, 255], [150, 186, 240], [40, 60, 120]],   // pale blue-white
    music: { chords: [[50, 54, 57, 61], [47, 50, 54, 57], [43, 47, 50, 54], [45, 49, 52, 57]],   // D: Dmaj7 Bm7 Gmaj7 A
      scale: [74, 76, 78, 81, 83, 86, 88, 90, 93],
      // dreamy: glassy pad with a high shimmer + sparse celesta, lots of reverb
      pad: { wave: "sine", cutoff: 2200, level: 0.016, attack: 3.0, shimmer: true }, wet: 0.8,
      lead: { play: "sparse", inst: "bell", step: 2.2, level: 0.020 } },
  },
  sunflowers: {
    label: "Sunflowers", title: "Sunflowers & baby's breath", hero: SUNFLOWER, seed: 23,
    // heads close together, baby's breath tucked into the gaps between them
    rings: [[1, 0, 0], [5, 44, 30], [7, 80, 0]], heroClear: 0.36, fillGap: 0.30, breath: true, breathGap: 0.11,
    fill: { kind: "none" },
    paper: [[228, 198, 152], [112, 82, 48], [246, 230, 200]], ribbon: [[250, 244, 232], [150, 118, 86]],
    butterfly: [[255, 196, 80], [232, 112, 12], [26, 16, 10]],      // monarch
    music: { chords: [[43, 47, 50, 57], [40, 43, 47, 50], [48, 52, 55, 59], [50, 54, 57, 62]],   // G: Gadd9 Em7 Cmaj7 D
      scale: [67, 69, 71, 74, 76, 79, 81, 83, 86],
      // warm and sunny: warm pad + gently plucked guitar rolling up and down
      pad: { wave: "triangle", cutoff: 1000, level: 0.014, attack: 1.4 },
      lead: { play: "arp", inst: "guitar", step: 0.30, level: 0.028, octave: 12, updown: true } },
  },
  tulips: {
    label: "Tulips", title: "White & purple tulips", hero: TULIP, seed: 31,
    rings: [[1, 0, 0], [6, 17, 0], [11, 34, 12], [15, 51, 0], [18, 68, 9], [19, 85, 0]],
    heroClear: 0.11, fillGap: 0.16, breath: false,
    fill: { kind: "blades" },
    paper: [[214, 178, 128], [110, 78, 44], [236, 214, 176]], ribbon: [[255, 255, 255], [170, 170, 182]],
    butterfly: [[255, 186, 226], [210, 40, 140], [60, 10, 50]],     // pink
    music: { chords: [[48, 52, 55, 59], [45, 48, 52, 55], [41, 45, 48, 52], [43, 47, 50, 52]],   // C: Cmaj7 Am7 Fmaj7 G6
      scale: [72, 74, 76, 79, 81, 84, 86, 88, 91],
      // fresh spring: light pad + a tinkling music box
      pad: { wave: "sine", cutoff: 1500, level: 0.014, attack: 1.8 },
      lead: { play: "arp", inst: "musicbox", step: 0.24, level: 0.016, octave: 24, rests: 0.3 } },
  },
  orchids: {
    label: "Orchids", title: "Purple dendrobium orchids", hero: ORCHID, seed: 41,
    // densely packed like a florist's orchid bouquet: flowers cover the dome, a few leaves and buds between
    rings: [[4, 13, 30], [9, 30, 0], [13, 47, 14], [16, 64, 0], [17, 81, 10]], heroClear: 0.11, fillGap: 0.30,
    breath: true, breathGap: 0.45, buds: true,
    fill: { kind: "blades", length: [0.55, 0.85], width: [0.11, 0.16] },
    paper: [[186, 234, 238], [62, 142, 152], [228, 250, 252]], ribbon: [[250, 255, 255], [150, 192, 198]],
    butterfly: [[232, 196, 255], [150, 60, 210], [40, 14, 70]],     // purple
    music: { chords: [[51, 55, 58, 62], [48, 51, 55, 58], [44, 48, 51, 55], [46, 50, 53, 58]],   // Eb: Ebmaj7 Cm7 Abmaj7 Bb
      scale: [63, 65, 67, 70, 72, 75, 77, 79, 82],
      // exotic and mysterious: deep drone + koto-like plucks bending into pitch, wandering melody
      pad: { wave: "sine", cutoff: 800, level: 0.016, attack: 3.2, drone: true },
      lead: { play: "melody", inst: "koto", step: 0.55, level: 0.024, rests: 0.35 } },
  },
  red: {
    // a full dome of spiral roses (the same rose as between the lilies), deep red and crimson
    label: "Red roses", title: "All red roses", hero: OPEN_ROSE, seed: 53,
    rings: [], heroClear: 0.30, fillGap: 0.38, breath: false,
    fill: { kind: "roses", palettes: [[[214, 30, 44], [72, 4, 14]], [[184, 18, 40], [56, 2, 12]]], ratio: 0.45 },
    paper: [[150, 150, 158], [38, 38, 46], [214, 186, 126]], ribbon: [[236, 64, 74], [112, 16, 28]],
    butterfly: [[255, 130, 120], [196, 20, 30], [20, 8, 8]],        // red & black
    music: { chords: [[45, 48, 52, 59], [41, 45, 48, 52], [48, 52, 55, 60], [43, 47, 50, 55]],   // A minor: Am9 Fmaj7 C G
      scale: [57, 60, 62, 64, 67, 69, 72, 74, 76],
      // romantic and passionate: low cello pad + slow soft piano melody
      pad: { wave: "sawtooth", cutoff: 480, level: 0.012, attack: 2.6, low: true },
      lead: { play: "melody", inst: "piano", step: 0.68, level: 0.034, rests: 0.25 } },
  },
};

/* ---------------- scene + renderer ---------------- */
class Scene {
  constructor(bouquet) {
    const coarse = 0.8 * CELL_REF * VIEW_WIDTH / WIDTH;   // Python: 0.80 * cell_w / focal * CAMERA_DISTANCE
    const spacing = coarse / CLOSEUP_ZOOM;
    let place, rng, heroRng;
    if (bouquet.python) {
      place = { heroes: LAYOUT.lilies, fill: LAYOUT.roses, breath: [] };
      rng = new Replay(LAYOUT.rng1);
      heroRng = new Replay(LAYOUT.rng2);
    } else {
      place = arrange(bouquet, new Rng(bouquet.seed));
      rng = new Rng(bouquet.seed + 1);
      heroRng = new Rng(bouquet.seed + 2);
    }
    const points = new Points();
    buildPaper(points, spacing * PAPER_GRAIN, ...bouquet.paper);
    buildRibbon(points, coarse / 1.5, ...bouquet.ribbon);
    const solidDome = bouquet.fill.kind === "none" || bouquet.fill.kind === "blades";
    buildLeaves(points, rng, spacing, place.fill, place.heroes, solidDome ? 0 : 0.20);
    if (bouquet.fill.kind === "roses") {
      const kept = roseVisibility(spacing * 1.1), [first, second] = bouquet.fill.palettes;
      for (const axis of place.fill) {
        const [light, dark] = rng.random() < bouquet.fill.ratio ? second : first;
        buildRose(points, axis, light, dark, rng.uniform(0, TAU), spacing * 1.1, place.heroes, kept);
      }
    } else if (bouquet.fill.kind === "blades") {
      buildBlades(points, new Rng(bouquet.seed + 3), spacing * 1.3, place.fill, bouquet.fill.length, bouquet.fill.width);
    } else if (bouquet.fill.kind === "daisies") {
      new Hero(bouquet.fill.flower, place.fill, spacing * 1.1, new Rng(bouquet.seed + 3)).bake(points);
    }
    if (place.breath.length) {
      (bouquet.buds ? buildBuds : buildBreath)(points, new Rng(bouquet.seed + 4), spacing, place.breath);
    }

    const fixed = points.build();
    this.pos = fixed.pos;
    this.nrm = fixed.nrm;
    this.hero = new Hero(bouquet.hero, place.heroes, spacing, heroRng);
    this.fly = new Butterfly(coarse / 2.0, bouquet.butterfly);
    this.dust = bouquet.butterfly ? bouquet.butterfly[0] : DUST_COLOR;   // intro dust matches the butterfly
    const H = this.hero;
    this.fixed = this.pos.length / 3;
    this.bouquet = this.fixed + H.material.length;
    this.total = this.bouquet + this.fly.material.length;
    this.color = new Float32Array(this.total * 3);
    this.color.set(fixed.color);
    this.color.set(H.color, this.fixed * 3);
    this.color.set(this.fly.color, this.bouquet * 3);
    this.material = new Int8Array(this.total);
    this.material.set(fixed.material);
    this.material.set(H.material, this.fixed);
    this.material.set(this.fly.material, this.bouquet);

    const chunks = fixed.chunks.concat(H.chunks.map((c) => ({ ...c, start: c.start + this.fixed })));
    this.nChunks = chunks.length;
    this.chunkStart = Int32Array.from(chunks, (c) => c.start);
    this.chunkCount = Int32Array.from(chunks, (c) => c.count);
    this.chunkCenter = Float64Array.from(chunks.flatMap((c) => c.center));
    this.chunkAxis = Float64Array.from(chunks.flatMap((c) => c.axis));
    this.chunkRadius = Float64Array.from(chunks, (c) => c.radius);
    this.chunkHidden = Float64Array.from(chunks, (c) => c.hidden);
    this.chunkPaper = Uint8Array.from(chunks, (c) => (c.count && this.material[c.start] === PAPER_M ? 1 : 0));
    this.ranges = new Int32Array(this.nChunks * 2);
    this.detail = 1.0;

    // Python _intro_plan: the wrap climbs in first, hero flowers last and twice as dense in dust
    const plan = new Float32Array(this.bouquet), weight = new Float32Array(this.bouquet);
    for (let i = 0; i < this.bouquet; i++) {
      const isHero = i >= this.fixed;
      const height = isHero ? H.origins[H.owner[i - this.fixed]][1] : this.pos[i * 3 + 1];
      const climb = clip01((height + 5.2) / 7.0), m = this.material[i];
      const isWrap = m === PAPER_M || m === RIBBON_M;
      plan[i] = isWrap ? 0.70 * climb : isHero ? 0.02 + 0.80 * climb : 0.05 + 0.80 * climb;
      weight[i] = isHero ? 2.0 : 1.0;
    }
    this.intro = new Intro(plan, weight);

    this.T = null;
    this.M = new Float64Array(H.count * 9);
    this.O = new Float64Array(H.count * 3);
    this.p = new Float64Array(3);
    this.hudInset = 0;
    this.grow(400000);
  }

  grow(cap) {
    this.cap = cap;
    this.bId = new Int32Array(cap);
    this.bX = new Float32Array(cap); this.bY = new Float32Array(cap); this.bZ = new Float32Array(cap);
    this.bCell = new Int32Array(cap);
    this.bD = new Float32Array(cap);
  }

  // Screen-dependent setup. The bouquet is fitted to both width and height, so nothing is cropped.
  // inset: canvas pixels at the bottom covered by the bouquet picker; the bouquet is fitted above it.
  layout(width, height, ctx, inset = 0) {
    this.W = width; this.H = height; this.hudInset = inset;
    const usable = Math.max(height - inset, height * 0.6);
    const unitPx = Math.min(width / FIT_WIDTH, usable / VIEW_HEIGHT);
    this.k = unitPx * VIEW_WIDTH / WIDTH;
    this.cx = width / 2; this.cy = usable / 2;
    this.focal = unitPx * CAMERA_DISTANCE;
    this.closeZoom = Math.min(CLOSEUP_ZOOM,
      Math.max(MIN_CLOSEUP, Math.min(0.63 * width, 1.1 * usable) / (unitPx * DOME_SPAN)));
    const size = Math.max(6, Math.round(CHAR_SIZE * this.k));
    ctx.font = `bold ${size}px ${FONT}`;
    this.cellW = Math.max(1, Math.round(ctx.measureText("0").width));
    this.cellH = Math.max(1, Math.round(size * LINE_HEIGHT));
    this.cols = Math.ceil(width / this.cellW);
    this.rows = Math.ceil(height / this.cellH);
    const cells = this.cols * this.rows;
    this.near = new Float32Array(cells);
    this.sum = new Float32Array(cells * 3);
    this.cnt = new Int32Array(cells);
    this.sparkle = new Float32Array(cells);
    this.cellMat = new Int8Array(cells);
    this.cellColor = new Float32Array(cells * 3);
    this.gapNear = new Float32Array(cells);
    this.gridW = this.cols * this.cellW;
    this.gridH = this.rows * this.cellH;
    this.image = new ImageData(this.gridW, this.gridH);
    this.pixels = new Uint32Array(this.image.data.buffer);
    this.buildAtlas(size);
    this.hudSize = Math.max(11, Math.round(HUD_SIZE * this.k));
    this.intro.layout(this.trail(), this.k * WIDTH);
  }

  buildAtlas(size) {
    const chars = [...RAMP];
    this.blank = 0;
    const cw = this.cellW, ch = this.cellH;
    const c = document.createElement("canvas");
    c.width = cw; c.height = ch;
    const g = c.getContext("2d", { willReadFrequently: true });
    this.atlas = chars.map((char) => {
      g.fillStyle = "#000";
      g.fillRect(0, 0, cw, ch);
      g.fillStyle = "#fff";
      g.font = `bold ${size}px ${FONT}`;
      g.textBaseline = "middle";
      g.fillText(char, 0, ch / 2);
      const data = g.getImageData(0, 0, cw, ch).data, out = new Uint16Array(cw * ch);
      for (let i = 0; i < cw * ch; i++) out[i] = Math.round(255 * (CELL_FILL + (1 - CELL_FILL) * data[i * 4] / 255));
      return out;
    });
  }

  trail() {
    const tilt = rad(CAMERA_TILT), out = new Float64Array(240 * 2);
    const t = linspace(0, 1, 240);
    for (let i = 0; i < 240; i++) {
      const [x, y, z] = Butterfly.path((t[i] - 1.0) * INTRO_SECONDS);
      const zoom = this.focal / (CAMERA_DISTANCE - y * Math.sin(tilt) - z * Math.cos(tilt));
      const lifted = y * Math.cos(tilt) - z * Math.sin(tilt) + CENTER_HEIGHT;
      out[i * 2] = this.cx + zoom * x;
      out[i * 2 + 1] = this.cy - zoom * lifted;
    }
    return out;
  }

  bloom(phase, t) {
    const H = this.hero, out = new Float64Array(H.count);
    for (let i = 0; i < H.count; i++) {
      const order = H.count > 1 ? 0.30 * (1 - i / (H.count - 1)) : 0.30;
      const opened = smoothstep(0, 1, (t - BLOOM_START) / (BLOOM_END - BLOOM_START) * 1.30 - order);
      out[i] = opened * (1.0 - BREATH * (0.5 + 0.5 * Math.sin(2 * phase + H.offset[i])));
    }
    return out;
  }

  adapt(elapsed) {
    const change = elapsed > 0.85 / FPS ? 0.90 : 1.02;
    this.detail = Math.min(1.0, Math.max(PREVIEW_DETAIL, this.detail * change));
  }

  closeness(phase, t) {
    if (t < 1) return 0.0;
    const [begin, full, leave, end] = CLOSEUP_TIMES, u = phase / TAU;
    return smoothstep(begin, full, u) * smoothstep(end, leave, u);
  }

  // Camera-space position of a bouquet point (static or hero flower) into this.p.
  pointPos(id) {
    if (id >= this.fixed) return this.hero.pos(id - this.fixed, this.M, this.O, this.p);
    const T = this.T, o = this.p, p = this.pos, i = id * 3, x = p[i], y = p[i + 1], z = p[i + 2];
    o[0] = x * T[0] + y * T[3] + z * T[6];
    o[1] = x * T[1] + y * T[4] + z * T[7];
    o[2] = x * T[2] + y * T[5] + z * T[8];
  }

  pointNormal(id) {
    if (id >= this.fixed) return this.hero.normal(id - this.fixed, this.M, this.p);
    const T = this.T, o = this.p, p = this.nrm, i = id * 3, x = p[i], y = p[i + 1], z = p[i + 2];
    o[0] = x * T[0] + y * T[3] + z * T[6];
    o[1] = x * T[1] + y * T[4] + z * T[7];
    o[2] = x * T[2] + y * T[5] + z * T[8];
  }

  select(zoom, pan0, pan1, forming) {
    const T = this.T, cc = this.chunkCenter, ax = this.chunkAxis, out = this.ranges;
    const base = 0.85 * DENSITY * this.detail * (zoom / CLOSEUP_ZOOM) ** 2;
    const share = Math.min(1, base), paperShare = Math.min(1, base * PAPER_GRAIN ** 2);
    let n = 0;
    for (let c = 0; c < this.nChunks; c++) {
      const x = cc[c * 3], y = cc[c * 3 + 1], z = cc[c * 3 + 2];
      const sx = x * T[0] + y * T[3] + z * T[6], sy = x * T[1] + y * T[4] + z * T[7], sz = x * T[2] + y * T[5] + z * T[8];
      const scale = this.focal * zoom / (CAMERA_DISTANCE - sz), reach = this.chunkRadius[c] * scale * 1.15;
      if (!(Math.abs(scale * (sx - pan0)) < this.cx + reach)) continue;
      if (!(Math.abs(scale * (sy - pan1)) < this.cy + reach)) continue;
      const facing = ax[c * 3] * T[2] + ax[c * 3 + 1] * T[5] + ax[c * 3 + 2] * T[8];
      const paper = this.chunkPaper[c];
      if (!(facing > this.chunkHidden[c] || (forming && paper))) continue;
      out[n++] = this.chunkStart[c];
      out[n++] = this.chunkStart[c] + Math.ceil(this.chunkCount[c] * (paper ? paperShare : share));
    }
    return n;
  }

  render(phase, t) {
    const seconds = t < 1 ? (t - 1.0) * INTRO_SECONDS : phase * LOOP_SECONDS / TAU;
    const yaw = phase + CLOSEUP_SLOWDOWN * Math.sin(phase) + rad(START_ANGLE);
    const tilt = rad(CAMERA_TILT), ct = Math.cos(tilt), st = Math.sin(tilt);
    const cyw = Math.cos(yaw), syw = Math.sin(yaw);
    const T = this.T = transpose(matMul([1, 0, 0, 0, ct, -st, 0, st, ct], [cyw, 0, syw, 0, 1, 0, -syw, 0, cyw]));
    const H = this.hero;
    for (let l = 0; l < H.count; l++) {
      this.M.set(matMul(H.frames[l], T), l * 9);
      this.O.set(rowMul(H.origins[l], T), l * 3);
    }
    const close = this.closeness(phase, t), zoom = this.closeZoom ** close;
    const shift = (1.0 - 1.0 / zoom) / (1.0 - 1.0 / this.closeZoom);
    const focus = rowMul(FOCUS, T);
    const pan0 = focus[0] * shift, pan1 = -CENTER_HEIGHT * (1.0 - shift) + focus[1] * shift;
    const bloom = this.bloom(phase, t);
    H.curves(bloom);
    this.fly.pose(seconds, ct, st);
    const forming = t < 1, arrive = this.intro.arrive;

    // pass 1: project every selected point to a cell, keep the nearest depth per cell
    const cols = this.cols, rows = this.rows, cellW = this.cellW, cellH = this.cellH;
    const focal = this.focal * zoom, cx = this.cx, cy = this.cy, p = this.p;
    const near = this.near.fill(Infinity);
    const nr = this.select(zoom, pan0, pan1, forming);
    let count = 0;
    for (let r = 0; r < nr; r += 2) count += this.ranges[r + 1] - this.ranges[r];
    count += this.fly.material.length;
    if (count > this.cap) this.grow(Math.ceil(count * 1.25));
    const bId = this.bId, bX = this.bX, bY = this.bY, bZ = this.bZ, bCell = this.bCell, bD = this.bD;
    let n = 0;
    const emit = (id, x, y, z) => {
      const depth = CAMERA_DISTANCE - z, scale = focal / depth;
      const col = Math.floor((cx + scale * (x - pan0)) / cellW), row = Math.floor((cy - scale * (y - pan1)) / cellH);
      if (col < 0 || col >= cols || row < 0 || row >= rows) return;
      const cell = row * cols + col;
      bId[n] = id; bX[n] = x; bY[n] = y; bZ[n] = z; bCell[n] = cell; bD[n] = depth;
      if (bD[n] < near[cell]) near[cell] = bD[n];
      n++;
    };
    for (let r = 0; r < nr; r += 2) {
      for (let id = this.ranges[r], end = this.ranges[r + 1]; id < end; id++) {
        if (forming && arrive[id] > t) continue;
        this.pointPos(id);
        emit(id, p[0], p[1], p[2]);
      }
    }
    const fp = this.fly.pos;
    for (let i = 0, nf = this.fly.material.length; i < nf; i++) emit(this.bouquet + i, fp[i * 3], fp[i * 3 + 1], fp[i * 3 + 2]);

    // pass 2: light the points close to the front and average them per cell
    const eps = 0.040 / Math.sqrt(zoom);
    const sum = this.sum.fill(0), cnt = this.cnt.fill(0), sparkle = this.sparkle.fill(0), cellMat = this.cellMat.fill(0);
    const color = this.color, material = this.material, fn = this.fly.nrm;
    const kx = KEY_LIGHT[0], ky = KEY_LIGHT[1], kz = KEY_LIGHT[2];
    const pr = PETAL_SHADOW[0] / 255 - 1, pg = PETAL_SHADOW[1] / 255 - 1, pb = PETAL_SHADOW[2] / 255 - 1;
    for (let j = 0; j < n; j++) {
      const cell = bCell[j], d = bD[j];
      if (d > near[cell] + eps) continue;
      const id = bId[j];
      let nx, ny, nz;
      if (id >= this.bouquet) {
        const i = (id - this.bouquet) * 3;
        nx = fn[i]; ny = fn[i + 1]; nz = fn[i + 2];
      } else {
        this.pointNormal(id);
        nx = p[0]; ny = p[1]; nz = p[2];
      }
      const x = bX[j], y = bY[j], z = bZ[j];
      let vx = -x, vy = -y, vz = CAMERA_DISTANCE - z;
      const vl = Math.max(Math.hypot(vx, vy, vz), 1e-9);
      vx /= vl; vy /= vl; vz /= vl;
      const facing = nx * vx + ny * vy + nz * vz;
      if (facing < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const diffuse = Math.max((nx * kx + ny * ky + nz * kz + 0.35) / 1.35, 0);
      const af = 1 - Math.abs(facing);
      const rim = Math.max(nx * RIM_LIGHT[0] + ny * RIM_LIGHT[1] + nz * RIM_LIGHT[2], 0) * af * af;
      const hx = kx + vx, hy = ky + vy, hz = kz + vz;
      const hl = Math.max(Math.hypot(hx, hy, hz), 1e-9);
      const mirror = Math.max((nx * hx + ny * hy + nz * hz) / hl, 0);
      const m = material[id], amb = AMBIENT[m];
      const light = amb + (1.10 - amb) * diffuse + 0.30 * rim;
      let cr = color[id * 3] * light, cg = color[id * 3 + 1] * light, cb = color[id * 3 + 2] * light;
      if (m === LILY_M || (m === DEW_M && this.hero.spec === LILY)) {
        const shadow = Math.min(Math.max(1.05 - light, 0), 0.5) * 2.0;
        cr *= 1 + shadow * pr; cg *= 1 + shadow * pg; cb *= 1 + shadow * pb;
      }
      const m2 = mirror * mirror, m4 = m2 * m2, m8 = m4 * m4, spec = 255 * SHINE[m] * m8 * m8 * m8;
      cr += spec; cg += spec; cb += spec;
      if (forming && id < this.bouquet) {
        const fresh = 0.7 * Math.exp(-(t - arrive[id]) * INTRO_SECONDS / INTRO_GLOW);
        cr += (255 - cr) * fresh; cg += (244 - cg) * fresh; cb += (248 - cb) * fresh;
      }
      sum[cell * 3] += cr; sum[cell * 3 + 1] += cg; sum[cell * 3 + 2] += cb;
      cnt[cell]++;
      if (m === DEW_M) {
        const glint = smoothstep(0.90, 0.985, mirror);
        if (glint > 0.2 && glint > sparkle[cell]) sparkle[cell] = glint;
      }
      if (d === near[cell]) cellMat[cell] = m;
    }

    // cells: average, outline where depth jumps, dew sparkle
    const out = this.cellColor;
    let bloomMean = 0;
    for (let i = 0; i < H.count; i++) bloomMean += bloom[i] / H.count;
    if (!H.count) bloomMean = smoothstep(BLOOM_START, BLOOM_END, t);
    const filled = (r, c) => (r < 0 || c < 0 || r >= rows || c >= cols ? 99 : Number.isFinite(near[r * cols + c]) ? near[r * cols + c] : 99);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c, k = Math.max(cnt[i], 1);
      const closest = Math.min(filled(r - 1, c), filled(r + 1, c), filled(r, c - 1), filled(r, c + 1));
      const contact = (1.0 - OUTLINE * smoothstep(0.10, 0.50, filled(r, c) - closest)) * BRIGHTNESS;
      const sp = Math.min(sparkle[i], 1);
      for (let a = 0; a < 3; a++) {
        const v = sum[i * 3 + a] / k * contact;
        out[i * 3 + a] = v + (255 - v) * sp;
      }
      if (sparkle[i] > 0.45) cellMat[i] = DEW_M;
    }
    this.closeGaps(out, cellMat);
    for (let r = 0; r < rows; r++) {
      const f = 1.0 - 0.92 * close * smoothstep(0.76, 0.93, (r + 0.5) / rows);
      for (let i = r * cols * 3, e = (r + 1) * cols * 3; i < e; i++) out[i] = Math.min(Math.max(out[i] * f, 0), 255);
    }
    return { color: out, material: cellMat, angle: yaw * 180 / Math.PI, bloom: bloomMean, zoom, pan0, pan1, forming };
  }

  closeGaps(color, material) {
    const rows = this.rows, cols = this.cols, near = this.gapNear;
    for (let i = 0; i < near.length; i++) near[i] = Number.isFinite(this.near[i]) ? this.near[i] : 99.0;
    for (let iter = 0; iter < 2; iter++) {
      for (const horizontal of [true, false]) {
        const dr = horizontal ? 0 : 1, dc = horizontal ? 1 : 0, gaps = [];
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const i = r * cols + c;
          const bi = ((r - dr + rows) % rows) * cols + (c - dc + cols) % cols;
          const ai = ((r + dr) % rows) * cols + (c + dc) % cols;
          const before = near[bi], after = near[ai], top = Math.max(before, after);
          if (near[i] > top + 0.09 && Math.abs(before - after) < 0.16 && top < 99.0) gaps.push(i, bi, ai);
        }
        // numpy evaluates the right-hand side for all gaps before assigning: read first, then write
        const fresh = new Float32Array(gaps.length), mats = new Int8Array(gaps.length / 3), tops = new Float32Array(gaps.length / 3);
        for (let g = 0; g < gaps.length; g += 3) {
          const bi = gaps[g + 1], ai = gaps[g + 2];
          for (let a = 0; a < 3; a++) fresh[g + a] = 0.5 * (color[bi * 3 + a] + color[ai * 3 + a]);
          mats[g / 3] = material[bi];
          tops[g / 3] = Math.max(near[bi], near[ai]);
        }
        for (let g = 0; g < gaps.length; g += 3) {
          const i = gaps[g];
          for (let a = 0; a < 3; a++) color[i * 3 + a] = fresh[g + a];
          material[i] = mats[g / 3];
          near[i] = tops[g / 3];
        }
      }
    }
  }

  draw(ctx, seconds) {
    const phase = TAU * ((((seconds - INTRO_SECONDS) / LOOP_SECONDS) % 1 + 1) % 1);
    const t = INTRO_SECONDS > 0 ? seconds / INTRO_SECONDS : 1.0;
    const f = this.render(phase, t);
    const { color, material } = f;
    const rows = this.rows, cols = this.cols, cw = this.cellW, ch = this.cellH, gw = this.gridW, px = this.pixels;
    let letters = 0;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c, R = color[i * 3], G = color[i * 3 + 1], B = color[i * 3 + 2];
      const light = 0.30 * R + 0.59 * G + 0.11 * B;
      const top = RAMP.length - 1;
      let char = this.blank;
      if (material[i] === DEW_M) char = top;   // dew glints get the densest glyph
      else if (light >= 6) char = Math.max(1, Math.min(top, Math.round((light / 255) ** 0.8 * top)));
      if (char !== this.blank) letters++;
      const glyph = this.atlas[char], ri = R | 0, gi = G | 0, bi = B | 0;
      let base = r * ch * gw + c * cw;
      for (let y = 0, k = 0; y < ch; y++, base += gw) {
        for (let x = 0; x < cw; x++, k++) {
          const v = glyph[k];
          const pr = Math.max((ri * v + 255) >> 8, BACKGROUND), pg = Math.max((gi * v + 255) >> 8, BACKGROUND);
          const pb = Math.max((bi * v + 255) >> 8, BACKGROUND);
          px[base + x] = 0xff000000 | (pb << 16) | (pg << 8) | pr;
        }
      }
    }
    if (f.forming) this.drawDots(t, f);
    ctx.putImageData(this.image, 0, 0);
    this.drawHud(ctx, f.angle, f.bloom, letters);
  }

  drawDots(t, f) {
    const intro = this.intro, px = this.pixels, gw = this.gridW, dot = intro.dot, p = this.p;
    const focal = this.focal * f.zoom;
    for (let k = 0; k < intro.pick.length; k++) {
      const id = intro.pick[k];
      const prog = 1.0 + (t - intro.arrive[id]) / INTRO_FLIGHT;
      if (!(prog > 0 && prog < 1)) continue;
      this.pointPos(id);
      const scale = focal / (CAMERA_DISTANCE - p[2]);
      const tx = this.cx + scale * (p[0] - f.pan0), ty = this.cy - scale * (p[1] - f.pan1);
      const ease = smoothstep(0, 1, prog), lift = Math.sin(Math.PI * prog);
      const x = Math.round(intro.start[k * 2] * (1 - ease) + tx * ease + intro.drift[k * 2] * lift);
      const y = Math.round(intro.start[k * 2 + 1] * (1 - ease) + ty * ease + intro.drift[k * 2 + 1] * lift);
      if (x < 0 || y < 0 || x >= this.W - dot || y >= this.H - dot) continue;
      const c0 = this.color[id * 3], c1 = this.color[id * 3 + 1], c2 = this.color[id * 3 + 2];
      const boost = Math.max(1, 185 / Math.max(c0, c1, c2, 1)), dust = 0.85 * (1 - prog) ** 1.5;
      const shade = [c0, c1, c2].map((v, a) => {
        const tinted = v * boost;
        return Math.min(Math.max(tinted + (this.dust[a] - tinted) * dust, 0), 255) | 0;
      });
      const packed = 0xff000000 | (shade[2] << 16) | (shade[1] << 8) | shade[0];
      for (let dy = 0; dy < dot; dy++) for (let dx = 0; dx < dot; dx++) px[(y + dy) * gw + x + dx] = packed;
    }
  }

  drawHud(ctx, angle, bloom, letters) {
    const size = this.hudSize, margin = Math.round(HUD_MARGIN * this.k), line = Math.round(size * 1.17 * 1.25);
    const lines = [
      [USERNAME, HUD_COLOR],
      [`rotation ${(angle % 360).toFixed(2).padStart(6, "0")}°   bloom ${(Math.round(bloom * 100) + "%").padStart(4)}`, HUD_DIM],
      [`letters ${letters.toLocaleString("en-US")}`, HUD_DIM],
    ];
    ctx.font = `${size}px ${FONT}`;
    ctx.textBaseline = "top";
    const top = this.H - margin - this.hudInset - line * lines.length;
    lines.forEach(([text, fill], i) => {
      ctx.fillStyle = fill;
      ctx.fillText(text, margin, top + i * line);
    });
  }
}

/* ---------------- butterfly ---------------- */
class Butterfly {
  // colors: [wing base, wing body, wing edge] (default: the Python's blue morpho)
  constructor(spacing, [light, body, edge] = [MORPHO_LIGHT, MORPHO_BLUE, MORPHO_EDGE]) {
    const half = BUTTERFLY_SPAN / 2, step = spacing * 0.75 / half;
    const g = Float64Array.from({ length: Math.ceil(2.2 / step) }, (_, i) => -1.1 + i * step);
    const gx = g.filter((x) => x > 0);
    const wing = [], color = [];
    for (const z of g) for (const x of gx) {
      const r = Math.hypot(x, z), a = Math.atan2(z, x) * 180 / Math.PI;
      const fore = interp(a, [-12, 2, 22, 42, 58, 72], [0.40, 0.74, 0.96, 1.08, 0.80, 0.0]);
      const hind = interp(a, [-84, -70, -48, -28, -8, 6], [0.0, 0.55, 0.80, 0.80, 0.66, 0.0]);
      const limit = Math.max(fore, hind);
      if (!(r < limit)) continue;
      const q = r / limit;
      let c = mix(light, body, smoothstep(0.10, 0.62, q));
      c = mix(c, edge, smoothstep(0.80, 0.88, q));
      c = mix(c, [230, 240, 255], smoothstep(0.90, 0.93, q) * (Math.sin(a * 0.42) > 0.75 ? 1 : 0));
      wing.push(x * half, z * half);
      color.push(c);
    }
    this.wing = Float32Array.from(wing);
    this.nWing = color.length;
    const scaled = (pts) => Float64Array.from(pts.flat(), (v) => v * half);
    const parts = [tube(scaled([[0, 0, -0.52], [0, 0.02, 0], [0, 0.02, 0.46]]), [0.02, 0.06, 0.07, 0.10, 0.07, 0.05].map((v) => v * half), spacing * 0.6)];
    for (const sign of [-1, 1]) {
      parts.push(tube(scaled([[0, 0.03, 0.42], [sign * 0.12, 0.12, 0.62], [sign * 0.24, 0.16, 0.80]]), 0.012, spacing * 0.6));
    }
    const join = (key) => {
      const out = new Float32Array(parts.reduce((s, p) => s + p[key].length, 0));
      let o = 0;
      for (const p of parts) { out.set(p[key], o); o += p[key].length; }
      return out;
    };
    this.body = join("pos");
    this.bodyN = join("nrm");
    const nBody = this.body.length / 3, total = 2 * this.nWing + nBody;
    this.color = new Float32Array(total * 3);
    color.forEach((c, i) => { this.color.set(c, i * 3); this.color.set(c, (this.nWing + i) * 3); });
    for (let i = 2 * this.nWing; i < total; i++) this.color.set([92, 70, 62], i * 3);
    this.material = new Int8Array(total).fill(WING_M);
    this.pos = new Float32Array(total * 3);   // camera space, filled by pose()
    this.nrm = new Float32Array(total * 3);
  }

  static path(seconds) {
    const phase = TAU * seconds / LOOP_SECONDS;
    const early = INTRO_SECONDS > 0 ? Math.max(0, -seconds / INTRO_SECONDS) : 0;
    const orbit = phase - TAU * INTRO_TURNS * early ** 1.6;
    const height = 2.15 + 0.28 * Math.sin(2 * phase + 0.6) + 0.10 * Math.sin(5 * phase);
    return [2.30 * Math.sin(orbit) - 5.0 * early ** 7, height - 6.6 * early ** 1.4, (1.9 + 0.5 * early) * Math.cos(orbit)];
  }

  // Writes camera-space positions/normals (Python: pose() @ view.T).
  pose(seconds, ct, st) {
    const phase = TAU * seconds / LOOP_SECONDS;
    const beat = Math.sin(BUTTERFLY_FLAPS * phase), flap = rad(24 + 40 * beat);
    const c = Math.cos(flap), s = Math.sin(flap);
    const p1 = Butterfly.path(seconds + 0.04), p0 = Butterfly.path(seconds - 0.04);
    const ahead = unit([p1[0] - p0[0], (p1[1] - p0[1]) * 0.6, p1[2] - p0[2]]);
    const side = unit(cross([-0.15, 1.0, 0.75], ahead)), upv = cross(ahead, side);
    const here = Butterfly.path(seconds);
    here[1] -= 0.05 * beat;
    const pos = this.pos, nrm = this.nrm;
    const put = (arr, i, lx, ly, lz, move) => {
      let x = lx * side[0] + ly * upv[0] + lz * ahead[0];
      let y = lx * side[1] + ly * upv[1] + lz * ahead[1];
      let z = lx * side[2] + ly * upv[2] + lz * ahead[2];
      if (move) { x += here[0]; y += here[1]; z += here[2]; }
      arr[i * 3] = x; arr[i * 3 + 1] = ct * y - st * z; arr[i * 3 + 2] = st * y + ct * z;
    };
    const nw = this.nWing;
    for (let i = 0; i < nw; i++) {
      const x = this.wing[i * 2], z = this.wing[i * 2 + 1];
      put(pos, i, x * c, x * s, z, true);
      put(pos, nw + i, -x * c, x * s, z, true);
      put(nrm, i, -s, c, 0, false);
      put(nrm, nw + i, s, c, 0, false);
    }
    const nb = this.body.length / 3, b = this.body, bn = this.bodyN;
    for (let i = 0; i < nb; i++) {
      put(pos, 2 * nw + i, b[i * 3], b[i * 3 + 1], b[i * 3 + 2], true);
      put(nrm, 2 * nw + i, bn[i * 3], bn[i * 3 + 1], bn[i * 3 + 2], false);
    }
  }
}

/* ---------------- intro (dust flying in) ---------------- */
class Intro {
  constructor(plan, weight) {
    const rand = mulberry32(5), n = plan.length;
    this.arrive = new Float32Array(n);
    this.key = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      this.arrive[i] = INTRO_FLIGHT + clip01(plan[i] + (rand() * 0.06 - 0.03)) * (0.98 - INTRO_FLIGHT);
      this.key[i] = rand() / weight[i];
    }
    this.sortedKey = Float64Array.from(this.key).sort();
  }

  layout(trail, ref) {
    const dots = Math.min(trunc(INTRO_DOTS * Math.min(1, 1.2 * ref / WIDTH)), this.key.length);
    const limit = this.sortedKey[dots - 1], pick = [];
    for (let i = 0; i < this.key.length && pick.length < dots; i++) if (this.key[i] <= limit) pick.push(i);
    this.pick = Int32Array.from(pick);
    const rand = mulberry32(55), m = trail.length / 2;
    this.start = new Float32Array(pick.length * 2);
    this.drift = new Float32Array(pick.length * 2);
    pick.forEach((id, f) => {
      const u = clip01(this.arrive[id] - INTRO_FLIGHT) * (m - 1), j = Math.min(Math.floor(u), m - 2), w = u - j;
      for (let k = 0; k < 2; k++) {
        this.start[f * 2 + k] = trail[j * 2 + k] * (1 - w) + trail[(j + 1) * 2 + k] * w + gauss(rand) * 0.022 * ref;
      }
      this.drift[f * 2] = gauss(rand) * 0.10 * ref;
      this.drift[f * 2 + 1] = (0.02 + 0.14 * rand()) * ref;
    });
    this.dot = Math.max(1, Math.round(INTRO_DOT_SIZE * ref / WIDTH));
  }
}

/* ---------------- music (Web Audio, generated live: no audio files) ---------------- */
// Each bouquet has its own little piece (BOUQUETS[...].music): a key and chords, a slow pad with its
// own timbre, and a lead instrument (harp, guitar, music box, koto, piano or celesta bells) playing
// arpeggios, a wandering melody or sparse notes; plus a soft magical shimmer + airy sweep when a
// bouquet is revealed. Kept quiet on purpose: low levels, slow swells, a gentle low-pass on the output.
// Browsers only allow sound after a click / tap / key press, so start() runs on the first interaction.
const VOLUME = 0.6;   // measured: about -37 dBFS RMS, peaks under -20 dBFS (soft background level)

class Music {
  constructor() {
    this.ctx = null;
    this.on = localStorage.getItem("bouquet-sound") !== "off";
    this.mood = null;
    this.timer = 0;
  }

  get supported() { return Boolean(window.AudioContext || window.webkitAudioContext); }

  start() {
    if (this.ctx) return this.ctx.resume();
    const C = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const comp = C.createDynamicsCompressor(), soften = C.createBiquadFilter();
    soften.type = "lowpass";
    soften.frequency.value = 5200;
    this.master = C.createGain();
    this.master.gain.value = 0;
    soften.connect(comp).connect(this.master).connect(C.destination);
    this.bus = C.createGain();
    const dry = C.createGain(), verb = C.createConvolver();
    this.wet = C.createGain();
    dry.gain.value = 0.6;
    this.wet.gain.value = 0.55;
    verb.buffer = this.impulse(4.2);
    this.bus.connect(dry).connect(soften);
    this.bus.connect(verb).connect(this.wet).connect(soften);
    this.fade(this.on ? VOLUME : 0, 2.0);
    this.timer = setInterval(() => this.tick(), 200);
  }

  // Reverb tail: decaying stereo noise.
  impulse(seconds) {
    const C = this.ctx, n = Math.floor(C.sampleRate * seconds), buf = C.createBuffer(2, n, C.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
    }
    return buf;
  }

  fade(level, seconds) {
    const g = this.master.gain, now = this.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(level, now + seconds);
  }

  toggle() {
    this.on = !this.on;
    localStorage.setItem("bouquet-sound", this.on ? "on" : "off");
    if (this.ctx) this.fade(this.on ? VOLUME : 0, 0.8);
    return this.on;
  }

  // New bouquet: switch to its piece; reveal = play the magical shimmer (the bouquet is growing in).
  setMood(mood, reveal) {
    this.mood = mood;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.wet.gain.setTargetAtTime(mood.wet ?? 0.55, now, 0.8);
    this.chord = 0;
    this.chordNotes = mood.chords[0];
    this.arp = 0;
    this.walk = Math.floor(mood.scale.length / 2);
    this.nextChord = now + (reveal ? 0.6 : 0.05);
    this.nextLead = now + (reveal ? INTRO_SECONDS : 1.2);
    if (reveal) this.reveal();
  }

  tick() {
    if (!this.mood || !this.on || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime, bar = LOOP_SECONDS / 4;   // four chords per turn of the bouquet
    while (this.nextChord < now + 0.6) {
      this.chordNotes = this.mood.chords[this.chord % this.mood.chords.length];
      this.pad(this.chordNotes, this.nextChord, bar);
      this.chord++;
      this.nextChord += bar;
    }
    while (this.nextLead < now + 0.6) this.nextLead += this.lead(this.nextLead);
  }

  // One lead event at time t; returns the time until the next one.
  lead(t) {
    const L = this.mood.lead, s = this.mood.scale, rest = L.rests && Math.random() < L.rests;
    if (L.play === "sparse") {
      if (Math.random() < 0.8) this.voice(L.inst, s[Math.floor(Math.random() * s.length)], t, L.level);
      return L.step * (0.6 + Math.random() * 0.9);
    }
    if (L.play === "arp") {
      const order = L.updown ? [0, 1, 2, 3, 2, 1] : [0, 1, 2, 3];
      const i = this.arp++ % order.length, note = this.chordNotes[order[i]] + (L.octave || 0);
      if (!rest) this.voice(L.inst, note, t, L.level * (i === 0 ? 1 : 0.75));
      return L.step;
    }
    // melody: a gentle random walk on the scale, sometimes holding a note twice as long
    this.walk = Math.max(0, Math.min(s.length - 1, this.walk + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]));
    if (!rest) this.voice(L.inst, s[this.walk], t, L.level);
    return L.step * (Math.random() < 0.3 ? 2 : 1);
  }

  voice(inst, m, t, level) {
    if (inst === "harp") this.pluck(m, t, level, "triangle", 2.4, 3200, 900);
    else if (inst === "guitar") this.pluck(m, t, level, "triangle", 1.2, 2200, 600);
    else if (inst === "koto") this.pluck(m, t, level, "sawtooth", 1.5, 2000, 450, 0.035);
    else if (inst === "piano") this.piano(m, t, level);
    else this.bell(m, t, level);   // "bell" (celesta) and "musicbox"
  }

  // Slow chord pad with the bouquet's timbre; optional low octave (cello / drone) and high shimmer.
  pad(notes, t, length) {
    const P = this.mood.pad, C = this.ctx, lp = C.createBiquadFilter(), g = C.createGain();
    lp.type = "lowpass";
    lp.frequency.value = P.cutoff;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(P.level, t + P.attack);
    g.gain.setValueAtTime(P.level, t + length);
    g.gain.linearRampToValueAtTime(0, t + length + 2.4);
    lp.connect(g).connect(this.bus);
    const voices = notes.map((m) => [m, 1]);
    if (P.low || P.drone) voices.push([notes[0] - 12, 1.2]);
    if (P.drone) voices.push([notes[0] - 24, 0.8]);
    if (P.shimmer) for (const m of notes) voices.push([m + 12, 0.35]);
    for (const [m, amp] of voices) {
      const vg = C.createGain();
      vg.gain.value = amp;
      vg.connect(lp);
      for (const cents of [0, 7]) {
        const o = C.createOscillator();
        o.type = P.wave;
        o.frequency.value = 440 * 2 ** ((m - 69) / 12);
        o.detune.value = cents;
        o.connect(vg);
        o.start(t);
        o.stop(t + length + 2.6);
      }
    }
  }

  // Plucked string: a bright attack closing to a soft tone; bend > 0 starts sharp and slides in (koto).
  pluck(m, t, level, wave, decay, bright, dark, bend = 0) {
    const C = this.ctx, f = 440 * 2 ** ((m - 69) / 12);
    const o = C.createOscillator(), lp = C.createBiquadFilter(), g = C.createGain();
    o.type = wave;
    o.frequency.setValueAtTime(f * (1 + bend), t);
    if (bend) o.frequency.exponentialRampToValueAtTime(f, t + 0.09);
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(bright, t);
    lp.frequency.exponentialRampToValueAtTime(dark, t + decay * 0.6);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(lp).connect(g).connect(this.bus);
    o.start(t);
    o.stop(t + decay + 0.05);
  }

  // Soft piano: a few harmonics, quick strike, upper partials fading first.
  piano(m, t, level) {
    const C = this.ctx, f = 440 * 2 ** ((m - 69) / 12), lp = C.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 2400;
    lp.connect(this.bus);
    for (const [mult, amp, decay] of [[1, 1, 3.0], [2, 0.32, 1.8], [3, 0.12, 1.0], [4, 0.05, 0.6]]) {
      const o = C.createOscillator(), g = C.createGain();
      o.frequency.value = f * mult;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level * amp, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      o.connect(g).connect(lp);
      o.start(t);
      o.stop(t + decay + 0.05);
    }
  }

  // Music-box bell: sine plus an inharmonic partial, quick strike, long decay.
  bell(m, t, level) {
    const C = this.ctx, f = 440 * 2 ** ((m - 69) / 12);
    for (const [mult, amp, decay] of [[1, 1, 2.4], [2.76, 0.28, 1.2], [5.4, 0.08, 0.6]]) {
      const o = C.createOscillator(), g = C.createGain();
      o.frequency.value = f * mult;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level * amp, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      o.connect(g).connect(this.bus);
      o.start(t);
      o.stop(t + decay + 0.05);
    }
  }

  // The reveal: an airy rising sweep and a shimmer of bells climbing the scale while the bouquet grows in.
  reveal() {
    const C = this.ctx, now = C.currentTime + 0.05, n = C.sampleRate * 4;
    const noise = C.createBuffer(1, n, C.sampleRate), d = noise.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = C.createBufferSource(), bp = C.createBiquadFilter(), g = C.createGain();
    src.buffer = noise;
    bp.type = "bandpass";
    bp.Q.value = 6;
    bp.frequency.setValueAtTime(300, now);
    bp.frequency.exponentialRampToValueAtTime(5000, now + 3.6);
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(0.022, now + 1.8);
    g.gain.linearRampToValueAtTime(0, now + 3.9);
    src.connect(bp).connect(g).connect(this.bus);
    src.start(now);
    const s = this.mood.scale;
    for (let i = 0; i < 16; i++) {
      const t = now + 0.4 + i * 0.22 + Math.random() * 0.08;
      const note = s[Math.min(s.length - 1, Math.floor(i / 16 * s.length))] + 12;
      this.bell(note, t, 0.014 + 0.008 * (i / 16));
    }
  }

  pause(hidden) {
    if (!this.ctx) return;
    if (hidden) this.ctx.suspend(); else this.ctx.resume();
  }
}

/* ---------------- page ---------------- */
(function main() {
  const canvas = document.getElementById("stage");
  const ctx = canvas.getContext("2d");
  const status = document.getElementById("status");
  const picker = document.getElementById("picker");
  const fsButton = document.getElementById("fullscreen");
  const params = new URLSearchParams(location.search);
  // ?t=12 starts at second 12; ?b=blue opens a bouquet
  let seconds = Math.max(0, parseFloat(params.get("t")) || 0);
  let current = BOUQUETS[params.get("b")] ? params.get("b") : "lilies";
  let scene = null, paused = false, last = 0, lastDraw = 0, switching = false;

  function fit() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    let scale = window.devicePixelRatio || 1;
    if (w * h * scale * scale > MAX_PIXELS) scale = Math.sqrt(MAX_PIXELS / (w * h));
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    scene.layout(canvas.width, canvas.height, ctx, Math.max(0, (h - picker.getBoundingClientRect().top + 8) * scale));
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (!scene || now - lastDraw < 1000 / FPS - 2) return;
    lastDraw = now;
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (!paused) seconds += dt;
    const started = performance.now();
    scene.draw(ctx, seconds);
    scene.adapt((performance.now() - started) / 1000);
  }

  function build(key) {
    scene = new Scene(BOUQUETS[key]);
    fit();
    last = lastDraw = performance.now();
  }

  // Smooth switch: the old bouquet keeps turning while it fades out, the new one is built in the dark,
  // then fades in and grows with its own dust-and-bloom intro.
  function choose(key) {
    if (switching || key === current) return;
    switching = true;
    current = key;
    markPicker();
    history.replaceState(null, "", `?b=${key}`);
    canvas.classList.add("faded");
    setTimeout(() => {
      scene = null;
      status.textContent = "growing the bouquet…";
      status.hidden = false;
      setTimeout(() => {   // let the text paint before the heavy build
        build(key);
        seconds = 0;
        music.setMood(BOUQUETS[key].music, true);
        status.hidden = true;
        canvas.classList.remove("faded");
        switching = false;
      }, 30);
    }, FADE_MS);
  }

  function markPicker() {
    for (const b of picker.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.key === current));
  }
  for (const [key, b] of Object.entries(BOUQUETS)) {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.key = key;
    button.textContent = b.label;
    button.title = b.title;
    button.addEventListener("click", () => choose(key));
    picker.append(button);
  }
  markPicker();

  const root = document.documentElement;
  const requestFs = root.requestFullscreen || root.webkitRequestFullscreen;
  const toggleFullscreen = () => {
    if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else if (requestFs) requestFs.call(root);
  };
  if (!requestFs) fsButton.hidden = true;   // iPhone Safari has no page fullscreen
  fsButton.addEventListener("click", toggleFullscreen);
  canvas.addEventListener("dblclick", toggleFullscreen);
  window.addEventListener("keydown", (e) => {
    if (e.target.closest && e.target.closest("button")) return;
    if (e.code === "Space") { paused = !paused; e.preventDefault(); }
    else if (e.code === "KeyR") { seconds = 0; music.setMood(BOUQUETS[current].music, true); }
    else if (e.code === "KeyF") toggleFullscreen();
    else if (e.code === "KeyM") soundButton.click();
  });

  // Sound: browsers allow audio only after the visitor interacts, so it starts on the first
  // click / tap / key press (unless they turned it off before); the button toggles it.
  const music = new Music(), soundButton = document.getElementById("sound");
  const showSound = () => {
    soundButton.textContent = music.on && music.ctx ? "♪ Sound on" : "♪ Sound off";
    soundButton.setAttribute("aria-pressed", String(music.on && Boolean(music.ctx)));
  };
  const startMusic = () => {
    music.start();
    music.setMood(BOUQUETS[current].music, seconds < INTRO_SECONDS);
    showSound();
  };
  if (!music.supported) soundButton.hidden = true;
  showSound();
  const firstTouch = (e) => {
    if (e.target === soundButton) return;   // the button handles itself
    removeEventListener("pointerdown", firstTouch, true);
    removeEventListener("keydown", firstTouch, true);
    if (music.on && !music.ctx) startMusic();
  };
  addEventListener("pointerdown", firstTouch, true);
  addEventListener("keydown", firstTouch, true);
  soundButton.addEventListener("click", () => {
    if (!music.ctx) { if (!music.on) music.toggle(); startMusic(); }
    else music.toggle();
    showSound();
  });
  document.addEventListener("visibilitychange", () => music.pause(document.hidden));

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => scene && fit(), 120);
  });

  setTimeout(() => {
    try {
      build(current);
      status.hidden = true;
      requestAnimationFrame(frame);
    } catch (err) {
      status.textContent = "Could not start: " + err.message;
      throw err;
    }
  }, 30);
})();

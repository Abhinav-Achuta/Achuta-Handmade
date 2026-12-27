/* ═══════════════════════════════════════════════════════
   ACHUTA HANDMADE — turns a part photo into a 3D part
   Used by watch3d.js for every part that has no hand-drawn model.
   A photo must sit on the shared canvas (3:4, watch centre in the middle,
   11.8 px per mm at 840 px wide). tools/add-part.html prepares photos
   that way.

   The front of a photo part is the photo itself. Its depth is a sensible
   guess from the outline: a photo taken from the front can't show a side.
   ═══════════════════════════════════════════════════════ */
import * as T from "./vendor/three.min.js";

export const PX_PER_MM = 11.8;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function loadImage(src) {
  return new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => no(new Error("missing image " + src));
    i.src = src;
  });
}
/* a photo at `w` px wide (always 3:4), with quick access to its pixels */
export async function readPhoto(src, w = 840) {
  const im = await loadImage(src), c = document.createElement("canvas");
  c.width = w; c.height = Math.round(w * 4 / 3);
  const x = c.getContext("2d", { willReadFrequently: true }), k = w / im.width, h = im.height * k;
  x.imageSmoothingQuality = "high";
  x.drawImage(im, 0, (c.height - h) / 2, w, h);
  const d = x.getImageData(0, 0, c.width, c.height).data, s = w / 840 * PX_PER_MM;
  return {
    canvas: c, w: c.width, h: c.height, data: d, s,
    alpha: (px, py) => px < 0 || py < 0 || px >= c.width || py >= c.height ? 0 : d[(py * c.width + px) * 4 + 3],
    mm: (px, py) => [(px - c.width / 2) / s, (c.height / 2 - py) / s]
  };
}
export function photoTexture(p) {
  const t = new T.CanvasTexture(p.canvas);
  t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
/* typical colour of the solid pixels: the median, so highlights don't win */
export function sampleColor(p, keep = () => true) {
  const ch = [[], [], []];
  for (let y = 0; y < p.h; y += 3) for (let x = 0; x < p.w; x += 3) {
    const i = (y * p.w + x) * 4;
    if (p.data[i + 3] > 240 && keep(...p.mm(x, y))) for (let k = 0; k < 3; k++) ch[k].push(p.data[i + k]);
  }
  if (!ch[0].length) return "#999999";
  return "#" + ch.map(a => a.sort((m, n) => m - n)[a.length >> 1].toString(16).padStart(2, "0")).join("");
}

/* ── outlines (marching squares on the alpha channel) ──── */
export function outlines(p, minArea = 0.25, test = null) {
  const step = Math.max(1, Math.round(p.w / 840)), W = Math.floor(p.w / step) + 2, H = Math.floor(p.h / step) + 2;
  const v = (i, j) => { const x = (i - 1) * step, y = (j - 1) * step; return test && !test(...p.mm(x, y)) ? 0 : p.alpha(x, y); };
  const L = 127.5,                                       /* between two alpha values, so no point lands on a grid corner */
     next = new Map(), key = (x, y) => x.toFixed(3) + "," + y.toFixed(3);
  const lerp = (a, b) => (L - a) / (b - a);
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
    const a = v(i, j), b = v(i + 1, j), c = v(i + 1, j + 1), d = v(i, j + 1);
    const n = (a > L ? 8 : 0) | (b > L ? 4 : 0) | (c > L ? 2 : 0) | (d > L ? 1 : 0);
    if (n === 0 || n === 15) continue;
    const t = () => [i + lerp(a, b), j], r = () => [i + 1, j + lerp(b, c)], bt = () => [i + lerp(d, c), j + 1], l = () => [i, j + lerp(a, d)];
    const seg = (f, g) => next.set(key(...f), g);
    /* solid stays on the left of every segment */
    ({ 1: () => seg(l(), bt()), 2: () => seg(bt(), r()), 3: () => seg(l(), r()), 4: () => seg(r(), t()),
       5: () => { seg(l(), t()); seg(r(), bt()); }, 6: () => seg(bt(), t()), 7: () => seg(l(), t()), 8: () => seg(t(), l()),
       9: () => seg(t(), bt()), 10: () => { seg(t(), r()); seg(bt(), l()); }, 11: () => seg(t(), r()), 12: () => seg(r(), l()),
       13: () => seg(r(), bt()), 14: () => seg(bt(), l()) })[n]();
  }
  const loops = [];
  while (next.size) {
    const start = next.keys().next().value, pts = [];
    let k = start;
    while (next.has(k)) { const q = next.get(k); next.delete(k); pts.push(q); k = key(...q); }
    if (pts.length < 8) continue;
    const m = smooth(pts.map(q => p.mm((q[0] - 1) * step, (q[1] - 1) * step)));
    let A = 0;
    m.forEach((q, i) => { const r = m[(i + 1) % m.length]; A += q[0] * r[1] - r[0] * q[1]; });
    if (Math.abs(A / 2) >= minArea) loops.push({ pts: thin(m, 0.02), area: A / 2 });
  }
  return loops.sort((a, b) => Math.abs(b.area) - Math.abs(a.area));
}
function smooth(p) {
  for (let k = 0; k < 2; k++) p = p.map((q, i) => {
    const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length];
    return [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4];
  });
  return p;
}
/* drop points that sit on a straight line */
function thin(p, tol) {
  const keep = new Uint8Array(p.length), stack = [[0, p.length - 1]];
  keep[0] = keep[p.length - 1] = 1;
  while (stack.length) {
    const [a, b] = stack.pop(), [ax, ay] = p[a], dx = p[b][0] - ax, dy = p[b][1] - ay, n = Math.hypot(dx, dy);
    let far = 0, at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = n < 1e-6 ? Math.hypot(p[i][0] - ax, p[i][1] - ay) : Math.abs((p[i][0] - ax) * dy - (p[i][1] - ay) * dx) / n;
      if (d > far) { far = d; at = i; }
    }
    if (far > tol) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return p.filter((_, i) => keep[i]);
}
const inside = (pt, poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
};

/* ── flat metal pieces: hands ──────────────────────────── */
export async function cutout(src, depth = 0.22) {
  const p = await readPhoto(src, 1680), loops = outlines(p, 0.12), g = new T.Group();
  if (!loops.length) return g;
  const sign = Math.sign(loops[0].area), front = new T.MeshStandardMaterial({ map: photoTexture(p), roughness: 0.32, metalness: 0.45 });
  const side = new T.MeshStandardMaterial({ color: sampleColor(p), roughness: 0.3, metalness: 0.7 });
  const solids = loops.filter(l => Math.sign(l.area) === sign), holes = loops.filter(l => Math.sign(l.area) !== sign);
  solids.forEach(l => {
    const sh = new T.Shape(l.pts.map(q => new T.Vector2(...q)));
    holes.filter(h => inside(h.pts[0], l.pts)).forEach(h => sh.holes.push(new T.Path(h.pts.map(q => new T.Vector2(...q)))));
    const geo = new T.ExtrudeGeometry(sh, { depth, bevelEnabled: false });
    photoUV(geo, p);
    g.add(new T.Mesh(geo, [front, side]));
  });
  return g;
}
function photoUV(geo, p) {
  const P = geo.attributes.position, uv = [];
  for (let i = 0; i < P.count; i++) uv.push(0.5 + P.getX(i) * p.s / p.w, 0.5 + P.getY(i) * p.s / p.h);
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
}

/* ── cases ─────────────────────────────────────────────── */
/* returns the measured opening, body half width and crown so the caller can
   add a back, a crystal and a crown */
export async function caseRelief(src, { top, bottom, dialZ }) {
  const p = await readPhoto(src, 1680);
  /* the crown is whatever sticks out further on the right than on the left */
  let left = 0;
  for (let y = 0; y < p.h; y += 2) for (let x = 0; x < p.w / 2; x += 2)
    if (p.alpha(x, y) > 128) { left = Math.max(left, -p.mm(x, y)[0]); break; }
  const edge = left + 0.15;
  let cy0 = 99, cy1 = -99, cx = edge;
  for (let y = 0; y < p.h; y += 2) for (let x = Math.ceil(p.w / 2 + edge * p.s); x < p.w; x += 2)
    if (p.alpha(x, y) > 128) { const m = p.mm(x, y); if (Math.abs(m[1]) < 9) { cx = Math.max(cx, m[0]); cy0 = Math.min(cy0, m[1]); cy1 = Math.max(cy1, m[1]); } }
  const crown = cx - edge > 0.5 ? { x: edge, len: cx - edge, y: (cy0 + cy1) / 2, r: clamp((cy1 - cy0) / 2, 1.5, 4.5) } : null;
  const own = (x, y) => x <= edge || Math.abs(y) > 9;

  const loops = outlines(p, 1.5, own);
  if (!loops.length) throw new Error("no outline in " + src);
  const outer = loops[0], hole = loops.find(l => l !== outer && Math.sign(l.area) !== Math.sign(outer.area) && inside([0, 0], l.pts));
  const open = hole ? Math.sqrt(Math.abs(hole.area) / Math.PI) : 13.65;
  const tall = Math.max(...outer.pts.map(q => Math.abs(q[1])));

  /* distance to the outer edge, for a softened rim */
  const st = 2 * p.w / 840, gw = Math.floor(p.w / st), gh = Math.floor(p.h / st), D = new Float32Array(gw * gh), cell = st / p.s;
  const solid = (i, j) => { const x = Math.round(i * st), y = Math.round(j * st), m = p.mm(x, y); return own(...m) && (p.alpha(x, y) > 128 || Math.hypot(...m) < open + 0.4); };
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) D[j * gw + i] = solid(i, j) ? 99 : 0;
  const relax = (i, j, a, b, w) => { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < gw && y < gh) D[j * gw + i] = Math.min(D[j * gw + i], D[y * gw + x] + w); };
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { relax(i, j, -1, 0, 1); relax(i, j, 0, -1, 1); relax(i, j, -1, -1, 1.41); relax(i, j, 1, -1, 1.41); }
  for (let j = gh - 1; j >= 0; j--) for (let i = gw - 1; i >= 0; i--) { relax(i, j, 1, 0, 1); relax(i, j, 0, 1, 1); relax(i, j, 1, 1, 1.41); relax(i, j, -1, 1, 1.41); }

  const rim = top - 0.45, bend = y => {                     /* lugs curve down past the body */
    const t = clamp((Math.abs(y) - tall * 0.3) / (tall * 0.7), 0, 1);
    return t * t * t * 6.6;
  };
  const topAt = (x, y, d) => {
    const r = Math.hypot(x, y);
    const up = clamp((r - open) / 1.9, 0, 1), ease = up * up * (3 - 2 * up);        /* rises from the dial to the rim */
    if (up < 1) return dialZ + 0.1 + (rim - dialZ - 0.1) * ease;
    const fall = Math.max(0, r - open - 1.9), q = clamp(fall / 2.6, 0, 1), dome = fall * fall / (fall + 2) * 0.5;   /* eases in, so no hard ring */
    const soft = d < 1.2 ? 0.35 * Math.pow(1 - d / 1.2, 2) : 0;
    return rim - Math.min(dome, 2.6) - bend(y) * 0.95 * q * q * (3 - 2 * q) - soft;
  };
  const botAt = (x, y) => bottom + 1.2 - Math.min(1.1, bend(y) * 0.2);

  const faces = z => {
    const pos = [], idx = [], id = new Int32Array(gw * gh).fill(-1);
    const near = (i, j) => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = Math.round((i + a) * st), y = Math.round((j + b) * st); if (p.alpha(x, y) > 20 && own(...p.mm(x, y))) return true; } return false; };
    for (let j = 1; j < gh - 1; j++) for (let i = 1; i < gw - 1; i++) if (near(i, j)) {
      const m = p.mm(i * st, j * st);
      id[j * gw + i] = pos.length / 3; pos.push(m[0], m[1], z(m[0], m[1], D[j * gw + i] * cell));
    }
    for (let j = 1; j < gh - 1; j++) for (let i = 1; i < gw - 1; i++) {
      const a = id[j * gw + i], b = id[j * gw + i + 1], c = id[(j + 1) * gw + i + 1], d = id[(j + 1) * gw + i];
      if (a >= 0 && b >= 0 && c >= 0 && d >= 0) idx.push(a, d, c, a, c, b);
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); photoUV(g, p); g.computeVertexNormals();
    return g;
  };
  /* rub the crown out of the photo before using it */
  const x2 = p.canvas.getContext("2d");
  if (crown) x2.clearRect(p.w / 2 + edge * p.s, p.h / 2 - 9 * p.s, p.w, 18 * p.s);
  const color = sampleColor(p, (x, y) => Math.hypot(x, y) > open + 1.5);
  const g = new T.Group(), map = photoTexture(p);
  const face = new T.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.3, metalness: 0.5 });
  const metal = new T.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.95, side: T.DoubleSide });
  const under = new T.MeshStandardMaterial({ color, alphaMap: null, map, alphaTest: 0.5, roughness: 0.4, metalness: 0.9, side: T.DoubleSide });
  g.add(new T.Mesh(faces(topAt), face), new T.Mesh(faces(botAt), under));
  loops.forEach(l => {
    const pos = [], n = l.pts.length;
    for (let i = 0; i <= n; i++) {
      const [x, y] = l.pts[i % n], hol = l === hole;
      pos.push(x, y, (hol ? dialZ + 0.1 : topAt(x, y, 0)), x, y, hol ? dialZ - 0.2 : botAt(x, y));
    }
    const idx = [];
    for (let i = 0; i < n; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
    const w = new T.BufferGeometry();
    w.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    w.setIndex(idx); w.computeVertexNormals();
    g.add(new T.Mesh(w, metal));
  });
  return { group: g, open, half: left, tall, crown, color, metal };
}

/* ── straps and bracelets ──────────────────────────────── */
/* reads one half of a strap photo (dir 1 = above the case, -1 = below):
   where it starts, how wide it is along its length, and a texture that
   carries on past the edge of the photo by mirroring its last stretch */
export async function strapPhoto(src, dir, length, patch = 13) {
  const p = await readPhoto(src, 1680), mid = p.h / 2, rows = [];
  const row = d => {
    const y = Math.round(mid - dir * d * p.s); let a = -1, b = -1;
    if (y < 0 || y >= p.h) return null;
    for (let x = 0; x < p.w; x++) if (p.alpha(x, y) > 128) { if (a < 0) a = x; b = x; }
    return a < 0 ? null : [a, b];
  };
  let start = null, end = 0;
  for (let d = 8; d < 47.4; d += 0.1) { const r = row(d); if (r) { if (start === null) start = d; end = d; rows.push([d, (r[1] - r[0]) / p.s]); } }
  if (start === null) return null;
  if (start < 9) start = 18.5;                              /* one-piece strap: it runs behind the case */
  const span = end - start, loopLen = Math.min(patch, span * 0.6);
  const width = s => {
    const d = Math.min(start + s, end - 0.3), i = clamp(Math.round((d - rows[0][0]) / 0.1), 0, rows.length - 1);
    let w = 0, n = 0;
    for (let k = -4; k <= 4; k++) if (rows[i + k]) { w += rows[i + k][1]; n++; }
    return w / n;
  };
  const wide = Math.max(...rows.filter(r => r[0] >= start).map(r => r[1]));
  const c = document.createElement("canvas"), S = 12;
  c.width = Math.ceil(wide * S); c.height = Math.ceil(length * S);
  const x = c.getContext("2d");
  for (let i = 0; i < c.height; i++) {
    let s = i / S;
    if (s > span - 0.4) { const over = (s - span + 0.4) % (2 * loopLen); s = span - 0.4 - (over > loopLen ? 2 * loopLen - over : over); }
    const r = row(start + s), y = Math.round(mid - dir * (start + s) * p.s);
    if (r) x.drawImage(p.canvas, r[0] + 1, y, Math.max(1, r[1] - r[0] - 1), 1, 0, i, c.width, 1);
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8; map.flipY = false;
  return { start, width, map, length };
}

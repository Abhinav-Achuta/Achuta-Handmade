/* ACHUTA HANDMADE — turns a picture into a part (owner tool).
   Picture → background removed → sized and centred on the shared canvas →
   parts/<id>.png plus an entry in js/parts-data.js.
   See README, "Adding a part". */
import { create, HAND_SHAPES } from "../js/watch3d.js";
import { PX_PER_MM, sampleColor } from "../js/photo3d.js";
import { addPart, allow, check, entryText } from "./catalog-edit.js";

const $ = id => document.getElementById(id);
const DEG = Math.PI / 180, W = 1260, H = 1680, PX = W / 840 * PX_PER_MM;      /* exported picture */
const MAX_PARTS = 30;                                                          /* build codes hold 30 choices per list */

const KINDS = {
  case:     { name: "Case", prefix: "case", tip: "Straight from the front, crown on the right, no strap.",
    help: "Use a front-on picture with nothing in the dial opening if you can. One picture can’t show the side, so 3D guesses it from the outline and the thickness you enter." },
  band:     { name: "Strap", prefix: "band", tip: "Any clear picture of the strap.",
    help: "Leather, rubber and fabric straps are drawn cleanly, and the picture sets their colour. For a metal bracelet, use a front-on picture of the piece above and below the case." },
  dial:     { name: "Dial", prefix: "dial", tip: "Straight from the front, no hands.",
    help: "Dials work best: a sharp, front-on picture is all it takes." },
  handset:  { name: "Hands", prefix: "hs", tip: "One hand per picture, laid flat. Start with the hour hand.",
    help: "Add one picture of the hour hand and one of the minute hand. If the hands overlap in the seller’s picture, choose a drawn shape instead." },
  seconds:  { name: "Seconds hand", prefix: "sec", tip: "The hand on its own, laid flat.",
    help: "The longer end is placed at 12. Use the size and turn sliders if the centre hole isn’t on the cross." },
  gmthand:  { name: "GMT hand", prefix: "gmt", tip: "The hand on its own, laid flat.", help: "Offered only with a GMT movement." },
  movement: { name: "Movement", prefix: "mov", tip: "The dial side, straight from the front.",
    help: "Use the side with the date ring. It shows behind open dials and in the exploded view." }
};
let kind = "dial", slot = 0, tab = "edit";
/* one layer per picture; hands have two */
let layers = [], erasing = false, three = null, urls = [];

function newLayer(img) {
  const k = Math.min(1, 1500 / Math.max(img.width, img.height)), c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  /* px, py = the point of the picture that sits on the watch centre */
  return { src: c, cut: null, rubbed: [], tol: 28, holes: kind === "case" || kind === "band", punch: false, px: c.width / 2, py: c.height / 2, k: 1, base: 1, rot: 0, dx: 0, dy: 0 };
}

/* ── background removal ────────────────────────────────── */
/* spreads in from the edges over anything close to the background colour */
function removeBackground(L) {
  const w = L.src.width, h = L.src.height, out = document.createElement("canvas");
  out.width = w; out.height = h;
  const x = out.getContext("2d", { willReadFrequently: true });
  x.drawImage(L.src, 0, 0);
  const im = x.getImageData(0, 0, w, h), d = im.data, n = w * h;
  let clear = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 20) clear++;
  L.hadAlpha = clear > n * 0.02;
  if (!L.hadAlpha && L.tol > 0) {
    const edge = [[], [], []];
    const take = i => { for (let k = 0; k < 3; k++) edge[k].push(d[i * 4 + k]); };
    for (let i = 0; i < w; i += 3) { take(i); take((h - 1) * w + i); }
    for (let j = 0; j < h; j += 3) { take(j * w); take(j * w + w - 1); }
    const bg = edge.map(a => a.sort((p, q) => p - q)[a.length >> 1]), tol = L.tol * 1.5;
    const far = i => Math.hypot(d[i * 4] - bg[0], d[i * 4 + 1] - bg[1], d[i * 4 + 2] - bg[2]);
    const mask = new Uint8Array(n), stack = new Int32Array(n);              /* 1 = background */
    const flood = (seeds, limit) => {
      let top = 0, count = 0;
      seeds.forEach(i => { if (!mask[i] && far(i) <= limit) { mask[i] = 1; stack[top++] = i; } });
      while (top) {
        const i = stack[--top], a = i % w; count++;
        const go = j => { if (!mask[j] && far(j) <= limit) { mask[j] = 1; stack[top++] = j; } };
        if (a) go(i - 1); if (a < w - 1) go(i + 1); if (i >= w) go(i - w); if (i < n - w) go(i + w);
      }
      return count;
    };
    const rim = [];
    for (let i = 0; i < w; i++) rim.push(i, (h - 1) * w + i);
    for (let j = 0; j < h; j++) rim.push(j * w, j * w + w - 1);
    flood(rim, tol);
    if (L.holes) {                                                          /* closed-off patches of plain background */
      const strict = tol * 0.45, seen = new Uint8Array(n);
      for (let s = 0; s < n; s += 7) if (!mask[s] && !seen[s] && far(s) <= strict) {
        let top = 0; const patch = []; stack[top++] = s; seen[s] = 1;
        while (top) {
          const i = stack[--top], a = i % w; patch.push(i);
          const go = j => { if (!seen[j] && !mask[j] && far(j) <= strict) { seen[j] = 1; stack[top++] = j; } };
          if (a) go(i - 1); if (a < w - 1) go(i + 1); if (i >= w) go(i - w); if (i < n - w) go(i + w);
        }
        if (patch.length > n * 0.004) patch.forEach(i => { mask[i] = 1; });
      }
    }
    /* soften: alpha from how much of each pixel's neighbourhood is part */
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      let s = 0, c = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const p = i + a, q = j + b;
        if (p < 0 || q < 0 || p >= w || q >= h) continue;
        c++; s += mask[q * w + p] ? 0 : 1;
      }
      const f = s / c, o = (j * w + i) * 4 + 3;
      d[o] = Math.round(d[o] * Math.min(1, Math.max(0, (f - 0.45) / 0.5)));
    }
    x.putImageData(im, 0, 0);
  }
  x.globalCompositeOperation = "destination-out";
  L.rubbed.forEach(r => { x.beginPath(); x.arc(r[0], r[1], r[2], 0, 7); x.fill(); });
  x.globalCompositeOperation = "source-over";
  L.cut = out;
}

/* ── placing the part ──────────────────────────────────── */
const HANDS = [{ len: 8.9, turn: -57 }, { len: 12.6, turn: 51 }];              /* ten past ten, like every photo on the site */
function solidPixels(L, step = 2) {
  const w = L.cut.width, h = L.cut.height, d = L.cut.getContext("2d").getImageData(0, 0, w, h).data, pts = [];
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) if (d[(y * w + x) * 4 + 3] > 128) pts.push([x, y]);
  return pts;
}
/* L.k is a size factor on top of the automatic size, so the slider starts in the middle */
function autoFit(L) {
  const pts = solidPixels(L);
  L.k = 1; L.dx = L.dy = 0; L.rot = 0; L.fitted = "";
  if (pts.length < 40) return;
  let x0 = 1e9, x1 = 0, y0 = 1e9, y1 = 0;
  pts.forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const put = (px, py, pxPerMm) => { L.px = px; L.py = py; L.base = PX / pxPerMm; };

  if (kind === "dial") put(cx, cy, Math.max(x1 - x0, y1 - y0) / 26.9);         /* 26.9 mm on the shared canvas, as the existing dials */
  else if (kind === "movement") { const r = (y1 - y0) / 2; put(x0 + r, cy, r / 14.68); }
  else if (kind === "band") put(cx, cy, (x1 - x0) / 20);
  else if (kind === "case") {
    /* a clear opening gives both the centre and the size */
    const w = L.cut.width, h = L.cut.height, d = L.cut.getContext("2d").getImageData(0, 0, w, h).data;
    const clear = (x, y) => d[(Math.round(y) * w + Math.round(x)) * 4 + 3] < 128;
    let hx = cx, hy = cy, r = 0;
    for (let t = 0; t < 4 && clear(hx, hy); t++) {
      const ray = (a, b) => { let s = 0; while (s < w + h && hx + a * s > 0 && hy + b * s > 0 && hx + a * s < w - 1 && hy + b * s < h - 1 && clear(hx + a * s, hy + b * s)) s++; return s; };
      const l = ray(-1, 0), g = ray(1, 0), u = ray(0, -1), b = ray(0, 1);
      hx += (g - l) / 2; hy += (b - u) / 2; r = (l + g + u + b) / 4;
    }
    const wide = x1 - x0;
    if (r > wide * 0.2 && r < wide * 0.49) { put(hx, hy, r / 13.65); L.fitted = "opening"; L.punch = false; }
    else { put(x0 + (y1 - y0) * 0.41, cy, (y1 - y0) / 46.5); L.fitted = "outline"; L.punch = true; }
  } else {
    /* a long thin hand: stand it up, find its hub (the widest spot), point the long side at 12 */
    let mx = 0, my = 0, a = 0, b = 0, c = 0;
    pts.forEach(([x, y]) => { mx += x; my += y; }); mx /= pts.length; my /= pts.length;
    pts.forEach(([x, y]) => { a += (x - mx) ** 2; b += (x - mx) * (y - my); c += (y - my) ** 2; });
    const t = 0.5 * Math.atan2(2 * b, a - c), ux = Math.cos(t), uy = Math.sin(t), bins = new Map();
    let lo = 1e9, hi = -1e9;
    pts.forEach(([x, y]) => {
      const s = (x - mx) * ux + (y - my) * uy, v = -(x - mx) * uy + (y - my) * ux, q = Math.round(s / 3);
      lo = Math.min(lo, s); hi = Math.max(hi, s);
      const e = bins.get(q) || [v, v]; bins.set(q, [Math.min(e[0], v), Math.max(e[1], v)]);
    });
    const L2 = hi - lo;
    const near = (from, to) => { let best = -1, at = from, mid = 0; bins.forEach((e, q) => { const s = q * 3; if (s >= from && s <= to && e[1] - e[0] > best) { best = e[1] - e[0]; at = s; mid = (e[0] + e[1]) / 2; } }); return { w: best, s: at, v: mid }; };
    const part = kind === "handset" ? 0.22 : 0.42, A = near(lo, lo + L2 * part), B = near(hi - L2 * part, hi), hub = A.w >= B.w ? A : B;
    const tipUp = hub === A ? 1 : -1, len = hub === A ? hi - hub.s : hub.s - lo;
    const want = kind === "handset" ? HANDS[layers.indexOf(L)].len : kind === "gmthand" ? 12.4 : 12.4;
    put(mx + hub.s * ux - hub.v * uy, my + hub.s * uy + hub.v * ux, len / want);
    const ang = Math.atan2(uy * tipUp, ux * tipUp) / DEG;                      /* picture angle of the tip; straight up is -90 */
    L.upright = -90 - ang;
  }
}
function turnOf(L) {
  const i = layers.indexOf(L);
  return (L.upright || 0) + L.rot + (kind === "handset" ? HANDS[i].turn : kind === "gmthand" ? 128 : 0);
}
function paint(x, w) {                       /* draws every layer on a canvas w px wide, 3:4 */
  const f = w / W;
  layers.forEach(L => {
    if (!L || !L.cut) return;
    x.save();
    x.translate(w / 2 + L.dx * f, w * 2 / 3 + L.dy * f);
    x.rotate(turnOf(L) * DEG);
    x.scale(L.base * L.k * f, L.base * L.k * f);
    x.imageSmoothingQuality = "high";
    x.drawImage(L.cut, -L.px, -L.py);
    x.restore();
    if (kind === "case" && L.punch) {
      x.save(); x.globalCompositeOperation = "destination-out";
      x.beginPath(); x.arc(w / 2, w * 2 / 3, 13.65 * PX * f, 0, 7); x.fill(); x.restore();
    }
  });
}
function drawn() { return (kind === "band" || kind === "handset") && $("make").value !== "photo"; }
function flat() {                             /* the finished picture for parts/ */
  if (drawn()) return three.snapshot(kind === "band" ? "strap" : "hands", W);
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  paint(c.getContext("2d"), W);
  return c;
}

/* ── editor ────────────────────────────────────────────── */
const VIEW = () => kind === "band" ? H : 58 * PX;                              /* how much of the canvas the editor shows */
function drawEditor() {
  const c = $("edit"), x = c.getContext("2d"), S = c.width, v = VIEW(), z = S / v;
  x.clearRect(0, 0, S, S);
  x.save();
  x.translate(S / 2 - W / 2 * z, S / 2 - H / 2 * z); x.scale(z, z);
  const layer = document.createElement("canvas"); layer.width = W; layer.height = H; paint(layer.getContext("2d"), W);
  x.drawImage(layer, 0, 0);
  x.translate(W / 2, H / 2);
  /* template */
  x.strokeStyle = "rgba(217,179,108,.9)"; x.lineWidth = 1.5 / z; x.setLineDash([7 / z, 6 / z]);
  const ring = r => { x.beginPath(); x.arc(0, 0, r * PX, 0, 7); x.stroke(); };
  if (kind === "dial") ring(13.45); else if (kind === "movement") ring(14.68); else ring(13.65);
  if (kind === "band") { x.strokeRect(-10 * PX, -47 * PX, 20 * PX, 28 * PX); x.strokeRect(-10 * PX, 19 * PX, 20 * PX, 28 * PX); }
  x.setLineDash([]);
  x.beginPath(); x.moveTo(-1.5 * PX, 0); x.lineTo(1.5 * PX, 0); x.moveTo(0, -1.5 * PX); x.lineTo(0, 1.5 * PX); x.stroke();
  x.restore();
}
function toPicture(e, L) {                    /* pointer → pixel in the layer's own picture */
  const c = $("edit"), r = c.getBoundingClientRect(), z = VIEW() / r.width;
  const X = (e.clientX - r.left - r.width / 2) * z - L.dx, Y = (e.clientY - r.top - r.height / 2) * z - L.dy;
  const a = -turnOf(L) * DEG, s = L.base * L.k;
  return [(X * Math.cos(a) - Y * Math.sin(a)) / s + L.px, (X * Math.sin(a) + Y * Math.cos(a)) / s + L.py];
}
let drag = null;
$("edit").addEventListener("pointerdown", e => {
  const L = layers[slot]; if (!L) return;
  $("edit").setPointerCapture(e.pointerId);
  drag = { x: e.clientX, y: e.clientY, dx: L.dx, dy: L.dy };
  if (erasing) rub(e, L);
});
$("edit").addEventListener("pointermove", e => {
  const L = layers[slot]; if (!drag || !L) return;
  if (erasing) return rub(e, L);
  const z = VIEW() / $("edit").getBoundingClientRect().width;
  L.dx = drag.dx + (e.clientX - drag.x) * z; L.dy = drag.dy + (e.clientY - drag.y) * z;
  changed();
});
["pointerup", "pointercancel"].forEach(t => $("edit").addEventListener(t, () => { drag = null; measure(); }));
function rub(e, L) {
  const p = toPicture(e, L), r = 0.8 * PX / (L.base * L.k);
  L.rubbed.push([p[0], p[1], r]);
  const x = L.cut.getContext("2d");
  x.globalCompositeOperation = "destination-out"; x.beginPath(); x.arc(p[0], p[1], r, 0, 7); x.fill(); x.globalCompositeOperation = "source-over";
  changed();
}
function changed() { drawEditor(); }

async function measure() {
  const L = layers[slot], m = $("measure");
  if (!L || !L.cut) { m.textContent = ""; return; }
  let t = L.hadAlpha ? "Your picture already has a clear background, so nothing was removed. " : "";
  if (kind === "case") {
    const pts = solidPixels(L, 4), s = L.base * L.k / PX;
    let left = 0, up = 1e9, dn = -1e9;
    pts.forEach(([x, y]) => { left = Math.max(left, L.px - x); up = Math.min(up, y); dn = Math.max(dn, y); });
    t += "At this size the case measures " + (left * 2 * s).toFixed(1) + " mm wide and " + ((dn - up) * s).toFixed(1) + " mm lug to lug. Check that against the seller’s page.";
    if (L.fitted === "outline") t += " The dial opening wasn’t clear, so I’ve cut a standard one: line up the ring by hand.";
  } else if (kind === "dial") t += "The dial should fill the dashed ring exactly.";
  else if (kind === "band") t += "Line the two pieces up with the dashed boxes.";
  else if (kind !== "movement") t += "The hole in the hand should sit on the cross.";
  m.textContent = t;
}
function syncTune() {
  const L = layers[slot];
  $("drop").hidden = !!L || drawn() && kind === "handset";
  $("f-tune").hidden = !L || (drawn() && kind === "band");
  if (!L) return;
  $("tol").value = L.tol; $("holes").checked = L.holes; $("punch").checked = L.punch;
  $("scale").value = Math.log(L.k) / Math.log(2) * 100; $("rot").value = L.rot;
}
$("tol").addEventListener("change", e => { const L = layers[slot]; L.tol = +e.target.value; removeBackground(L); autoFit(L); syncTune(); changed(); measure(); });
$("holes").addEventListener("change", e => { const L = layers[slot]; L.holes = e.target.checked; removeBackground(L); autoFit(L); syncTune(); changed(); measure(); });
$("punch").addEventListener("change", e => { layers[slot].punch = e.target.checked; changed(); });
$("scale").addEventListener("input", e => { layers[slot].k = Math.pow(2, e.target.value / 100); changed(); measure(); });
$("rot").addEventListener("input", e => { layers[slot].rot = +e.target.value; changed(); });
$("fit").addEventListener("click", () => { autoFit(layers[slot]); syncTune(); changed(); measure(); });
$("repick").addEventListener("click", () => { $("file").value = ""; $("file").click(); });
$("erase").addEventListener("click", () => { erasing = !erasing; $("erase").setAttribute("aria-pressed", erasing); $("edit").classList.toggle("is-erase", erasing); });

async function takeFile(f) {
  if (!f) return;
  say(""); result("");
  const img = new Image(), u = URL.createObjectURL(f);
  try { img.src = u; await img.decode(); } catch (e) { return say("That file isn’t a picture this browser can open. Save it as PNG or JPG and try again."); } finally { setTimeout(() => URL.revokeObjectURL(u), 2000); }
  const L = newLayer(img);
  layers[slot] = L;
  removeBackground(L); autoFit(L);
  if (Math.max(img.width, img.height) < 500) say("This picture is small (" + img.width + " × " + img.height + "). It will work, but it will look soft up close.");
  if (kind === "band") $("tone").value = colourOf(L);
  $("swatch").value = colourOf(L);
  syncTune(); changed(); measure();
  if (kind === "handset" && !layers[1 - slot]) say((slot ? "Now add the hour hand." : "Now add the minute hand."));
  if (tab !== "edit") show(tab);
}
function colourOf(L) {
  const w = L.cut.width, h = L.cut.height, d = L.cut.getContext("2d").getImageData(0, 0, w, h).data;
  return sampleColor({ w, h, data: d, mm: () => [0, 0] });
}
$("file").addEventListener("change", e => takeFile(e.target.files[0]));
["dragover", "dragleave", "drop"].forEach(t => $("pane-edit").addEventListener(t, e => {
  e.preventDefault(); $("drop").classList.toggle("is-over", t === "dragover");
  if (t === "drop") takeFile(e.dataTransfer.files[0]);
}));
document.addEventListener("paste", e => { const f = [...e.clipboardData.files][0]; if (f) takeFile(f); });
function say(t) { $("work-msg").textContent = t; }

/* ── previews ──────────────────────────────────────────── */
const find = (cat, id) => PARTS[cat].find(p => p.id === id);
function model() {
  if (kind === "case") return { thick: +$("thick").value || 11 };
  if (!drawn()) return undefined;
  if (kind === "handset") return { shape: $("shape").value, metal: metalName($("tone").value) };
  const m = { kind: $("make").value, color: $("tone").value };
  if (m.kind === "nato" && $("stripes").checked) m.stripe = $("stripe").value;
  if (m.kind === "leather" && !$("rivets").checked) m.rivets = false;
  return m;
}
/* use the site's own metals when the colour is close to one */
const NAMED = { steel: "#d5d7da", rose: "#d79a70", gold: "#dcb252", onyx: "#121212" };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function metalName(hex) {
  const a = rgb(hex);
  for (const k in NAMED) if (Math.hypot(...rgb(NAMED[k]).map((v, i) => v - a[i])) < 40) return k;
  return hex;
}
function testBuild(img) {
  const p = { id: "new-" + kind, name: $("name").value, img, model: model(), specs: {} };
  const chosen = [...document.querySelectorAll("#fits input:checked")].map(i => i.value)[0];
  const vh = $("family").value === "vh" && (kind === "handset" || kind === "seconds");
  const b = {
    case: find("case", kind === "band" && chosen || "case-field-nmk912-steel"),
    band: find("band", kind === "case" && chosen || "band-leather-lightbrown"),
    movement: find("movement", vh ? "mov-vh31" : kind === "gmthand" ? "mov-nh34" : "mov-nh38"),
    dial: find("dial", "dial-khaki-field-black"), handset: find("handset", vh ? "hs-baton-silver-vh31" : "hs-baton-steel"),
    secondsImg: vh ? "../parts/sec-silver-baton-vh31.png" : "../parts/sec-thin-steel.png"
  };
  ["case", "band", "movement", "dial", "handset"].forEach(k => { b[k] = { ...b[k], img: "../" + b[k].img }; });
  if (kind === "gmthand") b.gmthand = p;
  else if (kind === "seconds") b.secondsImg = img;
  else {
    if (kind === "movement") { p.windows = $("calendar").value.split(",").filter(Boolean); p.bps = +$("bps").value; b.gmthand = p.windows.includes("gmt") ? PARTS.gmthand[0] : null; b.datewheel = PARTS.datewheel[0]; p.specs.mov_brand = $("family").value; }
    b[kind] = p;
  }
  return b;
}
const blobOf = c => new Promise(ok => c.toBlob(ok, "image/png"));
function ready() {
  if (drawn()) return true;
  if (kind === "handset" ? !(layers[0] && layers[1]) : !layers[0]) { say(kind === "handset" ? "Add a picture of each hand first." : "Add a picture first."); return false; }
  return true;
}
async function getThree() {
  if (!three) { three = create($("three")); }
  return three;
}
/* builds the 3D watch with the new part and returns the finished picture */
async function render() {
  const t = await getThree();
  let c = null;
  if (!drawn()) c = flat();
  if (c) urls.push(URL.createObjectURL(await blobOf(c)));
  await t.setBuild(testBuild(c ? urls[urls.length - 1] : ""));
  if (!c) { c = flat(); urls.push(URL.createObjectURL(await blobOf(c))); }
  return { canvas: c, url: urls[urls.length - 1] };
}
async function show(name) {
  if (name !== "edit" && !ready()) name = "edit";
  tab = name;
  document.querySelectorAll("[data-tab]").forEach(b => b.setAttribute("aria-pressed", b.dataset.tab === name));
  ["edit", "photo", "3d"].forEach(k => { $("pane-" + k).hidden = k !== name; });
  if (name === "edit") { if (three) three.stop(); drawEditor(); return; }
  try {
    const r = await render();
    if (name === "3d") { three.start(); three.setView("angle"); }
    else {
      three.stop();
      const b = testBuild(r.url), src = [b.band.img, b.movement.img, b.dial.img, b.gmthand && b.gmthand.img, b.handset.img, b.secondsImg, b.case.img];
      $("stackup").replaceChildren(...src.map((s, i) => { if (!s && ![0, 4].includes(i)) return null; const im = new Image(); im.alt = ""; im.src = s || r.url; return im; }).filter(Boolean));
    }
  } catch (e) { console.error(e); say("The preview failed: " + e.message + ". Check that the outline is clean on the Picture tab."); }
}
document.querySelectorAll("[data-tab]").forEach(b => b.addEventListener("click", () => { say(""); show(b.dataset.tab); }));
document.querySelectorAll("[data-view]").forEach(b => b.addEventListener("click", () => three.setView(b.dataset.view)));

/* ── the form ──────────────────────────────────────────── */
function setKind(k) {
  kind = k; slot = 0; layers = []; erasing = false;
  $("erase").setAttribute("aria-pressed", "false"); $("edit").classList.remove("is-erase");
  $("kinds").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.kind === k));
  $("kind-help").textContent = KINDS[k].help;
  $("drop-tip").textContent = KINDS[k].tip;
  const make = $("make"); make.replaceChildren();
  if (k === "band") [["leather", "Leather, drawn"], ["rubber", "Rubber, drawn"], ["nato", "Fabric (NATO), drawn"], ["photo", "Metal bracelet, from my picture"]].forEach(o => make.append(new Option(o[1], o[0])));
  if (k === "handset") [["photo", "From my pictures"], ["shape", "A clean drawn shape"]].forEach(o => make.append(new Option(o[1], o[0])));
  $("f-make").hidden = !make.length;
  $("f-case").hidden = k !== "case";
  $("f-family").hidden = !["case", "handset", "seconds", "movement"].includes(k);
  $("family").value = k === "case" ? "both" : "nh";
  $("f-move").hidden = k !== "movement";
  $("f-dialmm").hidden = k !== "dial";
  $("f-punch").hidden = k !== "case";
  const g = $("group"); g.replaceChildren(new Option("No, it’s a new part", ""));
  const seen = new Set();
  PARTS[k].forEach(p => { if (p.group && !seen.has(p.group)) { seen.add(p.group); g.append(new Option("Yes, a colour of: " + p.name, p.group)); } });
  const fits = $("fits"); fits.replaceChildren();
  $("f-fits").hidden = !(k === "band" || k === "case");
  $("fits-label").textContent = k === "band" ? "Which cases does it fit?" : "Which straps fit it?";
  if (k === "band" || k === "case") PARTS[k === "band" ? "case" : "band"].forEach(p => {
    const l = document.createElement("label"), i = document.createElement("input");
    l.className = "check"; i.type = "checkbox"; i.value = p.id; l.append(i, " " + p.name); fits.append(l);
  });
  $("result").textContent = "";
  ["name", "url", "note", "price"].forEach(id => { $(id).value = ""; });
  $("f-swatch").hidden = true;
  document.querySelectorAll("[data-slot]").forEach(x => x.setAttribute("aria-pressed", x.dataset.slot === "0"));
  syncMake(); say("");
  show("edit");
}
function syncMake() {
  const d = drawn(), v = $("make").value;
  $("f-draw").hidden = !d;
  $("f-shape").hidden = kind !== "handset";
  $("f-rivets").hidden = v !== "leather"; $("f-stripes").hidden = v !== "nato";
  $("f-stripe").hidden = v !== "nato" || !$("stripes").checked;
  $("f-slot").hidden = kind !== "handset" || d;
  $("tone-label").textContent = kind === "handset" ? "Metal colour" : "Colour";
  if (kind === "handset" && d) $("tone").value = NAMED.steel;
  $("swatch").value = d ? $("tone").value : $("swatch").value;
  syncTune(); changed();
}
Object.keys(KINDS).forEach(k => {
  const b = document.createElement("button");
  b.type = "button"; b.className = "seg-btn"; b.dataset.kind = k; b.textContent = KINDS[k].name;
  b.addEventListener("click", () => setKind(k)); $("kinds").append(b);
});
HAND_SHAPES.forEach(s => $("shape").append(new Option(s[0].toUpperCase() + s.slice(1), s)));
$("make").addEventListener("change", () => { syncMake(); if (tab !== "edit") show(tab); else if (drawn()) show("3d"); });
["tone", "stripe", "stripes", "rivets", "shape", "thick"].forEach(id => $(id).addEventListener("change", () => {
  $("f-stripe").hidden = $("make").value !== "nato" || !$("stripes").checked;
  if (id === "tone") $("swatch").value = $("tone").value;
  if (tab !== "edit") show(tab); else if (drawn()) show("3d");
}));
$("fits").addEventListener("change", () => { if (tab !== "edit") show(tab); });
$("group").addEventListener("change", () => { $("f-swatch").hidden = !$("group").value; });
document.querySelectorAll("[data-slot]").forEach(b => b.addEventListener("click", () => {
  slot = +b.dataset.slot;
  document.querySelectorAll("[data-slot]").forEach(x => x.setAttribute("aria-pressed", x === b));
  $("drop-tip").textContent = slot ? "The minute hand on its own, laid flat." : "The hour hand on its own, laid flat.";
  syncTune(); measure(); if (tab !== "edit") show("edit");
}));

function slug(s) { return s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48); }
function entry() {
  const name = $("name").value.trim();
  if (!name) { $("name").focus(); throw new Error("Give the part a name first."); }
  let id = KINDS[kind].prefix + "-" + (slug(name) || "part"), n = 2;
  const all = Object.values(PARTS).flat().map(p => p.id), base = id;
  while (all.includes(id)) id = base + "-" + n++;
  if (PARTS[kind].length >= MAX_PARTS) throw new Error("This list already has " + MAX_PARTS + " parts, the most a build code can hold. The code format needs extending before you add more.");
  const fam = $("family").value, families = fam === "both" ? ["nh", "vh"] : fam;
  const checked = [...document.querySelectorAll("#fits input:checked")].map(i => i.value);
  if ((kind === "band" || kind === "case") && !checked.length) throw new Error(kind === "band" ? "Tick at least one case this strap fits." : "Tick at least one strap that fits this case.");
  const p = { id, price: +$("price").value || 0, name, vendor: $("vendor").value.trim() || "ACHUTA stock", url: $("url").value.trim(),
    tags: $("tags").value.split(",").map(s => s.trim()).filter(Boolean), img: "parts/" + id + ".png", model: model() };
  if ($("note").value.trim()) p.note = $("note").value.trim();
  if ($("group").value) { p.group = $("group").value; p.swatch = $("swatch").value; }
  if (kind === "case") { p.accepts = { mov_brand: families, dial_mm: { max: 28.5 } }; p.compatible = { band: checked }; }
  if (kind === "handset" || kind === "seconds") p.accepts = { mov_brand: families };
  /* the seconds hand that comes with the set: a matching thin one for its movement family */
  if (kind === "handset") p.includedSeconds = fam === "vh" ? "parts/sec-silver-baton-vh31.png" : "parts/sec-thin-steel.png";
  if (kind === "dial") p.specs = { dial_mm: +$("dialmm").value || 28.5 };
  if (kind === "movement") {
    p.windows = $("calendar").value.split(",").filter(Boolean); p.bps = +$("bps").value || 6; p.spec = p.note || name; delete p.note;
    p.specs = { mov_brand: fam === "both" ? "nh" : fam };
  }
  return { p, checked };
}
function edit(text, { p, checked }) {
  let t = addPart(text, kind, entryText(p));
  if (kind === "band") checked.forEach(c => { t = allow(t, "case", c, "band", p.id); });
  check(text, t, kind, p.id);
  return t;
}
function result(text, cls) { const r = $("result"); r.textContent = text; r.className = "result " + (cls || ""); }

/* the site folder, remembered while this page is open */
let site = null;
async function siteFolder() {
  if (site) return site;
  const d = await window.showDirectoryPicker({ id: "achuta-site", mode: "readwrite" });
  try { await (await d.getDirectoryHandle("js")).getFileHandle("parts-data.js"); await d.getDirectoryHandle("parts"); }
  catch (e) { throw new Error("That folder doesn’t have js/parts-data.js and parts in it. Choose the folder that holds index.html."); }
  return site = d;
}
async function write(dir, name, data) {
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
  await w.write(data); await w.close();
}
$("form").addEventListener("submit", async e => {
  e.preventDefault();
  if (!ready()) return result($("work-msg").textContent, "err");
  $("add").disabled = true;
  try {
    entry();                                                      /* complain about the form before asking for a folder */
    const root = await siteFolder(), js = await root.getDirectoryHandle("js");
    const before = await (await (await js.getFileHandle("parts-data.js")).getFile()).text();
    Object.assign(PARTS, new Function(before + "\n;return PARTS;")());                 /* the file on disk is the truth */
    const en = entry(), after = edit(before, en);
    const png = await blobOf((await render()).canvas);
    await write(await root.getDirectoryHandle("parts"), en.p.id + ".png", png);
    await write(js, "parts-data.js", after);
    Object.assign(PARTS, new Function(after + "\n;return PARTS;")());
    result("Added " + en.p.name + ". Refresh the builder to see it, then commit and push when you’re happy.", "ok");
  } catch (err) {
    if (err.name !== "AbortError") { console.error(err); result(err.message, "err"); }
  }
  $("add").disabled = false;
});
function save(name, blob) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
let last = {};
$("download").addEventListener("click", async () => {
  if (!ready()) return result($("work-msg").textContent, "err");
  try {
    const live = await (await fetch("../js/parts-data.js", { cache: "no-store" })).text();
    const en = entry(), after = edit(live === last.live ? last.after : live, en);     /* keep parts downloaded a moment ago */
    save(en.p.id + ".png", await blobOf((await render()).canvas));
    save("parts-data.js", new Blob([after], { type: "text/javascript" }));
    last = { live, after };
    Object.assign(PARTS, new Function(after + "\n;return PARTS;")());
    result("Two files downloaded. Move " + en.p.id + ".png into parts, and replace js/parts-data.js with the new one.", "ok");
  } catch (err) { console.error(err); result(err.message, "err"); }
});
if (!window.showDirectoryPicker) { $("add").hidden = true; $("download").className = "btn btn--gold"; $("download").textContent = "Download the files"; }
$("add-help").textContent = window.showDirectoryPicker
  ? "Choose your site folder (the one with index.html) when asked. The picture and the entry are saved into it."
  : "In Chrome or Edge this page can save straight into your site folder. In this browser you get two files to move yourself.";

setKind("dial");

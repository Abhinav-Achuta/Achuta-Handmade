/* ═══════════════════════════════════════════════════════
   ACHUTA HANDMADE — 3D watch
   Loaded by builder.js the first time someone presses "3D".
   Everything is built in code, in millimetres: x right, y towards 12,
   z towards the viewer. No model files.

   WHERE THE NUMBERS COME FROM
   Published:
     case     38 mm wide, 46.5 mm lug to lug, 11.0 mm thick with the slim
              caseback, 20 mm lugs, flat crystal (Namoki NMK912 page)
     movement 27.4 mm across, 29.36 mm with its casing ring, 5.32 mm tall,
              hand posts 1.50 / 0.89 / 0.21 mm (Caliber Corner, NH35A)
     dial     28.5 mm (js/parts-data.js)
     NATO     1.2 mm thick (CNS Watch Bands)
   Measured from the photos in parts/, scaled to the 38 mm case:
     bezel and dial opening, lug outline, crown, hand lengths and widths,
     date window, strap stripes, rivets, stitching
   Estimated (no published figure found):
     the side profile of case and lugs, crystal and leather thickness, the
     gaps between the hands, the caseback, the buckle, the movement's rear

   PARTS WITHOUT A DRAWN MODEL are built from their photo by photo3d.js, so
   a new part works in 3D as soon as it is in js/parts-data.js. A part can
   steer that with an optional model: field (README, "Adding a part"):
     case      model: { thick: 11 }                  total thickness in mm
     band      model: { kind: "leather", color: "#8f6743" }
               kind: leather | rubber | nato (plus stripe: "#...") | photo
     handset   model: { shape: "baton", metal: "steel" }   see HAND_SHAPES
   ═══════════════════════════════════════════════════════ */
import * as T from "./vendor/three.min.js";
import { PX_PER_MM, loadImage, readPhoto, outlines, sampleColor, cutout, caseRelief, strapPhoto } from "./photo3d.js";

const TAU = Math.PI * 2, DEG = Math.PI / 180;

/* ── hand-drawn models, by part id ─────────────────────── */
const CASES = { "case-field-nmk912-steel": fieldCase };
const STRAPS = {
  "band-leather-lightbrown":      { kind: "leather", color: "#8f6743" },
  "band-leather-aviator-green":   { kind: "leather", color: "#333f1b" },
  "band-leather-aviator-midnight":{ kind: "leather", color: "#32486b" },
  "band-nato-black-and-grey":     { kind: "nato", color: "#17171a", stripe: "#7e868f" }
};
const HANDSETS = {
  "hs-baton-rose":             { shape: "baton",    metal: "rose" },
  "hs-baton-steel":            { shape: "baton",    metal: "steel" },
  "hs-sword-gold":             { shape: "sword",    metal: "gold" },
  "hs-dauphine-steel":         { shape: "dauphine", metal: "steel" },
  "hs-arrow-onyx":             { shape: "arrow",    metal: "onyx" },
  "hs-baton-silver-vh31":      { shape: "stick",    metal: "steel" },
  "hs-baton-rose-gold-vh31":   { shape: "stick",    metal: "rose" },
  "hs-mercedes-silver-vh31":   { shape: "mercedes", metal: "steel" },
  "hs-field-spec-silver-vh31": { shape: "field",    metal: "steel" }
};
/* by image name, because "Included with handset" only knows the image */
const SECONDS = {
  "sec-thin-rose":              { metal: "rose" },
  "sec-thin-steel":             { metal: "steel" },
  "sec-thin-gold":              { metal: "gold" },
  "sec-lollipop":               { metal: "steel", tip: "dot" },
  "sec-signal":                 { metal: "red" },
  "sec-arrow-gold":             { metal: "gold", tip: "arrow" },
  "sec-arrow-onyx":             { metal: "onyx", tip: "arrow", lume: true },
  "sec-silver-baton-vh31":      { metal: "steel", tip: "taper" },
  "sec-rose-gold-baton-vh31":   { metal: "rose", tip: "taper" },
  "sec-mercedes-blue-vh31":     { metal: "blue", tip: "dot" },
  "sec-mercedes-red-vh31":      { metal: "red", tip: "dot" },
  "sec-mercedes-green-vh31":    { metal: "green", tip: "dot" },
  "sec-field-spec-silver-vh31": { metal: "steel", tip: "arrow" }
};
const GMT = {
  "gmt-signal-red": { metal: "red" }, "gmt-azure-steel": { metal: "blue" },
  "gmt-sunset-gold": { metal: "orange" }, "gmt-lollipop-lume": { metal: "steel", dot: true },
  "gmt-skeleton-onyx": { metal: "onyx", lume: true }
};
const DRAWN_DIALS = {
  "dial-khaki-field-black": { ground: "#100f0e", ink: "#cf8f66", inkMetal: 0.55 },
  "dial-khaki-field-white": { ground: "#ebe7dd", ink: "#1c1a18", inkMetal: 0 }
};
const imgName = src => String(src).split("/").pop().replace(/\.png.*$/, "");


/* ── small geometry helpers ────────────────────────────── */
/* a turned part: profile is [radius, z] pairs. Each run between two points
   is its own surface, so edges stay crisp. */
function turned(profile, mat, seg = 160) {
  const g = new T.Group();
  for (let i = 0; i < profile.length - 1; i++) {
    const geo = new T.LatheGeometry([profile[i], profile[i + 1]].map(p => new T.Vector2(p[0], p[1])), seg);
    geo.rotateX(Math.PI / 2);
    g.add(new T.Mesh(geo, Array.isArray(mat) ? mat[Math.min(i, mat.length - 1)] : mat));
  }
  return g;
}
/* skin a list of cross-sections. rows[i][j] = [x, y, z]. Smooth along the
   length; crisp across it unless smooth is set. */
function loft(rows, { smooth = false, caps = true, uvScale = 1 } = {}) {
  const pos = [], uv = [], idx = [], n = rows[0].length;
  const add = (p, u, v) => { pos.push(p[0], p[1], p[2]); uv.push(u, v); return pos.length / 3 - 1; };
  let len = 0; const at = rows.map((r, i) => {
    if (i) len += Math.hypot(...[0, 1, 2].map(k => r[0][k] - rows[i - 1][0][k]));
    return len * uvScale;
  });
  const around = [0];
  for (let j = 0; j < n; j++) {
    const a = rows[0][j], b = rows[0][(j + 1) % n];
    around.push(around[j] + Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * uvScale);
  }
  if (smooth) {
    rows.forEach((r, i) => { for (let j = 0; j <= n; j++) add(r[j % n], around[j], at[i]); });
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n; j++) {
      const a = i * (n + 1) + j, b = a + 1, c = a + n + 1, d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
  } else for (let j = 0; j < n; j++) {
    const s = pos.length / 3;
    rows.forEach((r, i) => { add(r[j], around[j], at[i]); add(r[(j + 1) % n], around[j + 1], at[i]); });
    for (let i = 0; i < rows.length - 1; i++) {
      const a = s + i * 2;
      idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }
  if (caps) [0, rows.length - 1].forEach(i => {
    const r = rows[i], s = pos.length / 3;
    r.forEach(p => add(p, 0, 0));
    for (let j = 1; j < n - 1; j++) i ? idx.push(s, s + j, s + j + 1) : idx.push(s, s + j + 1, s + j);
  });
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/* a hand: stations [distance from centre, half width], with a raised centre
   line so its two flanks catch the light separately */
function blade(st, h, ridge = h * 0.55) {
  const pos = [], tri = (...p) => p.forEach(q => pos.push(...q));
  for (let i = 0; i < st.length - 1; i++) {
    const [y0, w0] = st[i], [y1, w1] = st[i + 1], b = h - ridge;
    const L0 = [-w0, y0, b], L1 = [-w1, y1, b], R0 = [w0, y0, b], R1 = [w1, y1, b];
    const C0 = [0, y0, w0 ? h : b], C1 = [0, y1, w1 ? h : b];
    tri(L0, C0, C1, L0, C1, L1); tri(C0, R0, R1, C0, R1, C1);
    const l0 = [-w0, y0, 0], l1 = [-w1, y1, 0], r0 = [w0, y0, 0], r1 = [w1, y1, 0];
    tri(l0, L0, L1, l0, L1, l1); tri(R0, r0, r1, R0, r1, R1); tri(r0, l0, l1, r0, l1, r1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(new Array(pos.length / 3 * 2).fill(0), 2));
  g.computeVertexNormals();
  return g;
}
function canvas(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  return c;
}
function texture(c, color, repeat) {
  const t = new T.CanvasTexture(c);
  if (color) t.colorSpace = T.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  t.anisotropy = 8;
  return t;
}
/* repeatable noise, so a strap looks the same every time */
function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

/* ── materials ─────────────────────────────────────────── */
function streaks() {
  const r = rng(7);
  return canvas(512, 512, (x, w, h) => {
    x.fillStyle = "#808080"; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const v = 90 + r() * 90 | 0;
      x.fillStyle = `rgba(${v},${v},${v},.45)`;
      x.fillRect(r() * w, 0, 0.6 + r() * 1.1, h);
    }
  });
}
function materials() {
  const metal = (color, roughness, extra) => new T.MeshStandardMaterial({ color, metalness: 1, roughness, side: T.DoubleSide, ...extra });
  const paint = color => new T.MeshPhysicalMaterial({ color, metalness: 0.1, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  const grain = texture(streaks(), false, [6, 1]);
  return {
    polished: metal("#d7d9dc", 0.09), satin: metal("#c3c6ca", 0.36, { bumpMap: grain, bumpScale: 0.35 }),
    dark: metal("#5b5e62", 0.45), brass: metal("#c9b27a", 0.35),
    plastic: new T.MeshStandardMaterial({ color: "#3a3d38", roughness: 0.6 }),
    lume: new T.MeshStandardMaterial({ color: "#f0ead6", roughness: 0.75 }),
    steel: metal("#dfe1e4", 0.16), rose: metal("#d79a70", 0.18), gold: metal("#dcb252", 0.18),
    onyx: new T.MeshPhysicalMaterial({ color: "#121212", metalness: 0.4, roughness: 0.28, clearcoat: 0.8 }),
    red: paint("#b3271f"), blue: paint("#1f4fb0"), green: paint("#0b5d45"), orange: paint("#d5741f")
  };
}

/* ── the NMK912 field case ─────────────────────────────── */
const DIAL_Z = 1.6, CRYSTAL_TOP = 5.5, CRYSTAL_T = 1.5, BACK_Z = -5.5;
const BAR = { y: 20.7, z: -3.1 };

function fieldCase(M) {
  const body = new T.Group(), back = new T.Group(), crystal = new T.Group();

  /* bezel and dial opening: polished slope, then the angled inner ring */
  body.add(turned([
    [18.72, 2.05], [18.72, 2.3], [18.55, 2.55], [15.75, 4.95], [15.6, 5.05], [15.15, 5.05], [15.15, 3.95]
  ], M.polished));
  body.add(turned([[15.15, 3.95], [14.75, 3.9], [13.7, DIAL_Z + 0.12], [13.7, DIAL_Z - 0.05]], M.satin));
  /* middle: brushed band with polished edges, hollow inside */
  body.add(turned([[18.72, 2.05], [18.85, 1.98], [19, 1.8], [19, -3.2], [18.75, -3.65], [16.4, -4.3], [15.2, -4.3]],
    [M.polished, M.polished, M.satin, M.polished, M.satin, M.satin]));
  body.add(turned([[15.2, -4.3], [14.9, -4.3], [14.9, 1.1], [13.7, DIAL_Z - 0.05]], M.dark));

  /* lugs: outline from the photo, curving down towards the wrist */
  const st = [
    /* y, outer x, top z, bottom z */
    [5.5, 17.6, 1.7, -3.4], [9, 16.95, 1.65, -3.6], [13.2, 15.75, 1.25, -3.85],
    [17.5, 14.5, 0.05, -4.3], [20.8, 13.55, -1.75, -4.85], [22.6, 13.05, -3.3, -5.15], [23.25, 12.8, -4.3, -5.2]
  ].map(s => new T.Vector3(s[1], s[0], s[2]));
  const low = [[5.5, -3.4], [9, -3.6], [13.2, -3.85], [17.5, -4.3], [20.8, -4.85], [22.6, -5.15], [23.25, -5.2]];
  const top = new T.CatmullRomCurve3(st), bot = new T.CatmullRomCurve3(low.map(p => new T.Vector3(0, p[0], p[1])));
  const rows = [];
  for (let i = 0; i <= 36; i++) {
    const p = top.getPoint(i / 36), zb = bot.getPoint(i / 36).z, c = Math.min(0.55, (p.z - zb) * 0.35), e = Math.min(0.2, c);
    const xi = Math.max(10.1, Math.sqrt(Math.max(0, 15.5 * 15.5 - p.y * p.y)));      /* stay clear of the dial */
    rows.push([[xi, p.y, zb], [xi, p.y, p.z - e], [xi + e, p.y, p.z], [p.x - c, p.y, p.z],
      [p.x, p.y, p.z - c], [p.x, p.y, zb + e], [p.x - e, p.y, zb]]);
  }
  const lug = loft(rows);
  /* one material per long face: brushed top, polished chamfer, satin flank */
  const perFace = 36 * 6;
  [M.satin, M.polished, M.satin, M.polished, M.satin, M.polished, M.satin].forEach((m, k) => lug.addGroup(k * perFace, perFace, k));
  lug.addGroup(7 * perFace, Infinity, 7);
  const lugMats = [M.satin, M.polished, M.satin, M.polished, M.satin, M.polished, M.satin, M.polished];
  [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(s => {
    const m = new T.Mesh(lug, lugMats);
    m.scale.set(s[0], s[1], 1);
    body.add(m);
  });
  [1, -1].forEach(s => {
    const bar = new T.Mesh(new T.CylinderGeometry(0.75, 0.75, 20.2, 24), M.satin);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, s * BAR.y, BAR.z);
    body.add(bar);
  });

  body.add(makeCrown(M, 19.05, 0, 3, 1.9));
  back.add(makeBack(M, 15.9));
  crystal.add(makeCrystal(15.1));
  return { body, back, crystal };
}

/* crown at 3, coin edge */
function makeCrown(M, x, y, R, len, mat = M.polished) {
  const crown = new T.Group(), teeth = Math.round(R * 14.6), sh = new T.Shape();
  for (let i = 0; i <= teeth * 4; i++) {
    const a = i / (teeth * 4) * TAU, r = R + (i % 4 < 2 ? 0.08 : -0.08);
    i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(r, 0);
  }
  crown.add(new T.Mesh(new T.ExtrudeGeometry(sh, { depth: len, bevelEnabled: true, bevelSize: 0.16, bevelThickness: 0.2, bevelSegments: 3 }), mat));
  crown.add(turned([[R - 0.25, len + 0.2], [R - 0.45, len + 0.4], [0, len + 0.52]], mat, 64));
  crown.add(turned([[R * 0.57, -1.2], [R * 0.57, 0]], M.satin, 48));
  crown.rotation.y = Math.PI / 2;
  crown.position.set(x, y, -1.15);
  return crown;
}
/* slim screw-down back with six key slots; R = outer radius */
function makeBack(M, R) {
  const back = new T.Group(), k = R / 15.9;
  back.add(turned([[15.9, -4.3], [15.9, -4.75], [15.6, -5.05], [12.4, -5.2], [12.2, -5.35], [11.6, BACK_Z], [0, BACK_Z]].map(p => [p[0] * k, p[1]]),
    [M.polished, M.polished, M.satin, M.polished, M.polished, M.satin]));
  for (let i = 0; i < 6; i++) {
    const s = new T.Mesh(new T.BoxGeometry(2.1 * k, 1.5 * k, 0.5), M.dark);
    s.position.set(Math.cos(i * TAU / 6) * 14.4 * k, Math.sin(i * TAU / 6) * 14.4 * k, -4.92);
    s.rotation.z = i * TAU / 6 + Math.PI / 2;
    back.add(s);
  }
  return back;
}
/* the crystal only adds reflections, so it never dulls the dial */
function makeCrystal(R) {
  const glass = new T.MeshPhysicalMaterial({
    color: "#000000", roughness: 0.02, metalness: 0, specularIntensity: 0.35, opacity: 0.55,
    transparent: true, depthWrite: false, blending: T.CustomBlending,
    blendSrc: T.SrcAlphaFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor
  });
  return turned([[R, CRYSTAL_TOP - CRYSTAL_T], [R, CRYSTAL_TOP - 0.3], [R - 0.3, CRYSTAL_TOP], [0, CRYSTAL_TOP]], glass);
}
/* any other case, from its photo */
async function photoCase(part, M) {
  const thick = (part.model && part.model.thick) || 11;
  const c = await caseRelief(part.img, { top: CRYSTAL_TOP, bottom: BACK_Z, dialZ: DIAL_Z });
  const body = new T.Group(), back = new T.Group(), crystal = new T.Group();
  body.add(c.group);
  body.add(turned([[c.open + 1.6, -4.3], [c.open + 1.2, -4.3], [c.open + 1.2, 1.1], [c.open + 0.05, DIAL_Z - 0.05]], M.dark));
  if (c.crown) body.add(makeCrown(M, c.crown.x - 0.1, c.crown.y, c.crown.r, Math.max(0.6, c.crown.len - 0.4), c.metal));
  back.add(makeBack(M, Math.min(15.9, c.half - 2)));
  crystal.add(makeCrystal(c.open + 1.35));
  const k = thick / 11;                     /* thicker or thinner than the 11 mm the depths are drawn for */
  return { body, back, crystal, k };
}
/* ── dials ─────────────────────────────────────────────── */
const DIAL_R = 14.25;
function dateWindow(x, S, b) {
  const w = (b.movement.windows || []);
  const day = w.includes("daydate");
  if (!day && !w.includes("date")) return null;
  const black = /black/.test((b.datewheel || {}).id || "");
  const mm = v => v * S, W = day ? 5.8 : 3.6, H = 2.9, cx = day ? 8.6 : 9.65;
  const x0 = mm(DIAL_R + cx - W / 2), y0 = mm(DIAL_R - H / 2);
  x.fillStyle = "#a9adb3"; x.fillRect(x0 - mm(0.2), y0 - mm(0.2), mm(W + 0.4), mm(H + 0.4));
  x.fillStyle = black ? "#141414" : "#f3f0e8"; x.fillRect(x0, y0, mm(W), mm(H));
  const sh = x.createLinearGradient(0, y0, 0, y0 + mm(0.6));
  sh.addColorStop(0, "rgba(0,0,0,.4)"); sh.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = sh; x.fillRect(x0, y0, mm(W), mm(0.6));
  x.fillStyle = black ? "#f1eee6" : "#191919"; x.textAlign = "center"; x.textBaseline = "middle";
  x.font = `500 ${mm(1.95)}px Helvetica, Arial, sans-serif`;
  x.fillText("28", mm(DIAL_R + cx + (day ? 1.5 : 0)), mm(DIAL_R + 0.08));
  if (day) { x.font = `500 ${mm(1.25)}px Helvetica, Arial, sans-serif`; x.fillText("TUE", mm(DIAL_R + cx - 1.35), mm(DIAL_R + 0.12)); }
  return true;
}
/* the field dial, redrawn from the photo: layer = "color" | "height" | "metal" */
function drawField(d, b, layer, size) {
  return canvas(size, size, x => {
    const S = size / (DIAL_R * 2), mm = v => v * S, c = mm(DIAL_R);
    const dated = (b.movement.windows || []).some(w => w === "date" || w === "daydate");
    const ground = { color: d.ground, height: "#404040", metal: "#000" }[layer];
    const m = Math.round(d.inkMetal * 255), ink = { color: d.ink, height: "#ffffff", metal: `rgb(${m},${m},${m})` }[layer];
    x.fillStyle = ground; x.fillRect(0, 0, size, size);
    if (layer !== "metal") {                       /* fine matte texture */
      const r = rng(11);
      for (let i = 0; i < 26000; i++) {
        x.fillStyle = r() > 0.5 ? "rgba(255,255,255,.035)" : "rgba(0,0,0,.05)";
        x.fillRect(r() * size, r() * size, 2, 2);
      }
    }
    x.fillStyle = x.strokeStyle = ink;
    x.textAlign = "center"; x.textBaseline = "middle";
    for (let i = 0; i < 60; i++) {
      const five = i % 5 === 0;
      x.save(); x.translate(c, c); x.rotate(i * 6 * DEG);
      x.fillRect(-mm(five ? 0.11 : 0.06), -mm(13.5), mm(five ? 0.22 : 0.12), mm(five ? 0.75 : 0.6));
      x.restore();
    }
    x.font = `500 ${mm(1.05)}px Jost, sans-serif`;
    for (let i = 1; i <= 12; i++) {
      const a = i * 30 * DEG;
      if (dated && i === 3) continue;
      x.save(); x.translate(c + Math.sin(a) * mm(12.1), c - Math.cos(a) * mm(12.1));
      x.rotate(i > 3 && i < 9 ? a + Math.PI : a);
      x.fillText(String(i * 5), 0, 0); x.restore();
    }
    x.font = `500 ${mm(3.7)}px Jost, sans-serif`;
    for (let i = 1; i <= 12; i++) {
      if (dated && i === 3) continue;
      const a = i * 30 * DEG, r = i > 9 ? 9.7 : 10;
      x.fillText(String(i), c + Math.sin(a) * mm(r), c - Math.cos(a) * mm(r) + mm(0.12));
    }
    x.font = `400 ${mm(1.05)}px Jost, sans-serif`;
    if ("letterSpacing" in x) x.letterSpacing = mm(0.06) + "px";
    x.fillText(b.movement.specs && b.movement.specs.mov_brand === "vh" ? "QUARTZ" : "AUTOMATIC", c, c + mm(5.7));
    if ("letterSpacing" in x) x.letterSpacing = "0px";
    if (layer === "color") dateWindow(x, S, b);
    else if (dated) {
      const day = b.movement.windows.includes("daydate"), W = day ? 6.2 : 4, cx = day ? 8.6 : 9.65;
      x.fillStyle = layer === "height" ? "#202020" : "#000";
      x.fillRect(c + mm(cx - W / 2), c - mm(1.65), mm(W), mm(3.3));
    }
  });
}
async function makeDial(b, M) {
  const g = new T.Group(), d = DRAWN_DIALS[b.dial.id];
  let mat, holes = [];
  if (d) {
    if (document.fonts) await document.fonts.load("500 40px Jost").catch(() => {});
    mat = new T.MeshStandardMaterial({
      map: texture(drawField(d, b, "color", 2048), true), bumpMap: texture(drawField(d, b, "height", 2048)), bumpScale: 1.6,
      metalnessMap: texture(drawField(d, b, "metal", 1024)), metalness: 1, roughness: 0.55
    });
  } else {
    /* any other dial: its photo, trimmed to the dial edge */
    const im = await loadImage(b.dial.img), k = im.width / 840, probe = 420;
    const small = canvas(probe, probe * im.height / im.width, (x, w, h) => x.drawImage(im, 0, 0, w, h));
    const px = small.getContext("2d").getImageData(0, 0, small.width, small.height).data;
    let x0 = probe, x1 = 0, y0 = small.height, y1 = 0;
    for (let y = 0; y < small.height; y++) for (let xx = 0; xx < probe; xx++)
      if (px[(y * probe + xx) * 4 + 3] > 200) { x0 = Math.min(x0, xx); x1 = Math.max(x1, xx); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const f = 2 * k, cx = (x0 + x1 + 1) / 2 * f, cy = (y0 + y1 + 1) / 2 * f, r = Math.max(x1 - x0, y1 - y0) / 2 * f * 0.992;
    const c = canvas(1024, 1024, (x, w) => {
      x.imageSmoothingQuality = "high";
      x.drawImage(im, cx - r, cy - r, 2 * r, 2 * r, 0, 0, w, w);
      dateWindow(x, w / (DIAL_R * 2), b);
    });
    mat = new T.MeshStandardMaterial({ map: texture(c, true), roughness: 0.5, metalness: 0.15, alphaTest: 0.5, alphaToCoverage: true });
    /* cut-outs such as an open heart go right through, so the movement shows */
    const mm = PX_PER_MM * k, grow = DIAL_R * mm / r, ox = (cx - im.width / 2) / mm, oy = (im.height / 2 - cy) / mm;
    const loops = outlines(await readPhoto(b.dial.img), 0.4);
    holes = loops.filter(l => Math.sign(l.area) !== Math.sign(loops[0].area))
      .map(l => l.pts.map(q => new T.Vector2((q[0] - ox) * grow, (q[1] - oy) * grow)))
      .filter(l => l.every(q => q.length() < DIAL_R - 0.1));
  }
  const face = new T.Mesh(new T.CircleGeometry(DIAL_R, 128), mat);
  face.position.z = DIAL_Z;
  face.receiveShadow = true;
  const plate = new T.Shape().absarc(0, 0, DIAL_R, 0, TAU, false);
  plate.holes = holes.map(h => new T.Path(h));
  const back = new T.Mesh(new T.ExtrudeGeometry(plate, { depth: 0.38, bevelEnabled: false, curveSegments: 128 }), M.brass);
  back.position.z = DIAL_Z - 0.4;
  back.castShadow = holes.length > 0;
  g.add(face, back);
  return g;
}

/* ── movement ──────────────────────────────────────────── */
async function makeMovement(b, M) {
  const g = new T.Group(), top = DIAL_Z - 0.42, h = 5.32, R = 14.68;
  const im = await loadImage(b.movement.img), k = im.width / 840, r = R * PX_PER_MM * k * 0.99;
  const c = canvas(1024, 1024, (x, w) => {
    x.fillStyle = "#3a3d38"; x.fillRect(0, 0, w, w);
    x.drawImage(im, im.width / 2 - r, im.height / 2 - r, 2 * r, 2 * r, 0, 0, w, w);
  });
  const face = new T.Mesh(new T.CircleGeometry(R, 96), new T.MeshStandardMaterial({ map: texture(c, true), roughness: 0.45, metalness: 0.35 }));
  face.position.z = top;
  face.receiveShadow = true;
  g.add(face, turned([[R, top], [R, top - 2.2], [13.7, top - 2.2]], M.plastic, 96));
  g.add(turned([[13.7, top - 2.2], [13.7, top - 3.9], [0, top - 3.9]], [M.satin, M.satin], 96));
  /* back: plain bridges and the half-moon winding weight (estimated) */
  if (!(b.movement.specs && b.movement.specs.mov_brand === "vh")) {
    const s = new T.Shape();
    s.absarc(0, 0, 13.1, Math.PI, TAU, false); s.lineTo(3, 0); s.absarc(0, 0, 3, 0, Math.PI, false);
    const w = new T.Mesh(new T.ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, curveSegments: 60 }), M.steel);
    w.position.z = top - h + 0.2;
    w.rotation.z = 0.5;
    g.add(w, turned([[2.2, top - 3.9], [2.2, top - h], [0, top - h]], M.brass, 48));
  } else g.add(turned([[9, top - 3.9], [9, top - h + 1], [0, top - h + 1]], M.steel, 64));
  return g;
}

/* ── hands (lengths measured from the photos) ──────────── */
const HOUR = 8.9, MIN = 12.6;
const SHAPES = {
  /* [distance, half width] stations; lume = the filled strip on top */
  baton:    { hour: { st: [[0, 0.5], [7.7, 0.5], [HOUR, 0]], lume: [[3.6, 0.17], [7.3, 0.17]] },
              min:  { st: [[0, 0.45], [11.3, 0.45], [MIN, 0]], lume: [[5.4, 0.15], [10.9, 0.15]] } },
  sword:    { hour: { st: [[0, 0.42], [3, 0.85], [HOUR, 0]], lume: [[2.9, 0.38], [6.4, 0.14]] },
              min:  { st: [[0, 0.4], [4, 0.75], [MIN, 0]], lume: [[4, 0.33], [9, 0.13]] } },
  dauphine: { hour: { st: [[-1, 0.3], [0.6, 0.8], [HOUR, 0]] }, min: { st: [[-1, 0.3], [0.6, 0.7], [MIN, 0]] }, ridge: 0.3 },
  arrow:    { hour: { st: [[0, 0.12], [4.1, 0.12], [4.1, 0.85], [HOUR, 0]], lume: [[4.5, 0.52], [7.6, 0.08]] },
              min:  { st: [[0, 0.12], [6.2, 0.12], [6.2, 0.72], [MIN, 0]], lume: [[6.6, 0.45], [10.8, 0.08]] } },
  stick:    { hour: { st: [[-2, 0.5], [HOUR - 0.4, 0.5]], lume: [[3.4, 0.2], [7.4, 0.2]] },
              min:  { st: [[-2.4, 0.5], [MIN - 0.4, 0.42]], lume: [[4.6, 0.18], [11, 0.17]] } },
  field:    { hour: { st: [[0, 0.3], [6, 0.85], [7.4, 0.12], [8.6, 0.07]], lume: [[1.8, 0.28], [6, 0.6], [6.9, 0.15]] },
              min:  { st: [[0, 0.3], [9.6, 0.7], [11.3, 0.12], [12.7, 0.07]], lume: [[2, 0.24], [9.6, 0.48], [10.7, 0.14]] } },
  mercedes: { hour: { st: [[0, 0.5], [4, 0.5]], tip: [[6.9, 0.62], [HOUR - 0.2, 0]], ring: [5.6, 1.62] },
              min:  { st: [[0, 0.3], [2, 0.62], [10, 0.62], [MIN, 0]], lume: [[2.4, 0.36], [9.7, 0.36]] } }
};
function strip(st, z, mat) {
  const s = new T.Shape();
  st.forEach((p, i) => i ? s.lineTo(p[1], p[0]) : s.moveTo(p[1], p[0]));
  st.slice().reverse().forEach(p => s.lineTo(-p[1], p[0]));
  const m = new T.Mesh(new T.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }), mat);
  m.position.z = z;
  return m;
}
function hub(r, h, mat) { return turned([[r, 0], [r, h - 0.05], [r - 0.06, h], [0, h]], mat, 48); }
function hand(def, mat, M, ridge = 0.1, hubR = 0.95) {
  const g = new T.Group(), h = 0.26;
  g.add(new T.Mesh(blade(def.st, h, ridge), mat), hub(hubR, h + 0.03, mat));
  if (def.tip) g.add(new T.Mesh(blade(def.tip, h, ridge), mat));
  if (def.lume) g.add(strip(def.lume, h - 0.02, M.lume));
  if (def.ring) {
    const [y, r] = def.ring, w = 0.24;
    const ring = turned([[r, 0], [r, h], [r - w, h], [r - w, 0]], mat, 64);
    ring.position.y = y; g.add(ring);
    const fill = new T.Mesh(new T.CylinderGeometry(r - w, r - w, h * 0.7, 48), M.lume);
    fill.rotation.x = Math.PI / 2; fill.position.set(0, y, h * 0.4); g.add(fill);
    for (let i = 0; i < 3; i++) {
      const s = new T.Mesh(new T.BoxGeometry(0.2, r - 0.1, h), mat), a = i * TAU / 3 + Math.PI;
      s.position.set(Math.sin(a) * r / 2, y + Math.cos(a) * r / 2, h / 2); s.rotation.z = -a; g.add(s);
    }
  }
  return g;
}
async function makeHands(b, M) {
  const g = new T.Group(), hs = HANDSETS[b.handset.id] || b.handset.model;
  const post = turned([[0.75, DIAL_Z - 0.3], [0.75, DIAL_Z + 1.35], [0, DIAL_Z + 1.35]], M.steel, 32);
  g.add(post);
  if (hs && SHAPES[hs.shape]) {
  const sh = SHAPES[hs.shape], mat = finish(M, hs.metal);
  const hour = hand(sh.hour, mat, M, sh.ridge, 1.05), min = hand(sh.min, mat, M, sh.ridge, 0.9);
  hour.position.z = DIAL_Z + 0.55; hour.rotation.z = 57 * DEG;             /* ten past ten, as in the photos */
  min.position.z = DIAL_Z + 1.0; min.rotation.z = -51 * DEG;
  g.add(hour, min);
  } else {                                  /* cut out of the photo */
    const c = await cutout(b.handset.img, 0.3);
    c.position.z = DIAL_Z + 0.8;
    g.add(c);
  }

  if (b.gmthand && !GMT[b.gmthand.id]) {
    const c = await cutout(b.gmthand.img, 0.2);
    c.position.z = DIAL_Z + 0.18;
    g.add(c);
  } else if (b.gmthand) {
    const d = GMT[b.gmthand.id], q = hand({ st: [[0, 0.13], [d.dot ? 11 : 10.2, 0.13]] }, d.dot || d.lume ? M.steel : M[d.metal], M, 0.05, 1.15);
    if (d.dot) { const o = hub(0.75, 0.3, M.lume); o.position.y = 11; q.add(o); }
    else {
      q.add(new T.Mesh(blade([[9.9, 1.05], [12.4, 0]], 0.26, 0.05), M[d.metal]));
      if (d.lume) q.add(strip([[10.2, 0.68], [11.8, 0.03]], 0.25, M.lume));
    }
    q.position.z = DIAL_Z + 0.18; q.rotation.z = -128 * DEG;
    g.add(q);
  }

  const s = SECONDS[imgName(b.secondsImg)], sec = new T.Group();
  if (!s) sec.add(await cutout(b.secondsImg, 0.16));
  else drawSeconds(sec, s, M);
  sec.position.z = DIAL_Z + 1.45;
  g.add(sec);
  g.traverse(o => { o.castShadow = true; });
  return { group: g, seconds: sec };
}
function drawSeconds(sec, s, M) {
  const sm = finish(M, s.metal);
  const w = 0.12, len = 12.4;
  sec.add(new T.Mesh(blade(s.tip === "taper" ? [[-3.4, 0.24], [0, 0.22], [len, 0.05]] : [[-2.9, w], [len, w * 0.7]], 0.14, 0.05), sm));
  sec.add(hub(0.55, 0.24, sm));
  if (s.tip !== "taper") { const cw = hub(0.55, 0.14, sm); cw.position.y = -1.95; sec.add(cw); }
  if (s.tip === "dot") {
    const o = hub(0.82, 0.15, sm), l = hub(0.6, 0.2, M.lume); o.position.y = l.position.y = 10; sec.add(o, l);
  }
  if (s.tip === "arrow") {
    sec.add(new T.Mesh(blade([[10, 0.72], [12.3, 0]], 0.16, 0.05), sm));
    if (s.lume) sec.add(strip([[10.25, 0.45], [11.7, 0.04]], 0.15, M.lume));
  }
}

/* ── straps ────────────────────────────────────────────── */
/* a path in the y/z plane with an outward normal at every point */
function pathOf(pts) {
  const curve = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(0, p[0], p[1])), false, "centripetal");
  const len = curve.getLength();
  return {
    len,
    at(mm) {
      const u = Math.min(1, Math.max(0, mm / len)), p = curve.getPointAt(u), t = curve.getTangentAt(u);
      return { y: p.y, z: p.z, ny: -t.z, nz: t.y, ty: t.y, tz: t.z };
    }
  };
}
/* strap body: rounded rectangle section; width/thick are functions of mm */
function strapBody(path, width, thick, from, to, side, soft, steps = 110) {
  const rows = [];
  for (let i = 0; i <= steps; i++) {
    const s = from + (to - from) * i / steps, f = path.at(s), w = width(s) / 2, h = thick(s), e = Math.min(soft, h * 0.48);
    const sec = [];
    [[w - e, h - e, 0], [-(w - e), h - e, 1], [-(w - e), e, 2], [w - e, e, 3]].forEach(([cx, cn, q]) => {
      for (let k = 0; k <= 4; k++) {
        const a = (q + k / 4) * Math.PI / 2;
        sec.push([cx + Math.cos(a) * e, cn + Math.sin(a) * e]);
      }
    });
    rows.push(sec.map(([x, n]) => [x, f.y + f.ny * n * side, f.z + f.nz * n * side]));
  }
  return loft(rows, { smooth: true, uvScale: 0.035 });
}
function place(mesh, f, x, n, side) {
  const N = new T.Vector3(0, f.ny * side, f.nz * side), Y = new T.Vector3(0, f.ty, f.tz), X = new T.Vector3().crossVectors(Y, N);
  const m = new T.Matrix4().makeBasis(X, Y, N).setPosition(x, f.y + N.y * n, f.z + N.z * n);
  if (mesh) { mesh.matrixAutoUpdate = false; mesh.matrix.copy(m); }
  return m;
}
/* a steel loop round the strap: rounded bar, w × h inside */
function loop(w, h, bar, mat) {
  const pts = [], r = Math.min(h / 2, 0.9);
  [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 1], [-w / 2 + r, -h / 2 + r, 2], [w / 2 - r, -h / 2 + r, 3]].forEach(([x, z, q]) => {
    for (let k = 0; k <= 5; k++) { const a = (q + k / 5) * Math.PI / 2; pts.push(new T.Vector3(x + Math.cos(a) * r, 0, z + Math.sin(a) * r)); }
  });
  return new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, true, "centripetal"), 120, bar, 14, true), mat);
}
function buckle(mat, w) {
  const g = new T.Group(), frame = loop(w + 3, 12, 0.95, mat);
  frame.rotation.x = Math.PI / 2;
  const pin = new T.Mesh(new T.CapsuleGeometry(0.75, 10.5, 6, 12), mat);
  pin.position.z = 1.1;
  g.add(frame, pin);
  return g;
}
function leatherTex(color) {
  const S = 1024, r = rng(23), base = new T.Color(color);
  const cells = [];
  for (let i = 0; i < 4200; i++) cells.push([r() * S, r() * S, 4 + r() * 11, r() * TAU, r()]);
  const paint = height => canvas(S, S, x => {
    x.fillStyle = height ? "#8a8a8a" : "#" + base.getHexString(); x.fillRect(0, 0, S, S);
    if (!height) for (let i = 0; i < 260; i++) {            /* uneven dye */
      const cx = r() * S, cy = r() * S, q = 90 + r() * 260, g = x.createRadialGradient(cx, cy, 0, cx, cy, q);
      const c = r() > 0.5 ? "255,235,205" : "0,0,0";
      g.addColorStop(0, `rgba(${c},.035)`); g.addColorStop(1, `rgba(${c},0)`);
      x.fillStyle = g; x.fillRect(cx - q, cy - q, 2 * q, 2 * q);
    }
    cells.forEach(c => {                                    /* creases */
      x.strokeStyle = height ? `rgba(40,40,40,${0.25 + c[4] * 0.35})` : `rgba(0,0,0,${0.05 + c[4] * 0.13})`;
      x.lineWidth = 0.8 + c[4];
      x.beginPath(); x.moveTo(c[0], c[1]);
      x.quadraticCurveTo(c[0] + Math.cos(c[3]) * c[2], c[1] + Math.sin(c[3]) * c[2],
        c[0] + Math.cos(c[3] + 0.8) * c[2] * 1.6, c[1] + Math.sin(c[3] + 0.8) * c[2] * 1.6);
      x.stroke();
    });
  });
  return { map: texture(paint(false), true, [1, 1]), bump: texture(paint(true), false, [1, 1]) };
}
function leather(def, M) {
  const g = new T.Group(), rubber = def.kind === "rubber", tex = leatherTex(def.color);
  const hide = rubber ? new T.MeshStandardMaterial({ color: def.color, roughness: 0.55 })
    : new T.MeshStandardMaterial({ map: tex.map, bumpMap: tex.bump, bumpScale: 1.6, roughness: 0.58 });
  const thread = new T.MeshStandardMaterial({ color: "#e9e0cb", roughness: 0.8 });
  const width = s => 19.6 - 2 * Math.min(1, s / 60), thick = s => 4 - 1.7 * Math.min(1, s / 32);

  /* 12 o'clock piece ends at the buckle; the 6 o'clock piece passes over it */
  const upper = pathOf([[BAR.y - 1.9, -4.9], [BAR.y + 1.2, -5.5], [25.4, -9.5], [28.2, -18], [28.6, -28], [24.6, -39], [15, -47], [3, -50], [-2, -50.2]]);
  const lower = pathOf([[-BAR.y + 1.9, -4.9], [-BAR.y - 1.2, -5.5], [-25.4, -9.5], [-28.2, -18], [-28.6, -28], [-24.6, -39.5], [-15, -49], [-3, -53], [8, -52.6], [18, -48.6], [25, -42.2]]);
  /* walking away from the case the outward side flips between the two halves */
  [[upper, 1, false], [lower, -1, true]].forEach(([p, side, tail]) => {
    const w = tail ? s => { const k = Math.max(0, s - (p.len - 7)) / 7; return width(s) * Math.sqrt(Math.max(0.03, 1 - k * k)); } : width;
    g.add(new T.Mesh(strapBody(p, w, thick, 0, p.len, side, 1.1), hide));
    if (rubber) return;
    const last = tail ? p.len - 9 : p.len - 5, n = Math.floor((last - 4) / 2.2);
    const st = new T.InstancedMesh(new T.CapsuleGeometry(0.2, 1.25, 4, 8), thread, n * 2);
    for (let i = 0; i < n; i++) [-1, 1].forEach((sx, k) => {
      const s = 4 + i * 2.2;
      st.setMatrixAt(i * 2 + k, place(null, p.at(s), sx * (width(s) / 2 - 2), thick(s) + 0.02, side));
    });
    g.add(st);
    if (def.rivets !== false) [-1, 1].forEach(sx => {       /* pilot rivets */
      const rv = turned([[2.15, -0.4], [2.15, 0.15], [1.7, 0.55], [0.9, 0.75], [0, 0.8]], M.steel, 40);
      place(rv, p.at(6.6), sx * 4, thick(6.6), side);
      g.add(rv);
    });
  });
  const bk = buckle(M.polished, 18);
  place(bk, upper.at(upper.len - 1), 0, 2, 1);
  g.add(bk);
  /* keeper loop holding the tail down */
  const f = upper.at(upper.len - 15), band = [];
  for (let i = 0; i <= 1; i++) {
    const o = (i - 0.5) * 5, sec = [[10, -0.6], [10, 6.6], [-10, 6.6], [-10, -0.6]];
    band.push(sec.map(([x, n]) => [x, f.y + f.ty * o + f.ny * n, f.z + f.tz * o + f.nz * n]));
  }
  hide.side = T.DoubleSide;
  g.add(new T.Mesh(loft(band, { caps: false, uvScale: 0.035 }), hide));
  return g;
}
function nato(def, M) {
  const g = new T.Group(), W = 20;
  const r = rng(5), weave = (x, S, height) => {
    x.fillStyle = height ? "#707070" : def.color; x.fillRect(0, 0, S, S);
    if (!height && def.stripe) { x.fillStyle = def.stripe; [[0.23, 0.17], [0.61, 0.16]].forEach(p => x.fillRect(p[0] * S, 0, p[1] * S, S)); }
    for (let y = 0; y < S; y += 8) {
      x.fillStyle = height ? "rgba(255,255,255,.55)" : "rgba(255,255,255,.07)"; x.fillRect(0, y, S, 3);
      x.fillStyle = height ? "rgba(0,0,0,.5)" : "rgba(0,0,0,.32)"; x.fillRect(0, y + 5, S, 3);
    }
    for (let i = 0; i < S; i += 6) { x.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.12})`; x.fillRect(i, 0, 1.5, S); }
  };
  const S = 512, map = texture(canvas(S, S, x => weave(x, S, false)), true, [1, 1]), bump = texture(canvas(S, S, x => weave(x, S, true)), false, [1, 1]);
  const cloth = new T.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 1.2, roughness: 0.9 });
  const ribbon = (p, side, from, to) => {
    const geo = strapBody(p, () => W, () => 1.2, from, to, side, 0.35, 150);
    /* stripes run along the strap: across = x, along = mm */
    const P = geo.attributes.position, U = geo.attributes.uv;
    for (let i = 0; i < P.count; i++) U.setX(i, P.getX(i) / W + 0.5);
    for (let i = 0; i < P.count; i++) U.setY(i, U.getY(i) / 0.035 / 20);
    return new T.Mesh(geo, cloth);
  };
  /* one length: over the bars, under the caseback */
  const p = pathOf([[2, -51], [15, -47.5], [25, -39], [29, -28], [28.4, -17], [25, -7.6], [22, -3.2], [20.2, -2.7], [18.2, -5.6], [12, -6.9], [0, -6.9],
    [-12, -6.9], [-18.2, -5.6], [-20.2, -2.7], [-22, -3.2], [-25, -7.6], [-28.4, -17], [-29, -28], [-25, -39.5], [-15, -49], [-3, -53], [9, -52.4], [19, -47.6]]);
  g.add(ribbon(p, -1, 0, p.len));
  const ring = (mm, h) => { const l = loop(W + 1.6, h, 0.75, M.satin); place(l, p.at(mm), 0, 0.6, -1); g.add(l); };
  ring(44, 3.4); ring(p.len - 72, 3.4); ring(p.len - 58, 3.4);
  const bk = buckle(M.satin, W);
  place(bk, p.at(1), 0, 1.4, -1);
  g.add(bk);
  return g;
}
/* any other strap or bracelet, from its photo */
async function photoStrap(part, M) {
  const g = new T.Group(), LEN = 112;
  const [up, down] = await Promise.all([strapPhoto(part.img, 1, LEN), strapPhoto(part.img, -1, LEN)]);
  const p = await readPhoto(part.img), color = sampleColor(p);
  [[up, 1], [down, -1]].forEach(([h, d]) => {
    if (!h) return;
    const a = Math.min(h.start, BAR.y + 1), z = -4.4;
    const path = pathOf([[a, z + 0.9], [a + 2.5, z], [Math.max(a + 5.5, 24.8), -9.5], [28, -18], [28.4, -28], [24.4, -39], [15, -47], [5, -50], [0, -50.4]].map(q => [q[0] * d, q[1]]));
    const geo = strapBody(path, s => h.width(s), () => 3, 0, path.len, d, 0.6, 160);
    const P = geo.attributes.position, uv = geo.attributes.uv, n = P.count / 161;
    for (let i = 0; i < P.count; i++) {
      const s = Math.floor(i / n) / 160 * path.len;
      uv.setXY(i, P.getX(i) / h.width(s) + 0.5, s / LEN);
    }
    g.add(new T.Mesh(geo, new T.MeshStandardMaterial({ map: h.map, bumpMap: h.map, bumpScale: 1.5, roughness: 0.36, metalness: part.model && part.model.metal === false ? 0 : 0.45 })));
    if (d > 0) {                                          /* folding clasp */
      const clasp = new T.Mesh(new T.BoxGeometry(h.width(path.len) + 0.6, 17, 3.8), new T.MeshStandardMaterial({ color, metalness: 0.9, roughness: 0.35 }));
      place(clasp, path.at(path.len), 0, 1.4, 1);
      g.add(clasp);
    }
  });
  return g;
}
function makeStrap(part, M) {
  const def = STRAPS[part.id] || part.model;
  if (def && (def.kind === "leather" || def.kind === "rubber")) return leather(def, M);
  if (def && def.kind === "nato") return nato(def, M);
  return photoStrap(part, M);
}

/* ── studio ────────────────────────────────────────────── */
/* a named metal, or any colour as painted metal */
function finish(M, v) {
  if (!v) return M.steel;
  if (!M[v] && /^#/.test(v)) M[v] = new T.MeshPhysicalMaterial({ color: v, metalness: 0.45, roughness: 0.3, clearcoat: 0.5, side: T.DoubleSide });
  return M[v] || M.steel;
}
export const HAND_SHAPES = Object.keys(SHAPES);
export const METALS = ["steel", "rose", "gold", "onyx"];

function studioEnv(renderer, light) {
  const s = new T.Scene(), box = (w, h, x, y, z, v) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(v, v * 0.985, v * 0.96), side: T.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  const wall = light ? 0.7 : 0.14;
  s.add(new T.Mesh(new T.SphereGeometry(60, 32, 16), new T.MeshBasicMaterial({ color: new T.Color(wall, wall * 0.97, wall * 0.93), side: T.BackSide })));
  box(26, 12, 0, 34, 16, 7);            /* overhead softbox */
  box(9, 34, -36, 6, 12, 4.5);          /* left strip */
  box(6, 30, 36, 0, 14, 3.2);           /* right strip */
  box(30, 5, 0, -30, 22, 1.6);          /* low fill */
  box(44, 44, 4, 8, 50, 0.42);          /* broad, dim front: flat faces are never black */
  [[-1, 0.55], [1, 0.5]].forEach(([d, v]) => { box(26, 40, d * 40, -4, -2, v); box(40, 26, 0, d * 40, -2, v); });   /* lifts the bezel slope */
  box(26, 12, -10, 18, -36, 3);         /* behind, for the back view */
  const pm = new T.PMREMGenerator(renderer), t = pm.fromScene(s, 0.025).texture;
  pm.dispose();
  return t;
}

/* camera: angle in degrees from straight on, distance scale, look-at point */
const VIEWS = {
  front:    { yaw: 0,   pitch: 0,   fit: 74, at: [0, 0, 0] },
  angle:    { yaw: -34, pitch: 20,  fit: 84, at: [0, 0, -17] },
  side:     { yaw: 90,  pitch: 0,   fit: 84, at: [0, 0, -23] },
  back:     { yaw: 158, pitch: 38,  fit: 84, at: [0, 0, -14] },
  dial:     { yaw: 0,   pitch: 0,   fit: 34, at: [0, 0, 0] },
  movement: { yaw: 0,   pitch: 0,   fit: 40, at: [0, 0, 0], bare: true },
  exploded: { yaw: -58, pitch: 16,  fit: 128, at: [0, 0, -4], burst: 1 }
};
/* how far each piece travels when pulled apart, in mm */
const BURST = { strap: -34, back: -30, movement: -14, dial: 4, hands: 16, body: 30, crystal: 44 };

export function create(host) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.toneMapping = T.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  host.appendChild(renderer.domElement);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(24, 1, 10, 900);
  const key = new T.DirectionalLight("#fff6e8", 1.5);
  key.position.set(-26, 48, 70);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 20, far: 140 });
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03; key.shadow.radius = 3;
  scene.add(key);

  const M = materials(), slots = {}, env = {};
  const deep = new T.Group();               /* scaled in depth for thicker or thinner cases; the strap is not */
  scene.add(deep);
  Object.keys(BURST).forEach(k => { slots[k] = new T.Group(); (k === "strap" ? scene : deep).add(slots[k]); });
  let depth = 1;
  const controls = new T.OrbitControls(camera, renderer.domElement);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, enablePan: false, minDistance: 60, maxDistance: 480 });
  renderer.domElement.style.touchAction = "pan-y";          /* phones: swipe up and down still scrolls the page */

  const calm = window.matchMedia("(prefers-reduced-motion:reduce)").matches;
  let seconds = null, burst = 0, tween = null, running = false, raf = 0, last = 0, busyTill = 0, turn = 0, view = "front", cache = {};
  const wake = (ms = 900) => { busyTill = Math.max(busyTill, performance.now() + ms); };
  controls.addEventListener("start", () => { tween = null; wake(); });
  controls.addEventListener("change", () => wake());

  function size() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    wake();
  }
  new ResizeObserver(() => { size(); if (running) setView(view, true); }).observe(host);

  function pose(name) {
    const v = VIEWS[name], half = Math.tan(camera.fov / 2 * DEG), a = camera.aspect || 1;
    const dist = v.fit / 2 / half / Math.min(1, a * 1.15), y = v.yaw * DEG, p = v.pitch * DEG;
    const at = new T.Vector3(...v.at);
    return { at, r: dist, yaw: y, pitch: p, burst: v.burst || 0 };
  }
  function putCamera(s) {
    camera.position.set(s.at.x + s.r * Math.sin(s.yaw) * Math.cos(s.pitch), s.at.y + s.r * Math.sin(s.pitch), s.at.z + s.r * Math.cos(s.yaw) * Math.cos(s.pitch));
    controls.target.copy(s.at);
  }
  function current() {
    const d = camera.position.clone().sub(controls.target), r = d.length();
    return { at: controls.target.clone(), r, yaw: Math.atan2(d.x, d.z), pitch: Math.asin(d.y / r), burst };
  }
  function setBurst(b) {
    burst = b;
    for (const k in BURST) slots[k].position.z = BURST[k] * b;
    clearGlass();
  }
  /* pulled apart, the crystal faces the lights squarely and would turn white */
  function clearGlass() { slots.crystal.traverse(o => { if (o.material) o.material.opacity = 0.55 - 0.43 * burst; }); }
  function setView(name, now) {
    view = name;
    const bare = !!VIEWS[name].bare;
    slots.dial.visible = slots.hands.visible = !bare;
    const to = pose(name), from = current();
    if (now || calm) { tween = null; setBurst(to.burst); putCamera(to); controls.update(); wake(); return; }
    let dy = to.yaw - from.yaw;
    dy -= Math.round(dy / TAU) * TAU;
    tween = { t0: performance.now(), from, to, dy };
    wake(1400);
  }
  function step(now) {
    if (tween) {
      const u = Math.min(1, (now - tween.t0) / 1100), e = 1 - Math.pow(1 - u, 4), { from, to, dy } = tween;
      const mix = (a, b) => a + (b - a) * e;
      setBurst(mix(from.burst, to.burst));
      putCamera({ at: from.at.clone().lerp(to.at, e), r: mix(from.r, to.r), yaw: from.yaw + dy * e, pitch: mix(from.pitch, to.pitch) });
      if (u === 1) tween = null;
    }
    controls.update();
    if (seconds && !calm) seconds.rotation.z = -Math.floor(Date.now() % 60000 / 1000 * beat) / beat * 6 * DEG;
    renderer.render(scene, camera);
  }
  let beat = 6;
  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    /* full speed while something moves, otherwise once per tick of the watch */
    if (now > busyTill && now - last < 1000 / beat - 8) return;
    last = now;
    step(now);
  }

  function dispose(group) {
    group.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      [].concat(o.material || []).forEach(m => {
        if (Object.values(M).includes(m)) return;
        ["map", "bumpMap", "metalnessMap"].forEach(k => m[k] && m[k].dispose());
        m.dispose();
      });
    });
  }
  function fill(slot, obj) {
    slots[slot].children.slice().forEach(c => { slots[slot].remove(c); dispose(c); });
    slots[slot].add(obj);
  }
  const sig = p => p.id + "|" + p.img + "|" + JSON.stringify(p.model || "");
  /* rebuild only what changed */
  async function setBuild(b) {
    const mine = ++turn, w = (b.movement.windows || []).join(), stale = () => mine !== turn;
    const keys = {
      case: sig(b.case), strap: sig(b.band), movement: sig(b.movement),
      dial: [sig(b.dial), w, b.datewheel && b.datewheel.id, b.movement.specs && b.movement.specs.mov_brand].join("|"),
      hands: [sig(b.handset), b.secondsImg, b.gmthand && sig(b.gmthand)].join("|")
    };
    const need = k => cache[k] !== keys[k];
    const caseOf = CASES[b.case.id] || (M => photoCase(b.case, M));
    const [dial, move, body, strap, hands] = await Promise.all([
      need("dial") ? makeDial(b, M) : null, need("movement") ? makeMovement(b, M) : null, need("case") ? caseOf(M) : null,
      need("strap") ? makeStrap(b.band, M) : null, need("hands") ? makeHands(b, M) : null]);
    if (stale()) { [dial, move, strap, hands && hands.group, body && body.body].forEach(g => g && dispose(g)); return; }
    if (dial) fill("dial", dial);
    if (move) fill("movement", move);
    if (body) {
      fill("body", body.body); fill("back", body.back); fill("crystal", body.crystal); clearGlass();
      depth = body.k || 1;
      deep.scale.z = depth;
    }
    if (strap) fill("strap", strap);
    if (hands) { seconds = hands.seconds; seconds.rotation.z = -204 * DEG; fill("hands", hands.group); }
    cache = keys;
    beat = b.movement.bps || 6;
    wake();
  }
  function setBackdrop(light) {
    const k = light ? "light" : "dark";
    env[k] = env[k] || studioEnv(renderer, light);
    scene.environment = env[k];
    wake();
  }
  setBackdrop(false);

  /* a flat picture of one slot ("strap" or "hands") on the shared photo canvas,
     for parts that are drawn instead of photographed (tools/add-part.html) */
  function snapshot(slot, w = 1260) {
    const h = w * 4 / 3, mm = 840 / PX_PER_MM, size = renderer.getSize(new T.Vector2()), pr = renderer.getPixelRatio();
    const cam = new T.OrthographicCamera(-mm / 2, mm / 2, mm * 2 / 3, -mm * 2 / 3, 1, 400), was = {}, z = burst;
    cam.position.set(0, 0, 200);
    setBurst(0);
    for (const k in slots) { was[k] = slots[k].visible; slots[k].visible = k === slot; }
    if (slot === "hands") slots.hands.children[0].visible = seconds.visible = false;
    renderer.setPixelRatio(1); renderer.setSize(w, h, false);
    renderer.render(scene, cam);
    const c = canvas(w, h, x => x.drawImage(renderer.domElement, 0, 0));
    for (const k in slots) slots[k].visible = was[k];
    if (slot === "hands") slots.hands.children[0].visible = seconds.visible = true;
    setBurst(z); renderer.setPixelRatio(pr); renderer.setSize(size.x, size.y);
    wake();
    return c;
  }

  return {
    setBuild, setView, setBackdrop, snapshot,
    setZoom(on) { controls.enableZoom = on; },
    start() { if (running) return; running = true; size(); setView(view, true); raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); }
  };
}

/* ═══════════════════════════════════════════════════════
   ACHUTA HANDMADE — build your own
   layered part-image configurator · filters · build codes
   Catalogue lives in js/parts-data.js
   ═══════════════════════════════════════════════════════ */
(function () {
  "use strict";

  var CATS = [
    { id: "case",     name: "Case",         thumb: "t-case" },
    { id: "band",     name: "Band / bracelet", thumb: "t-band" },
    { id: "movement", name: "Movement",     thumb: "t-mov" },
    { id: "dial",     name: "Dial",         thumb: "t-dial" },
    { id: "handset",  name: "Handset",      thumb: "t-hands" },
    { id: "seconds",  name: "Seconds hand", thumb: "t-sec" },
    { id: "gmthand",  name: "GMT hand",     thumb: "t-gmt",
      requiresWindow: "gmt" },   /* only applies while the movement lists "gmt" in windows: */
    { id: "datewheel", name: "Date wheel",  thumb: "t-dw",
      requiresWindow: ["date", "daydate"] }   /* only with a date or day-date movement */
  ];

  /* default = the watch from the films */
  var state = { case: 0, band: 0, movement: 0, dial: 0, handset: 0, seconds: Math.max(0, PARTS.seconds.findIndex(function (p) { return p.matchesHandset; })), gmthand: 0, datewheel: 0 };
  var filters = { case: null, band: null, movement: null, dial: null, handset: null, seconds: null, gmthand: null, datewheel: null };

  /* "Start over" returns here */
  function copyState(s) { var o = {}; for (var k in s) o[k] = s[k]; return o; }
  var DEFAULT = copyState(state);

  function part(cat) { return PARTS[cat][state[cat]]; }

  /* ── category availability ────────────────────────
     A category with requiresWindow: "gmt" only applies while the selected
     movement lists that token in its windows:. Otherwise its section greys
     out, its price leaves the estimate, and the commission email omits it
     (the pick stays encoded in the build code, dormant, exactly like a
     date wheel on a no-date movement). Used by the GMT hand category. */
  function catById(id) {
    for (var i = 0; i < CATS.length; i++) if (CATS[i].id === id) return CATS[i];
    return null;
  }
  function catAvailable(cat) {
    if (!cat || !cat.requiresWindow) return true;
    return movHasWindow(part("movement"), cat.requiresWindow);
  }
  /* requiresWindow may be one token ("gmt") or a list (["date","daydate"]) */
  function movHasWindow(mov, req) {
    var have = (mov && mov.windows) || [];
    return [].concat(req).some(function (w) { return have.indexOf(w) >= 0; });
  }

  /* ── compatibility engine ────────────────────────────
     Rules live entirely in parts-data.js:
     specs / accepts {min,max,equals,oneOf} / compatible / incompatible */
  function ruleText(owner, key, cons, val) {
    if (key === "mov_brand") {                       /* movement family, e.g. NH vs VH */
      var ok = cons.oneOf || (cons.equals != null ? [cons.equals] : null);
      if (ok && ok.indexOf(val) < 0)
        return owner.name + " fits " + ok.map(function (b) { return String(b).toUpperCase(); }).join(" / ") + " movements only";
      return null;
    }
    var unit = /_mm$/.test(key) ? " mm" : "";
    var label = key.replace(/_mm$/, "").replace(/_/g, " ");
    if (cons.max != null && val > cons.max) return owner.name + " fits " + label + "s ≤ " + cons.max + unit + " — this is " + val + unit;
    if (cons.min != null && val < cons.min) return owner.name + " needs " + label + " ≥ " + cons.min + unit + " — this is " + val + unit;
    if (cons.equals != null && val !== cons.equals) return owner.name + " needs " + label + " = " + cons.equals + unit;
    if (cons.oneOf && cons.oneOf.indexOf(val) < 0) return owner.name + " needs " + label + ": " + cons.oneOf.join(" / ");
    return null;
  }
  function normCons(c) {
    if (Array.isArray(c)) return { oneOf: c };         /* accepts:{k:["a","b"]}  */
    if (c !== null && typeof c !== "object") return { equals: c }; /* accepts:{k:"royal-oak"} */
    return c;
  }
  function oneWay(S, P, pCat) {
    if (S.accepts && P.specs) {
      for (var key in S.accepts) {
        if (P.specs[key] == null) continue;            /* undeclared spec → unconstrained */
        var r = ruleText(S, key, normCons(S.accepts[key]), P.specs[key]);
        if (r) return r;
      }
    }
    if (S.compatible && S.compatible[pCat] && S.compatible[pCat].indexOf(P.id) < 0)
      return "Not offered with " + S.name;
    if (S.incompatible && S.incompatible[pCat] && S.incompatible[pCat].indexOf(P.id) >= 0)
      return "Not compatible with " + S.name;
    return null;
  }
  function compatReason(pCat, P, sCat, S) {
    return oneWay(S, P, pCat) || oneWay(P, S, sCat);
  }
  /* reason P can't join selection s (null = compatible).
     skip: optional {catId:true} of categories to ignore. */
  function conflictIn(s, pCat, P, skip) {
    for (var c = 0; c < CATS.length; c++) {
      var sCat = CATS[c].id;
      if (sCat === pCat || (skip && skip[sCat])) continue;
      var r = compatReason(pCat, P, sCat, PARTS[sCat][s[sCat]]);
      if (r) return r;
    }
    return null;
  }

  /* ── auto-swap planner ───────────────────────────────
     Picking a part may automatically swap parts in categories listed
     AFTER it in CATS (e.g. a new case swaps the band/dial/movement
     for ones that fit). Conflicts with categories listed BEFORE it
     still grey the part out (e.g. a band that doesn't fit the case),
     unless the part lists that category in switches: (e.g. the open
     heart dial has switches: ["movement"], so it brings its movement).
     Returns { state, swaps:[{cat, from, to}] } or { err: reason }. */
  function catIndex(id) {
    for (var i = 0; i < CATS.length; i++) if (CATS[i].id === id) return i;
    return -1;
  }
  /* When the handset changes and the seconds hand currently matches the old
     handset (its image is the old handset's includedSeconds), switch the
     seconds hand to the one that matches the new handset: the separate part
     whose img equals the new includedSeconds, or "Included with handset" if
     there is none. A deliberately different seconds hand is left alone.
     Edits s in place and returns the swaps it made. */
  function matchSeconds(s, catId, P) {
    if (catId !== "handset" || !PARTS.seconds) return [];
    var oldH = PARTS.handset[state.handset], cur = PARTS.seconds[s.seconds];
    if (!oldH || oldH === P || !cur || cur.matchesHandset) return [];
    if (!oldH.includedSeconds || cur.img !== oldH.includedSeconds) return [];
    var pick = -1, inc = -1;
    PARTS.seconds.forEach(function (sp, j) {
      if (sp.matchesHandset) { if (inc < 0) inc = j; }
      else if (pick < 0 && P.includedSeconds && sp.img === P.includedSeconds) pick = j;
    });
    if (pick < 0) pick = inc;
    if (pick < 0 || pick === s.seconds) return [];
    var sw = [{ cat: "seconds", from: s.seconds, to: pick }];
    s.seconds = pick;
    return sw;
  }
  function planChoice(catId, i) {
    var s = {}, k;
    for (k in state) s[k] = state[k];
    s[catId] = i;
    var P = PARTS[catId][i], at = catIndex(catId);

    /* categories this part may switch although they rank above it */
    var moved = [], first = at;
    (P.switches || []).forEach(function (cid) {
      if (!compatReason(catId, P, cid, PARTS[cid][s[cid]])) return;
      var ci = catIndex(cid), skip = {};
      CATS.forEach(function (c, j) { if (j > ci && c.id !== catId) skip[c.id] = true; });
      for (var j = 0; j < PARTS[cid].length; j++) {
        if (conflictIn(s, cid, PARTS[cid][j], skip)) continue;
        moved.push({ cat: cid, from: s[cid], to: j });
        s[cid] = j;
        first = Math.min(first, ci);
        return;
      }
    });
    function fixed(c, ci) { return ci <= first || c.id === catId || moved.some(function (w) { return w.cat === c.id; }); }

    /* hard conflicts: other categories that rank above this one never move */
    var above = {};
    CATS.forEach(function (c, ci) { if (ci > at) above[c.id] = true; });
    var hard = conflictIn(s, catId, P, above);
    if (hard) return { err: hard };

    var swaps = moved.concat(matchSeconds(s, catId, P));

    /* later categories whose current part no longer fits */
    var pending = {}, firstWhy = {}, any = false;
    CATS.forEach(function (c, ci) {
      if (fixed(c, ci)) return;
      var r = conflictIn(s, c.id, PARTS[c.id][s[c.id]]);
      if (r) { pending[c.id] = true; firstWhy[c.id] = r; any = true; }
    });
    if (!any) return { state: s, swaps: swaps, switched: moved.length > 0 };

    for (var ci = first + 1; ci < CATS.length; ci++) {
      var cid = CATS[ci].id;
      if (!pending[cid]) continue;
      delete pending[cid];
      var parts = PARTS[cid], cur = parts[s[cid]];
      if (!conflictIn(s, cid, cur, pending)) continue;          /* fixed by an earlier swap */
      /* candidates: same colour group first, then featured, then catalogue order */
      var order = parts.map(function (p, j) { return j; });
      order.sort(function (a, b) {
        var ga = cur.group && parts[a].group === cur.group ? 1 : 0;
        var gb = cur.group && parts[b].group === cur.group ? 1 : 0;
        var fa = parts[a].featured ? 1 : 0, fb = parts[b].featured ? 1 : 0;
        return (gb - ga) || (fb - fa) || (a - b);
      });
      var pick = -1;
      for (var o = 0; o < order.length; o++) {
        if (!conflictIn(s, cid, parts[order[o]], pending)) { pick = order[o]; break; }
      }
      if (pick < 0) return { err: "No " + catById(cid).name.toLowerCase() + " in the catalogue fits " + P.name + " yet" };   /* nothing in that category fits */
      var prev = swaps.filter(function (w) { return w.cat === cid; })[0];   /* already swapped by matchSeconds */
      if (prev) prev.to = pick; else swaps.push({ cat: cid, from: s[cid], to: pick });
      s[cid] = pick;
    }
    return { state: s, swaps: swaps, switched: moved.length > 0 };
  }
  function swapText(swaps) {
    return swaps.map(function (w) {
      var c = catById(w.cat);
      return c.name.split(" / ")[0] + " → " + PARTS[w.cat][w.to].name;
    }).join(" · ");
  }
  /* conflicts inside the current selection itself (used after code loads) */
  function selectionConflicts() {
    var out = [];
    for (var a = 0; a < CATS.length; a++)
      for (var b = a + 1; b < CATS.length; b++) {
        var r = compatReason(CATS[a].id, part(CATS[a].id), CATS[b].id, part(CATS[b].id));
        if (r) out.push(r);
      }
    return out;
  }
  function lintRules() {
    var declared = {};                                  /* spec key -> {catId:true} */
    CATS.forEach(function (cat) {
      PARTS[cat.id].forEach(function (p) {
        if (p.specs) for (var k in p.specs) (declared[k] = declared[k] || {})[cat.id] = true;
      });
    });
    CATS.forEach(function (cat) {
      PARTS[cat.id].forEach(function (p) {
        if (p.accepts) for (var k in p.accepts) {
          var cons = p.accepts[k];
          if (cons !== null && typeof cons === "object" && !Array.isArray(cons)) {
            var known = ["min", "max", "equals", "oneOf"];
            var bad = Object.keys(cons).filter(function (ck) { return known.indexOf(ck) < 0; });
            if (bad.length) console.warn('[ACHUTA builder] "' + p.name + '" accepts:{' + k + ':{' + bad.join(",") + ':…}} — unknown comparator(s). Use min / max / equals / oneOf (e.g. { equals: "royal-oak" } or the shorthand "royal-oak"). This rule is being IGNORED.');
          }
          if (PARTS[k]) console.warn('[ACHUTA builder] "' + p.name + '" has accepts:{' + k + ':…} but "' + k + '" is a CATEGORY name. accepts matches SPEC names — for "only these parts" use compatible:{' + k + ':["part-id"]} instead.');
          else if (!declared[k]) console.warn('[ACHUTA builder] "' + p.name + '" accepts "' + k + '" but no part anywhere declares specs:{' + k + ':…} — nothing will grey out. Add that spec to the target parts, or use compatible:/incompatible: lists.');
          else CATS.forEach(function (c2) {
            if (!declared[k][c2.id]) return;
            var missing = PARTS[c2.id].filter(function (q) { return !q.specs || q.specs[k] == null; }).map(function (q) { return q.name; });
            if (missing.length) console.info('[ACHUTA builder] heads-up: these ' + c2.name.toLowerCase() + ' parts have no specs:{' + k + '} so "' + p.name + '" will never grey them: ' + missing.join(", ") + '. Add the spec, or switch to compatible:{' + c2.id + ':[…]}.');
          });
        }
        ["compatible", "incompatible"].forEach(function (kind) {
          if (p[kind]) for (var c in p[kind]) {
            if (!PARTS[c]) { console.warn('[ACHUTA builder] "' + p.name + '" ' + kind + ':{' + c + '} — no such category. Categories: ' + CATS.map(function (x) { return x.id; }).join(", ")); return; }
            (p[kind][c] || []).forEach(function (id) {
              if (!PARTS[c].some(function (q) { return q.id === id; }))
                console.warn('[ACHUTA builder] "' + p.name + '" ' + kind + ':{' + c + '} lists unknown part id "' + id + '". Known ids: ' + PARTS[c].map(function (q) { return q.id; }).join(", "));
            });
          }
        });
      });
    });
  }

  /* ── steps ───────────────────────────────────────────
     The panel shows one step at a time. A step holds one or more
     categories; the second and later ones appear as sub-tabs and only
     while they apply (catAvailable). CATS keeps its own order because the
     auto-swap planner depends on it. STEPS only decides what is shown. */
  var STEPS = [
    { id: "case",     name: "Case",     cats: ["case"] },
    { id: "strap",    name: "Strap",    cats: ["band"] },
    { id: "movement", name: "Movement", cats: ["movement", "datewheel"] },
    { id: "dial",     name: "Dial",     cats: ["dial"] },
    { id: "hands",    name: "Hands",    cats: ["handset", "seconds", "gmthand"] },
    { id: "review",   name: "Review",   cats: [] }
  ];
  /* heading + one line of help per category (tab: label on the sub-tab) */
  var COPY = {
    "case":    { title: "Choose the case",         sub: "Sets the size and the character. Straps that don’t fit it are swapped for you." },
    band:      { title: "Choose the strap",        sub: "Bracelets and straps made for the case you picked." },
    movement:  { title: "Choose the movement",     sub: "The heart of the watch. It decides the date, the sweep and which hands fit.", tab: "Movement" },
    datewheel: { title: "Choose the date wheel",   sub: "The disc behind the date window. Match it to the dial, or let it stand out.", tab: "Date wheel" },
    dial:      { title: "Choose the dial",         sub: "The face of the watch. This is where most of the personality lives." },
    handset:   { title: "Choose the hands",        sub: "Hour and minute hands, cut for the movement you picked.", tab: "Hour & minute" },
    seconds:   { title: "Choose the seconds hand", sub: "Keep the one your handset ships with, or give it a contrasting sweep.", tab: "Seconds" },
    gmthand:   { title: "Choose the GMT hand",     sub: "The fourth hand. It tracks a second time zone.", tab: "GMT" }
  };
  var REVIEW = "review";
  var view = "case";                       /* a category id, or REVIEW */
  var onlyFits = true;                     /* "Fits only" / "All" */

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function stepOf(v) {
    return STEPS.filter(function (s) { return v === REVIEW ? s.id === REVIEW : s.cats.indexOf(v) >= 0; })[0];
  }
  function openCats(step) {
    return step.cats.filter(function (id) { return catAvailable(catById(id)); });
  }
  /* every stop on the way through, in order: case, band, … review */
  function route() {
    var r = [];
    STEPS.forEach(function (s) { r = r.concat(s.id === REVIEW ? [REVIEW] : openCats(s)); });
    return r;
  }
  function viewLabel(v) {
    if (v === REVIEW) return "Review";
    var s = stepOf(v);
    return s.cats[0] === v ? s.name : COPY[v].tab;
  }

  /* ── preview stack (z-order from LAYERS, per-part override) ── */
  function fmtPrice(v) { return (typeof PRICING !== "undefined" ? PRICING.currency : "$") + v; }
  function priceChip(p) {
    if (p.price == null) return "";
    return p.price === 0 ? "Included" : fmtPrice(p.price);
  }
  function priceOf(catId) {
    var p = part(catId);
    if (p.matchesHandset) return 0;                 /* included seconds costs nothing */
    if (!catAvailable(catById(catId))) return 0;    /* e.g. GMT hand without a GMT movement */
    return p.price || 0;
  }
  function secondsImg() {
    var sp = part("seconds");
    if (sp.matchesHandset) return part("handset").includedSeconds || PARTS.seconds[0].img;
    return sp.img;
  }
  function z(catKey, p) { return (p && p.layer != null) ? p.layer : LAYERS[catKey]; }
  /* swap a layer's image, with a short fade so the change is noticed */
  function setSrc(img, src) {
    if (img.getAttribute("src") === src) return;
    var first = !img.getAttribute("src");
    img.src = src;
    if (!first && img.animate && !window.matchMedia("(prefers-reduced-motion:reduce)").matches)
      img.animate([{ opacity: 0.15 }, { opacity: 1 }], { duration: 380, easing: "ease-out" });
  }
  function setLayer(id, catKey) {
    var p = part(catKey), img = document.getElementById(id);
    setSrc(img, p.img);
    img.style.zIndex = z(catKey, p);
  }
  var MINI = null;   /* mirror imgs for the bottom-bar preview on phones, built at init */
  function applyPreview() {
    setLayer("ly-case", "case");
    setLayer("ly-band", "band");
    setLayer("ly-mov", "movement");
    setLayer("ly-dial", "dial");
    setLayer("ly-hands", "handset");
    setSrc(document.getElementById("ly-sec"), secondsImg());
    document.getElementById("sec-rot").style.zIndex = z("seconds", part("seconds"));

    var mov = part("movement");
    var dw = part("datewheel");
    var ovls = (mov.windows || []).map(function (w) {
      if (w === "gmt") {
        var gp = part("gmthand");
        return { src: gp.img, z: (gp.layer != null ? gp.layer : LAYERS.gmt) };
      }
      var s = dw.imgs && dw.imgs[w];
      return s ? { src: s, z: (dw.layer != null ? dw.layer : LAYERS.window) } : null;
    }).filter(Boolean);
    [0, 1].forEach(function (i) {
      var img = document.getElementById("ly-ovl" + (i + 1));
      if (ovls[i]) { setSrc(img, ovls[i].src); img.style.zIndex = ovls[i].z; img.style.display = ""; }
      else { img.removeAttribute("src"); img.style.display = "none"; }
    });

    /* mirror every layer into the bottom-bar preview */
    if (MINI) ["ly-case", "ly-band", "ly-mov", "ly-dial", "ly-ovl1", "ly-ovl2", "ly-hands", "ly-sec"].forEach(function (id) {
      var srcEl = document.getElementById(id), m = MINI[id];
      if (!m) return;
      if (srcEl.getAttribute("src") && srcEl.style.display !== "none") {
        m.src = srcEl.src;
        m.style.display = "";
        m.style.zIndex = (id === "ly-sec" ? srcEl.parentElement : srcEl).style.zIndex;
      } else { m.removeAttribute("src"); m.style.display = "none"; }
    });

    /* beat rate follows the movement (NH3x = 6 beats/sec) */
    var bps = mov.bps || 6;
    document.getElementById("sec-rot").style.animationTimingFunction = "steps(" + (60 * bps) + ")";

    spreadLayers();
    renderPlate();
    sync3D();
  }

  /* start the sweep at the real current second, like a watch on the wrist */
  function syncSweep() {
    var now = new Date();
    var t = now.getSeconds() + now.getMilliseconds() / 1000;
    document.getElementById("sec-rot").style.animationDelay = (-t).toFixed(3) + "s";
  }

  /* ── build code (v2) ─────────────────────────────── */
  var ALPHA = "23456789ABCDEFGHJKMNPQRSTVWXYZ"; // 30 unambiguous chars
  /* every code version and its category order — APPEND-ONLY.
     When you add a category: copy the last line, add the new id at the
     end, bump VERSION. Older codes keep loading (new picks default 0). */
  var HISTORY = {
    2: ["case", "movement", "dial", "handset", "seconds"],
    3: ["case", "movement", "dial", "handset", "seconds", "datewheel"],
    4: ["case", "movement", "dial", "handset", "seconds", "datewheel", "band"],
    5: ["case", "movement", "dial", "handset", "seconds", "datewheel", "band", "gmthand"]
  };
  var VERSION = 5;

  function digits(s) { return [VERSION].concat(HISTORY[VERSION].map(function (id) { return s[id]; })); }
  function checksum(ds) {
    var sum = 0;
    for (var i = 0; i < ds.length; i++) sum += ds[i] * (i + 3);
    return sum % 30;
  }
  function encode(s) {
    var ds = digits(s);
    var chars = ds.map(function (d) { return ALPHA[d]; }).join("") + ALPHA[checksum(ds)];
    var mid = Math.floor(chars.length / 2);
    return "AH-" + chars.slice(0, mid) + "-" + chars.slice(mid);
  }
  function decode(str) {
    if (!str) return { err: "Enter a code." };
    var raw = String(str).toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (raw.slice(0, 2) === "AH") raw = raw.slice(2);
    if (raw.length < 4) return { err: "That code is too short." };
    var ver = ALPHA.indexOf(raw[0]);
    if (ver === 1) return { err: "That looks like a code from the previous builder — ask us and we’ll translate it." };
    var order = HISTORY[ver];
    if (!order) return { err: "This code is from a different builder version." };
    var need = order.length + 2;                     /* version + picks + checksum */
    if (raw.length !== need) return { err: "A v" + ver + " build code has " + need + " characters after AH." };
    var ds = [];
    for (var i = 0; i < need; i++) {
      var v = ALPHA.indexOf(raw[i]);
      if (v < 0) return { err: "Unrecognized character “" + raw[i] + "”." };
      ds.push(v);
    }
    var payload = ds.slice(0, need - 1), check = ds[need - 1];
    if (checksum(payload) !== check) return { err: "That code doesn’t check out — one character may be mistyped." };
    var s = {};
    CATS.forEach(function (c) { s[c.id] = 0; });     /* categories newer than the code default to first part */
    for (var c = 0; c < order.length; c++) {
      var val = payload[c + 1];
      if (!PARTS[order[c]] || val >= PARTS[order[c]].length) return { err: "That code doesn’t match the current parts list." };
      s[order[c]] = val;
    }
    return { state: s };
  }

  /* ── apply everything ────────────────────────────── */
  function apply() {
    applyPreview();
    renderPanel();

    var issues = selectionConflicts();
    var fit = document.getElementById("fit-status");
    fit.textContent = issues.length ? issues[0] : "Every part fits";
    fit.classList.toggle("is-no", issues.length > 0);

    var total = 0, count = 0;
    CATS.forEach(function (c) {
      total += priceOf(c.id);
      if (catAvailable(c) && !part(c.id).matchesHandset) count++;
    });
    var tot = document.getElementById("est-total"), was = tot.textContent;
    tot.textContent = fmtPrice(total);
    if (was !== "—" && was !== tot.textContent) {     /* brief gold flash when the price changes */
      tot.classList.remove("bump"); void tot.offsetWidth; tot.classList.add("bump");
    }
    document.getElementById("est-count").textContent = count + " parts";
    if (typeof PRICING !== "undefined") document.getElementById("est-note").textContent = PRICING.note;

    var code = encode(state);
    document.getElementById("build-code").textContent = code;

    var lines = [];
    CATS.forEach(function (c) {
      if (!catAvailable(c)) return;                 /* GMT hand is only listed with a GMT movement */
      var p = part(c.id);
      if (p.matchesHandset) { lines.push(c.name + ": " + p.name + " — matches " + part("handset").name); return; }
      lines.push(c.name + ": " + p.name + " (" + p.vendor + ")");
    });
    var body = "ACHUTA HANDMADE — commission request%0D%0A%0D%0ABuild code: " + code + "%0D%0A%0D%0A" +
      lines.join("%0D%0A") +
      "%0D%0A%0D%0AEstimated parts total: " + fmtPrice(total) + " (parts only)%0D%0A";
    document.getElementById("send-commission").setAttribute("href",
      "mailto:commissions@achutahandmade.com?subject=" + encodeURIComponent("Commission — " + code) + "&body=" + body);

    if (history.replaceState) history.replaceState(null, "", "#" + code);
  }

  /* ── part cards ──────────────────────────────────────
     One card per colour group (parts sharing group:), or per part. Cards
     are rebuilt whenever the build changes. */
  function cardUnits(catId) {
    var parts = PARTS[catId], seen = {}, units = [];
    parts.map(function (p, i) { return { p: p, i: i }; })
      .sort(function (a, b) { return ((b.p.featured ? 1 : 0) - (a.p.featured ? 1 : 0)) || (a.i - b.i); })
      .forEach(function (o) {
        var g = o.p.group;
        if (g && seen[g]) { seen[g].members.push(o.i); return; }
        var u = { members: [o.i] };
        if (g) seen[g] = u;
        units.push(u);
      });
    return units;
  }
  function tagKey(t) { return String(t).toLowerCase(); }
  function hasTag(p, key) {
    return (p.tags || []).some(function (t) { return tagKey(t) === key; });
  }
  function metaText(p) {
    return p.vendor + (p.note ? " · " + p.note : "");
  }
  function partImg(catId, p) {
    return p.matchesHandset ? (part("handset").includedSeconds || p.img) : p.img;
  }
  function thumb(catId, p, cls) {
    var t = el("span", cls + " " + catById(catId).thumb);
    t.style.backgroundImage = 'url("' + encodeURI(partImg(catId, p)) + '")';
    return t;
  }

  function renderCards(catId) {
    var parts = PARTS[catId], sel = state[catId];
    var plans = parts.map(function (p, i) { return i === sel ? { state: state, swaps: [] } : planChoice(catId, i); });
    var units = cardUnits(catId).map(function (u) {
      /* showAllOnly parts that would change the build wait behind "Show all" */
      u.fits = u.members.filter(function (i) { return !plans[i].err && !(parts[i].showAllOnly && plans[i].switched); });
      u.late = !u.fits.length && u.members.some(function (i) { return !plans[i].err; });
      return u;
    });

    /* style filter: tags of the parts on offer, merged case-insensitively */
    var tags = {}, order = [];
    units.forEach(function (u) {
      (onlyFits ? u.fits : u.members).forEach(function (i) {
        (parts[i].tags || []).forEach(function (t) {
          var k = tagKey(t);
          if (!tags[k]) { tags[k] = t.charAt(0).toUpperCase() + t.slice(1); order.push(k); }
        });
      });
    });
    if (filters[catId] && !tags[filters[catId]]) filters[catId] = null;
    var f = filters[catId];
    var pick = $("style-filter");
    pick.innerHTML = "";
    pick.appendChild(new Option("All styles", ""));
    order.sort().forEach(function (k) { pick.appendChild(new Option(tags[k], k)); });
    pick.value = f || "";
    $("style-wrap").hidden = order.length < 2;

    var shown = units.filter(function (u) {
      return (!onlyFits || u.fits.length) && (!f || (onlyFits ? u.fits : u.members).some(function (i) { return hasTag(parts[i], f); }));
    });
    /* parts that fit come first, then those behind "Show all"; ties keep catalogue order */
    shown = shown.filter(function (u) { return u.fits.length; })
      .concat(shown.filter(function (u) { return u.late; }))
      .concat(shown.filter(function (u) { return !u.fits.length && !u.late; }));

    var grid = $("grid");
    var focusKey = document.activeElement && grid.contains(document.activeElement)
      ? document.activeElement.getAttribute("data-key") : null;
    grid.innerHTML = "";
    shown.forEach(function (u) { grid.appendChild(buildCard(catId, u, plans, f)); });
    if (focusKey) {
      var back = grid.querySelector('[data-key="' + focusKey + '"]');
      if (back) back.focus({ preventScroll: true });
    }

    var hidden = onlyFits ? units.filter(function (u) { return !u.fits.length; }) : [], hiddenN = hidden.length;
    var allLate = hidden.every(function (u) { return u.late; });
    $("hidden-note").hidden = !hiddenN;
    $("hidden-text").textContent = allLate
      ? hiddenN + " more " + (hiddenN === 1 ? "needs" : "need") + " a different " + lateNeeds(hidden, parts) + "." : hiddenN === 1
      ? "1 more doesn’t fit this build." : hiddenN + " more don’t fit this build.";
  }

  /* "movement", for the line above "Show all" */
  function lateNeeds(units, parts) {
    var p = units.length && parts[units[0].members[0]];
    return p && p.switches ? catById(p.switches[0]).name.toLowerCase() : "part";
  }
  function buildCard(catId, u, plans, f) {
    var parts = PARTS[catId], sel = state[catId];
    var inBuild = u.members.indexOf(sel) >= 0;
    var pool = u.fits.length ? u.fits : u.members;
    var tagged = f ? pool.filter(function (i) { return hasTag(parts[i], f); }) : [];
    var face = inBuild ? sel : (tagged.length ? tagged[0] : pool[0]);
    var p = parts[face], plan = plans[face], off = !!plan.err;
    var swaps = off ? 0 : plan.swaps.length;

    var card = el("div", "card" + (inBuild ? " is-in" : "") + (off ? " is-off" : ""));
    var pic = el("span", "card-pic");
    pic.appendChild(thumb(catId, p, "card-thumb"));
    pic.appendChild(el("span", "badge " + (off ? "badge--no" : swaps ? "badge--swap" : "badge--fit"),
      off ? "Doesn’t fit" : swaps ? "Fits with a swap" : "Fits"));
    if (inBuild) pic.appendChild(el("span", "card-in", "In build"));
    card.appendChild(pic);

    var body = el("span", "card-body");
    body.appendChild(el("span", "card-name", p.name));
    body.appendChild(el("span", "card-meta", catId === "movement" && p.spec ? p.spec : metaText(p)));
    var why = off ? plan.err : swaps ? "Also switches " + swapText(plan.swaps) : "";
    if (why) body.appendChild(el("span", "card-why" + (off ? "" : " is-swap"), why));
    var foot = el("span", "card-foot");
    if (u.members.length > 1) {
      var dots = el("span", "dots");
      dots.setAttribute("role", "group");
      dots.setAttribute("aria-label", "Colours");
      u.members.forEach(function (i) {
        var d = el("button", "dot" + (plans[i].err ? " is-off" : ""));
        d.type = "button";
        d.setAttribute("data-key", catId + "-dot-" + i);
        d.setAttribute("aria-pressed", String(i === sel));
        d.setAttribute("aria-label", parts[i].name);
        d.title = plans[i].err || parts[i].name;
        d.disabled = !!plans[i].err;
        d.style.setProperty("--sw", parts[i].swatch || parts[i].css || "#888");
        d.addEventListener("click", function () { choose(catId, i); });
        dots.appendChild(d);
      });
      foot.appendChild(dots);
    }
    foot.appendChild(el("span", "card-price", priceChip(p)));
    body.appendChild(foot);
    card.appendChild(body);

    /* the whole card is one button; the colour dots sit above it */
    var hit = el("button", "card-hit");
    hit.type = "button";
    hit.setAttribute("data-key", catId + "-" + u.members[0]);
    hit.setAttribute("aria-pressed", String(inBuild));
    hit.setAttribute("aria-label", [p.name, priceChip(p), why].filter(Boolean).join(", "));
    if (off) hit.setAttribute("aria-disabled", "true");
    hit.addEventListener("click", function () { if (!off) choose(catId, face); });
    card.insertBefore(hit, card.firstChild);
    return card;
  }

  function choose(catId, i) {
    if (i === state[catId]) return;
    var plan = planChoice(catId, i);
    if (plan.err) return;
    var before = state;
    state = plan.state;
    apply();
    if (plan.swaps.length)
      toast("To fit " + PARTS[catId][i].name + ": " + swapText(plan.swaps), before);
  }

  /* ── toast, with undo when a previous build is passed ── */
  var toastT;
  function toast(text, before) {
    $("toast-text").textContent = text;
    var undo = $("toast-undo");
    undo.hidden = !before;
    undo.onclick = function () { state = before; apply(); hideToast(); };
    $("toast").classList.add("on");
    clearTimeout(toastT);
    toastT = setTimeout(hideToast, before ? 7000 : Math.max(3000, text.length * 75));
  }
  function hideToast() { $("toast").classList.remove("on"); }

  /* ── panel ───────────────────────────────────────── */
  function renderPanel() {
    /* the open category can stop applying, e.g. the GMT hand after an NH35 pick */
    if (view !== REVIEW && !catAvailable(catById(view))) view = stepOf(view).cats[0];
    var step = stepOf(view), n = STEPS.indexOf(step) + 1;

    [].forEach.call($("steps").children, function (b, i) {
      if (STEPS[i] === step) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
      b.classList.toggle("has-issue", stepIssue(STEPS[i]));
    });

    $("step-num").textContent = "0" + n + " / " + step.name;
    var review = view === REVIEW;
    $("step-title").textContent = review ? "Review your build" : COPY[view].title;
    $("step-sub").textContent = review
      ? "Every part, checked against the others. Send it when it looks right." : COPY[view].sub;
    $("pick").hidden = review;
    $("review").hidden = !review;

    var subs = $("subtabs"), cats = review ? [] : openCats(step);
    subs.innerHTML = "";
    subs.hidden = cats.length < 2;
    cats.forEach(function (id) {
      var b = el("button", "seg-btn", COPY[id].tab);
      b.type = "button";
      b.setAttribute("aria-pressed", String(id === view));
      b.addEventListener("click", function () {
        go(id);
        var on = subs.querySelector('[aria-pressed="true"]');
        if (on) on.focus({ preventScroll: true });
      });
      subs.appendChild(b);
    });

    if (review) renderReview(); else renderCards(view);

    var r = route(), next = r[r.indexOf(view) + 1];
    $("next").hidden = review;
    $("send-commission").hidden = !review;
    if (next) $("next-label").textContent = "Next: " + viewLabel(next);
  }

  /* does any part in this step clash with the rest of the build? */
  function catIssue(catId) {
    if (!catAvailable(catById(catId))) return null;
    return conflictIn(state, catId, part(catId));
  }
  function stepIssue(step) {
    return step.id === REVIEW ? selectionConflicts().length > 0
      : step.cats.some(function (id) { return !!catIssue(id); });
  }

  function go(v, focusHeading) {
    var changed = v !== view;
    view = v;
    renderPanel();
    autoLook();
    if (!changed) return;
    hideToast();
    $("panel-scroll").scrollTop = 0;
    if (isNarrow()) {                       /* phones scroll the page, not the panel */
      var y = $("panel").getBoundingClientRect().top + window.pageYOffset;
      if (window.pageYOffset > y) window.scrollTo(0, y);
    }
    if (focusHeading) $("step-title").focus({ preventScroll: true });
  }
  function isNarrow() { return window.matchMedia("(max-width:980px)").matches; }

  function renderReview() {
    var list = $("review-list");
    list.innerHTML = "";
    CATS.forEach(function (c) {
      if (!catAvailable(c)) return;
      var p = part(c.id), issue = catIssue(c.id);
      var row = el("li", "rv-row");
      row.appendChild(thumb(c.id, p, "rv-thumb"));
      var mid = el("div", "rv-mid");
      mid.appendChild(el("span", "rv-cat", c.name));
      mid.appendChild(el("span", "rv-name", p.name));
      mid.appendChild(el("span", "rv-fit" + (issue ? " is-no" : ""), issue || "Fits"));
      row.appendChild(mid);
      var end = el("div", "rv-end");
      end.appendChild(el("span", "rv-price", priceChip(p)));
      var ch = el("button", "link-btn", "Change");
      ch.type = "button";
      ch.setAttribute("aria-label", "Change " + c.name.toLowerCase());
      ch.addEventListener("click", function () { go(c.id, true); });
      end.appendChild(ch);
      row.appendChild(end);
      list.appendChild(row);
    });
  }

  /* ── the stage: views, drag to turn, zoom ────────────
     Parts are flat images on one shared canvas. The stage gives each layer
     its own depth, so the watch can be tilted and pulled apart. */
  var LOOKS = {
    front:    { yaw: 0,   pitch: 0,  zoom: 1,    gap: 0.05 },
    side:     { yaw: -32, pitch: 12, zoom: 1,    gap: 2.2 },     /* side and back exist in 3D only; */
    back:     { yaw: -32, pitch: 12, zoom: 1,    gap: 2.2 },     /* in photo mode they fall back to Angle */
    angle:    { yaw: -32, pitch: 12, zoom: 1,    gap: 2.2 },
    dial:     { yaw: 0,   pitch: 0,  zoom: 1.65, gap: 0.05 },
    movement: { yaw: 0,   pitch: 0,  zoom: 1.65, gap: 0.05, bare: true },
    exploded: { yaw: -48, pitch: 14, zoom: 0.9,  gap: 62 }
  };
  var look = "front", manualLook = "front";
  var cam = { yaw: 0, pitch: 0, zoom: 1 };
  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
  function drawCam() {
    $("rig").style.transform = "scale(" + cam.zoom.toFixed(3) + ") rotateX(" + cam.pitch.toFixed(2) +
      "deg) rotateY(" + cam.yaw.toFixed(2) + "deg)";
  }
  function layerEls() {
    return ["ly-band", "ly-mov", "ly-dial", "ly-ovl1", "ly-ovl2", "ly-hands", "sec-rot", "ly-case"].map($);
  }
  /* depth follows z-index: evenly spaced, centred on the middle of the stack */
  function spreadLayers() {
    var on = layerEls().filter(function (e) { return e.style.display !== "none"; });
    on.sort(function (a, b) { return (+a.style.zIndex || 0) - (+b.style.zIndex || 0); });
    var gap = LOOKS[look].gap;
    if (look === "exploded") gap = Math.min(gap, $("rig").offsetWidth * 0.15);
    on.forEach(function (e, i) {
      e.style.translate = "0px 0px " + ((i - (on.length - 1) / 2) * gap).toFixed(2) + "px";
    });
  }
  function setLook(name) {
    look = name;
    var L = LOOKS[name];
    cam = { yaw: L.yaw, pitch: L.pitch, zoom: L.zoom };
    $("rig").classList.toggle("is-bare", !!L.bare);
    [].forEach.call(document.querySelectorAll("[data-look]"), function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-look") === name));
    });
    spreadLayers();
    drawCam();
    if (three && in3D) three.setView(name);
  }

  /* ── 3D mode ─────────────────────────────────────────
     js/watch3d.js is fetched the first time someone presses "3D". */
  var three = null, in3D = false, loading3D = null;
  function build3D() {
    var sec = part("seconds"), b = {}, gmt = catById("gmthand"), dw = catById("datewheel");
    ["case", "band", "movement", "dial", "handset"].forEach(function (k) { b[k] = part(k); });
    b.secondsImg = secondsImg();
    b.secondsModel = sec.matchesHandset ? null : sec.model;
    b.gmthand = catAvailable(gmt) ? part("gmthand") : null;
    b.datewheel = catAvailable(dw) ? part("datewheel") : null;
    return b;
  }
  function sync3D() {
    if (!in3D || !three) return Promise.resolve();
    return three.setBuild(build3D()).catch(function (e) {
      console.error(e);
      setMode("photo");
      toast("This build couldn’t be shown in 3D, so here is the photo view.");
    });
  }
  /* auto: opened by the page, not by a click, so a failure goes to Photo with a
     quiet line under the watch instead of a pop-up */
  function setMode(mode, auto) {
    in3D = mode === "3d";
    var stage = $("stage");
    [].forEach.call(document.querySelectorAll("[data-mode]"), function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-mode") === mode));
    });
    stage.classList.toggle("is-3d", in3D);
    $("stage-3d").hidden = !in3D;
    if (!in3D) {
      if (three) three.stop();
      stage.classList.remove("is-loading");
      if (look === "side" || look === "back") { manualLook = "angle"; setLook("angle"); }
      hint();
      return;
    }
    stage.classList.add("is-loading");                /* the photo stays up until the model is ready */
    hint("Loading 3D…");
    loading3D = loading3D || import("./watch3d.js?v=6").then(function (m) {
      three = m.create($("stage-3d"));
      three.setBackdrop(stage.getAttribute("data-backdrop") === "light");
    });
    loading3D.then(sync3D).then(function () {
      if (!in3D) return;
      three.setZoom(!isNarrow());
      three.start();
      three.setView(look);
      stage.classList.remove("is-loading");
      hint();
    }).catch(function (e) {
      console.error(e);
      loading3D = null;
      setMode("photo");
      if (auto) hint("Photo view. " + why3DFailed(), true);
      else toast(why3DFailed());
    });
  }
  function why3DFailed() {
    if (location.protocol === "file:") return "3D needs the site’s web address. It can’t load when builder.html is opened as a file.";
    var gl = null;
    try { gl = document.createElement("canvas").getContext("webgl2"); } catch (e) { /* no 3D graphics */ }
    if (!gl) return "3D graphics are turned off in this browser. Turn on hardware acceleration in its settings, then restart it.";
    return "The 3D view didn’t load. Refresh the page and try again.";
  }
  function hint(text, keep) {
    var h = document.querySelector(".stage-hint");
    h.textContent = text || "Drag to turn · scroll to zoom";
    h.classList.toggle("is-note", !!keep);            /* notes show on phones too */
  }
  /* the movement sits behind the dial, so show it while it is being chosen */
  function autoLook() {
    var want = view === "movement" ? "movement" : manualLook;
    if (want !== look) setLook(want);
  }
  function initStage() {
    var stage = $("stage-view"), rig = $("rig"), drag = null;
    [].forEach.call(document.querySelectorAll("[data-look]"), function (b) {
      b.addEventListener("click", function () {
        var name = b.getAttribute("data-look");
        /* the movement close-up is only kept while you are on that step */
        if (name !== "movement") manualLook = name;
        setLook(name);
      });
    });
    $("reset-view").addEventListener("click", function () { manualLook = "front"; setLook("front"); });

    stage.addEventListener("pointerdown", function (e) {
      if (e.button) return;
      drag = { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch };
    });
    stage.addEventListener("pointermove", function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.on) {
        if (Math.abs(dx) + Math.abs(dy) < 5) return;
        drag.on = true;
        stage.setPointerCapture(e.pointerId);
        rig.classList.add("is-drag");
        if (LOOKS[look].gap < 1) {          /* a flat view gets some depth once it turns */
          var keep = cam.zoom, bare = LOOKS[look].bare;
          if (!bare) { setLook("angle"); manualLook = "angle"; cam.zoom = keep; }
        }
      }
      cam.yaw = clamp(drag.yaw + dx * 0.35, -62, 62);
      if (e.pointerType !== "touch") cam.pitch = clamp(drag.pitch - dy * 0.3, -40, 40);
      drawCam();
    });
    function end() { drag = null; rig.classList.remove("is-drag"); }
    stage.addEventListener("pointerup", end);
    stage.addEventListener("pointercancel", end);
    stage.addEventListener("wheel", function (e) {
      if (isNarrow()) return;               /* there the page itself scrolls */
      e.preventDefault();
      cam.zoom = clamp(cam.zoom * Math.exp(-e.deltaY * 0.0012), 0.6, 3.2);
      drawCam();
    }, { passive: false });
    window.addEventListener("resize", function () {
      spreadLayers();
      if (three) three.setZoom(!isNarrow());
    });
    [].forEach.call(document.querySelectorAll("[data-mode]"), function (b) {
      b.addEventListener("click", function () { setMode(b.getAttribute("data-mode")); });
    });

    [].forEach.call(document.querySelectorAll("[data-light]"), function (b) {
      b.addEventListener("click", function () {
        var light = b.getAttribute("data-light");
        $("stage").setAttribute("data-backdrop", light);
        if (three) three.setBackdrop(light === "light");
        [].forEach.call(document.querySelectorAll("[data-light]"), function (x) {
          x.setAttribute("aria-pressed", String(x === b));
        });
      });
    });
  }

  /* spec plate: sizes are read from the note: text, e.g. "38mm case diameter" */
  function fromNote(p, re) {
    var m = re.exec(p.note || "");
    return m ? m[1] + " mm" : null;
  }
  function renderPlate() {
    var c = part("case"), d = part("dial"), m = part("movement");
    var rows = [
      ["Case", fromNote(c, /([\d.]+)\s*mm case diameter/i)],
      ["Lug to lug", fromNote(c, /([\d.]+)\s*mm lug-to-lug/i)],
      ["Dial", d.specs && d.specs.dial_mm ? d.specs.dial_mm + " mm" : null],
      ["Calibre", m.name.replace(/^Seiko\s+/, "")],
      ["Beat", (m.bps || 6) + " / sec"]
    ];
    var host = $("plate");
    host.innerHTML = "";
    rows.forEach(function (r) {
      if (!r[1]) return;
      var g = el("div");
      g.appendChild(el("dt", null, r[0]));
      g.appendChild(el("dd", null, r[1]));
      host.appendChild(g);
    });
  }

  /* ── share card: a PNG of the build, drawn in the browser ── */
  function loadImg(src) {
    return new Promise(function (ok) {
      var i = new Image();
      i.onload = function () { ok(i); };
      i.onerror = function () { ok(null); };
      i.src = src;
    });
  }
  function drawCard() {
    var code = encode(state), total = fmtPrice(priceForState(state));
    var layers = layerEls().filter(function (e) { return e.style.display !== "none"; })
      .sort(function (a, b) { return (+a.style.zIndex || 0) - (+b.style.zIndex || 0); })
      .map(function (e) { return { src: e.id === "sec-rot" ? $("ly-sec").src : e.src, spin: e.id === "sec-rot" }; });
    var rows = CATS.filter(catAvailable).map(function (c) { return [c.name.split(" / ")[0], part(c.id).name]; });
    var fonts = document.fonts ? Promise.all([
      document.fonts.load('300 60px "Cormorant Garamond"'), document.fonts.load('400 24px "Jost"')
    ]).catch(function () {}) : Promise.resolve();
    return Promise.all([fonts].concat(layers.map(function (l) { return loadImg(l.src); }))).then(function (got) {
      var W = 1200, H = 1500, cv = document.createElement("canvas"), x = cv.getContext("2d");
      cv.width = W; cv.height = H;
      x.fillStyle = "#0c0a08"; x.fillRect(0, 0, W, H);
      var g = x.createRadialGradient(W / 2, 560, 40, W / 2, 560, 620);
      g.addColorStop(0, "rgba(199,154,110,.20)"); g.addColorStop(1, "rgba(199,154,110,0)");
      x.fillStyle = g; x.fillRect(0, 0, W, H);

      var w = 750, h = 1000, cx = W / 2, cy = 560;
      layers.forEach(function (l, i) {
        var im = got[i + 1];
        if (!im) return;
        x.save(); x.translate(cx, cy);
        if (l.spin) x.rotate(204 * Math.PI / 180);
        x.drawImage(im, -w / 2, -h / 2, w, h);
        x.restore();
      });

      function text(s, px, py, font, color, align, space) {
        x.font = font; x.fillStyle = color; x.textAlign = align || "left";
        if ("letterSpacing" in x) x.letterSpacing = space || "0px";
        x.fillText(s, px, py);
      }
      var serif = '"Cormorant Garamond", Georgia, serif', sans = '"Jost", system-ui, sans-serif';
      text("ACHUTA HANDMADE", 70, 90, "400 24px " + sans, "#eae3d6", "left", "8px");
      text(code, W - 70, 90, "400 24px " + sans, "#c79a6e", "right", "3px");
      x.fillStyle = "rgba(199,154,110,.35)"; x.fillRect(70, 1110, W - 140, 1);
      rows.forEach(function (r, i) {
        var col = i % 2, px = col ? W / 2 + 20 : 70, py = 1165 + Math.floor(i / 2) * 78;
        text(r[0], px, py, "400 20px " + sans, "rgba(234,227,214,.62)");
        x.font = "400 30px " + serif;
        var s = r[1], max = W / 2 - 100;
        while (s.length > 4 && x.measureText(s).width > max) s = s.slice(0, -2).trim() + "…";
        text(s, px, py + 34, "400 30px " + serif, "#eae3d6");
      });
      text("Estimated parts total", W - 70, 1420, "400 20px " + sans, "rgba(234,227,214,.62)", "right");
      text(total, W - 70, 1465, "300 46px " + serif, "#eae3d6", "right");
      return new Promise(function (ok, no) {
        cv.toBlob(function (b) { if (b) ok(b); else no(new Error("no image")); }, "image/png");
      });
    });
  }
  function initShare() {
    var dlg = $("share"), img = $("share-img"), save = $("share-save"), url = null;
    $("share-open").addEventListener("click", function () {
      var btn = this;
      btn.disabled = true;
      drawCard().then(function (blob) {
        if (url) URL.revokeObjectURL(url);
        url = URL.createObjectURL(blob);
        img.src = url;
        save.href = url;
        save.download = "achuta-" + encode(state) + ".png";
        dlg.showModal();
      }).catch(function () {
        toast("The card couldn’t be drawn. Try again.");
      }).then(function () { btn.disabled = false; });
    });
    $("share-close").addEventListener("click", function () { dlg.close(); });
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
  }

  /* ── copy / load / deep link ─────────────────────── */
  function copyText(text, done) {
    function fallback() {
      var t = document.createElement("textarea");
      t.value = text; document.body.appendChild(t); t.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) {}
      document.body.removeChild(t);
      toast(ok ? done : "Couldn’t copy. Select it by hand: " + text);
    }
    if (navigator.clipboard && navigator.clipboard.writeText)
      navigator.clipboard.writeText(text).then(function () { toast(done); }, fallback);
    else fallback();
  }
  function initActions() {
    STEPS.forEach(function (s, i) {
      var b = el("button", "step");
      b.type = "button";
      b.appendChild(el("span", "step-no", "0" + (i + 1)));
      b.appendChild(el("span", "step-name", s.name));
      b.addEventListener("click", function () { go(s.id === REVIEW ? REVIEW : s.cats[0]); });
      $("steps").appendChild(b);
    });
    $("next").addEventListener("click", function () {
      var r = route();
      go(r[r.indexOf(view) + 1] || REVIEW, true);
    });
    function setFits(v) {
      onlyFits = v;
      $("fits-only").setAttribute("aria-pressed", String(v));
      $("fits-all").setAttribute("aria-pressed", String(!v));
      renderCards(view);
    }
    $("fits-only").addEventListener("click", function () { setFits(true); });
    $("fits-all").addEventListener("click", function () { setFits(false); });
    $("show-all").addEventListener("click", function () { setFits(false); $("fits-all").focus({ preventScroll: true }); });
    $("style-filter").addEventListener("change", function () {
      filters[view] = this.value || null;
      renderCards(view);
    });

    $("start-over").addEventListener("click", function () {
      var before = state;
      state = copyState(DEFAULT);
      apply();
      go("case");
      toast("Back to the starting build.", before);
    });
    $("copy-link").addEventListener("click", function () { copyText(location.href, "Link copied."); });
    $("copy-code").addEventListener("click", function () {
      var code = encode(state);
      copyText(code, "Copied " + code);
    });

    var msg = $("load-msg");
    function tryLoad(val) {
      var r = decode(val);
      if (r.err) { msg.textContent = r.err; msg.className = "load-msg err"; return; }
      state = r.state;
      apply();
      var conflicts = selectionConflicts();
      msg.textContent = conflicts.length
        ? "Build loaded as commissioned. Heads-up: " + conflicts[0] + "."
        : "Build loaded. Every part is set exactly as commissioned.";
      msg.className = "load-msg " + (conflicts.length ? "err" : "ok");
    }
    $("load-code").addEventListener("click", function () { tryLoad($("code-input").value); });
    $("code-input").addEventListener("keydown", function (e) { if (e.key === "Enter") tryLoad(this.value); });

    function fromHash() {
      if (location.hash.length <= 4) return false;
      var r = decode(location.hash.slice(1));
      if (r.state) state = r.state;
      return !!r.state;
    }
    fromHash();
    window.addEventListener("hashchange", function () { if (fromHash()) apply(); });
  }

  /* ── phones: small live preview in the bottom bar once the stage is off screen ── */
  function initMini() {
    var host = $("mini-stack");
    MINI = {};
    ["ly-band", "ly-mov", "ly-dial", "ly-ovl1", "ly-ovl2", "ly-hands", "ly-sec", "ly-case"].forEach(function (id) {
      var img = el("img", "mini-layer" + (id === "ly-sec" ? " mini-sec" : ""));
      img.alt = "";
      host.appendChild(img);
      MINI[id] = img;
    });
    host.addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" });
    });
    new IntersectionObserver(function (es) {
      es.forEach(function (e) { host.classList.toggle("on", !e.isIntersecting); });
    }, { threshold: 0.15 }).observe($("stage"));
  }

  /* ── my builds (this browser) ────────────────────── */
  var SAVE_KEY = "achuta-builds-v1";
  function storageOK() {
    try { localStorage.setItem("__t", "1"); localStorage.removeItem("__t"); return true; }
    catch (e) { return false; }
  }
  function getSaved() {
    try { return JSON.parse(localStorage.getItem(SAVE_KEY) || "[]"); } catch (e) { return []; }
  }
  function priceForState(s) {
    var t = 0;
    var mov = PARTS.movement[s.movement] || PARTS.movement[0];
    CATS.forEach(function (c) {
      if (c.requiresWindow && !movHasWindow(mov, c.requiresWindow)) return;
      var p = PARTS[c.id][s[c.id]];
      if (p && !p.matchesHandset) t += p.price || 0;
    });
    return t;
  }
  function renderSaved() {
    var list = document.getElementById("saved-list");
    var empty = document.getElementById("saved-empty");
    if (!list) return;
    var builds = getSaved();
    list.innerHTML = "";
    empty.style.display = builds.length ? "none" : "";
    builds.forEach(function (bld) {
      var r = decode(bld.code);
      var row = document.createElement("div");
      row.className = "saved-row";
      var when = new Date(bld.ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
      var price = r.state ? fmtPrice(priceForState(r.state)) : "—";
      row.innerHTML =
        '<span class="saved-name">' + bld.name + '</span>' +
        '<span class="saved-meta">' + bld.code + " · " + when + " · " + price + "</span>" +
        '<span class="saved-actions">' +
        '<button type="button" class="btn btn--ghost saved-load">Load</button>' +
        '<button type="button" class="saved-del" aria-label="Delete ' + bld.name + '">✕</button></span>';
      row.querySelector(".saved-load").addEventListener("click", function () {
        var res = decode(bld.code);
        if (res.state) {
          var before = state;
          state = res.state; apply();
          toast("“" + bld.name + "” loaded.", before);
        }
      });
      row.querySelector(".saved-del").addEventListener("click", function () {
        persistSaved(getSaved().filter(function (x) { return x.code !== bld.code; }));
      });
      list.appendChild(row);
    });
  }
  function persistSaved(builds) {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(builds)); } catch (e) {}
    renderSaved();
  }
  function initSaved() {
    var box = document.getElementById("saved-box");
    var btn = document.getElementById("save-build");
    if (!box || !btn) return;
    if (!storageOK()) { box.style.display = "none"; btn.style.display = "none"; return; }
    btn.addEventListener("click", function () {
      var code = encode(state);
      var name = part("case").name + " · " + part("dial").name;
      var builds = getSaved().filter(function (x) { return x.code !== code; });
      builds.unshift({ code: code, name: name, ts: Date.now() });
      persistSaved(builds.slice(0, 8));
      toast("Saved to My builds: " + name);
    });
    renderSaved();
  }

  initActions();
  initMini();
  initStage();
  initShare();
  initSaved();
  syncSweep();
  apply();
  setLook("front");
  setMode("3d", true);                                /* the page opens in 3D; "photo" here opens it in Photo */
  lintRules();

  /* owner hook: tweak PARTS in the console, then ACHUTA.refresh() */
  window.ACHUTA = {
    parts: PARTS,
    refresh: apply,
    getState: function () { var s = {}; for (var k in state) s[k] = state[k]; return s; }
  };
})();


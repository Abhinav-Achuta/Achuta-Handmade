/* ACHUTA HANDMADE — safe edits to js/parts-data.js, used by add-part.html.
   Only ever appends: existing entries keep their place, so old build codes
   keep working. Comments and layout are left as they are. */

/* index just past the bracket that closes the one at `open`, skipping
   strings and comments */
function closeOf(t, open) {
  let depth = 0;
  for (let i = open; i < t.length; i++) {
    const c = t[i];
    if (c === "/" && t[i + 1] === "/") { i = t.indexOf("\n", i); if (i < 0) break; continue; }
    if (c === "/" && t[i + 1] === "*") { i = t.indexOf("*/", i) + 1; continue; }
    if (c === '"' || c === "'" || c === "`") { for (i++; t[i] !== c; i++) if (t[i] === "\\") i++; continue; }
    if ("[{(".includes(c)) depth++;
    if ("]})".includes(c) && --depth === 0) return i + 1;
  }
  throw new Error("parts-data.js has an unclosed bracket.");
}
/* end of the last real code before `end` (ignores spaces and comments) */
function lastCode(t, start, end) {
  let last = start;
  for (let i = start + 1; i < end; i++) {
    const c = t[i];
    if (c === "/" && t[i + 1] === "/") { i = t.indexOf("\n", i); continue; }
    if (c === "/" && t[i + 1] === "*") { i = t.indexOf("*/", i) + 1; continue; }
    if (c === '"' || c === "'" || c === "`") { for (i++; t[i] !== c; i++) if (t[i] === "\\") i++; last = i; continue; }
    if (!/\s/.test(c)) last = i;
  }
  return last;
}
function listOf(t, cat) {
  const from = t.indexOf("var PARTS"), m = new RegExp("\\n  " + cat + "\\s*:\\s*\\[").exec(t.slice(from));
  if (from < 0 || !m) throw new Error("Couldn’t find the “" + cat + "” list in parts-data.js.");
  const open = from + m.index + m[0].length - 1;
  return { open, end: closeOf(t, open) - 1 };
}
export function addPart(t, cat, entry) {
  const { open, end } = listOf(t, cat), last = lastCode(t, open, end);
  const comma = t[last] === "," || t[last] === "[" ? "" : ",";
  /* new entry goes on its own lines, just before the closing bracket */
  const tail = t.lastIndexOf("\n", end) + 1;
  const at = tail > last ? tail : end;
  return t.slice(0, last + 1) + comma + t.slice(last + 1, at) + (at === end ? "\n" : "") + entry + "\n" + t.slice(at);
}
/* let part `ownerId` take the new part: adds newId to its compatible list for
   `cat`. A part without such a list already takes everything. */
export function allow(t, ownerCat, ownerId, cat, newId) {
  const { open, end } = listOf(t, ownerCat);
  let i = open + 1;
  for (;;) {
    while (i < end && t[i] !== "{") {
      if (t[i] === "/" && t[i + 1] === "/") i = t.indexOf("\n", i);
      else if (t[i] === "/" && t[i + 1] === "*") i = t.indexOf("*/", i) + 2;
      else i++;
    }
    if (i >= end) throw new Error("Couldn’t find " + ownerId + " in parts-data.js.");
    const stop = closeOf(t, i), body = t.slice(i, stop);
    if (body.includes('id: "' + ownerId + '"')) {
      const c = body.search(/\n?\s*compatible\s*:\s*\{/);
      if (c < 0) return t;
      const co = i + body.indexOf("{", c), ce = closeOf(t, co), m = new RegExp("\\b" + cat + "\\s*:\\s*\\[").exec(t.slice(co, ce));
      if (!m) return t;
      const lo = co + m.index + m[0].length - 1, le = closeOf(t, lo) - 1, last = lastCode(t, lo, le);
      const sep = t[last] === "[" ? "" : t[last] === "," ? " " : ", ";
      return t.slice(0, last + 1) + sep + JSON.stringify(newId) + t.slice(last + 1);
    }
    i = stop;
  }
}
export function read(t) { return new Function(t + "\n;return PARTS;")(); }
/* the edited file must still load, with every old part in its old place */
export function check(before, after, cat, id) {
  const a = read(before), b = read(after);
  for (const k in a) {
    if (!b[k]) throw new Error("The edit would lose the “" + k + "” list.");
    a[k].forEach((p, i) => { if (!b[k][i] || b[k][i].id !== p.id) throw new Error("The edit would move " + p.id + "."); });
    const more = b[k].length - a[k].length;
    if (more !== (k === cat ? 1 : 0)) throw new Error("The edit changed the “" + k + "” list unexpectedly.");
  }
  if (b[cat][b[cat].length - 1].id !== id) throw new Error("The new part didn’t land at the end of its list.");
  return b;
}
/* one entry, in the style of the file */
export function entryText(p) {
  const v = x => Array.isArray(x) ? "[" + x.map(v).join(", ") + "]"
    : x && typeof x === "object" ? "{ " + Object.keys(x).map(k => k + ": " + v(x[k])).join(", ") + " }" : JSON.stringify(x);
  const line = keys => keys.filter(k => p[k] !== undefined).map(k => k + ": " + v(p[k])).join(", ");
  const rows = [["id", "price", "name", "vendor", "url"], ["group", "swatch"], ["tags", "img"], ["includedSeconds"], ["windows", "bps"], ["spec"], ["note"], ["specs"], ["accepts"], ["compatible"], ["model"]]
    .map(line).filter(Boolean);
  return "    { " + rows.join(",\n      ") + " },";
}

/* ═══════════════════════════════════════════════════════
   ACHUTA HANDMADE — parts catalogue
   ─────────────────────────────────────────────────────────
   THE EASY WAY: open tools/add-part.html. It turns a picture into a
   part and writes the entry here for you (README.md → 9.3).

   BY HAND — ADDING A REAL VENDOR PART (e.g. from Nomad Watch Works,
   Namoki, Crystaltimes, DLW …):

   1. Save a transparent PNG of the part, aligned on the same
      840×1120 canvas (watch centre at exactly 50%/50%,
      dial diameter ≈ 38% of canvas width) into /parts.
      • cases include bezel and crown, with the dial area left
        TRANSPARENT (cases render on top of the dial); bands and
        bracelets are their own category and layer
      • dials include indices and minute track
      • handsets are hour+minute set at 10:08
      • seconds hands are drawn pointing at 12 (they sweep live)
   2. APPEND an entry to the END of the category list below —
      never reorder or delete entries, or previously issued
      build codes will point at the wrong parts.
   3. COMPATIBILITY RULES (all optional, all owner-editable):
      • specs:   physical attributes of THIS part,
                 e.g.  specs: { dial_mm: 28.5 }
      • accepts: constraints THIS part imposes on any other part
                 that declares the matching spec, e.g. a case that
                 only takes dials up to 28.5 mm:
                 accepts: { dial_mm: { max: 28.5 } }
                 Supported: { min, max, equals, oneOf: [...] }
      • compatible:   explicit whitelist per category, e.g.
                      compatible: { handset: ["hs-baton-rose"] }
                      (parts NOT listed are greyed out)
      • incompatible: explicit blacklist per category, e.g.
                      incompatible: { seconds: ["sec-lollipop"] }
      Parts that don't declare a spec are never constrained by it —
      so "this case ONLY accepts bracelet X" is best written as a
      whitelist on the case: compatible: { band: ["band-x-id"] }.
      (accepts also allows shorthand: { k: "value" } means equals,
      { k: ["a","b"] } means oneOf. Misconfigured rules print
      warnings in the browser console.)
      Incompatible parts grey out in BOTH directions with the reason
      shown on the card, so clients can never build an invalid combo.
   4. movements may set bps (beats per second) — the preview's
      sweep steps at 60×bps micro-ticks per minute (default 6,
      i.e. 21,600 vph; a 28,800 vph movement would be bps: 8).
   5. COLOUR VARIANTS: parts sharing the same group: "name" render as
      ONE card with a colour dot per variant (dot colour = swatch:).
      Each variant is still its own part with its own code index,
      price, image, and rules — APPEND new colourways at the END of
      the category list (grouping is by the group string, not by
      position, so old build codes stay valid). Worked example: the
      two "royal-oak" case entries below; full walkthrough in
      README.md → "Colour variants — worked example".
   6. handsets set includedSeconds: the image of the seconds hand the
      kit ships with. The "Included with handset" seconds option
      (matchesHandset: true) renders that image and follows the handset
      live; featured: true floats a part to the front of its grid
      WITHOUT changing its code index.
      switches: ["movement"] lets a part change the movement to one it
      fits, with an Undo; showAllOnly: true keeps it behind "Show all"
      until then. The VH handsets use both.
   7. vendor + url are shown on the card and included in the
      commission email.
   8. model (optional) improves the part in 3D: README.md → 9.11.
   ═══════════════════════════════════════════════════════ */

/* ═══ LAYER ORDER ═══
   Higher number = closer to the viewer. Edit freely — this is the whole
   stacking system. Any individual part can override its category with
   its own `layer: <number>` field (e.g. a domed-crystal part at 90).
   `window` and `gmt` are the movement's aperture/hand overlays. */
/* ═══ PRICING ═══
   price: on any part = estimated cost shown on its card and summed
   into the running total. price: 0 shows as "Included"; omit price
   to show nothing. ALL SEEDED PRICES ARE PLACEHOLDERS — edit freely. */
var PRICING = {
  currency: "$",
  note: "Parts only — assembly quoted with your commission."
};

var LAYERS = {
  band: 10,        /* straps & bracelets — under everything            */
  movement: 20,    /* visible through skeleton / cutout dials          */
  dial: 30,
  window: 40,      /* date & day-date apertures                        */
  gmt: 45,         /* the selected GMT hand (gmthand category)         */
  handset: 50,
  seconds: 60,
  case: 70         /* on top: the bezel overlaps the dial edge,        */
};                 /* like a real watch                                */

var PARTS = {

  case: [
    { id: "case-royal-oak-rose", price: 105,    name: "Royal Oak · rose gold", vendor: "nomods", url: "",
      group: "royal-oak", swatch: "#c98a5f",
      tags: ["Royal Oak", "Rose gold"], img: "parts/case-royal-oak-rose.png",
      note: "Octagonal bezel · 37mm lug-to-lug",
      accepts: { mov_brand: ["nh", "vh"] },                /* movements declare specs:{mov_brand} */
      compatible: { band: ["band-bracelet-rose"] } },  /* ONLY the Royal Oak bracelet */
    // { id: "case-oct-steel", price: 68,   name: "Octagon · steel", vendor: "ACHUTA stock", url: "",
    //   tags: ["Octagon", "Steel"], img: "parts/case-oct-steel.png",
    //   note: "Octagonal bezel · 8 screws" },
    // { id: "case-diver-steel", price: 75, name: "Diver · steel", vendor: "ACHUTA stock", url: "",
    //   tags: ["Round", "Steel"], img: "parts/case-diver-steel.png",
    //   note: "120-click bezel · fits dials ≤ 28.5 mm",
    //   accepts: { dial_mm: { max: 28.5 } } },
    // { id: "case-cushion-onyx", price: 72, name: "Cushion · onyx", vendor: "ACHUTA stock", url: "",
    //   tags: ["Cushion", "Onyx"], img: "parts/case-cushion-onyx.png",
    //   note: "Fits dials ≤ 28.5 mm",
    //   accepts: { dial_mm: { max: 28.5 } } },
    { id: "case-royal-oak-steel", price: 95,   name: "Royal Oak · steel", vendor: "nomods", url: "",
      group: "royal-oak", swatch: "#cfd2d6",
      tags: ["Royal Oak", "Steel"], img: "parts/case-royal-oak-steel.png",
      note: "Octagonal bezel · 37mm lug-to-lug",
      accepts: { mov_brand: ["nh", "vh"] },
      compatible: { band: ["band-bracelet-rose"] } },
    { id: "case-pilot-steel", price: 45,   name: "Pilot · steel", vendor: "Tandorio", url: "",
      group: "pilot", swatch: "#B8ADAB",
      tags: ["pilot", "Steel"], img: "parts/case-pilot-steel.png",
      note: "pilot style · 36mm case diameter",
      accepts: { mov_brand: ["nh", "vh"], dial_mm: { max: 28.5 } },
      compatible: { band: ["band-leather-lightbrown", "band-leather-cognac", "band-leather-noir", "band-rubber-noir", "band-nato-black-and-grey", "band-leather-aviator-midnight", "band-leather-aviator-green"] } },
    { id: "case-prx-steel", price: 50,   name: "PRX · steel", vendor: "Grayss", url: "",
      group: "prx", swatch: "#cfd2d6",
      tags: ["prx", "Steel"], img: "parts/case-prx-steel.png",
      note: "prx style · 40mm case diameter",
      accepts: { mov_brand: ["nh", "vh"], dial_mm: { max: 28.5 } },
      compatible: { band: ["band-prx-steel"] } },
    { id: "case-field-nmk912-steel", price: 120,   name: "Field · steel", vendor: "Namoki", url: "https://www.namokimods.com/products/nmk912-field-watch-case-polished-finish?_pos=41&_sid=e41612c2a&_ss=r&_su_rec=xZFVbLwuwKW_BcEzRjUY-ZzJEkef_zsNImKQiTz1Z43P5NmkO80tLkz5_0i7Z9Hu54-HlP13Fl2xdlrx1W7U9eFA1Vbig3NvYDWS7cgOzDLfw-RHMXgkWohL4BSjg9XmxgOSH21Pik0FBTyffxT2Zt6IyXfiG2IsbEt2bLAiX7j5VVSY226LzMdj2-x8PWASTPwNuc9IZFN6IRkytx0SmH7hC_QFaA_AsdRW2uOC93g1p4UPmm7GPlNzXpG2IGtchwpr3OLX0Ostia_EiioOTWOUhdOhMo9vBIyeogoJShQX8DiQNfVNywCc0D6Bbnbw92TVofviW7MncLkDUUrAYnjyHA&_su_rec_id=cb4d7e73-cd5a-4d75-8c32-c746eb4a2c71-1794510921",
      group: "field", swatch: "#B8ADAB",
      tags: ["field", "Steel"], img: "parts/case-field-nmk912-steel.png",
      note: "Khaki field style · 38mm case diameter",
      accepts: { mov_brand: ["nh", "vh"], dial_mm: { max: 28.5 } },
      compatible: { band: ["band-leather-lightbrown", "band-leather-cognac", "band-leather-noir", "band-rubber-noir", "band-nato-black-and-grey", "band-leather-aviator-midnight", "band-leather-aviator-green"] } },
    { id: "case-square-NMK966 P1 Retro-steel", price: 120,   name: "Square · steel", vendor: "Namoki", url: "https://www.namokimods.com/collections/all-cases/products/nmk966-p1-retro-case-bundle-steel-finish",
      group: "square", swatch: "#B8ADAB",
      tags: ["square", "Steel"], img: "parts/case-square-NMK966 P1 Retro-steel.png",
      note: "Square case · 35.5mm case diameter",
      accepts: { mov_brand: ["nh", "vh"], dial_mm: { max: 28.5 } },
      compatible: { band: ["band-leather-lightbrown", "band-leather-cognac", "band-leather-noir", "band-rubber-noir", "band-nato-black-and-grey", "band-leather-aviator-midnight", "band-leather-aviator-green"] } },
  ],

  movement: [
    { id: "mov-nh35", price: 105, name: "Seiko NH35", vendor: "Seiko · Mechanical", url: "",
      tags: ["Date", "Hacking"], img: "parts/mov-nh35.png",
      windows: ["date"], bps: 6,
      spec: "Automatic · date · 21,600 vph · sweeping seconds", 
      specs: { mov_brand: "nh" },
      accepts: {dial_complication: ["date"]} },
    { id: "mov-nh36", price: 110, name: "Seiko NH36", vendor: "Seiko · Mechanical", url: "",
      tags: ["Day-date", "Hacking"], img: "parts/mov-nh36.png",
      windows: ["daydate"], bps: 6,
      spec: "Automatic · day-date · 21,600 vph · sweeping seconds",
      specs: { mov_brand: "nh" } },
    { id: "mov-nh38", price: 92, name: "Seiko NH38", vendor: "Seiko · Mechanical", url: "",
      tags: ["No date", "Hacking"], img: "parts/mov-nh38.png",
      windows: [], bps: 6,
      spec: "Automatic · no date · clean dial · sweeping seconds",
      specs: { mov_brand: "nh" } },
    { id: "mov-nh34", price: 160, name: "Seiko NH34 GMT", vendor: "Seiko · Mechanical", url: "",
      tags: ["GMT", "Date"], img: "parts/mov-nh34.png",
      windows: ["date", "gmt"], bps: 6,
      spec: "Automatic · true GMT · date · sweeping seconds",
      specs: { mov_brand: "nh" } },
    { id: "mov-vh31", price: 30, name: "Seiko VH31", vendor: "Seiko · Quartz", url: "",
      tags: ["Quartz", "No date", "Hacking"], img: "parts/mov-vh31.png",
      windows: [], bps: 4,
      spec: "Quartz · sweeping seconds",
      specs: { mov_brand: "vh" } }
  ],

  dial: [

    // Khaki-field
    { id: "dial-khaki-field-black", price: 10, name: "Khaki Field Black", vendor: "ACHUTA stock", url: "",
      tags: ["Dark", "Field", "Textured"], img: "parts/dial-khaki-field-black.png", note: "ø 28.5 mm", specs: { dial_mm: 28.5 }, group: "khaki-field", swatch: "#000000" },
    { id: "dial-khaki-field-white", price: 10, name: "Khaki Field White", vendor: "ACHUTA stock", url: "",
      tags: ["Light", "Field", "Textured"], img: "parts/dial-khaki-field-white.png", note: "ø 28.5 mm", specs: { dial_mm: 28.5 }, group: "khaki-field", swatch: "#FFFFFF" },

    // Openheart hammered
    { id: "dial-openheart-hammered-green", price: 58,  name: "Open heart Hammered Pattern - Green", vendor: "dialmaker.shop", url: "",
      tags: ["Open Heart", "Textured"], img: "parts/dial-openheart-hammered-green.png", note: "ø 28.5 mm", specs: { dial_mm: 28.5 },
      compatible: { movement: ["mov-nh38"] }, switches: ["movement"] },   /* the balance wheel only shows on the NH38, so picking this dial switches to it */

    // Pilot
    { id: "dial-blue-green-pilot", price: 25, name: "Vintage Pilot blue-green", vendor: "ACHUTA stock", url: "",
      tags: ["Pilot"], img: "parts/dial-blue-green-pilot.png", note: "ø 28.5 mm", specs: { dial_mm: 28.5 }, group: "pilot", swatch: "#252C3E" },
    { id: "dial-green-green-pilot", price: 25, name: "Vintage Pilot green-green", vendor: "ACHUTA stock", url: "",
      tags: ["Pilot"], img: "parts/dial-green-green-pilot.png", note: "ø 28.5 mm", specs: { dial_mm: 28.5 }, group: "pilot", swatch: "#414D41" },

    // Malachite
    { id: "dial-malachite-black", price: 15, name: "Malachite sandstone black", vendor: "ACHUTA stock", url: "",
      tags: ["Stone"], img: "parts/dial-malachite-black.png", note: "ø 28.5 mm", specs: { dial_mm: 28.5 }, group: "malachite", swatch: "#0e0f0e" },
    
    // Pinecone
    { id: "dial-pinecone-black", price: 15, name: "Pinecone black", vendor: "ACHUTA stock", url: "",
      tags: ["Textured", "Black"], img: "parts/dial-pinecone-black.png", note: "ø 28.5 mm", specs: { dial_mm: 28.5 }, group: "pinecone", swatch: "#0e0f0e" },
    { id: "dial-pinecone-green", price: 15, name: "Pinecone green", vendor: "ACHUTA stock", url: "",
      tags: ["Textured", "Green"], img: "parts/dial-pinecone-green.png", note: "ø 28.5 mm", specs: { dial_mm: 28.5 }, group: "pinecone", swatch: "#06532F" },
    { id: "dial-pinecone-purple", price: 15, name: "Pinecone purple", vendor: "ACHUTA stock", url: "",
      tags: ["Textured", "purple"], img: "parts/dial-pinecone-purple.png", note: "ø 28.5 mm", specs: { dial_mm: 28.5 }, group: "pinecone", swatch: "#8C4C76" },
    { id: "dial-pinecone-red", price: 15, name: "Pinecone red", vendor: "ACHUTA stock", url: "",
      tags: ["Textured", "red"], img: "parts/dial-pinecone-red.png", note: "ø 28.5 mm", specs: { dial_mm: 28.5 }, group: "pinecone", swatch: "#951116" },
    { id: "dial-pinecone-rose", price: 15, name: "Pinecone rose", vendor: "ACHUTA stock", url: "",
      tags: ["Textured", "rose"], img: "parts/dial-pinecone-rose.png", note: "ø 28.5 mm", specs: { dial_mm: 28.5 }, group: "pinecone", swatch: "#845F5E" },
    { id: "dial-pinecone-torquoise", price: 15, name: "Pinecone torquoise", vendor: "ACHUTA stock", url: "",
      tags: ["Textured", "torquoise"], img: "parts/dial-pinecone-torquoise.png", note: "ø 28.5 mm", specs: { dial_mm: 28.5 }, group: "pinecone", swatch: "#639791" },
    { id: "dial-pinecone-white", price: 15, name: "Pinecone white", vendor: "ACHUTA stock", url: "",
      tags: ["Textured", "white"], img: "parts/dial-pinecone-white.png", note: "ø 28.5 mm", specs: { dial_mm: 28.5 }, group: "pinecone", swatch: "#ecf1f1ff" },

    // Wave
    { id: "dial-wave-blue", price: 25, name: "Wave blue", vendor: "Richus Watch Store", url: "",
      tags: ["Textured", "Blue"], img: "parts/dial-wave-blue.png", note: "ø 28.5 mm", specs: { dial_mm: 28.5 }, group: "wave", swatch: "rgb(31, 70, 224)" },
    { id: "dial-wave-red", price: 25, name: "Wave red", vendor: "Richus Watch Store", url: "",
      tags: ["Textured", "Red"], img: "parts/dial-wave-red.png", note: "ø 28.5 mm", specs: { dial_mm: 28.5 }, group: "wave", swatch: "rgb(201, 37, 56)" },
    { id: "dial-wave-green", price: 25, name: "Wave green", vendor: "Richus Watch Store", url: "",
      tags: ["Textured", "Green"], img: "parts/dial-wave-green.png", note: "ø 28.5 mm", specs: { dial_mm: 28.5 }, group: "wave", swatch: "rgb(23, 166, 78)" },
    

      
  ],

  /* MOVEMENT FIT — hands are made for one movement family. Each hand
     says which families it fits with  accepts: { mov_brand: "nh" }
     (movements declare specs: { mov_brand: "nh" | "vh" }).
       • NH-only:  accepts: { mov_brand: "nh" }
       • VH-only:  accepts: { mov_brand: "vh" }
       • both:     accepts: { mov_brand: ["nh", "vh"] }  (or leave it out)
     Hands that don't fit the chosen movement grey out, and picking a
     movement swaps in a hand that fits. Same rule for seconds hands. */
  handset: [
    { id: "hs-baton-rose", price: 18,     name: "Baton · rose gold", vendor: "ACHUTA stock", url: "",
      tags: ["Baton", "Rose gold"], img: "parts/hs-baton-rose.png",
      includedSeconds: "parts/sec-thin-rose.png",
      accepts: { mov_brand: "nh" } },
    { id: "hs-baton-steel", price: 18,    name: "Baton · steel", vendor: "ACHUTA stock", url: "",
      tags: ["Baton", "Steel"], img: "parts/hs-baton-steel.png",
      includedSeconds: "parts/sec-thin-steel.png",
      accepts: { mov_brand: "nh" } },
    { id: "hs-sword-gold", price: 22,     name: "Sword · gold", vendor: "ACHUTA stock", url: "",
      tags: ["Sword", "Gold"], img: "parts/hs-sword-gold.png",
      includedSeconds: "parts/sec-thin-gold.png",
      accepts: { mov_brand: "nh" } },
    { id: "hs-dauphine-steel", price: 19, name: "Dauphine · steel", vendor: "ACHUTA stock", url: "",
      tags: ["Dauphine", "Steel"], img: "parts/hs-dauphine-steel.png",
      includedSeconds: "parts/sec-thin-steel.png",
      accepts: { mov_brand: "nh" } },
    { id: "hs-arrow-onyx", price: 20,     name: "Arrow · onyx", vendor: "ACHUTA stock", url: "",
      tags: ["Arrow", "Onyx"], img: "parts/hs-arrow-onyx.png",
      includedSeconds: "parts/sec-arrow-onyx.png",
      accepts: { mov_brand: "nh" } },
    // { id: "hs-alpha-rose", price: 19,     name: "Alpha · rose gold", vendor: "ACHUTA stock", url: "",
    //   tags: ["Alpha", "Rose gold"], img: "parts/hs-alpha-rose.png",
    //   includedSeconds: "parts/sec-thin-rose.png",
    //   accepts: { mov_brand: "vh" } },
    { id: "hs-baton-silver-vh31", price: 16,     name: "Baton · silver", vendor: "Mosberg", url: "",
      tags: ["Baton", "silver", "LUME"], img: "parts/hs-silver-baton-vh31.png",
      group: "baton-vh31", swatch: "#cfd2d6",
      includedSeconds: "parts/sec-silver-baton-vh31.png",
      accepts: { mov_brand: "vh" }, switches: ["movement"], showAllOnly: true },
    { id: "hs-baton-rose-gold-vh31", price: 16,     name: "Baton · rose gold", vendor: "Mosberg", url: "",
      tags: ["Baton", "Rose gold", "LUME"], img: "parts/hs-rose-gold-baton-vh31.png",
      group: "baton-vh31", swatch: "#c98a5f",
      includedSeconds: "parts/sec-rose-gold-baton-vh31.png",
      accepts: { mov_brand: "vh" }, switches: ["movement"], showAllOnly: true },
    { id: "hs-mercedes-silver-vh31", price: 5,     name: "Mercedes · silver", vendor: "ACHUTA stock", url: "",
      tags: ["mercedes", "silver", "LUME"], img: "parts/hs-mercedes-silver-vh31.png",
      includedSeconds: "parts/sec-mercedes-blue-vh31.png",
      accepts: { mov_brand: "vh" }, switches: ["movement"], showAllOnly: true },
    { id: "hs-field-spec-silver-vh31", price: 10,     name: "Field spec · silver", vendor: "ACHUTA stock", url: "https://www.aliexpress.us/item/3256813409053979.html?spm=a2g0o.productlist.main.12.5592127cf25Efk&aem_p4p_detail=20261122081156713274735075430002317627&algo_pvid=4f8dbe5e-cd06-4e6c-9eb0-4bd416971253&algo_exp_id=4f8dbe5e-cd06-4e6c-9eb0-4bd416971253-11&pdp_ext_f=%7B%22order%22%3A%221%22%2C%22eval%22%3A%221%22%2C%22fromPage%22%3A%22search%22%7D&pdp_npi=6%40dis%21USD%219.16%211.16%21%21%2160.81%217.69%21%402101de2517953639168574744e10fb%2112000061590098729%21sea%21US%210%21ABX%211%210%21n_tag%3A-29910%3Bd%3Acabee242%3Bm03_new_user%3A-29895%3BpisId%3A5000000218165384&curPageLogUid=MnGDmzAKwL3p&utparam-url=scene%3Asearch%7Cquery_from%3A%7Cx_object_id%3A1005013595368731%7C_p_origin_prod%3A&search_p4p_id=20261122081156713274735075430002317627_3",
      tags: ["Field", "silver", "LUME"], img: "parts/hs-field-spec-silver-vh31.png",
      includedSeconds: "parts/sec-field-spec-silver-vh31.png",
      accepts: { mov_brand: "vh" }, switches: ["movement"], showAllOnly: true },
  ],

  seconds: [
    { id: "sec-thin-rose", price: 9,  name: "Thin sweep · rose gold", vendor: "ACHUTA stock", url: "",
      tags: ["Rose gold", "Thin"], img: "parts/sec-thin-rose.png",
      accepts: { mov_brand: "nh" } },
    { id: "sec-thin-steel", price: 9, name: "Thin sweep · steel", vendor: "ACHUTA stock", url: "",
      tags: ["Steel", "Thin"], img: "parts/sec-thin-steel.png",
      accepts: { mov_brand: "nh" } },
    { id: "sec-lollipop", price: 12,   name: "Lollipop sweep · lume", vendor: "ACHUTA stock", url: "",
      tags: ["Lume", "Lollipop"], img: "parts/sec-lollipop.png",
      accepts: { mov_brand: "nh" } },
    { id: "sec-signal", price: 10,     name: "Signal sweep · red", vendor: "ACHUTA stock", url: "",
      tags: ["Red", "Thin"], img: "parts/sec-signal.png",
      accepts: { mov_brand: "nh" } },
    { id: "sec-arrow-gold", price: 11, name: "Arrow sweep · gold", vendor: "ACHUTA stock", url: "",
      tags: ["Gold", "Arrow"], img: "parts/sec-arrow-gold.png",
      accepts: { mov_brand: "nh" } },
    { id: "sec-baton-silver-vh31", price: 16, name: "Baton · silver", vendor: "Mosberg", url: "",
      tags: ["Baton", "Silver", "LUME"], img: "parts/sec-silver-baton-vh31.png",
      group: "baton-sec-vh31", swatch: "#cfd2d6",
      accepts: { mov_brand: "vh" } },
    { id: "sec-rose-gold-vh31", price: 16, name: "Baton · rose gold", vendor: "Mosberg", url: "",
      tags: ["Baton", "Rose gold", "LUME"], img: "parts/sec-rose-gold-baton-vh31.png",
      group: "baton-sec-vh31", swatch: "#c98a5f",
      accepts: { mov_brand: "vh" } },
    { id: "sec-included", price: 0, name: "Included with handset", vendor: "No extra part",
      url: "", tags: ["Included"], featured: true, matchesHandset: true,
      note: "The hand your handset ships with",
      img: "parts/sec-thin-rose.png" },
    { id: "sec-mercedes-blue-vh31", price: 5, name: "Mercedes · blue", vendor: "ACHUTA Stock", url: "",
      tags: ["LUME", "Mercedes", "Blue"], img: "parts/sec-mercedes-blue-vh31.png",
      group: "mercedes-sec-vh31", swatch: "#5b5fd1",
      accepts: { mov_brand: "vh" } },
    { id: "sec-mercedes-red-vh31", price: 5, name: "Mercedes · red", vendor: "ACHUTA Stock", url: "",
      tags: ["LUME", "Mercedes", "Red"], img: "parts/sec-mercedes-red-vh31.png",
      group: "mercedes-sec-vh31", swatch: "#971010",
      accepts: { mov_brand: "vh" } },
    { id: "sec-mercedes-green-vh31", price: 5, name: "Mercedes · green", vendor: "ACHUTA Stock", url: "",
      tags: ["LUME", "Mercedes", "Green"], img: "parts/sec-mercedes-green-vh31.png",
      group: "mercedes-sec-vh31", swatch: "#065c45",
      accepts: { mov_brand: "vh" } },
    { id: "sec-field-spec-vh31", price: 10, name: "Field spec · silver", vendor: "ACHUTA Stock", url: "https://www.aliexpress.us/item/3256813409053979.html?spm=a2g0o.productlist.main.12.5592127cf25Efk&aem_p4p_detail=20261122081156713274735075430002317627&algo_pvid=4f8dbe5e-cd06-4e6c-9eb0-4bd416971253&algo_exp_id=4f8dbe5e-cd06-4e6c-9eb0-4bd416971253-11&pdp_ext_f=%7B%22order%22%3A%221%22%2C%22eval%22%3A%221%22%2C%22fromPage%22%3A%22search%22%7D&pdp_npi=6%40dis%21USD%219.16%211.16%21%21%2160.81%217.69%21%402101de2517953639168574744e10fb%2112000061590098729%21sea%21US%210%21ABX%211%210%21n_tag%3A-29910%3Bd%3Acabee242%3Bm03_new_user%3A-29895%3BpisId%3A5000000218165384&curPageLogUid=MnGDmzAKwL3p&utparam-url=scene%3Asearch%7Cquery_from%3A%7Cx_object_id%3A1005013595368731%7C_p_origin_prod%3A&search_p4p_id=20261122081156713274735075430002317627_3",
      tags: ["LUME", "Field", "Silver"], img: "parts/sec-field-spec-silver-vh31.png",
      accepts: { mov_brand: "vh" } },
    
  ],

  /* NEW CATEGORIES are APPENDED here, and to CATS + HISTORY in
     js/builder.js (see README: "Adding a whole new category"). */
  datewheel: [
    { id: "dw-white", price: 0, name: "Date wheel · white", vendor: "Seiko · TMI", url: "",
      tags: ["White"], img: "parts/ovl-date.png",
      imgs: { date: "parts/ovl-date.png", daydate: "parts/ovl-daydate.png" } },
    { id: "dw-black", price: 14, name: "Date wheel · black", vendor: "Seiko · TMI", url: "",
      tags: ["Black"], img: "parts/ovl-date-black.png",
      imgs: { date: "parts/ovl-date-black.png", daydate: "parts/ovl-daydate-black.png" } }
  ],

  band: [
    { id: "band-bracelet-rose", price: 85,  name: "Bracelet · rose gold", vendor: "ACHUTA stock", url: "",
      tags: ["Bracelet", "Rose gold"], img: "parts/band-bracelet-royaloak-rose.png", 
      specs: {bracelet: "royal-oak"} },
    { id: "band-prx-steel", price: 0, name: "PRX · steel", vendor: "Grayss", url: "",
      group: "prx", swatch: "#cfd2d6",
      tags: ["prx", "steel"], img: "parts/band-prx-steel.png" },
    { id: "band-nato-black-and-grey", price: 15, name: "NATO · black and grey", vendor: "CNS watch bands", url: "https://cnswatchbands.com/products/ribbed-strap-black-and-gray-james-bond",
      group: "nato-striped", swatch: "#737679",
      tags: ["NATO", "black", "striped", "grey"], img: "parts/band-nato-black-and-grey.png" },
    { id: "band-leather-aviator-midnight", price: 25, name: "Leather · midnight", vendor: "CNS watch bands", url: "https://cnswatchbands.com/products/aviator-midnight",
      group: "aviator", swatch: "#11134a",
      tags: ["leather", "aviator", "midnight"], img: "parts/band-leather-aviator-midnight.png" },
    { id: "band-leather-aviator-green", price: 25, name: "Leather · green", vendor: "CNS watch bands", url: "https://cnswatchbands.com/products/aviator-british-racing-green",
      group: "aviator", swatch: "#13481d",
      tags: ["leather", "green", "aviator"], img: "parts/band-leather-aviator-green.png" },
    { id: "band-leather-lightbrown", price: 25, name: "Leather · light brown", vendor: "CNS watch bands", url: "https://cnswatchbands.com/products/aviator-sienna",
      group: "aviator", swatch: "#7F654F",
      tags: ["leather", "brown", "aviator"], img: "parts/band-leather-lightbrown.png" },
    
  ],

  /* GMT HANDS — only offered while the selected movement lists "gmt"
     in its windows: (today that's the NH34). The builder greys this
     whole category out, drops its price from the estimate, and omits
     it from the commission email whenever a non-GMT movement is
     selected — see "GMT hands" in README §9. The selected hand renders
     through the movement's gmt overlay slot at LAYERS.gmt (a part can
     still override with layer:). Artwork pose: same 128° rotation as
     the stock hand, drawn in tools/gen_parts.html. APPEND-only, as
     with every category. */
  gmthand: [
    { id: "gmt-signal-red", price: 0, name: "Signal GMT · red", vendor: "Seiko · TMI", url: "",
      tags: ["Red", "Stock"], featured: true, img: "parts/ovl-gmt.png",
      note: "The hand the NH34 ships with" },
    { id: "gmt-azure-steel", price: 12, name: "Azure GMT · steel", vendor: "ACHUTA stock", url: "",
      tags: ["Blue", "Steel"], img: "parts/gmt-azure-steel.png" },
    { id: "gmt-sunset-gold", price: 14, name: "Sunset GMT · gold", vendor: "ACHUTA stock", url: "",
      tags: ["Orange", "Gold"], img: "parts/gmt-sunset-gold.png" },
    { id: "gmt-lollipop-lume", price: 15, name: "Lollipop GMT · lume", vendor: "ACHUTA stock", url: "",
      tags: ["Lume", "Lollipop"], img: "parts/gmt-lollipop-lume.png" },
    { id: "gmt-skeleton-onyx", price: 13, name: "Skeleton GMT · onyx", vendor: "ACHUTA stock", url: "",
      tags: ["Onyx", "Lume"], img: "parts/gmt-skeleton-onyx.png" }
  ]
};

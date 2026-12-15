// A small HSN directory for what Ortex sells: corporate gifts, acrylic and MDF
// items, lanyards, stationery, apparel, drinkware, printing. Not the whole GST
// schedule (thousands of codes, far too heavy for a form): the four-digit
// headings this business actually uses, each with the words people type in a
// product or category name. A blank HSN on the product and category forms is
// filled from it, and a person can always type another code.
//
// HSN codes only, never GST rates: a rate is the accountant's to confirm (root
// CLAUDE.md, GST rules). Four digits are enough under ₹5 crore turnover; a
// business above that prints six. Pure and tiny, tested in hsnDirectory.test.js.

export const HSN_DIRECTORY = [
  { code: "3926", title: "Other articles of plastics (acrylic stands, plaques, keychains, card holders)", words: ["acrylic", "plastic", "pvc", "acrylic keychain", "keychain", "key chain", "card holder", "id holder", "badge holder", "standee", "plaque", "examination board", "exam board", "nameplate acrylic", "fridge magnet"] },
  { code: "3920", title: "Plastic sheets and plates (plain acrylic sheet)", words: ["acrylic sheet", "plastic sheet"] },
  { code: "3919", title: "Self-adhesive plastic labels and stickers", words: ["sticker", "vinyl", "decal", "label plastic"] },
  { code: "3923", title: "Plastic boxes, containers and bottles", words: ["plastic box", "plastic bottle", "container", "sipper"] },
  { code: "4016", title: "Articles of silicone or other rubber (silicone keychains, wristbands)", words: ["silicone", "silicone keychain", "silicone patta", "rubber keychain", "wristband", "silicone band"] },
  { code: "4205", title: "Other articles of leather (leather keychains)", words: ["leather keychain", "leather key chain", "leather tag"] },
  { code: "4420", title: "Wooden ornaments, caskets, frames and decorative articles (MDF)", words: ["mdf", "wooden", "wood", "photo frame wood", "decorative", "ornament", "memento", "casket"] },
  { code: "4421", title: "Other articles of wood (trays, coasters, stands)", words: ["wooden tray", "wooden coaster", "wooden stand", "pen stand", "pen holder", "pen stand wood", "mobile stand", "desk organiser"] },
  { code: "4411", title: "Fibreboard (raw MDF board)", words: ["mdf board", "fibreboard", "hardboard"] },
  { code: "4202", title: "Bags, wallets, cases and pouches", words: ["bag", "backpack", "laptop bag", "tote", "pouch", "wallet", "sling", "duffel", "travel kit"] },
  { code: "4817", title: "Envelopes and letter cards", words: ["envelope"] },
  { code: "4819", title: "Paper cartons and gift boxes", words: ["gift box", "carton", "paper box", "packaging", "hamper box"] },
  { code: "4820", title: "Notebooks, diaries, writing pads, registers and files", words: ["notebook", "note book", "diary", "diaries", "writing pad", "notepad", "register", "file folder", "planner", "journal", "clipboard"] },
  { code: "4821", title: "Paper labels and tags", words: ["paper label", "hang tag", "paper tag"] },
  { code: "4823", title: "Other paper articles (paper coasters, cups)", words: ["paper coaster", "paper cup", "paper article"] },
  { code: "4909", title: "Printed greeting and invitation cards", words: ["greeting card", "invitation", "card printing", "visiting card", "business card"] },
  { code: "4910", title: "Printed calendars", words: ["calendar", "desk calendar", "wall calendar", "table top calendar"] },
  { code: "4911", title: "Other printed matter (brochures, posters, certificates)", words: ["brochure", "poster", "flyer", "leaflet", "certificate", "catalogue print", "booklet"] },
  { code: "5806", title: "Narrow woven fabrics (lanyard tape, ribbon)", words: ["ribbon", "tape", "webbing", "satin ribbon"] },
  { code: "6307", title: "Other made-up textile articles (lanyards)", words: ["lanyard", "id card accessories", "id card strap", "tag strap", "neck strap"] },
  { code: "6109", title: "T-shirts, knitted", words: ["t-shirt", "tshirt", "t shirt", "tee"] },
  { code: "6105", title: "Polo and collared shirts, knitted", words: ["polo", "collar t-shirt", "shirt"] },
  { code: "6505", title: "Caps and hats", words: ["cap", "hat"] },
  { code: "6912", title: "Ceramic mugs and tableware", words: ["mug", "ceramic", "coffee mug", "ceramic cup"] },
  { code: "6913", title: "Ornamental ceramic articles (ceramic magnets, figurines)", words: ["ceramic magnet", "ceramic fridge magnet", "ceremic fridge magnet", "ceramic figurine"] },
  { code: "7013", title: "Glassware (glass tumblers, glass bottles)", words: ["glass", "tumbler glass", "glass bottle", "beer mug"] },
  { code: "7020", title: "Other articles of glass (crystal awards, glass trophies)", words: ["crystal", "glass trophy", "glass award", "crystal award"] },
  { code: "7323", title: "Steel bottles, tumblers and kitchen articles", words: ["steel bottle", "steel", "tumbler", "bottle", "water bottle", "sipper steel", "lunch box"] },
  { code: "7326", title: "Other articles of iron or steel (metal keychains)", words: ["metal keychain", "metal key chain", "steel keychain"] },
  { code: "7615", title: "Aluminium bottles and household articles", words: ["aluminium", "aluminum", "aluminium bottle"] },
  { code: "7117", title: "Imitation jewellery (lapel pins, cufflinks)", words: ["lapel pin", "cufflink", "brooch"] },
  { code: "8205", title: "Hand tools (bottle openers)", words: ["bottle opener", "opener"] },
  { code: "8306", title: "Metal statuettes, trophies, medals, badges and photo frames", words: ["badge", "metal badge", "trophy", "medal", "momento", "metal frame", "statuette", "award"] },
  { code: "8310", title: "Metal sign and name plates", words: ["name plate", "nameplate", "sign plate", "metal plate", "door plate"] },
  { code: "8523", title: "Pen drives and storage media", words: ["pen drive", "pendrive", "usb", "flash drive"] },
  { code: "8507", title: "Power banks and batteries", words: ["power bank", "powerbank", "battery"] },
  { code: "9105", title: "Clocks (table and wall)", words: ["clock", "table clock", "wall clock"] },
  { code: "9403", title: "Furniture", words: ["furniture", "wooden table", "wooden shelf"] },
  { code: "9608", title: "Ball point pens and pen sets", words: ["pen", "ball pen", "ballpoint", "pen set", "metal pen", "roller pen"] },
  { code: "9609", title: "Pencils and crayons", words: ["pencil", "crayon"] },
  { code: "9611", title: "Rubber stamps", words: ["stamp", "rubber stamp", "self inking"] },
  { code: "9617", title: "Vacuum flasks", words: ["flask", "vacuum flask", "thermos", "insulated"] },
  { code: "9505", title: "Festive and Diwali decorative articles", words: ["diwali", "festive", "christmas", "decoration"] },
  { code: "9989", title: "Printing and branding services (SAC)", words: ["printing service", "branding", "customization", "customisation", "printing cost", "printing charges", "engraving", "embroidery", "screen printing", "uv printing", "laser"] },
  { code: "9965", title: "Goods transport, freight and cartage (SAC)", words: ["cartage", "freight", "air freight", "transport charges", "courier charges", "delivery charges"] },
  { code: "9983", title: "Design and other professional services (SAC)", words: ["design service", "artwork", "graphic design", "logo design"] },
]

const norm = (s) => ` ${String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `

/**
 * The best HSN heading for a name (a product or category name, plus its
 * category if known), or null. A longer phrase beats a shorter word ("steel
 * bottle" over "bottle"), so the most specific match wins.
 */
export function suggestHsn(...texts) {
  const text = norm(texts.filter(Boolean).join(" "))
  if (text.trim() === "") return null
  let best = null
  let bestScore = 0
  for (const entry of HSN_DIRECTORY) {
    let score = 0
    for (const w of entry.words) {
      const n = norm(w)
      if (text.includes(n)) score = Math.max(score, n.trim().length)
    }
    if (score > bestScore) {
      best = entry
      bestScore = score
    }
  }
  return best ? { code: best.code, title: best.title } : null
}

/** The directory entry for a code (first four digits), for showing what a code means. */
export function hsnTitle(code) {
  const c = String(code || "").replace(/\D/g, "").slice(0, 4)
  return HSN_DIRECTORY.find((e) => e.code === c)?.title || ""
}

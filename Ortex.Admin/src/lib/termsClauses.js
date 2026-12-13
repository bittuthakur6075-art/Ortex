// Terms and conditions as a list of clauses. The text itself stays PLAIN
// ("1. ...\n2. ..."), as lib/listText.js explains, because it prints on the PDF
// and on the phone as the same characters; these helpers only split it into
// clauses for the editor and join it back.

const MARKER = /^\s*(?:\d+[.)]|[•*-])\s+/

/** The clauses in `text`, with any "1." or bullet marker removed. Blank lines are dropped. */
export function clausesOf(text) {
  return String(text || "")
    .split("\n")
    .map((l) => l.replace(MARKER, "").trim())
    .filter(Boolean)
}

/** Numbered plain text from clauses; a clause that was typed over several lines becomes one. */
export function termsText(clauses) {
  return clauses
    .map((c) => String(c).replace(/\s*\n\s*/g, " ").trim())
    .filter(Boolean)
    .map((c, i) => `${i + 1}. ${c}`)
    .join("\n")
}

const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()

/** Has this clause (or one that starts the same way) been written already? */
export const hasClause = (clauses, text) => {
  const key = norm(text).slice(0, 40)
  return clauses.some((c) => norm(c).startsWith(key))
}

// One-tap additions for what the standard terms leave out. Wording is general
// commercial wording for made-to-order goods in India: have the company's own
// legal adviser confirm it before relying on it.
export const SUGGESTED_CLAUSES = [
  { label: "Artwork ownership", text: "You confirm that you own, or are permitted to use, all artwork, logos and text supplied, and you are responsible for any claim arising from their use." },
  { label: "Proof approval", text: "A digital proof or sample is shared for approval before bulk production. Once you approve the proof, it is final." },
  { label: "Freight and packing", text: "Freight, packing and transit insurance are extra unless stated on this quotation." },
  { label: "Quantity tolerance", text: "A tolerance of up to 5% in quantity applies to made-to-order goods, and is invoiced as delivered." },
  { label: "Samples", text: "Samples are chargeable and the charge is adjusted against the order if it is confirmed." },
  { label: "Ownership of goods", text: "Ownership of the goods passes to you only on full payment." },
  { label: "Events beyond control", text: "We are not liable for delay caused by events beyond our reasonable control, such as transport disruption, strikes or natural events." },
]

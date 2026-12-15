// A product with no HSN of its own takes its category's (Products & work ->
// category -> Tax defaults), as the product form does for a new product. Many
// products arrived without one (imports, the phone, older records), so a line
// picked from the catalogue came in with an empty HSN and the quotation said
// "fix before sending". Matching is by category name, as products store it.
// Pure, tested (catalogHsn.test.js).

const key = (s) => String(s || "").trim().toLowerCase()

export function withCategoryHsn(products = [], categories = []) {
  const hsnOf = new Map(categories.filter((c) => String(c.hsn || "").trim()).map((c) => [key(c.name), String(c.hsn).trim()]))
  if (!hsnOf.size) return products
  return products.map((p) => (String(p.hsn || "").trim() || !hsnOf.has(key(p.category)) ? p : { ...p, hsn: hsnOf.get(key(p.category)) }))
}

// A saved line keeps the HSN it was made with. One picked from the catalogue
// before its product had an HSN is blank, so the editor fills it from the
// product as it opens (the person still saves). A line's own HSN never changes.
export function linesWithProductHsn(doc, products = []) {
  const lines = doc?.lines
  if (!Array.isArray(lines) || !lines.length) return doc
  const hsnOf = new Map(products.filter((p) => String(p.hsn || "").trim()).map((p) => [p.id, String(p.hsn).trim()]))
  let changed = false
  const next = lines.map((l) => {
    if (String(l.hsn || "").trim() || !l.productId || !hsnOf.has(l.productId)) return l
    changed = true
    return { ...l, hsn: hsnOf.get(l.productId) }
  })
  return changed ? { ...doc, lines: next } : doc
}

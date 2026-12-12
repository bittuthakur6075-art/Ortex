// Two names per company. The LEGAL name (`company.name`, also the `companies.name`
// column) is what documents print: "Ortex Industries Private Limited". The
// DISPLAY name is what the console shows in the company switcher, tags and
// headings: "Ortex Industries". `company.displayName` wins when set; otherwise the
// legal name loses its ending (Private Limited, Pvt. Ltd., LLP, ...), so a company
// that has not been given a display name still reads short.
const ENDING = /[\s,]+(?:(?:private|pvt\.?)[\s,]+)?(?:limited|ltd\.?|llp|opc)\.?$/i

export function stripLegalEnding(name) {
  let s = String(name || "").trim()
  for (let i = 0; i < 3 && ENDING.test(s); i += 1) s = s.replace(ENDING, "").trim()
  return s || String(name || "").trim()
}

/** `row` is a companies row ({ name, doc }) or a bare company block ({ name, displayName }). */
export function displayNameOf(row) {
  const block = row?.doc?.company || row || {}
  const own = String(block.displayName || "").trim()
  if (own) return own
  return stripLegalEnding(row?.name || block.name)
}

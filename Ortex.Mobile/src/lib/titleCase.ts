// Button and call-to-action words in Title Case: every word starts with a capital,
// except the small joining words in the middle. A word that is already all capitals
// ("UPI", "GST") or carries a digit or symbol is left alone.
const SMALL = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "but",
  "by",
  "for",
  "in",
  "of",
  "on",
  "or",
  "the",
  "to",
  "with",
])

export function titleCase(text: string): string {
  return text.replace(/\S+/g, (word, offset: number) => {
    const first = word[0]
    if (!/[a-z]/.test(first)) return word
    if (offset > 0 && SMALL.has(word.toLowerCase())) return word.toLowerCase()
    return first.toUpperCase() + word.slice(1)
  })
}

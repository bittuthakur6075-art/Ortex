// Saving the Call agent's settings (settings.telecaller). The agent itself writes
// there too: it adds numbers to the do-not-call list during a call and refreshes
// the daily pulse. So a save writes only what this person changed, over the
// settings as they are now.

const digits = (p) => String(p || "").replace(/\D/g, "").slice(-10)
const numbers = (list) => [...new Set((list || []).map(digits).filter(Boolean))]
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** `latest`: the saved settings now. `base`: what the form started from. `form`: what it holds. */
export function mergeAgentSettings(latest, base, form) {
  const out = { ...latest }
  for (const key of Object.keys(form || {})) if (key !== "doNotCall" && !same(form[key], base?.[key])) out[key] = form[key]
  // Added and removed here, on top of what the agent added meanwhile.
  const before = numbers(base?.doNotCall)
  const after = numbers(form?.doNotCall)
  out.doNotCall = numbers([...numbers(latest?.doNotCall).filter((n) => !before.includes(n) || after.includes(n)), ...after])
  return out
}

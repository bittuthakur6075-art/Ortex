// A value read from the database may become a link only when it is http(s):
// a stored "javascript:" or "data:" value must never be clickable.
export const isHttpUrl = (value) => /^https?:\/\//i.test(String(value ?? "").trim())

// The UPI QR printed on quotations and invoices.
//
// Built from the company's own UPI ID (Control centre -> Company), not from a
// picture of a bank's QR, so it is crisp at any size, it follows each company's
// own ID, and a changed ID changes every new document. The payload is the
// standard UPI payment link; no amount is put in it, because a quotation is not
// a demand for payment and the payer types what they are paying.
//
// MIRRORED in Ortex.Mobile/src/domain/upiQr.ts (the phone's PDF). Edit both.

import QRCode from "qrcode"

const UPI_ID = /^[a-z0-9.\-_]{2,256}@[a-z][a-z0-9.\-]{1,63}$/i

/** Is this a plausible UPI ID ("name@bank")? */
export const isUpiId = (v) => UPI_ID.test(String(v ?? "").trim())

/** The upi://pay link for a company, or "" when it has no usable UPI ID. */
export function upiLink({ upi, name, note } = {}) {
  const pa = String(upi ?? "").trim()
  if (!isUpiId(pa)) return ""
  const parts = [`pa=${pa}`]
  const pn = String(name ?? "").trim()
  if (pn) parts.push(`pn=${encodeURIComponent(pn)}`)
  parts.push("cu=INR")
  const tn = String(note ?? "").trim().slice(0, 40)
  if (tn) parts.push(`tn=${encodeURIComponent(tn)}`)
  return `upi://pay?${parts.join("&")}`
}

/**
 * The QR as one SVG path in module units (1 unit = 1 module) plus its size,
 * drawn synchronously so the printed sheet never waits on an image. Medium
 * error correction: a UPI link is short, so the code stays coarse and a phone
 * reads it from a printout or a WhatsApp image.
 */
export function upiQrPath(link) {
  if (!link) return null
  const { modules } = QRCode.create(link, { errorCorrectionLevel: "M" })
  const size = modules.size
  let d = ""
  for (let y = 0; y < size; y++) {
    let x = 0
    while (x < size) {
      if (!modules.get(y, x)) {
        x++
        continue
      }
      let run = 1
      while (x + run < size && modules.get(y, x + run)) run++
      d += `M${x} ${y}h${run}v1h-${run}z`
      x += run
    }
  }
  return { d, size }
}

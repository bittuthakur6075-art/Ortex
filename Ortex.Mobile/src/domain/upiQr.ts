// The UPI QR printed on quotations. MIRROR of Ortex.Admin/src/lib/upiQr.js
// (edit both): built from the company's own UPI ID, no amount in it, drawn as
// one SVG path so the printed sheet never waits on an image.

import QRCode from "qrcode"

const UPI_ID = /^[a-z0-9.\-_]{2,256}@[a-z][a-z0-9.\-]{1,63}$/i

/** Is this a plausible UPI ID ("name@bank")? */
export const isUpiId = (v: unknown): boolean => UPI_ID.test(String(v ?? "").trim())

/** The upi://pay link for a company, or "" when it has no usable UPI ID. */
export function upiLink({ upi, name, note }: { upi?: string; name?: string; note?: string } = {}): string {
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

/** The QR as one SVG path in module units plus its size, or null without a link. */
export function upiQrPath(link: string): { d: string; size: number } | null {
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

import { useMemo } from "react"
import { upiLink, upiQrPath } from "../../lib/upiQr"

// The "scan to pay" code on a printed document: an inline SVG (vector, no image
// to wait for before the PDF is captured), with the UPI ID under it. Nothing is
// drawn when the company has no valid UPI ID.
export default function UpiQr({ upi, name, note }) {
  const qr = useMemo(() => upiQrPath(upiLink({ upi, name, note })), [upi, name, note])
  if (!qr) return null
  return (
    <div className="doc-upi">
      <svg
        className="doc-upi-qr"
        viewBox={`-2 -2 ${qr.size + 4} ${qr.size + 4}`}
        shapeRendering="crispEdges"
        role="img"
        aria-label={`UPI QR code for ${upi}`}
      >
        <rect x="-2" y="-2" width={qr.size + 4} height={qr.size + 4} fill="#fff" />
        <path d={qr.d} fill="#000" />
      </svg>
      <div className="doc-upi-text">
        <strong>Scan to pay</strong>
        <span>Any UPI app</span>
        <span className="id">{upi}</span>
      </div>
    </div>
  )
}

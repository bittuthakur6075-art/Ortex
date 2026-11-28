import { describe, expect, it } from "vitest"
import { isUpiId, upiLink, upiQrPath } from "./upiQr"

describe("upi qr", () => {
  it("accepts real UPI IDs and refuses junk", () => {
    expect(isUpiId("ortex2712@fbl")).toBe(true)
    expect(isUpiId(" name.surname-1@okhdfcbank ")).toBe(true)
    for (const bad of ["", "abc", "no at sign", "a@", "@bank", "x@1bank", "a b@bank"]) expect(isUpiId(bad)).toBe(false)
  })

  it("builds the standard link with no amount", () => {
    const link = upiLink({ upi: "ortex2712@fbl", name: "Ortex Industries Private Limited", note: "QTN-2627-0142" })
    expect(link).toBe("upi://pay?pa=ortex2712@fbl&pn=Ortex%20Industries%20Private%20Limited&cu=INR&tn=QTN-2627-0142")
    expect(link).not.toContain("am=")
  })

  it("gives nothing without a valid ID", () => {
    expect(upiLink({ upi: "", name: "X" })).toBe("")
    expect(upiQrPath("")).toBeNull()
  })

  it("draws a square QR path", () => {
    const qr = upiQrPath(upiLink({ upi: "ortex2712@fbl", name: "Ortex" }))
    expect(qr.size).toBeGreaterThanOrEqual(21)
    expect(qr.d.startsWith("M")).toBe(true)
  })
})

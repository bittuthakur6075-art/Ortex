import { describe, expect, it } from "vitest"
import { HSN_DIRECTORY, hsnTitle, suggestHsn } from "./hsnDirectory"

describe("suggestHsn", () => {
  it("finds the heading for common product names", () => {
    expect(suggestHsn("Polyester Lanyard 20mm")?.code).toBe("6307")
    expect(suggestHsn("Acrylic Desk Standee")?.code).toBe("3926")
    expect(suggestHsn("MDF Photo Frame")?.code).toBe("4420")
    expect(suggestHsn("A5 Writing Pad with logo")?.code).toBe("4820")
    expect(suggestHsn("Ceramic Coffee Mug 330ml")?.code).toBe("6912")
    expect(suggestHsn("Metal Ball Pen")?.code).toBe("9608")
  })
  it("prefers the most specific phrase", () => {
    expect(suggestHsn("Steel Bottle 750ml")?.code).toBe("7323")
    expect(suggestHsn("Glass Bottle")?.code).toBe("7013")
    expect(suggestHsn("Crystal Award")?.code).toBe("7020")
  })
  it("matches whole words only, and gives nothing for an unknown name", () => {
    expect(suggestHsn("Capsule")).toBeNull()
    expect(suggestHsn("Mouse Pad")).toBeNull()
    expect(suggestHsn("")).toBeNull()
    expect(suggestHsn("Zzz item")).toBeNull()
  })
  it("uses the category when the name says little", () => {
    expect(suggestHsn("Custom 3000", "Lanyards & ID card accessories")?.code).toBe("6307")
  })
})

describe("directory", () => {
  it("every code is 4 digits and unique", () => {
    const codes = HSN_DIRECTORY.map((e) => e.code)
    expect(codes.every((c) => /^\d{4}$/.test(c))).toBe(true)
    expect(new Set(codes).size).toBe(codes.length)
  })
  it("names a code", () => {
    expect(hsnTitle("63079090")).toMatch(/lanyards/)
    expect(hsnTitle("1234")).toBe("")
  })
})

describe("codes used on the live catalogue (2026-12-15)", () => {
  it("matches the corrected products", () => {
    expect(suggestHsn("Silicone Keychain with Doghook")?.code).toBe("4016")
    expect(suggestHsn("Leather keychain")?.code).toBe("4205")
    expect(suggestHsn("Metal Keychain 3\" x 1\"")?.code).toBe("7326")
    expect(suggestHsn("Uv acrylic keychain")?.code).toBe("3926")
    expect(suggestHsn("Ceremic Fridge Magnet")?.code).toBe("6913")
    expect(suggestHsn("Metal Bottle Opener 2.25inch")?.code).toBe("8205")
    expect(suggestHsn("By air freight from Delhi to Ahmedabad")?.code).toBe("9965")
    expect(suggestHsn("Cartage")?.code).toBe("9965")
    expect(suggestHsn("Table Top Calendar")?.code).toBe("4910")
    expect(suggestHsn("Printing cost")?.code).toBe("9989")
    expect(suggestHsn("Leather Laptop Bag")?.code).toBe("4202")
    expect(suggestHsn("Pen stand")?.code).toBe("4421")
    expect(suggestHsn("Metal Ball Pen")?.code).toBe("9608")
  })
})

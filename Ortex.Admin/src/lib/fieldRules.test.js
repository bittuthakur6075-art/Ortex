import { describe, expect, it } from "vitest"
import {
  bankAccountProblem, companyNameProblem, dateOrderProblem, hsnProblem, ifscProblem, isUpiId,
  moneyProblem, personNameProblem, pincodeProblem, upiProblem, wholeNumberProblem,
} from "./fieldRules"

describe("names", () => {
  it("refuses mash and numbers, accepts real names", () => {
    for (const bad of ["dfdfdfgdfgdfgdf", "asdasdasd", "123", "A1", "x", "Rahul9", "!!"]) expect(personNameProblem(bad)).not.toBeNull()
    for (const good of ["Rahul Verma", "Sone Lal Thakur", "S L Thakur", "Ngullie", "Mr. K. Sharma", "Chenibemo Ngullie", "Śrīnivāsan", "Krishnamurthy Subramanian", "", "  "]) expect(personNameProblem(good)).toBeNull()
  })
  it("a company must be more than a number", () => {
    for (const bad of ["567567", "12", "-", "abababababab"]) expect(companyNameProblem(bad)).not.toBeNull()
    for (const good of ["Interglow Brands Private Limited", "3M India", "SKM CNC", "A1 Traders", "", "L&T"]) expect(companyNameProblem(good)).toBeNull()
  })
})

describe("codes", () => {
  it("pin, ifsc, account, upi, hsn", () => {
    expect(pincodeProblem("110043")).toBeNull()
    for (const b of ["11004", "010043", "abcdef"]) expect(pincodeProblem(b)).not.toBeNull()
    expect(ifscProblem("hdfc0001234")).toBeNull()
    for (const b of ["HDFC1001234", "X", "HDFC000123"]) expect(ifscProblem(b)).not.toBeNull()
    expect(bankAccountProblem("5010 0123 4567 89")).toBeNull()
    for (const b of ["abc", "12345", "1".repeat(19)]) expect(bankAccountProblem(b)).not.toBeNull()
    expect(upiProblem("ortex2712@fbl")).toBeNull()
    expect(isUpiId("a b@bank")).toBe(false)
    expect(upiProblem("nobank")).not.toBeNull()
    for (const g of ["9503", "950300", "95030000", ""]) expect(hsnProblem(g)).toBeNull()
    for (const b of ["abc", "123", "12345", "9503000"]) expect(hsnProblem(b)).not.toBeNull()
  })
})

describe("numbers and dates", () => {
  it("money", () => {
    expect(moneyProblem("1,250.50", { required: true })).toBeNull()
    expect(moneyProblem("", { required: true, label: "The price" })).toMatch(/price is required/)
    expect(moneyProblem("-5")).toMatch(/negative/)
    expect(moneyProblem("12.345")).toMatch(/two decimals/)
    expect(moneyProblem("abc")).toMatch(/number/)
    expect(moneyProblem("1e12")).toMatch(/too large/)
  })
  it("whole numbers", () => {
    expect(wholeNumberProblem("15", { min: 1, max: 365 })).toBeNull()
    for (const b of ["0", "-3", "2.5", "999", "x"]) expect(wholeNumberProblem(b, { min: 1, max: 365 })).not.toBeNull()
  })
  it("date order", () => {
    expect(dateOrderProblem("2026-11-02", "2026-11-05")).toBeNull()
    expect(dateOrderProblem("2026-11-05", "2026-11-02")).toMatch(/before/)
    expect(dateOrderProblem("", "2026-11-02")).toBeNull()
  })
})

import { companySettingsProblems } from "./fieldRules"

describe("company settings", () => {
  it("passes blanks and good values", () => {
    expect(companySettingsProblems({})).toEqual({})
    expect(companySettingsProblems({ email: "sales@ortexindustries.in", phone: "9812345679", bankAccount: "23060200002712", bankIfsc: "FDRL0002306", upi: "ortex2712@fbl" }, { validityDays: 15 })).toEqual({})
  })
  it("names each wrong field", () => {
    const p = companySettingsProblems({ gstin: "ZZ", email: "nope", phone: "345", bankAccount: "abc", bankIfsc: "X", upi: "nobank" }, { validityDays: 0 })
    expect(Object.keys(p).sort()).toEqual(["bankAccount", "bankIfsc", "email", "gstin", "phone", "upi", "validityDays"])
  })
  it("a blank validity is an error, 365 is the ceiling", () => {
    expect(companySettingsProblems({}, { validityDays: "" }).validityDays).toBeTruthy()
    expect(companySettingsProblems({}, { validityDays: 366 }).validityDays).toBeTruthy()
    expect(companySettingsProblems({}, { validityDays: 30 }).validityDays).toBeUndefined()
  })
})

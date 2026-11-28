// Small field rules shared by every form that takes a name, a bank detail, a
// code or an amount. Each returns a sentence for the person, or null when the
// value is fine (an EMPTY value is fine here: "is it required" is the form's
// decision, not the rule's). Pure and tested in fieldRules.test.js.
//
// The aim is to stop the typing that is clearly not a real value ("567567" as a
// company, "dfdfdfgdfgdfgdf" as a person, "345" as a phone) without ever refusing
// a real one: a validator that rejects a genuine name is worse than one that lets
// a typo through, so the name rules only catch what no real name looks like.

import { emailFormatProblem, gstinFormatProblem, indianPhoneProblem } from "./validateDocument"

const str = (v) => String(v ?? "").trim()
const letterCount = (s) => (s.match(/\p{L}/gu) || []).length

// A keyboard mash: the same two or three characters over and over ("dfdfdf"), or
// a long word in the Latin alphabet with no vowel at all ("dfgdfgdfg").
function looksLikeMash(s) {
  if (/(.{2,3})\1{2,}/i.test(s.replace(/\s+/g, ""))) return true
  return s
    .split(/[\s.,'-]+/)
    .some((w) => /^[A-Za-z]{6,}$/.test(w) && !/[aeiouy]/i.test(w))
}

/** A person's name: letters, no digits, nothing that is plainly a mash. */
export function personNameProblem(value) {
  const s = str(value)
  if (!s) return null
  if (s.length > 100) return "Keep the name under 100 characters"
  if (letterCount(s) < 2) return "Enter the person's real name"
  if (/\d/.test(s)) return "A name does not have numbers in it"
  if (looksLikeMash(s)) return "That does not look like a real name"
  return null
}

/** A company or business name: some letters, not just a number. */
export function companyNameProblem(value) {
  const s = str(value)
  if (!s) return null
  if (s.length > 200) return "Keep the company name under 200 characters"
  if (letterCount(s) < 2) return "Enter the company's real name, not just a number"
  if (/(.{2,3})\1{3,}/i.test(s.replace(/\s+/g, ""))) return "That does not look like a real company name"
  return null
}

/** A six-digit Indian PIN code. */
export function pincodeProblem(value) {
  const s = str(value)
  if (!s) return null
  return /^[1-9]\d{5}$/.test(s) ? null : "A PIN code is 6 digits"
}

/** IFSC: four letters, a zero, six letters or digits (HDFC0001234). */
export function ifscProblem(value) {
  const s = str(value)
  if (!s) return null
  return /^[A-Za-z]{4}0[A-Za-z0-9]{6}$/.test(s) ? null : "An IFSC is 11 characters, like HDFC0001234"
}

/** A bank account number: 9 to 18 digits. */
export function bankAccountProblem(value) {
  const s = str(value).replace(/\s+/g, "")
  if (!s) return null
  return /^\d{9,18}$/.test(s) ? null : "An account number is 9 to 18 digits"
}

const UPI_ID = /^[a-z0-9.\-_]{2,256}@[a-z][a-z0-9.\-]{1,63}$/i

/** Is this a plausible UPI ID ("name@bank")? */
export const isUpiId = (value) => UPI_ID.test(str(value))

export function upiProblem(value) {
  const s = str(value)
  if (!s) return null
  return isUpiId(s) ? null : "A UPI ID looks like name@bank"
}

/** HSN or SAC: 4, 6 or 8 digits. */
export function hsnProblem(value) {
  const s = str(value)
  if (!s) return null
  return /^\d{4}(\d{2}){0,2}$/.test(s) ? null : "An HSN code is 4, 6 or 8 digits"
}

/**
 * An amount in rupees. `required` makes blank an error; `min` / `max` bound it;
 * at most two decimals. The label names the field in the sentence.
 */
export function moneyProblem(value, { label = "The amount", required = false, min = 0, max = 1e9 } = {}) {
  const raw = str(value)
  if (!raw) return required ? `${label} is required` : null
  const n = Number(raw.replace(/,/g, ""))
  if (!Number.isFinite(n)) return `${label} must be a number`
  if (n < min) return min === 0 ? `${label} cannot be negative` : `${label} must be at least ${min}`
  if (n > max) return `${label} is too large`
  if (Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) return `${label} can have at most two decimals`
  return null
}

/** A whole number between min and max. */
export function wholeNumberProblem(value, { label = "This", required = false, min = 1, max = 1e6 } = {}) {
  const raw = str(value)
  if (!raw) return required ? `${label} is required` : null
  const n = Number(raw)
  if (!Number.isFinite(n) || !Number.isInteger(n)) return `${label} must be a whole number`
  if (n < min) return `${label} must be at least ${min}`
  if (n > max) return `${label} must be at most ${max}`
  return null
}

/** `to` must not be before `from` (both yyyy-mm-dd or ISO). Blank passes. */
export function dateOrderProblem(from, to, label = "The end date") {
  if (!from || !to) return null
  const a = new Date(from).getTime()
  const b = new Date(to).getTime()
  if (Number.isNaN(a) || Number.isNaN(b)) return null
  return b < a ? `${label} cannot be before the start date` : null
}

/**
 * What is wrong with a company's details in the Control centre, keyed by field
 * (gstin, stateCode, email, phone, bankAccount, bankIfsc, upi, validityDays).
 * These print on every invoice and quotation and feed the tax split, so Save is
 * refused while any is wrong. Blank values are fine: nothing is forced to be
 * filled in here.
 */
export function companySettingsProblems(c = {}, quotation = {}) {
  const out = {}
  const gstin = str(c.gstin).toUpperCase()
  const gst = gstinFormatProblem(gstin)
  if (gst) out.gstin = gst
  else if (gstin && str(c.stateCode) && String(c.stateCode).padStart(2, "0") !== gstin.slice(0, 2)) {
    out.stateCode = "The state does not match the GSTIN"
  }
  const email = emailFormatProblem(c.email)
  if (email) out.email = email
  const phone = indianPhoneProblem(c.phone)
  if (phone) out.phone = phone
  const account = bankAccountProblem(c.bankAccount)
  if (account) out.bankAccount = account
  const ifsc = ifscProblem(c.bankIfsc)
  if (ifsc) out.bankIfsc = ifsc
  const upi = upiProblem(c.upi)
  if (upi) out.upi = upi
  if (quotation && quotation.validityDays !== undefined) {
    const days = wholeNumberProblem(quotation.validityDays, { label: "Validity", required: true, min: 1, max: 365 })
    if (days) out.validityDays = days
  }
  return out
}

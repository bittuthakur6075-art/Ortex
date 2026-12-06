// Field rules shared by the quote builder and the contact form, so the two
// forms accept and refuse the same things. Each returns an error message, or
// "" when the value is fine. Callers decide whether a field is required.

import { isFakePhone } from "../components/ui/live-orty/leads"

export function nameError(raw) {
  const name = String(raw || "").trim()
  if (!name) return "Name is required"
  if ((name.match(/\p{L}/gu) || []).length < 2 || /[0-9]/.test(name)) return "Please enter your full name"
  // Keyboard mashing is not a name: "xxxxxxxxxx", "aaaa", "asdf", "test".
  const letters = name.toLowerCase().replace(/[^\p{L}]/gu, "")
  if (/(\p{L})\1{3,}/u.test(letters) || (letters.length > 3 && new Set(letters).size === 1)) return "Please enter your full name"
  if (PLACEHOLDER_NAME.test(letters)) return "Please enter your full name"
  return ""
}

const PLACEHOLDER_NAME = /^(test|testing|asdf|asdfgh|qwerty|qwe|abc|abcd|xyz|demo|dummy|fake|sample|none|nil|name|user)$/
const PLACEHOLDER_EMAIL = /^(test|testing|abc|abcd|xyz|xyx|xxx|asdf|qwerty|demo|dummy|fake|sample|none|noemail|mail|email|user|name)$/

export function emailError(raw) {
  const email = String(raw || "").trim()
  const ok = /^[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/.test(email) && !email.includes("..")
  if (ok) {
    // A placeholder address: xyz@, test@, abc@, aaaa@, or a throwaway example domain.
    const [local, host] = email.toLowerCase().split("@")
    const bare = local.replace(/[^a-z]/g, "")
    if (PLACEHOLDER_EMAIL.test(bare) || /(.)\1{3,}/.test(bare) || /^(example|test|mailinator|yopmail)\./.test(host)) {
      return "Please enter your real email address"
    }
  }
  return ok ? "" : "Please enter a valid email address"
}

// Any of +, spaces, dashes and brackets around 10 to 15 digits: "+91 98112 23344",
// "098112-23344", "(022) 2345 6789". An Indian number (+91, 91, or a bare 10
// digits) has to be a real mobile: it starts 6 to 9 and is not 9999999999 or
// 1234567890. Landlines with an STD code (leading 0) and numbers from other
// countries are left alone.
export function phoneError(raw) {
  const phone = String(raw || "").trim()
  if (!phone) return "Phone number is required"
  const digits = phone.replace(/\D/g, "")
  if (!/^\+?[\d\s\-()]+$/.test(phone) || digits.length < 10 || digits.length > 15) {
    return "Please enter a valid phone number"
  }
  let national = null
  if (/^\+\s*91/.test(phone) || (!phone.startsWith("+") && digits.length === 12 && digits.startsWith("91"))) national = digits.slice(2)
  else if (!phone.startsWith("+") && !phone.startsWith("0") && digits.length === 10) national = digits
  if (/^(\d)\1+$/.test(digits) || (national !== null && (!/^[6-9]\d{9}$/.test(national) || isFakePhone(national)))) {
    return "Please enter a valid 10-digit mobile number"
  }
  return ""
}

// Optional field: empty is fine, otherwise a 6-digit PIN code or a place name.
export function cityError(raw) {
  const city = String(raw || "").trim()
  if (!city) return ""
  const onlyDigits = /^[0-9]+$/.test(city)
  const ok = onlyDigits ? /^[1-9][0-9]{5}$/.test(city) : (city.match(/\p{L}/gu) || []).length >= 3
  return ok ? "" : "Enter a city name or a 6-digit PIN code"
}

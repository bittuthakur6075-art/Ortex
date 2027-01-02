import { describe, expect, it } from "vitest"
import { cityError, emailError, nameError, phoneError } from "./validators"

const good = (fn, values) => values.forEach((v) => expect([v, fn(v)]).toEqual([v, ""]))
const bad = (fn, values) => values.forEach((v) => expect([v, fn(v) !== ""]).toEqual([v, true]))

describe("lead form rules", () => {
  it("takes real names and refuses mashing", () => {
    good(nameError, ["Asha Rao", "आशा", "D'Souza", "Li"])
    bad(nameError, ["", "a", "Asha2", "xxxxxxx", "asdf", "Test"])
  })

  it("takes real emails and refuses placeholders", () => {
    good(emailError, ["asha.rao+gifts@acme.co.in", "o'neil@example-co.com"])
    bad(emailError, ["asha@", "a..b@acme.com", "test@gmail.com", "xyz@acme.com", "asha@example.com"])
  })

  it("takes Indian mobiles, landlines and foreign numbers", () => {
    good(phoneError, ["98112 23344", "+91 98112-23344", "919811223344", "(022) 2345 6789", "+44 20 7946 0958"])
    bad(phoneError, ["", "12345", "1234567890", "9999999999", "+91 58112 23344", "98112abc44"])
  })

  it("city is optional: a place or a PIN code", () => {
    good(cityError, ["", "Delhi", "110019"])
    bad(cityError, ["NY", "012345", "1100"])
  })
})

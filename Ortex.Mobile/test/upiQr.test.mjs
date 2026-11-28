// The phone's UPI QR is the console's, line for line: same link, same path.
import assert from "node:assert/strict"
import { test } from "node:test"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { loadModule, loadTs } from "./loadTs.mjs"

const here = dirname(fileURLToPath(import.meta.url))
const admin = await loadModule(resolve(here, "../../Ortex.Admin/src/lib/upiQr.js"))
const mobile = await loadTs("domain/upiQr.ts")

const cases = [
  { upi: "ortex2712@fbl", name: "Ortex Industries Private Limited", note: "QTN-2627-0142" },
  { upi: "aman.ent@okicici", name: "Aman Enterprises", note: "" },
  { upi: "bad id", name: "X" },
]

test("same link and same QR as the console", () => {
  for (const c of cases) {
    assert.equal(mobile.upiLink(c), admin.upiLink(c))
    assert.deepEqual(mobile.upiQrPath(mobile.upiLink(c)), admin.upiQrPath(admin.upiLink(c)))
  }
})

test("no QR without a valid UPI ID", () => {
  assert.equal(mobile.upiLink({ upi: "nope" }), "")
  assert.equal(mobile.upiQrPath(""), null)
})

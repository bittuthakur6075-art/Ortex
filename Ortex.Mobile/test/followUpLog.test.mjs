// The follow-up rules are the console's (src/domain/followUpLog.ts mirrors
// Ortex.Admin/src/lib/followUpLog.js). Same inputs, same writes.

import assert from "node:assert/strict"
import test from "node:test"

import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { loadModule, loadTs } from "./loadTs.mjs"

const M = await loadTs("domain/followUpLog.ts")
const A = await loadModule(resolve(dirname(fileURLToPath(import.meta.url)), "../../Ortex.Admin/src/lib/followUpLog.js"))
const now = Date.parse("2026-12-13T09:00:00+05:30")
const strip = (x) => JSON.parse(JSON.stringify(x, (k, v) => (k === "id" ? "ID" : v)))
const id = () => "ID"

test("types, outcomes and quick notes are the console's", () => {
  assert.deepEqual(M.TYPES, A.TYPES)
  assert.deepEqual(M.OUTCOMES, A.OUTCOMES)
  assert.deepEqual(M.TYPE_OUTCOMES, A.TYPE_OUTCOMES)
  assert.deepEqual(M.QUICK_NOTES, A.QUICK_NOTES)
})

test("suggested next step and stage agree for every outcome", () => {
  for (const o of Object.keys(A.OUTCOMES)) {
    for (const tries of [0, 1, 2, 3]) assert.deepEqual(M.suggestNext(o, tries, now), A.suggestNext(o, tries, now), `${o} after ${tries}`)
    for (const s of ["new", "contacted", "qualified", "quoted", "won", "lost"]) assert.equal(M.suggestStage(s, o), A.suggestStage(s, o), `${o} from ${s}`)
  }
  assert.equal(M.suggestNext("no_answer", 2, now).type, "whatsapp", "three misses move to WhatsApp")
})

test("planLog writes the same lead patch", () => {
  const lead = { status: "new", statusAt: { new: "x" }, activity: [{ id: "a", type: "call", outcome: "no_answer", at: "2026-12-12T05:00:00.000Z" }] }
  for (const outcome of Object.keys(A.OUTCOMES)) {
    const next = A.suggestNext(outcome, A.attemptsOf(lead), now)
    const input = { type: "call", outcome, note: " Asked for price ", nextAt: next.at, nextType: next.type, by: "Louis", now }
    const a = A.planLog(lead, input)
    const m = M.planLog(lead, input, id)
    assert.deepEqual(strip(m.patch), strip(a.patch), outcome)
  }
})

test("planQuoteLog accepts, rejects or leaves the status alone", () => {
  const q = { status: "sent", activity: [] }
  const run = (outcome) => {
    const input = { type: "whatsapp", outcome, nextAt: "2026-12-15T04:30:00.000Z", nextType: "call", now }
    const a = A.planQuoteLog(q, input)
    const m = M.planQuoteLog(q, input, id)
    assert.deepEqual(strip(m.patch), strip(a.patch), outcome)
    return m.patch
  }
  assert.equal(run("won").status, "accepted")
  assert.equal(run("not_interested").status, "rejected")
  assert.equal(run("won").followUpAt, null, "a closed quotation has no next follow-up")
  const open = run("replied")
  assert.equal(open.status, undefined)
  assert.equal(open.followUpAt, "2026-12-15T04:30:00.000Z")
})

test("attempts and summary agree", () => {
  const lead = { activity: [{ type: "call", outcome: "no_answer", at: "2026-12-11T05:00:00.000Z" }, { type: "call", outcome: "busy", at: "2026-12-12T05:00:00.000Z" }] }
  assert.equal(M.attemptsOf(lead), 2)
  assert.equal(M.touchSummary(lead, now), A.touchSummary(lead, now))
  assert.equal(M.touchSummary({}, now), "")
})

// A change that lands while a list is loading must still reach the screen.

import assert from "node:assert/strict"
import test from "node:test"

import { loadTs } from "./loadTs.mjs"

const { singleFlight } = await loadTs("domain/singleFlight.ts")

const manual = () => {
  const ends = []
  return { ends, run: () => new Promise((resolve, reject) => ends.push({ resolve, reject })) }
}
const settle = () => new Promise((r) => setImmediate(r))

test("loads asked for together share one run", async () => {
  const m = manual()
  const f = singleFlight(m.run)
  assert.equal(f.load(), f.load())
  assert.equal(m.ends.length, 1)
})

test("a reload during a run starts exactly one more, and waits for it", async () => {
  const m = manual()
  const f = singleFlight(m.run)
  f.load()
  let done = false
  f.reload().then(() => { done = true })
  f.reload()
  assert.equal(m.ends.length, 1)
  m.ends[0].resolve()
  await settle()
  assert.equal(m.ends.length, 2)
  assert.equal(done, false)
  m.ends[1].resolve()
  await settle()
  assert.equal(done, true)
  assert.equal(m.ends.length, 2)
})

test("a failed run does not lose the reload behind it", async () => {
  const m = manual()
  const f = singleFlight(m.run)
  f.load().catch(() => {})
  f.reload()
  m.ends[0].reject(new Error("offline"))
  await settle()
  assert.equal(m.ends.length, 2)
})

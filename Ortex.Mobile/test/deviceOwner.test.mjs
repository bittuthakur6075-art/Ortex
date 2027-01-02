// A shared phone: the next person must never see the last one's rows.

import assert from "node:assert/strict"
import test from "node:test"

import { loadTs } from "./loadTs.mjs"

const { claimDevice, OWNER_KEY } = await loadTs("domain/deviceOwner.ts")

const storage = (start = {}) => {
  const map = new Map(Object.entries(start))
  return { map, getItem: async (k) => map.get(k) ?? null, setItem: async (k, v) => void map.set(k, v) }
}
const claim = async (s, user, saved = null) => {
  let wipes = 0
  const wiped = await claimDevice(s, user, saved, async () => void wipes++)
  assert.equal(wiped, wipes === 1)
  return wiped
}

test("the same person signing in again keeps their offline rows", async () => {
  assert.equal(await claim(storage({ [OWNER_KEY]: "asha" }), "asha"), false)
})

test("another person signing in wipes first, then owns the phone", async () => {
  const s = storage({ [OWNER_KEY]: "asha" })
  assert.equal(await claim(s, "ravi", "asha"), true)
  assert.equal(s.map.get(OWNER_KEY), "ravi")
  assert.equal(await claim(s, "ravi"), false)
})

test("a phone updated from a version with no owner goes by the saved profile", async () => {
  assert.equal(await claim(storage(), "asha", "asha"), false)
  assert.equal(await claim(storage(), "ravi", "asha"), true)
  assert.equal(await claim(storage(), "ravi", null), true)
})

test("a storage that cannot be read is treated as somebody else's", async () => {
  const broken = { getItem: async () => { throw new Error("disk") }, setItem: async () => { throw new Error("disk") } }
  assert.equal(await claim(broken, "asha"), true)
})

// The login session in the secure store: chunking, torn writes, and the move
// from AsyncStorage that must not sign anybody out.

import assert from "node:assert/strict"
import test from "node:test"

import { loadTs } from "./loadTs.mjs"

const { createSessionStorage, CHUNK_SIZE } = await loadTs("domain/secureSession.ts")

const memory = (fail = false) => {
  const map = new Map()
  return {
    map,
    async getItem(k) {
      if (fail) throw new Error("keystore")
      return map.has(k) ? map.get(k) : null
    },
    async setItem(k, v) {
      if (fail) throw new Error("keystore")
      map.set(k, v)
    },
    async removeItem(k) {
      if (fail) throw new Error("keystore")
      map.delete(k)
    },
  }
}

const KEY = "sb-abc-auth-token"
const big = (n) => "x".repeat(n) + "END"

test("a session larger than one chunk round-trips", async () => {
  const secure = memory()
  const s = createSessionStorage(secure, memory())
  const value = big(CHUNK_SIZE * 3 + 10)
  await s.setItem(KEY, value)
  assert.equal(await s.getItem(KEY), value)
  assert.ok([...secure.map.values()].every((v) => v.length <= CHUNK_SIZE))
})

test("a shorter value leaves no stale chunks", async () => {
  const secure = memory()
  const s = createSessionStorage(secure, memory())
  await s.setItem(KEY, big(CHUNK_SIZE * 3))
  await s.setItem(KEY, "short")
  assert.equal(await s.getItem(KEY), "short")
  assert.equal(secure.map.size, 2) // one chunk plus the count
})

test("a session from the old plain store is moved, then deleted there", async () => {
  const secure = memory()
  const legacy = memory()
  await legacy.setItem(KEY, big(2000))
  const s = createSessionStorage(secure, legacy)
  assert.equal(await s.getItem(KEY), big(2000))
  assert.equal(await legacy.getItem(KEY), null)
  assert.equal(await s.getItem(KEY), big(2000)) // now served from the secure store
})

test("a torn write reads as no session, never half a token", async () => {
  const secure = memory()
  const s = createSessionStorage(secure, memory())
  await s.setItem(KEY, big(CHUNK_SIZE * 2))
  secure.map.delete(`${KEY}.1`)
  assert.equal(await s.getItem(KEY), null)
})

test("a broken keystore falls back to the plain store and signs nobody out", async () => {
  const legacy = memory()
  await legacy.setItem(KEY, "tok")
  const s = createSessionStorage(memory(true), legacy)
  assert.equal(await s.getItem(KEY), "tok")
  await s.setItem(KEY, "tok2")
  assert.equal(await legacy.getItem(KEY), "tok2")
})

test("removing clears both stores", async () => {
  const secure = memory()
  const legacy = memory()
  const s = createSessionStorage(secure, legacy)
  await s.setItem(KEY, big(CHUNK_SIZE * 2))
  await legacy.setItem(KEY, "old")
  await s.removeItem(KEY)
  assert.equal(secure.map.size, 0)
  assert.equal(await legacy.getItem(KEY), null)
})

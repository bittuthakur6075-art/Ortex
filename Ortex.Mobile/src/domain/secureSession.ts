// The login session, kept in the phone's secure store (Android Keystore / iOS
// Keychain) instead of plain AsyncStorage, where a rooted or stolen phone, or a
// backup, would hand the tokens over.
//
// SecureStore holds about 2 KB per key and a Supabase session is larger, so a
// value is split into chunks. Pure on purpose: the two stores are passed in, so
// test/secureSession.test.mjs runs it in Node without any native module.
//
// Moving over: a session an older build left in AsyncStorage is read once,
// copied into the secure store and deleted, so nobody is signed out by the
// update. If the secure store fails (a build without the native module, a
// device whose keystore is broken) the plain store keeps working: a failed
// secure read never signs anybody out.

export type KeyValueStore = {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
  removeItem(key: string): Promise<void>
}

export const CHUNK_SIZE = 1500

// SecureStore keys allow letters, digits, ".", "-" and "_" only.
const safe = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, "_")
const countKey = (key: string) => `${safe(key)}.n`
const chunkKey = (key: string, i: number) => `${safe(key)}.${i}`

export function createSessionStorage(secure: KeyValueStore, legacy: KeyValueStore): KeyValueStore {
  async function readSecure(key: string): Promise<string | null> {
    const raw = await secure.getItem(countKey(key))
    if (raw === null) return null
    const n = Number(raw)
    if (!Number.isInteger(n) || n < 1 || n > 64) return null
    const parts: string[] = []
    for (let i = 0; i < n; i++) {
      const part = await secure.getItem(chunkKey(key, i))
      if (part === null) return null // torn write: treat as no session, never half a token
      parts.push(part)
    }
    return parts.join("")
  }

  async function removeSecure(key: string) {
    const raw = await secure.getItem(countKey(key)).catch(() => null)
    const n = Number(raw)
    const count = Number.isInteger(n) && n > 0 && n <= 64 ? n : 0
    for (let i = 0; i < count; i++) await secure.removeItem(chunkKey(key, i)).catch(() => {})
    await secure.removeItem(countKey(key)).catch(() => {})
  }

  async function writeSecure(key: string, value: string) {
    const previous = Number(await secure.getItem(countKey(key)))
    const chunks: string[] = []
    for (let i = 0; i < value.length; i += CHUNK_SIZE) chunks.push(value.slice(i, i + CHUNK_SIZE))
    for (let i = 0; i < chunks.length; i++) await secure.setItem(chunkKey(key, i), chunks[i])
    await secure.setItem(countKey(key), String(chunks.length))
    // Drop chunks left over from a longer earlier value.
    if (Number.isInteger(previous)) {
      for (let i = chunks.length; i < previous; i++) await secure.removeItem(chunkKey(key, i)).catch(() => {})
    }
  }

  return {
    async getItem(key) {
      try {
        const value = await readSecure(key)
        if (value !== null) return value
      } catch {
        return legacy.getItem(key)
      }
      const old = await legacy.getItem(key)
      if (old === null) return null
      try {
        await writeSecure(key, old)
        await legacy.removeItem(key)
      } catch {
        /* keep serving the plain copy; try the move again next launch */
      }
      return old
    },
    async setItem(key, value) {
      try {
        await writeSecure(key, value)
        await legacy.removeItem(key)
      } catch {
        await legacy.setItem(key, value)
      }
    },
    async removeItem(key) {
      await removeSecure(key)
      await legacy.removeItem(key)
    },
  }
}

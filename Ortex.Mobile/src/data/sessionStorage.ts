// The Supabase auth session store: the secure store when this build has the
// native module, plain AsyncStorage otherwise (an older build, or a device
// whose keystore is unusable). The rules are in domain/secureSession.ts.

import AsyncStorage from "@react-native-async-storage/async-storage"

import { createSessionStorage, type KeyValueStore } from "@/domain/secureSession"

function loadSecureStore(): KeyValueStore | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const SecureStore = require("expo-secure-store")
    if (typeof SecureStore?.getItemAsync !== "function") return null
    return {
      getItem: (key) => SecureStore.getItemAsync(key),
      setItem: (key, value) => SecureStore.setItemAsync(key, value),
      removeItem: (key) => SecureStore.deleteItemAsync(key),
    }
  } catch {
    return null // the native module is not in this build
  }
}

const secure = loadSecureStore()

export const sessionStorage: KeyValueStore = secure ? createSessionStorage(secure, AsyncStorage) : AsyncStorage

// Whose rows this handset holds. The offline copies (data/cache.ts) belong to one
// person, and a session can end without the Log out button: signed out from
// another device, switched off by an admin, an expired token. So the owner is
// written beside the rows and checked whenever somebody signs in, before any
// screen can draw. Pure: the storage is handed in, so it is tested in Node.

export const OWNER_KEY = "@ortex/cache-owner"

type Storage = {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<unknown>
}

/**
 * Make `userId` the owner. `wipe` runs first when the rows are somebody else's,
 * or nobody can say whose they are. `savedProfileId` stands in for the owner on a
 * handset updated from a version that did not write one. Returns true when it wiped.
 */
export async function claimDevice(
  storage: Storage,
  userId: string,
  savedProfileId: string | null,
  wipe: () => Promise<void>,
): Promise<boolean> {
  const owner = (await storage.getItem(OWNER_KEY).catch(() => null)) ?? savedProfileId
  const foreign = owner !== userId
  if (foreign) await wipe()
  await storage.setItem(OWNER_KEY, userId).catch(() => {})
  return foreign
}

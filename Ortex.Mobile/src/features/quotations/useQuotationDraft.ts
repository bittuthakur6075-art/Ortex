import AsyncStorage from "@react-native-async-storage/async-storage"
import React from "react"

import type { QuotationDraft } from "@/domain/quotations"

// A half-finished quotation is expensive to retype in front of a customer, and
// a phone kills a backgrounded app without warning. So every keystroke is
// mirrored to AsyncStorage and offered back on the next launch.
//
// This is NOT an offline queue: the draft is never submitted on its own. A
// quotation number comes from the server's atomic `next_sequence`, so two phones
// saving offline would both believe they had the next one.

const KEY = "@ortex/quotation-draft"

/**
 * One slot per person and enquiry, and one per person for a blank quotation, so
 * a quote started from an enquiry never overwrites a blank draft or another
 * lead's, and the next person on a shared phone is never offered this one's.
 */
const keyFor = (userId: string, enquiryId?: string | null) => `${KEY}:${userId}:${enquiryId || "blank"}`

// An older version's slot does not say whose it is, so it cannot be offered to anyone.
const dropOwnerless = (enquiryId?: string | null) => AsyncStorage.removeItem(enquiryId ? `${KEY}:${enquiryId}` : KEY).catch(() => {})

export type StoredDraft = { draft: QuotationDraft; savedAt: number }

/**
 * Persist `draft` whenever it changes, unless we are editing an existing doc,
 * and only once it holds something: an untouched form must not replace a
 * draft worth offering back.
 */
export function usePersistedDraft(userId: string | undefined, draft: QuotationDraft, enabled: boolean) {
  React.useEffect(() => {
    if (!userId || !enabled || !draftHasContent(draft)) return
    const handle = setTimeout(() => {
      AsyncStorage.setItem(
        keyFor(userId, draft.enquiryId),
        JSON.stringify({ draft, savedAt: Date.now() } satisfies StoredDraft),
      ).catch(() => {})
      // Debounced: writing on every keystroke of a long terms field would hit
      // the disk dozens of times a second for no benefit.
    }, 400)
    return () => clearTimeout(handle)
  }, [userId, draft, enabled])
}

export async function readStoredDraft(userId: string | undefined, enquiryId?: string | null): Promise<StoredDraft | null> {
  if (!userId) return null
  void dropOwnerless(enquiryId)
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId, enquiryId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredDraft
    return parsed?.draft ? parsed : null
  } catch {
    return null
  }
}

export async function clearStoredDraft(userId: string | undefined, enquiryId?: string | null): Promise<void> {
  if (!userId) return
  await AsyncStorage.removeItem(keyFor(userId, enquiryId)).catch(() => {})
}

/** Is this draft worth offering back, or is it an untouched blank? */
export function draftHasContent(draft: QuotationDraft): boolean {
  const hasCustomer = !!(draft.customer?.name?.trim() || draft.customer?.company?.trim())
  const hasLines = (draft.lines || []).some((l) => l.description?.trim() || l.rate > 0)
  return hasCustomer || hasLines
}

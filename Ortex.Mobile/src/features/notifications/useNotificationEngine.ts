import React from "react"
import { AppState } from "react-native"

import { canAccess } from "@/domain/modules"
import type { AppNotification } from "@/domain/notifications"
import { mutedPushCategories, pushRoute } from "@/domain/pushTarget"
import type { Enquiry, Quotation } from "@/domain/schema"
import { useNotifications } from "@/features/notifications/useNotifications"
import { useCollection } from "@/hooks/useCollection"
import { callNumber, whatsapp } from "@/lib/contact"
import { cancelDaily, planInsight, planMotivation } from "@/lib/dailyPush"
import { registerPushDevice } from "@/lib/remotePush"
import {
  hydrateNotifications,
  markPushed,
  markRead,
  pruneFlags,
  wasPushed,
} from "@/lib/notificationStore"
import {
  actionFromResponse,
  askPushPermission,
  configurePush,
  isRemoteLead,
  Notifications,
  payloadFromResponse,
  presentNotification,
  pushPermissionGranted,
  setBadge,
} from "@/lib/push"
import { navigateWhenReady } from "@/navigation/navigationRef"
import { useAuth } from "@/store/AuthContext"
import { companyNow } from "@/store/CompanyContext"

/**
 * Turns the derived feed into notifications in the shade, and the taps on those
 * notifications back into screens.
 *
 * Mounted ONCE, from RootNavigator, inside the authenticated branch: the feed it
 * reads is per-profile, and a signed-out phone must announce nothing.
 *
 * The first-pass rule is the important one. A rep installing the app has a
 * fortnight of live leads waiting, and posting thirty notifications at once is
 * not a feature — it is a phone that has to be silenced. So the FIRST pass after
 * hydration marks the whole existing feed as already announced, silently, and
 * only what appears after that rings. That applies to every cold start, not just
 * the first ever: whatever arrived while the app was dead is on the screen the
 * rep is looking at, and announcing it to someone already reading it is noise. The mark is the same `pushed` flag that
 * stops a pull-to-refresh, a realtime refetch or a cold start from re-announcing
 * yesterday's lead: ids are deterministic (record id + signal), so "already
 * pushed" is a durable fact rather than a guess about timing.
 */
export function useNotificationEngine() {
  const { all, unreadCount, loading, refreshing, prefs } = useNotifications()
  const { profile } = useAuth()
  // The same shared in-memory collections the feed reads: no second fetch.
  const enquiries = useCollection<Enquiry>("enquiries", { everyCompany: true })
  const quotations = useCollection<Quotation>("quotations", { everyCompany: true })

  // A ref, not state: the responder callbacks are registered once and must see
  // the current feed without re-registering on every refetch.
  const feedRef = React.useRef<AppNotification[]>(all)
  feedRef.current = all

  // State, not a ref: when setup finishes the posting effect below must RUN
  // again, and a ref changing never re-renders anything.
  const [ready, setReady] = React.useState(false)
  const baselined = React.useRef(false)

  React.useEffect(() => {
    let cancelled = false
    void (async () => {
      await hydrateNotifications()
      await configurePush()
      // Signed in by now (the engine mounts only then): explain, then ask. A
      // no-op when already granted, refused for good, or put off this week.
      await askPushPermission()
      if (!cancelled) setReady(true)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  // Remote push, so alerts reach this phone with the app closed, saved with the
  // categories switched off here (the server cannot read the prefs otherwise).
  // Re-sent when they change. Soft: a build without Firebase keeps local alerts.
  const muted = mutedPushCategories(prefs).join(",")
  React.useEffect(() => {
    if (ready) void registerPushDevice(muted ? muted.split(",") : [])
  }, [ready, muted])

  // ---- posting ------------------------------------------------------------

  React.useEffect(() => {
    if (!ready) return

    // THE BASELINE IS ONE PASS, TAKEN ONCE THE FEED HAS SETTLED, WHATEVER IT
    // HOLDS. It used to be taken on the first pass that had something unpushed,
    // which on a start where every lead was already announced meant it never
    // happened, and the next genuinely NEW lead was the one silently swallowed
    // as "backlog". That was "I saw it in the list but my phone never rang"
    // (reproduced on a real handset 2026-09-14). Waiting for loading AND
    // refreshing to finish also keeps a cached snapshot from being the baseline,
    // so the network copy that follows it cannot ring for old leads.
    if (!baselined.current) {
      if (loading || refreshing) return
      baselined.current = true
      markPushed(all.filter((n) => !wasPushed(n.id)).map((n) => n.id))
      return
    }
    if (!all.length) return
    let cancelled = false

    void (async () => {
      // Ids no longer in the feed have been answered, extended or archived out
      // of existence; their flags would otherwise accumulate forever.
      pruneFlags(all.map((n) => n.id))

      const fresh = all.filter((n) => !wasPushed(n.id))
      if (!fresh.length) return

      if (!(await pushPermissionGranted())) {
        // Permission was refused or revoked. Mark them anyway: the in-app list
        // still shows every one of them, and holding a backlog to fire the
        // moment permission is granted would flood the shade.
        markPushed(fresh.map((n) => n.id))
        return
      }

      // Newest last, so the most recent lead ends up on top of the stack.
      for (const item of [...fresh].reverse()) {
        if (cancelled) return
        await presentNotification(item).catch(() => {})
      }
      markPushed(fresh.map((n) => n.id))
    })()

    return () => {
      cancelled = true
    }
  }, [all, ready, loading, refreshing])

  // ---- the daily pair (lib/dailyPush.ts) --------------------------------------
  //
  // Scheduled, not posted: they fire at 9:00 and 9:30 with the app closed. The
  // motivation plan is refreshed once per session; the insight is replanned
  // (debounced) whenever the rows change, so tomorrow's note carries the latest
  // figures this phone has seen.

  const firstName = (profile?.name || "").trim().split(/\s+/)[0] || ""
  const motivationOn = prefs.enabled && prefs.motivation
  const insightsOn = prefs.enabled && prefs.insights

  React.useEffect(() => {
    if (!ready) return
    if (!motivationOn) {
      void cancelDaily("motivation")
      return
    }
    void planMotivation(firstName)
  }, [ready, motivationOn, firstName])

  const access = React.useMemo(
    () => ({
      enquiries: canAccess(profile, "enquiries"),
      voice: canAccess(profile, "voice-leads"),
      quotations: canAccess(profile, "quotations"),
    }),
    [profile],
  )

  React.useEffect(() => {
    if (!ready || loading) return
    if (!insightsOn) {
      void cancelDaily("insight")
      return
    }
    const timer = setTimeout(() => {
      void planInsight({ enquiries: enquiries.items, quotations: quotations.items, access })
    }, 3000)
    return () => clearTimeout(timer)
  }, [ready, loading, insightsOn, enquiries.items, quotations.items, access])

  // Signing out unmounts the engine (it lives in the authenticated branch): a
  // signed-out phone must not tell the next person about this rep's sales.
  React.useEffect(
    () => () => {
      void cancelDaily()
    },
    [],
  )

  // The app-icon badge follows the unread count, not the shade — clearing a
  // notification without reading the lead should not clear the badge.
  React.useEffect(() => {
    void setBadge(unreadCount)
  }, [unreadCount])

  // A server-sent lead arriving while the app is open is hidden by the handler
  // in lib/push.ts; fetch the rows now so the engine posts its own copy even if
  // realtime missed the insert.
  const reloadEnquiries = enquiries.reload
  React.useEffect(() => {
    const sub = Notifications.addNotificationReceivedListener((n) => {
      if (isRemoteLead(n)) void reloadEnquiries()
    })
    return () => sub.remove()
  }, [reloadEnquiries])

  // ---- responding ---------------------------------------------------------

  // A tap while the engine is mounted arrives on the listener. A tap that
  // LAUNCHED the app (killed, or behind the sign-in or lock screen) fired before
  // this listener existed, so it is read back once on mount; it is then cleared,
  // so signing in again does not replay it.
  React.useEffect(() => {
    const respond = (response: Notifications.NotificationResponse) => {
      Notifications.clearLastNotificationResponse()
      const key = `${response.notification.request.identifier}|${response.notification.date}|${response.actionIdentifier}`
      if (handled.has(key)) return
      handled.add(key)
      const data = response.notification.request.content.data as Record<string, unknown> | undefined
      const payload = payloadFromResponse(response)
      const action = actionFromResponse(response)
      if (payload) {
        // Tapping or acting on it IS reading it, on any of the three buttons.
        markRead(payload.id)
        if (action === "call" && payload.phone) {
          void callNumber(payload.phone)
          return
        }
        if (action === "whatsapp" && payload.phone) {
          const item = feedRef.current.find((n) => n.id === payload.id)
          void whatsapp(payload.phone, item ? greeting(item) : undefined)
          return
        }
      }
      const route = pushRoute(data)
      if (route) navigateWhenReady(route.screen as never, route.params as never)
    }
    const sub = Notifications.addNotificationResponseReceivedListener(respond)
    const launch = Notifications.getLastNotificationResponse()
    if (launch) respond(launch)
    return () => sub.remove()
  }, [])

  // Coming back to the foreground: clear a badge the OS may be holding from a
  // notification the rep swiped away, and re-assert the real count.
  React.useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void setBadge(unreadCount)
    })
    return () => sub.remove()
  }, [unreadCount])
}

// Responses already acted on in this process: the launch response read back on
// mount can also reach the listener.
const handled = new Set<string>()

/**
 * The message WhatsApp opens with. A rep returning a lead from the shade should
 * not have to type the opener — and the customer should be told which enquiry
 * this is about, since they may have asked three suppliers.
 */
function greeting(item: AppNotification): string {
  const from = companyNow().nameOf(item.companyId) || "Ortex Industries"
  const who = item.customerName && item.customerName !== "Unknown contact" ? ` ${item.customerName}` : ""
  const about =
    item.module === "Quotations"
      ? `about ${item.facts[0] || "your quotation"}`
      : `about your enquiry with ${from}`
  return `Hello${who}, this is ${from} getting back to you ${about}.`
}

/**
 * The engine as a component, so it mounts only inside the AUTHENTICATED branch
 * of RootNavigator. As a hook at the top of that component it would run while
 * the app is still on the login screen, where it would subscribe to collections
 * there is no session to read — and announce the previous user's leads to the
 * next one.
 */
export function NotificationEngine() {
  useNotificationEngine()
  return null
}

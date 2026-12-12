import * as Sentry from "@sentry/react"

// Crash reporting. Off unless VITE_SENTRY_DSN is set, so dev and demo mode send
// nothing. Errors only: no tracing, no session replay, no personal data (the
// console shows customers, invoices and pay), and no user is attached.
const dsn = import.meta.env.VITE_SENTRY_DSN
const enabled = Boolean(dsn) && import.meta.env.PROD

// Noise that is not a bug in the console.
const IGNORED = [
  /Failed to fetch dynamically imported module/i, // stale chunk after a deploy, handled by lazyWithRetry
  /Importing a module script failed/i,
  /ResizeObserver loop/i,
  /Load failed/i,
  /NetworkError/i,
  /AbortError/i,
]

export function initMonitoring() {
  if (!enabled) return
  Sentry.init({
    dsn,
    environment: import.meta.env.VITE_SENTRY_ENV || "production",
    release: `ortex-admin@${__APP_VERSION__}`,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    ignoreErrors: IGNORED,
    // Keep the URL's path, drop the query and hash (they can carry record ids and search text).
    beforeSend(event) {
      if (event.request?.url) event.request.url = event.request.url.split(/[?#]/)[0]
      if (event.request) {
        delete event.request.cookies
        delete event.request.query_string
      }
      return event
    },
    // Console and network breadcrumbs can echo form values and API bodies.
    beforeBreadcrumb(crumb) {
      if (crumb.category === "console" || crumb.category === "ui.input") return null
      if (crumb.data?.url) crumb.data.url = String(crumb.data.url).split(/[?#]/)[0]
      return crumb
    },
  })
}

/** Report a caught error (the route error boundary). Safe when monitoring is off. */
export function reportError(error, extra) {
  if (!enabled) return
  Sentry.captureException(error, extra ? { extra } : undefined)
}

/**
 * A hand-off between `lib/push.ts` (no React) and the branded sheet that explains
 * notifications before Android's own prompt. `explainNotifications()` resolves
 * true on Allow, false on Not now; `NotificationPrompt` (mounted once, signed in)
 * subscribes and draws it. With no host mounted it resolves false at once, so a
 * caller can never hang.
 */
type Host = (resolve: (allow: boolean) => void) => void

let host: Host | null = null

export function registerPromptHost(next: Host | null): void {
  host = next
}

export function explainNotifications(): Promise<boolean> {
  return new Promise((resolve) => {
    if (!host) return resolve(false)
    host(resolve)
  })
}

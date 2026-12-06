import React from "react"
import { ActivityIndicator, StyleSheet, Text } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio"
import Svg, { Path, Rect } from "react-native-svg"

import { formatDateTime } from "@/domain/format"
import type { VoiceCall } from "@/domain/voice"
import { Advisory } from "@/features/leads/leadUi"
import { voiceRecordingUrl } from "@/lib/voiceRecordings"
import { feedback } from "@/lib/feedback"
import { useTheme } from "@/store/ThemeContext"
import { fontFamily, textVariants } from "@/theme/typography"
import { Icon, Panel } from "@/ui"
import { SquircleBackground } from "@/ui/Squircle"

/**
 * PORT OF Ortex.Admin/src/pages/voice-leads/CallRecordings.jsx.
 *
 * The website records each call with Alisha and files it at `doc.call.recording`
 * on every lead row that call produced (Ortex.Web live-orty/recording.js). A
 * folded call can hold more than one website call when the same person rang
 * back inside the fold window, so every DISTINCT recording is listed, newest
 * first, the same rule the console follows.
 *
 * Why it belongs on a phone at all: the rep about to return this call is in the
 * field, not at the console. Alisha's written summary is a paraphrase; the tape
 * is what the customer actually said, including the tone that decides whether
 * this is a price shopper or an order.
 *
 * The object is private (migration 0025: anon insert, staff read), so playback
 * goes through a one-hour signed URL minted per path. A missing object (the
 * caller closed the tab before the upload finished) is a sentence, not an
 * error: it is a normal outcome of a real call.
 *
 * STATES of a player: loading the link (grey card), unavailable (a sentence and
 * Try again, since a null link is either a missing file or no network), buffering
 * (spinner in the button), paused, playing, finished (rewinds, ready to replay).
 * Tap the bar to jump, tap the speed chip for 1x / 1.5x / 2x. Only one recording
 * plays at a time.
 */
function recordingsOf(call: VoiceCall): { path: string; at: string }[] {
  const seen = new Map<string, string>()
  for (const r of call.rows || []) {
    const path = r.call?.recording
    if (path && !seen.has(path)) seen.set(path, r.createdAt as string)
  }
  return [...seen.entries()].map(([path, at]) => ({ path, at }))
}

/** Alisha's read-back, taken from the NEWEST row: the picture as the call ended. */
function readBackOf(call: VoiceCall): boolean | null {
  for (const r of call.rows || []) {
    if (r.call && typeof r.call.confirmed === "boolean") return r.call.confirmed
  }
  return null
}

const RATES = [1, 1.5, 2]

export default function CallRecordings({ call }: { call: VoiceCall }) {
  const t = useTheme()
  const list = React.useMemo(() => recordingsOf(call), [call])
  const readBack = readBackOf(call)
  // The recording that is playing now; every other player pauses when it changes.
  const [active, setActive] = React.useState<string | null>(null)
  if (!list.length && readBack === null) return null

  return (
    <Panel
      title={list.length > 1 ? "Recordings" : "Recording"}
      meta={list.length > 1 ? String(list.length) : undefined}
      padded
    >
      {readBack !== null && (
        <Advisory flush tone={readBack ? "success" : "warning"} icon={readBack ? "tick" : "warning"}>
          {readBack
            ? "The caller confirmed all the details on the call."
            : "The caller did not confirm the details on the call. Check the items, quantities and address before quoting."}
        </Advisory>
      )}
      {list.map((r) => (
        <Player
          key={r.path}
          path={r.path}
          at={list.length > 1 ? r.at : null}
          active={active}
          onPlay={setActive}
        />
      ))}
      {!list.length && (
        <Text style={[textVariants.small, { color: t.textTertiary }]}>
          No recording was saved for this call.
        </Text>
      )}
    </Panel>
  )
}

/** A rounded play triangle and two pause bars, drawn here so they never pick up a stroke or a slash. */
function TransportGlyph({ playing, color }: { playing: boolean; color: string }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      {playing ? (
        <>
          <Rect x={6} y={4.5} width={4} height={15} rx={1.6} fill={color} />
          <Rect x={14} y={4.5} width={4} height={15} rx={1.6} fill={color} />
        </>
      ) : (
        <Path
          d="M8.2 5.9v12.2c0 .9 1 1.5 1.8 1l9.6-6.1c.7-.5.7-1.5 0-2L10 4.9c-.8-.5-1.8.1-1.8 1Z"
          fill={color}
        />
      )}
    </Svg>
  )
}

/** m:ss, because a call is minutes long and an hour clock would be noise. */
function clock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00"
  const s = Math.floor(seconds)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
}

function Player({
  path,
  at,
  active,
  onPlay,
}: {
  path: string
  at: string | null
  active: string | null
  onPlay: (path: string) => void
}) {
  const t = useTheme()
  // Keyed by path so a stale answer for a previous call never plays here.
  const [result, setResult] = React.useState<{ path: string | null; url: string | null }>({
    path: null,
    url: null,
  })
  const [attempt, setAttempt] = React.useState(0)
  const [rate, setRate] = React.useState(1)
  const [railWidth, setRailWidth] = React.useState(0)

  React.useEffect(() => {
    let alive = true
    setResult({ path: null, url: null })
    voiceRecordingUrl(path).then((url) => {
      if (alive) setResult({ path, url })
    })
    return () => {
      alive = false
    }
  }, [path, attempt])

  const loading = result.path !== path
  const player = useAudioPlayer(result.url ?? null)
  const status = useAudioPlayerStatus(player)

  // Playing to the end leaves the head at the end, so the next tap would be a
  // no-op. Rewind it, which is what a second tap on a finished call means.
  React.useEffect(() => {
    if (status.didJustFinish) player.seekTo(0)
  }, [status.didJustFinish, player])

  // Another recording started: stop this one.
  React.useEffect(() => {
    if (active !== path && status.playing) player.pause()
  }, [active, path, status.playing, player])

  // The speed survives a reload of the link and applies as soon as audio is ready.
  React.useEffect(() => {
    if (status.isLoaded) player.setPlaybackRate(rate)
  }, [rate, status.isLoaded, player])

  const toggle = () => {
    feedback.tap()
    if (status.playing) {
      player.pause()
      return
    }
    onPlay(path)
    player.play()
  }

  const duration = status.duration || 0
  const played = duration > 0 ? Math.min(1, (status.currentTime || 0) / duration) : 0
  const ready = status.isLoaded && duration > 0
  const waiting = !!result.url && (!status.isLoaded || (status.isBuffering && status.playing))

  const seek = (x: number) => {
    if (!ready || railWidth <= 0) return
    feedback.select()
    player.seekTo(Math.max(0, Math.min(1, x / railWidth)) * duration)
  }

  const nextRate = () => {
    feedback.select()
    setRate(RATES[(RATES.indexOf(rate) + 1) % RATES.length])
  }

  return (
    <View style={styles.item}>
      {!!at && <Text style={[textVariants.small, { color: t.textTertiary }]}>{formatDateTime(at)}</Text>}

      {loading ? (
        <View
          style={[styles.pill, { backgroundColor: t.surfaceInset }]}
          accessibilityLabel="Loading recording"
        />
      ) : !result.url ? (
        <View style={[styles.card, styles.missing]}>
          <SquircleBackground fill={t.surfaceInset} radius={16} />
          <Icon name="warning" size={20} color={t.textSecondary} variant="Bold" />
          <View style={styles.flex}>
            <Text style={[textVariants.smallStrong, { color: t.text }]}>Recording not available</Text>
            <Text style={[textVariants.small, { color: t.textTertiary }]}>
              The caller may have closed the page before the call ended, or you are offline.
            </Text>
          </View>
          <Pressable
            onPress={() => {
              feedback.tap()
              setAttempt((n) => n + 1)
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Try loading the recording again"
          >
            <Text style={[textVariants.smallStrong, { color: t.primary }]}>Try again</Text>
          </Pressable>
        </View>
      ) : (
        <View style={[styles.pill, styles.pillRow, { backgroundColor: t.surfaceInset }]}>
          <Pressable
            onPress={toggle}
            disabled={waiting && !status.isLoaded}
            accessibilityRole="button"
            accessibilityLabel={status.playing ? "Pause recording" : "Play recording"}
            hitSlop={8}
            style={[styles.button, { backgroundColor: t.primary }]}
          >
            {waiting ? (
              <ActivityIndicator size="small" color={t.textOnPrimary} />
            ) : (
              <TransportGlyph playing={status.playing} color={t.textOnPrimary} />
            )}
          </Pressable>

          <View style={styles.flex}>
            <Pressable
              onPress={(e) => seek(e.nativeEvent.locationX)}
              disabled={!ready}
              onLayout={(e) => setRailWidth(e.nativeEvent.layout.width)}
              accessibilityRole="adjustable"
              accessibilityLabel="Recording position. Tap to jump"
              style={styles.railHit}
            >
              <View style={[styles.rail, { backgroundColor: t.border }]}>
                <View
                  style={[styles.fill, { backgroundColor: t.primary, width: `${Math.round(played * 100)}%` }]}
                />
              </View>
            </Pressable>
            <View style={styles.times}>
              <Text style={[textVariants.small, { color: t.textTertiary }]}>
                {status.isLoaded ? clock(status.currentTime || 0) : "Loading"}
              </Text>
              <Text style={[textVariants.small, { color: t.textTertiary }]}>
                {ready ? clock(duration) : ""}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={nextRate}
            disabled={!ready}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Speed ${rate} times. Change`}
            style={[styles.rate, { backgroundColor: t.surface, opacity: ready ? 1 : 0.5 }]}
          >
            <Text style={[styles.rateText, { color: t.text }]}>{rate === 1 ? "1x" : `${rate}x`}</Text>
          </Pressable>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  item: { gap: 8, marginTop: 4 },
  flex: { flex: 1, minWidth: 0 },
  card: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, minHeight: 72 },
  // The player is a pill: 999 radius, the button inside its left end.
  pill: { height: 64, borderRadius: 999 },
  pillRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingLeft: 8, paddingRight: 12 },
  missing: { alignItems: "flex-start" },
  button: { width: 48, height: 48, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  railHit: { height: 28, justifyContent: "center" },
  rail: { height: 6, borderRadius: 999, overflow: "hidden" },
  fill: { height: 6, borderRadius: 999 },
  times: { flexDirection: "row", justifyContent: "space-between" },
  rate: {
    minWidth: 44,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  rateText: { fontFamily: fontFamily.semibold, fontSize: 13, lineHeight: 18 },
})

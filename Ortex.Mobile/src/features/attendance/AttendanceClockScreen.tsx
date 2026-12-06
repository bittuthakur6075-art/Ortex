import { CameraView, useCameraPermissions } from "expo-camera"
import Flash from "iconsax-react-native/dist/esm/Flash"
import FlashSlash from "iconsax-react-native/dist/esm/FlashSlash"
import React from "react"
import { BackHandler, Linking, StyleSheet, Text, useWindowDimensions } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import Svg, { Path, Rect } from "react-native-svg"

import {
  canRescan,
  clockIST,
  flagWords,
  isAttendanceCode,
  resultSentence,
  type PunchResult,
} from "@/domain/attendance"
import { isNetworkFailure, newPunchId, punch } from "@/lib/attendance"
import { InfoChip } from "@/features/attendance/attendanceUi"
import { cancelTodayReminder } from "@/lib/attendanceReminders"
import { feedback } from "@/lib/feedback"
import type { StackScreenProps } from "@/navigation/types"
import { useTheme } from "@/store/ThemeContext"
import { palette } from "@/theme/theme"
import { gutter, radius, spacing } from "@/theme/tokens"
import { textVariants } from "@/theme/typography"
import Button from "@/ui/Button"
import Icon from "@/ui/Icon"
import IconButton from "@/ui/IconButton"
import ScreenLoader from "@/ui/ScreenLoader"
import { SquircleBackground } from "@/ui/Squircle"
import TextField from "@/ui/TextField"

/**
 * Clocking in or out, by scanning the code on the office screen (migration
 * 0043). Three steps: scanning, saving, result.
 *
 * The server decides everything that matters. The phone's only job is to read
 * a QR code and hand the string over verbatim; it does not know whether a code
 * is live, whose station it belongs to, or whether this person has already
 * clocked in today. It does check the ORTEX-ATT1 prefix locally, but only so
 * that pointing the camera at a parcel label does not fire a request per
 * frame, never as a decision.
 *
 * Two rules the camera has to honour:
 *
 *   * ONE submit per attempt. `sent` latches on the first accepted frame,
 *     because the scanner keeps firing while the code is in view and each
 *     extra call would burn another code off the screen behind the person in
 *     the queue.
 *   * A retry reuses the SAME punch id, so a dropped connection replays into
 *     the server's own idempotence rather than punching twice. Only a refusal
 *     that recorded nothing mints a new id.
 *
 * There is no offline path: a code is dead within thirty seconds, so a punch
 * saved now and sent later would be refused for a reason the person could do
 * nothing about. It fails at the gate, where it can be tried again.
 */

type Step = "scanning" | "field" | "saving" | "result"

export default function AttendanceClockScreen({ navigation, route }: StackScreenProps<"AttendanceClock">) {
  const kind = route.params.kind
  const t = useTheme()
  const insets = useSafeAreaInsets()

  const [step, setStep] = React.useState<Step>("scanning")
  const [note, setNote] = React.useState("")
  const [result, setResult] = React.useState<PunchResult | null>(null)
  const [failure, setFailure] = React.useState<string | null>(null)
  const punchId = React.useRef(newPunchId())
  // Latches on the first accepted frame; see the header note.
  const sent = React.useRef(false)
  const lastPayload = React.useRef<string | null>(null)
  // When the code was read: a code is dead within about thirty seconds, so
  // retrying the same one is only worth offering for a short while.
  const scannedAt = React.useRef(0)
  // One request at a time: a double tap on Try again or the field button
  // lands twice before the "saving" render can hide them.
  const inFlight = React.useRef(false)

  // Android's back button must not leave mid-save: the answer would land on a
  // closed screen and the person would not know whether they are clocked in.
  React.useEffect(() => {
    if (step !== "saving") return
    const sub = BackHandler.addEventListener("hardwareBackPress", () => true)
    return () => sub.remove()
  }, [step])

  const submit = React.useCallback(
    async (payload: string | null, withNote = "") => {
      if (inFlight.current) return
      inFlight.current = true
      setStep("saving")
      setFailure(null)
      lastPayload.current = payload
      try {
        const res = await punch({ id: punchId.current, kind, payload, note: withNote })
        setResult(res)
        if (res.status === "ok") feedback.unlocked()
        else if (res.status === "flagged") feedback.warn()
        else feedback.error()
        // The punch's own time decides the day, not when the answer arrived.
        if (res.status === "ok" || res.status === "flagged")
          void cancelTodayReminder(res.kind || kind, res.at)
        // Nothing that counts was recorded, so the next attempt is a new punch.
        if (res.status !== "ok" && res.status !== "flagged") {
          punchId.current = newPunchId()
          sent.current = false
        }
        setStep("result")
      } catch (e) {
        feedback.error()
        const msg = e instanceof Error ? e.message : ""
        setFailure(
          isNetworkFailure(e)
            ? `No connection. Your ${
                kind === "in" ? "clock-in" : "clock-out"
              } was not saved. Move where there is signal and scan again.`
            : msg || "That did not go through. Try again.",
        )
        sent.current = false
        setStep("result")
      } finally {
        inFlight.current = false
      }
    },
    [kind],
  )

  const onScanned = React.useCallback(
    (payload: string) => {
      if (sent.current) return
      // Not ours: keep looking rather than asking the server about a parcel.
      if (!isAttendanceCode(payload)) return
      sent.current = true
      scannedAt.current = Date.now()
      feedback.tap()
      void submit(payload)
    },
    [submit],
  )

  const close = () => navigation.goBack()

  const rescan = () => {
    setResult(null)
    setFailure(null)
    sent.current = false
    setStep("scanning")
  }

  if (step === "scanning") {
    return <ScanStep kind={kind} onScanned={onScanned} onClose={close} onNoCode={() => setStep("field")} />
  }

  return (
    <View style={[styles.root, { backgroundColor: t.background, paddingTop: insets.top }]}>
      <View style={styles.bar}>
        <IconButton
          well
          name="close"
          onPress={close}
          accessibilityLabel="Close"
          disabled={step === "saving"}
        />
        <Text style={[textVariants.appBarTitleBack, { color: t.text }]}>
          {kind === "in" ? "Clock in" : "Clock out"}
        </Text>
        <View style={{ width: 40 }} />
      </View>

      {step === "saving" && <ScreenLoader label={kind === "in" ? "Clocking you in" : "Clocking you out"} />}

      {step === "field" && (
        <FieldStep
          kind={kind}
          note={note}
          onNote={setNote}
          onSubmit={() => void submit(null, note)}
          onBack={() => setStep("scanning")}
          bottom={insets.bottom}
        />
      )}

      {step === "result" && (
        <ResultStep
          kind={kind}
          result={result}
          failure={failure}
          onDone={close}
          onScanAgain={rescan}
          onRetry={() => void submit(lastPayload.current, note)}
          retryUntil={lastPayload.current ? scannedAt.current + RETRY_WINDOW_MS : Infinity}
          onSwitch={(other) => navigation.replace("AttendanceClock", { kind: other })}
          bottom={insets.bottom}
        />
      )}
    </View>
  )
}

/** How long after a scan the same code is still worth sending again. */
const RETRY_WINDOW_MS = 20_000

// ---- scanning ------------------------------------------------------------------------------

/**
 * The camera, a cut-out window and one line of guidance. Dark, like every
 * scanner people already know, so the bright QR on the wall is the only thing
 * on screen with any light in it.
 */
function ScanStep({
  kind,
  onScanned,
  onClose,
  onNoCode,
}: {
  kind: "in" | "out"
  onScanned: (payload: string) => void
  onClose: () => void
  onNoCode: () => void
}) {
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const [permission, requestPermission] = useCameraPermissions()
  const [torch, setTorch] = React.useState(false)

  const box = Math.min(width * 0.72, 300)
  const x = (width - box) / 2
  const y = height * 0.3
  // A full-screen dim with the scanning window punched out of it (even-odd).
  const hole = `M0,0 H${width} V${height} H0 Z M${x},${y} H${x + box} V${y + box} H${x} Z`

  if (permission && !permission.granted) {
    return (
      <View style={[styles.dark, { paddingTop: insets.top + spacing.xxl, paddingHorizontal: gutter }]}>
        <Text style={[textVariants.title, styles.white]}>Camera is off for Ortex</Text>
        <Text style={[textVariants.body, styles.dim]}>
          The camera reads the code on the office screen. That is how you{" "}
          {kind === "in" ? "clock in" : "clock out"}.
        </Text>
        <View style={{ height: spacing.lg }} />
        {permission.canAskAgain ? (
          <Button label="Allow camera" fullWidth onPress={() => void requestPermission()} />
        ) : (
          <Button label="Open settings" fullWidth onPress={() => void Linking.openSettings()} />
        )}
        <Button label="Close" variant="ghost" fullWidth onPress={onClose} />
      </View>
    )
  }

  return (
    <View style={styles.dark}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torch}
        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        onBarcodeScanned={(e) => onScanned(e.data)}
      />
      <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Path d={hole} fill="#000000" opacity={0.62} fillRule="evenodd" />
        {/* Square, no radius: the window punched out above is square, and a rounded
            frame over it left the camera showing past the corners. */}
        <Rect x={x} y={y} width={box} height={box} fill="none" stroke="#FFFFFF" strokeWidth={3} />
      </Svg>

      <View style={[styles.scanTop, { paddingTop: insets.top + spacing.sm }]}>
        <Pressable
          onPress={onClose}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={styles.round}
        >
          <Icon name="close" size={22} color="#FFFFFF" />
        </Pressable>
        <Pressable
          onPress={() => setTorch((on) => !on)}
          hitSlop={12}
          accessibilityRole="switch"
          accessibilityLabel="Torch"
          accessibilityState={{ checked: torch }}
          style={[styles.round, torch && styles.roundOn]}
        >
          {torch ? (
            <Flash size={22} color="#000000" variant="Bold" />
          ) : (
            <FlashSlash size={22} color="#FFFFFF" />
          )}
        </Pressable>
      </View>

      <View style={[styles.scanBottom, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Text style={[textVariants.bodyStrong, styles.white, styles.center]}>
          Point at the code on the office screen
        </Text>
        <Text style={[textVariants.small, styles.dim, styles.center]}>
          The code changes every few seconds. That is normal, just hold it in the box.
        </Text>
        <Button label="No code to scan?" variant="secondary" fullWidth onPress={onNoCode} />
      </View>
    </View>
  )
}

// ---- no code (field visit) --------------------------------------------------------------------

/**
 * For a rep who starts the day at a customer's site. The server decides
 * whether this person is allowed to mark attendance without a code; an office
 * worker gets a plain refusal here, which is the honest answer and the reason
 * this screen does not pretend to know the person's mode itself.
 */
function FieldStep({
  kind,
  note,
  onNote,
  onSubmit,
  onBack,
  bottom,
}: {
  kind: "in" | "out"
  note: string
  onNote: (s: string) => void
  onSubmit: () => void
  onBack: () => void
  bottom: number
}) {
  const t = useTheme()
  return (
    <View style={styles.flex}>
      <View style={styles.content}>
        <View style={styles.card}>
          <SquircleBackground fill={t.warningBg} radius={radius.card} />
          <Text style={[textVariants.cardTitle, { color: t.warningText }]}>Marking without a code</Text>
          <Text style={[textVariants.small, { color: t.warningText }]}>
            This is for field work, when you are not at an office screen. It is recorded and an admin checks
            it. If you are at the office, go back and scan the code instead.
          </Text>
        </View>
        <TextField
          label="Where are you? (optional)"
          placeholder="Customer or site name"
          value={note}
          onChangeText={onNote}
          maxLength={120}
        />
      </View>
      <View style={[styles.footer, { paddingBottom: bottom + spacing.md }]}>
        <Button
          label={kind === "in" ? "Clock in without a code" : "Clock out without a code"}
          fullWidth
          onPress={onSubmit}
        />
        <Button label="Back to the scanner" variant="ghost" fullWidth onPress={onBack} />
      </View>
    </View>
  )
}

// ---- result ---------------------------------------------------------------------------------

function ResultStep({
  kind,
  result,
  failure,
  onDone,
  onScanAgain,
  onRetry,
  retryUntil,
  onSwitch,
  bottom,
}: {
  kind: "in" | "out"
  result: PunchResult | null
  failure: string | null
  onDone: () => void
  onScanAgain: () => void
  onRetry: () => void
  /** Try again is offered until then; Infinity for a punch without a code. */
  retryUntil: number
  onSwitch: (kind: "in" | "out") => void
  bottom: number
}) {
  const t = useTheme()
  const ok = !failure && result?.status === "ok"
  const flagged = !failure && result?.status === "flagged"
  const good = ok || flagged
  const ink = ok ? t.success : flagged ? t.warning : t.danger
  const well = ok ? t.successBg : flagged ? t.warningBg : t.dangerBg
  // A flagged punch IS recorded; the review is a note under it, not the headline.
  const title = good ? (kind === "in" ? "You're clocked in" : "You're clocked out") : "Not saved"
  // The time and place are in the chip below, so a good result needs no sentence.
  const sentence = failure || (result && !good ? resultSentence(result) : "")
  const scanned = Number.isFinite(retryUntil)
  const [retryOpen, setRetryOpen] = React.useState(() => Date.now() < retryUntil)
  React.useEffect(() => {
    const left = retryUntil - Date.now()
    if (!Number.isFinite(left)) return
    if (left <= 0) return setRetryOpen(false)
    setRetryOpen(true)
    const id = setTimeout(() => setRetryOpen(false), left)
    return () => clearTimeout(id)
  }, [retryUntil])
  // A dead code means "look up, the screen has a new one". Being already
  // clocked in does not, so it gets Close rather than Scan again.
  const again = !good && !failure && result ? canRescan(result.status) : false
  // The server knows better than this phone's clock (a wrong date shows the
  // wrong control): "already in" offers the check-out, "not in" the check-in.
  const switchTo =
    !failure && result?.status === "already_in" && kind === "in"
      ? ("out" as const)
      : !failure && result?.status === "not_in" && kind === "out"
      ? ("in" as const)
      : null

  return (
    <View style={styles.flex}>
      <View style={[styles.content, styles.resultBox]}>
        <View style={[styles.resultIcon, { backgroundColor: well }]}>
          <Icon name={good ? "tick" : "warning"} size={40} color={ink} variant="Bold" />
        </View>
        <Text style={[textVariants.largeTitle, styles.center, { color: t.text }]}>{title}</Text>
        {sentence ? (
          <Text style={[textVariants.body, styles.center, { color: t.textSecondary }]}>{sentence}</Text>
        ) : null}
        {good && result?.at ? (
          <InfoChip icon="clock" tone={ok ? "success" : "warning"}>
            {`${kind === "in" ? "In" : "Out"} at ${clockIST(result.at)}${
              result.mode === "field" ? " · Field visit" : result.site ? ` · ${result.site}` : ""
            }`}
          </InfoChip>
        ) : null}
        {flagged ? (
          <InfoChip icon="warning" tone="warning">
            {result?.flags?.length
              ? `An admin will check: ${flagWords(result.flags).join(", ").toLowerCase()}`
              : "An admin will check this punch"}
          </InfoChip>
        ) : null}
      </View>
      <View style={[styles.footer, { paddingBottom: bottom + spacing.md }]}>
        {good ? (
          <Button label="Done" fullWidth onPress={onDone} />
        ) : (
          <>
            {/* A dropped connection: the code on the wall has most likely moved on,
                so a fresh scan leads. It keeps the same punch id, so a punch that
                did land is not recorded twice. */}
            {failure && scanned ? <Button label="Scan again" fullWidth onPress={onScanAgain} /> : null}
            {failure && retryOpen ? (
              <Button label="Try again" fullWidth variant={scanned ? "ghost" : "primary"} onPress={onRetry} />
            ) : null}
            {again ? <Button label="Scan again" fullWidth onPress={onScanAgain} /> : null}
            {switchTo ? (
              <Button
                label={switchTo === "out" ? "Check out instead" : "Check in instead"}
                fullWidth
                onPress={() => onSwitch(switchTo)}
              />
            ) : null}
            <Button label="Close" variant="ghost" fullWidth onPress={onDone} />
          </>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  bar: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: gutter - 10,
  },
  content: { flex: 1, paddingHorizontal: gutter, paddingTop: spacing.lg, gap: spacing.md },
  card: { padding: spacing.md, gap: spacing.xs },
  footer: { paddingHorizontal: gutter, gap: spacing.xs, paddingTop: spacing.sm },
  dark: { flex: 1, backgroundColor: "#000000" },
  white: { color: "#FFFFFF" },
  dim: { color: palette.text5, marginTop: spacing.sm },
  center: { textAlign: "center" },
  scanTop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: gutter,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  roundOn: { backgroundColor: "#FFFFFF" },
  scanBottom: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: gutter,
    gap: spacing.sm,
    alignItems: "center",
  },
  resultBox: { alignItems: "center", justifyContent: "center", paddingBottom: spacing.huge },
  resultIcon: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.sm,
  },
})

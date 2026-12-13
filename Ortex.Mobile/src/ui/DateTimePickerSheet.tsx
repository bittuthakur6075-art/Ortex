import React from "react"
import { ScrollView, StyleSheet, Text, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"

import { monthBounds, monthGrid } from "@/domain/attendance"
import { feedback } from "@/lib/feedback"
import { useTheme } from "@/store/ThemeContext"
import { radius, spacing } from "@/theme/tokens"
import { font, textVariants } from "@/theme/typography"
import Button from "@/ui/Button"
import IconButton from "@/ui/IconButton"
import Sheet from "@/ui/Sheet"

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const ROW = 44
const SHOWN = 5
const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1))
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"))
const MERIDIEM = ["AM", "PM"]

const pad = (n: number) => String(n).padStart(2, "0")
const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** The picked day and time as an ISO instant. */
function compose(day: string, hour12: number, minute: number, pm: boolean): string {
  const [y, m, d] = day.split("-").map(Number)
  const h = (hour12 % 12) + (pm ? 12 : 0)
  return new Date(y, m - 1, d, h, minute, 0, 0).toISOString()
}

/**
 * One scroll wheel, One UI style: rows snap to the centre band, the row under
 * the band is full strength and its neighbours fade, and a light tick marks each
 * value that passes. Tapping a row scrolls it to the centre. No Reanimated: the
 * centred row is worked out from the scroll offset.
 */
function Wheel({
  items,
  index,
  onChange,
  width,
  resetKey,
}: {
  items: string[]
  index: number
  onChange: (i: number) => void
  width?: number
  /** Changes when the sheet opens, to put the wheel back on `index` without animation. */
  resetKey: number
}) {
  const t = useTheme()
  const ref = React.useRef<ScrollView>(null)
  const current = React.useRef(index)

  React.useEffect(() => {
    current.current = index
    const id = setTimeout(() => ref.current?.scrollTo({ y: index * ROW, animated: false }), 0)
    return () => clearTimeout(id)
    // Only on open: scrolling by hand must not be fought by its own echo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey])

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.max(0, Math.min(items.length - 1, Math.round(e.nativeEvent.contentOffset.y / ROW)))
    if (i === current.current) return
    current.current = i
    feedback.select()
    onChange(i)
  }

  return (
    <ScrollView
      ref={ref}
      style={[styles.wheel, width ? { width } : styles.wheelFlex]}
      contentContainerStyle={{ paddingVertical: ROW * Math.floor(SHOWN / 2) }}
      showsVerticalScrollIndicator={false}
      snapToInterval={ROW}
      decelerationRate="fast"
      scrollEventThrottle={16}
      onScroll={onScroll}
      nestedScrollEnabled
    >
      {items.map((label, i) => {
        const gap = Math.abs(i - index)
        return (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityState={{ selected: i === index }}
            onPress={() => ref.current?.scrollTo({ y: i * ROW, animated: true })}
            style={styles.row}
          >
            <Text
              style={[
                styles.rowText,
                {
                  color: gap === 0 ? t.text : t.textSecondary,
                  opacity: gap === 0 ? 1 : gap === 1 ? 0.55 : 0.28,
                  fontFamily: gap === 0 ? font.semibold : font.medium,
                  fontSize: gap === 0 ? 24 : 20,
                },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

/**
 * A date and a time in one sheet: a month calendar (days before today cannot be
 * picked), then One UI style wheels for the hour, the minute and am / pm. "Set"
 * is refused while the result is in the past, so a follow-up is never booked for
 * a time that has gone. `value` seeds the sheet; `onPick` gets an ISO instant.
 */
export default function DateTimePickerSheet({
  visible,
  value,
  title = "Date and time",
  onPick,
  onClose,
}: {
  visible: boolean
  value?: string | null
  title?: string
  onPick: (iso: string) => void
  onClose: () => void
}) {
  const t = useTheme()
  const [day, setDay] = React.useState("")
  const [month, setMonth] = React.useState("")
  const [hour12, setHour12] = React.useState(10)
  const [minute, setMinute] = React.useState(0)
  const [pm, setPm] = React.useState(false)
  // Read off the clock when the sheet opens, not on every render.
  const [now, setNow] = React.useState(() => Date.now())
  const [opened, setOpened] = React.useState(0)

  React.useEffect(() => {
    if (!visible) return
    const at = Date.now()
    const seed = new Date(value || at + 24 * 3600000)
    const d = Number.isNaN(seed.getTime()) ? new Date(at + 24 * 3600000) : seed
    setNow(at)
    setDay(dayOf(d))
    setMonth(dayOf(d).slice(0, 7))
    setHour12(d.getHours() % 12 || 12)
    setMinute(d.getMinutes())
    setPm(d.getHours() >= 12)
    setOpened((n) => n + 1)
  }, [visible, value])

  if (!month) return null
  const today = dayOf(new Date(now))
  const [y, m] = month.split("-").map(Number)
  const bounds = monthBounds(y, m)
  const weeks = monthGrid(y, m, [])
  const shift = (delta: number) => {
    feedback.select()
    setMonth(new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7))
  }
  const iso = compose(day, hour12, minute, pm)
  const past = new Date(iso).getTime() <= now
  const summary = `${new Date(iso).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}, ${hour12}:${pad(minute)} ${pm ? "PM" : "AM"}`

  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <View style={styles.switcher}>
        <IconButton
          name="back"
          onPress={() => shift(-1)}
          disabled={bounds.to < today}
          accessibilityLabel="Previous month"
        />
        <Text style={[textVariants.cardTitle, { color: t.text }]}>{bounds.label}</Text>
        <IconButton name="forward" onPress={() => shift(1)} accessibilityLabel="Next month" />
      </View>
      <View style={styles.calendar}>
        <View style={styles.weekRow}>
          {WEEKDAYS.map((w) => (
            <Text key={w} style={[styles.dow, { color: t.textTertiary }]}>
              {w}
            </Text>
          ))}
        </View>
        {weeks.map((week, i) => (
          <View key={i} style={styles.weekRow}>
            {week.map((cell) => {
              const selected = cell.day === day
              const out = cell.day < today
              return (
                <Pressable
                  key={cell.day}
                  disabled={!cell.inMonth || out}
                  onPress={() => (feedback.select(), setDay(cell.day))}
                  accessibilityRole="button"
                  accessibilityState={{ selected, disabled: out }}
                  style={[
                    styles.cell,
                    { backgroundColor: selected ? t.primary : "transparent" },
                    cell.day === today && !selected && { borderWidth: 2, borderColor: t.primary },
                    !cell.inMonth && { opacity: 0 },
                    cell.inMonth && out && { opacity: 0.3 },
                  ]}
                >
                  <Text style={[styles.date, { color: selected ? t.textOnPrimary : t.text }]}>{cell.date}</Text>
                </Pressable>
              )
            })}
          </View>
        ))}
      </View>

      <Text style={[textVariants.sectionLabel, styles.timeLabel, { color: t.textTertiary }]}>TIME</Text>
      <View style={styles.wheels}>
        {/* The band every wheel's centre row sits in. */}
        <View pointerEvents="none" style={[styles.band, { backgroundColor: t.fieldBg }]} />
        <Wheel items={HOURS} index={hour12 - 1} onChange={(i) => setHour12(i + 1)} width={88} resetKey={opened} />
        <Text style={[styles.colon, { color: t.text }]}>:</Text>
        <Wheel items={MINUTES} index={minute} onChange={setMinute} width={88} resetKey={opened} />
        <Wheel items={MERIDIEM} index={pm ? 1 : 0} onChange={(i) => setPm(i === 1)} width={104} resetKey={opened} />
      </View>

      <View style={styles.save}>
        <Button
          label={past ? "Pick a time that is still ahead" : `Set ${summary}`}
          disabled={past}
          onPress={() => {
            onPick(iso)
            onClose()
          }}
          fullWidth
        />
      </View>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  switcher: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginHorizontal: -10,
  },
  calendar: { paddingBottom: spacing.sm, gap: 4 },
  weekRow: { flexDirection: "row", gap: 6 },
  dow: { flex: 1, textAlign: "center", fontFamily: font.medium, fontSize: 11, lineHeight: 16 },
  cell: { flex: 1, height: 40, borderRadius: radius.card, alignItems: "center", justifyContent: "center" },
  date: { fontFamily: font.semibold, fontSize: 13, lineHeight: 16, fontVariant: ["lining-nums"] },
  timeLabel: { marginTop: spacing.sm, marginBottom: spacing.sm },
  wheels: { flexDirection: "row", alignItems: "center", justifyContent: "center", height: ROW * SHOWN },
  band: {
    position: "absolute",
    left: 0,
    right: 0,
    top: ROW * Math.floor(SHOWN / 2),
    height: ROW,
    borderRadius: 14,
  },
  wheel: { height: ROW * SHOWN },
  wheelFlex: { flex: 1 },
  row: { height: ROW, alignItems: "center", justifyContent: "center" },
  rowText: { fontVariant: ["lining-nums"] },
  colon: { fontFamily: font.semibold, fontSize: 24, lineHeight: 30, marginHorizontal: -4 },
  save: { marginTop: spacing.md },
})

import React, { useState } from "react"
import { Pressable, StyleSheet, Text, View } from "react-native"

import type { Collection, HistoryEntry, StaffDirectory } from "@/data/repo"
import { formatCurrency, formatDateTime, relativeTime } from "@/domain/format"
import { actorOf, useRecordHistory } from "@/hooks/useRecordHistory"
import { useTheme } from "@/store/ThemeContext"
import { gutter, spacing } from "@/theme/tokens"
import { font, textVariants } from "@/theme/typography"
import { RowRule } from "@/ui/ListRow"
import Panel from "@/ui/Panel"

/**
 * Who made this record, who last touched it, and every change since.
 *
 * MIRRORS Ortex.Admin/src/components/ui/RecordActivity.jsx — the same three
 * states, the same wording, the same field labels — drawn as a Panel because
 * that is this app's only section language.
 *
 * Reads as prose rather than a table: the question a person opens this to ask
 * is "who changed the rate on this?", and a grid of uuids and JSON answers a
 * different one.
 */

// doc keys are camelCase and several are meaningless on their own ("gstRate"
// reads as a variable, not a fact), so the ones that show up in real changes
// get a human label. Anything unmapped is de-camelised, which is right often
// enough not to enumerate every key in the schema.
const FIELD_LABELS: Record<string, string> = {
  alt: "Alt text",
  active: "On the website",
  image: "Photo",
  sortOrder: "Website order",
  amount: "Amount",
  balance: "Balance",
  category: "Category",
  cost: "Cost price",
  costPrice: "Cost price",
  customer: "Customer",
  description: "Description",
  discount: "Discount",
  dueDate: "Due date",
  gstRate: "GST rate",
  hsn: "HSN code",
  images: "Photos",
  imageUrls: "Photos",
  items: "Line items",
  lines: "Line items",
  moq: "Minimum order qty",
  name: "Name",
  notes: "Notes",
  number: "Number",
  owner: "Owner",
  placeOfSupply: "Place of supply",
  basePrice: "Price",
  price: "Price",
  productInterest: "Product interest",
  quantity: "Quantity",
  rate: "Rate",
  reference: "Reference",
  showOnWebsite: "Website visibility",
  sku: "SKU",
  starred: "Starred",
  status: "Status",
  total: "Total",
  validUntil: "Valid until",
}

// Bookkeeping fields the app writes by itself: nothing a person decided.
const HIDDEN_KEYS = new Set(["statusAt", "updatedAt", "modifiedAt", "call"])

const MONEY_KEYS = new Set([
  "amount",
  "balance",
  "cost",
  "costPrice",
  "basePrice",
  "discount",
  "price",
  "rate",
  "total",
  "subtotal",
])

// Rates stored as bare numbers: "18 → 5" reads as a count, "18% → 5%" as a tax rate.
const PERCENT_KEYS = new Set(["gstRate", "gst", "taxRate", "discountPct", "discountPercent"])

function labelFor(key: string): string {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key]
  const spaced = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ")
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

// A value out of a jsonb diff can be anything. Print the scalars a person can
// read and summarise the rest by shape — "3 items" says more about a line-items
// change than 400 characters of JSON, and the document itself is on the screen
// this panel sits on.
// Keys whose value is a file URL: the address says nothing, the fact that a photo changed does.
const FILE_KEYS = new Set(["image", "logo", "photo", "imageUrl", "logoUrl"])

function valueText(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "empty"
  if (FILE_KEYS.has(key) && typeof value === "string") return "a photo"
  if (typeof value === "boolean") return value ? "yes" : "no"
  if (typeof value === "number") {
    if (MONEY_KEYS.has(key)) return formatCurrency(value)
    return PERCENT_KEYS.has(key) ? `${value}%` : String(value)
  }
  if (PERCENT_KEYS.has(key) && typeof value === "string" && /^d+(.d+)?$/.test(value)) return `${value}%`
  if (Array.isArray(value)) return `${value.length} ${value.length === 1 ? "item" : "items"}`
  if (typeof value === "object") {
    const v = value as Record<string, unknown>
    const name = (v.name || v.company || v.title) as string | undefined
    return name ? String(name) : "details"
  }
  const s = key === "status" ? String(value).charAt(0).toUpperCase() + String(value).slice(1) : String(value)
  if (s === "…") return "(too long to record)"
  return s.length > 80 ? `${s.slice(0, 80)}…` : s
}

/** The stamp, and how long ago only while that reads as a duration (an old date would repeat itself). */
function agoText(ts: string | undefined): string {
  const rel = relativeTime(ts)
  return /ago|now/.test(rel) ? `${formatDateTime(ts)} · ${rel}` : formatDateTime(ts)
}

const ACTION_VERB: Record<HistoryEntry["action"], string> = {
  insert: "Created",
  update: "Edited",
  delete: "Deleted",
}

/** One line: a plain name, dimmed when the actor is not a known person. */
function Who({ name, known }: { name: string; known: boolean }) {
  const t = useTheme()
  return (
    <Text style={{ color: known ? t.text : t.textTertiary, fontFamily: known ? font.medium : font.regular }}>
      {name}
    </Text>
  )
}

/** The changed fields a person can see: bookkeeping keys and no-op rewrites left out. */
function visibleKeys(entry: HistoryEntry): string[] {
  if (entry.action !== "update") return []
  return Object.keys(entry.changes || {}).filter(
    (k) => !HIDDEN_KEYS.has(k) && valueText(k, entry.changes[k]?.from) !== valueText(k, entry.changes[k]?.to),
  )
}

/**
 * One changed field. Short values stay on one line ("500 → 1,000"); a long one
 * (a description) puts the old value, struck and dimmed, above the new one, so
 * the two never run together into one paragraph.
 */
function Change({ field, from, to }: { field: string; from: string; to: string }) {
  const t = useTheme()
  const long = from.length + to.length > 36
  return (
    <View style={styles.change}>
      <Text style={[textVariants.tileLabel, { color: t.textTertiary }]}>{labelFor(field).toUpperCase()}</Text>
      {long ? (
        <>
          <Text numberOfLines={2} style={[textVariants.small, styles.strike, { color: t.textTertiary }]}>
            {from}
          </Text>
          <Text numberOfLines={3} style={[textVariants.small, { color: t.text }]}>
            {to}
          </Text>
        </>
      ) : (
        <Text style={[textVariants.small, { color: t.text }]}>
          <Text style={[styles.strike, { color: t.textTertiary }]}>{from}</Text>
          <Text style={{ color: t.textTertiary }}>{"  →  "}</Text>
          {to}
        </Text>
      )}
    </View>
  )
}

/** A dot on the left rail, coloured by what happened, with the rail running down to the next entry. */
function Rail({ action, last }: { action: HistoryEntry["action"]; last: boolean }) {
  const t = useTheme()
  const tone = action === "insert" ? t.success : action === "delete" ? t.danger : t.primary
  return (
    <View style={styles.rail}>
      <View style={[styles.dot, { backgroundColor: tone }]} />
      {!last && <View style={[styles.railLine, { backgroundColor: t.divider }]} />}
    </View>
  )
}

function Entry({
  entry,
  directory,
  last,
}: {
  entry: HistoryEntry
  directory: StaffDirectory
  last: boolean
}) {
  const t = useTheme()
  // A null actor inside a history entry is not a gap: it is the service role,
  // which has no auth.uid() — the website's own lead insert, the telecaller
  // sweep, the Tally connector.
  const actor = actorOf(entry.actor, directory, "Automation")
  // A field whose before and after print the same ("details" to "details", a
  // name rewritten as itself) changed nothing a person can see: leave it out.
  const keys = visibleKeys(entry)

  return (
    <View style={styles.timelineRow}>
      <Rail action={entry.action} last={last} />
      <View style={[styles.entry, last && styles.entryLast]}>
        <Text style={[textVariants.body, { color: t.textSecondary }]}>
          <Text style={{ fontFamily: font.semibold, color: t.text }}>
            {ACTION_VERB[entry.action] || entry.action}
          </Text>
          {" by "}
          <Who name={actor.name} known={actor.known} />
        </Text>
        <Text style={[textVariants.small, { color: t.textTertiary }]}>{agoText(entry.at)}</Text>
        {keys.length > 0 && (
          <View style={styles.changes}>
            {keys.map((k) => (
              <Change
                key={k}
                field={k}
                from={valueText(k, entry.changes[k]?.from)}
                to={valueText(k, entry.changes[k]?.to)}
              />
            ))}
          </View>
        )}
      </View>
    </View>
  )
}

const INITIAL_VISIBLE = 5

export default function RecordActivityPanel({
  collection,
  record,
  title = "Activity",
  bare = false,
}: {
  collection: Collection
  record: {
    id?: string
    createdAt?: string
    updatedAt?: string
    createdBy?: string | null
    updatedBy?: string | null
  } | null
  title?: string
  /**
   * Drop the Panel shell for a screen that owns its own section rhythm — the
   * quotation detail page is a receipt of ruled rows under its own
   * SectionTitle, and a full-bleed panel dropped into it would read as a
   * different document.
   */
  bare?: boolean
}) {
  const t = useTheme()
  const { entries, directory, loading } = useRecordHistory(collection, record?.id)
  const [expanded, setExpanded] = useState(false)

  if (!record) return null

  // The two actor columns on the row answer the headline question without
  // reading the log at all, and they survive even if the log is trimmed.
  // "Not recorded" is the honest reading of a null: everything written before
  // the audit trail was switched on has one, and it cannot be reconstructed.
  const creator = actorOf(record.createdBy, directory, "Not recorded")
  // The newest logged edit also counts. A folded Anu call hands over a view of
  // its newest capture without the row's timestamps, so the columns alone said
  // "Never edited since it was created" directly above an edit in the log
  // (seen on the phone in the 2026-09-19 end-to-end test).
  const lastLogged = entries.find((e) => e.action === "update")
  const rowEdited = Boolean(record.updatedAt && record.updatedAt !== record.createdAt)
  const useLog = !!lastLogged && (!rowEdited || lastLogged.at > (record.updatedAt ?? ""))
  const edited = rowEdited || !!lastLogged
  const editedAt = useLog ? lastLogged!.at : record.updatedAt
  const editor = actorOf(
    useLog ? lastLogged!.actor : record.updatedBy,
    directory,
    useLog ? "Automation" : "Not recorded",
  )
  // An edit that changed nothing visible (the website re-saving a lead) is not
  // history anyone can act on, so it is not listed.
  const shown = entries.filter((e) => e.action !== "update" || visibleKeys(e).length > 0)
  const visible = expanded ? shown : shown.slice(0, INITIAL_VISIBLE)

  const body = (
    <>
      {loading ? (
        <Text style={[textVariants.small, { color: t.textTertiary }]}>Loading history…</Text>
      ) : entries.length === 0 ? (
        // A record made before the audit trail existed has no log and never
        // will, so say who made it and who last touched it from the row itself.
        <View style={styles.entries}>
          <View style={styles.entry}>
            <Text style={[textVariants.body, { color: t.textSecondary }]}>
              <Text style={{ fontFamily: font.semibold, color: t.text }}>Created</Text>
              {" by "}
              <Who name={creator.name} known={creator.known} />
            </Text>
            {!!record.createdAt && (
              <Text style={[textVariants.small, { color: t.textTertiary }]}>
                {formatDateTime(record.createdAt)}
              </Text>
            )}
          </View>
          {edited && (
            <>
              <RowRule inset={0} />
              <View style={styles.entry}>
                <Text style={[textVariants.body, { color: t.textSecondary }]}>
                  <Text style={{ fontFamily: font.semibold, color: t.text }}>Edited</Text>
                  {" by "}
                  <Who name={editor.name} known={editor.known} />
                </Text>
                <Text style={[textVariants.small, { color: t.textTertiary }]}>{agoText(editedAt)}</Text>
              </View>
            </>
          )}
        </View>
      ) : (
        <View style={styles.entries}>
          {visible.map((e, i) => (
            <Entry key={e.id} entry={e} directory={directory} last={i === visible.length - 1} />
          ))}
          {shown.length > INITIAL_VISIBLE && (
            <Pressable onPress={() => setExpanded((v) => !v)} hitSlop={8}>
              <Text style={[styles.more, { color: t.primary }]}>
                {expanded ? "Show less" : `Show all ${shown.length} changes`}
              </Text>
            </Pressable>
          )}
        </View>
      )}
    </>
  )

  if (bare) return <View style={styles.bare}>{body}</View>

  return (
    <Panel title={title} padded>
      {body}
    </Panel>
  )
}

const styles = StyleSheet.create({
  bare: { paddingHorizontal: gutter, paddingBottom: spacing.sm },
  entries: { gap: 0 },
  entry: { flex: 1, minWidth: 0, paddingVertical: 12, gap: 2 },
  // The timeline: a 10dp dot level with the entry's first line, a hairline
  // rail down to the next dot, and no rule between entries.
  timelineRow: { flexDirection: "row" },
  rail: { width: 22, alignItems: "flex-start" },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 12 + 7 },
  railLine: { position: "absolute", left: 4.5, top: 12 + 7 + 14, bottom: -12 + 7, width: 1 },
  entryLast: { paddingBottom: 4 },
  changes: { marginTop: spacing.sm, gap: spacing.sm },
  change: { gap: 2, alignSelf: "stretch" },
  strike: { textDecorationLine: "line-through" },
  more: { fontFamily: font.medium, fontSize: 14, lineHeight: 20, paddingTop: spacing.xs },
})

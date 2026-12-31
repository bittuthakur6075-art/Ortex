import React from "react"
import { ScrollView, StyleSheet, Text } from "react-native"
import { SmoothView as View, SmoothPressable as Pressable } from "@/ui/SmoothView"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { repo } from "@/data/repo"
import { errorMessage } from "@/data/supabase"
import { daysUntil, formatCurrency, formatDate, formatNumber, relativeTime } from "@/domain/format"
import { stateLabel } from "@/domain/gstStates"
import { LOST_REASONS, QUOTATION_STATUS, statusMeta, type Enquiry, type Quotation } from "@/domain/schema"
import { useSettings } from "@/hooks/useSettings"
import { useCollection } from "@/hooks/useCollection"
import { followUpThread, linkQuotes } from "@/domain/followUpThread"
import type { LeadDoc } from "@/domain/leads"
import type { TimelineThread } from "@/features/leads/FollowUpTimeline"
import MainHeader from "@/ui/MainHeader"
import { Fact, FactList } from "@/features/leads/leadUi"
import { callNumber, prettyPhone, whatsapp } from "@/lib/contact"
import { feedback } from "@/lib/feedback"
import {
  attachQuotationPdf,
  printQuotation,
  sendQuotationMessage,
  shareQuotationOnWhatsApp,
  shareQuotationPdf,
} from "@/lib/pdf"
import QuotationPreview from "@/features/quotations/QuotationPreview"
import type { StackScreenProps } from "@/navigation/types"
import { useAuth } from "@/store/AuthContext"
import { useTheme } from "@/store/ThemeContext"
import type { StatusTone } from "@/theme/theme"
import { gutter, size as sizes, spacing } from "@/theme/tokens"
import { font, textVariants } from "@/theme/typography"
import {
  Button,
  Dialog,
  Icon,
  IconButton,
  OptionSheet,
  PanelBand,
  PopupMenu,
  RecordActivityPanel,
  DetailSkeleton,
  useToast,
} from "@/ui"
import ActionButton from "@/ui/ActionButton"
import CallOutcomeSheet from "@/features/leads/CallOutcomeSheet"
import FollowUpTimeline from "@/features/leads/FollowUpTimeline"
import { useAfterContact } from "@/features/leads/leadWrites"
import { isAdmin } from "@/domain/modules"

/**
 * One quotation, read the way a salesperson reads one.
 *
 * The order is the order of the questions asked in front of a customer: WHO is it
 * for and what is it worth (the hero), how do I reach them right now (the action
 * row), what is on it, what does it add up to, where is it going, what did we
 * promise. The one thing they came to do — send it — is a fixed footer, always
 * reachable however far down they are.
 *
 * WHITE, RULED, NOT CARDED. The old page floated white cards on a grey plane,
 * which spent a border, a shadow-free edge and 16dp of gutter on every group and
 * left every section looking equally important. This is one white sheet divided
 * by hairlines and type, so weight can be spent where it means something: the
 * amount, the status, the grand total. It reads like the document it represents
 * rather than like a settings screen.
 *
 * Four judgements worth keeping:
 *   · The CUSTOMER is the headline, not the number. Nobody opens a quotation
 *     wondering which serial it was; they open it knowing whose it is.
 *   · STATUS IS A CONTROL, not a badge. Changing it is the second most common
 *     act here after sharing, so the pill itself opens the picker and carries a
 *     chevron to say so. It was a text link under the totals.
 *   · VALIDITY IS COUNTED for the reader — "3 days left", ambering then reddening
 *     — rather than printing a date they have to subtract from.
 *   · PRINT APPEARS ONCE. It was in the header AND the action row before.
 *
 * The header carries no title until you scroll: the hero already says whose
 * quotation this is at full size, and a duplicate 17dp copy of it 60dp higher is
 * noise. Past the hero it fades in, so a half-read page still says where you are.
 */

/** A quote inside this many days of expiry is worth flagging before it lapses. */
const EXPIRING_SOON = 3

export default function QuotationDetailScreen({ route, navigation }: StackScreenProps<"QuotationDetail">) {
  const t = useTheme()
  const insets = useSafeAreaInsets()
  const toast = useToast()
  // Deleting is ADMIN ONLY, and the DATABASE enforces it:
  // Ortex.Admin/supabase/migrations/0022_admin_only_quotation_delete.sql splits
  // 0007's `staff_quotations` `for all` policy into read/insert/update on
  // has_module_access('quotations') plus a separate admin_quotations_delete on
  // is_admin(). This check is the second line of defence — it hides a control a
  // non-admin cannot use anyway, rather than being the only thing standing
  // between them and a hole in the quotation number series.
  const { profile } = useAuth()
  const canDelete = isAdmin(profile)
  const [doc, setDoc] = React.useState<Quotation | null>(null)
  const [loading, setLoading] = React.useState(true)
  // The quotation's own company prints on it (Admin migration 0075): its GSTIN,
  // address, bank and wording, whatever company the lists are showing. The page
  // waits for them so a PDF never goes out on another company's details.
  const { settings, loading: settingsLoading } = useSettings(doc?.companyId)
  const [statusOpen, setStatusOpen] = React.useState(false)
  const [lostOpen, setLostOpen] = React.useState(false)
  const [menuOpen, setMenuOpen] = React.useState(false)
  const [previewOpen, setPreviewOpen] = React.useState(false)
  const [confirmDelete, setConfirmDelete] = React.useState(false)
  // Raised after the PDF has been handed to WhatsApp, and waiting when the
  // salesperson comes back — the covering note cannot ride with a document, so
  // it is a second message and this is the prompt to send it.
  const [offerMessage, setOfferMessage] = React.useState(false)
  // Neither WhatsApp nor the share sheet says whether anything was sent, so a
  // draft asks when the person comes back, and only a Yes marks it sent.
  const [askSent, setAskSent] = React.useState<null | "whatsapp" | "sheet">(null)
  const [deleting, setDeleting] = React.useState(false)
  const [sharing, setSharing] = React.useState(false)
  // Back from a call or WhatsApp, "How did it go?" opens, as on a lead.
  const outcome = useAfterContact()

  // The customer's one follow-up thread: the lead this quotation belongs to
  // and that lead's other quotations (domain/followUpThread.ts).
  const { items: enquiries } = useCollection<Enquiry>("enquiries", { everyCompany: true })
  const { items: allQuotes } = useCollection<Quotation>("quotations", { everyCompany: true })
  const link = React.useMemo(() => {
    if (!doc) return { lead: null as LeadDoc | null, quotes: [] as Quotation[] }
    // The page's own copy of this quotation is the freshest; the list may lag a moment.
    const quotes = allQuotes.some((q) => q.id === doc.id) ? allQuotes.map((q) => (q.id === doc.id ? doc : q)) : [...allQuotes, doc]
    const links = linkQuotes(enquiries as never[], quotes as never[])
    const lead = (links.leadOf.get(doc.id) as LeadDoc | undefined) || null
    return { lead, quotes: lead ? ((links.quotesOf.get(lead.id) || [doc]) as Quotation[]) : [doc] }
  }, [doc, enquiries, allQuotes])
  const thread = React.useMemo((): TimelineThread | null => {
    if (!doc || !link.lead) return null
    const others = link.quotes.filter((q) => q.id !== doc.id).length
    return {
      ...followUpThread({ lead: link.lead as never, quotes: link.quotes as never[] }),
      sharedWith: others ? `the lead and ${others} other quotation${others === 1 ? "" : "s"}` : "the lead",
    }
  }, [doc, link])

  const load = React.useCallback(async () => {
    try {
      setDoc(await repo.get<Quotation>("quotations", route.params.id))
    } catch (e) {
      toast.show({ message: errorMessage(e, "Could not load the quotation"), tone: "danger" })
    } finally {
      setLoading(false)
    }
  }, [route.params.id, toast])

  React.useEffect(() => {
    void load()
    return repo.subscribe(() => void load(), "quotations")
  }, [load])

  const setStatus = async (status: string, lostReason?: string) => {
    if (!doc) return
    setStatusOpen(false)
    setLostOpen(false)
    try {
      // A plain status change never touches lines or totals, so it goes straight
      // through repo rather than the recomputing updateQuotation.
      const at = new Date().toISOString()
      await repo.update("quotations", doc.id, (now) => ({ status, statusAt: { ...((now.statusAt as object) || {}), [status]: at }, ...(lostReason ? { lostReason } : {}) }))
      feedback.created()
      toast.show({ message: `Marked ${status}`, tone: "success" })
    } catch (e) {
      feedback.error()
      toast.show({ message: errorMessage(e, "Could not update"), tone: "danger" })
    }
  }

  const remove = async () => {
    if (!doc) return
    setDeleting(true)
    try {
      await repo.remove("quotations", doc.id)
      feedback.created()
      toast.show({ message: `${doc.number} deleted`, tone: "success" })
      // Leave BEFORE the realtime tick arrives: this screen loads by id, and
      // staying would put it on a row that no longer exists.
      navigation.goBack()
    } catch (e) {
      feedback.error()
      toast.show({ message: errorMessage(e, "Could not delete the quotation"), tone: "danger" })
    } finally {
      setConfirmDelete(false)
      setDeleting(false)
    }
  }

  const share = async () => {
    if (!doc) return
    setSharing(true)
    let via: "whatsapp" | "sheet"
    try {
      // Into that customer's own WhatsApp chat: page one as a picture carrying
      // the covering message, then the PDF offered (lib/pdf.ts has the detail).
      // `shareQuotationOnWhatsApp` reports false rather than throwing when
      // WhatsApp is missing or declines, and the system share sheet is the
      // fallback, so the send is possible on a phone without WhatsApp.
      const handed =
        !!doc.customer?.phone && (await shareQuotationOnWhatsApp(doc, settings, doc.customer.phone, pitch))
      if (!handed) await shareQuotationPdf(doc, settings)
      via = handed ? "whatsapp" : "sheet"
    } catch (e) {
      feedback.error()
      toast.show({ message: errorMessage(e, "Could not build or share the PDF"), tone: "danger" })
      return
    } finally {
      setSharing(false)
    }
    // Not a toast: a toast is gone before they are back from WhatsApp. The
    // prompt waits on the screen they return to.
    if (doc.status === "draft") setAskSent(via)
    else if (via === "whatsapp") setOfferMessage(true)
  }

  // Only a confirmed send marks a draft sent, with the time it went.
  const markSent = async () => {
    if (!doc) return
    const via = askSent
    setAskSent(null)
    try {
      // A date set while it was a draft (or one already past) belonged to that
      // stage: clear it so the chase starts three days after this send, as the
      // console's `sentPatch` does.
      const fu = (doc as { followUpAt?: string | null }).followUpAt
      const stale = !!fu && (doc.status === "draft" || new Date(fu).getTime() <= Date.now())
      const at = new Date().toISOString()
      await repo.update("quotations", doc.id, (now) => ({ status: "sent", sentAt: at, statusAt: { ...((now.statusAt as object) || {}), sent: at }, ...(stale ? { followUpAt: null } : {}) }))
      feedback.created()
      toast.show({ message: `${doc.number} marked sent`, tone: "success" })
    } catch (e) {
      feedback.error()
      toast.show({ message: errorMessage(e, "It was shared, but could not be marked sent"), tone: "danger" })
    }
    if (via === "whatsapp") setOfferMessage(true)
  }

  // A skeleton of the page, like every other record page (owner, 2026-12-06),
  // with a live back arrow so a slow load never strands anyone here.
  if (loading || (doc && settingsLoading)) {
    return <DetailSkeleton onBack={() => navigation.goBack()} panels={[3, 4, 3]} />
  }

  if (!doc) {
    return (
      <View style={[styles.root, styles.centre, { backgroundColor: t.surface, paddingTop: insets.top }]}>
        <Text style={{ color: t.textSecondary, fontFamily: font.medium }}>
          This quotation no longer exists.
        </Text>
        <View style={{ marginTop: 14 }}>
          <Button label="Go back" variant="ghost" onPress={() => navigation.goBack()} />
        </View>
      </View>
    )
  }

  const totals = doc.totals
  const rates = Array.from(new Set((doc.lines || []).map((l) => Number(l.gstRate) || 0)))
  const rateNote = rates.length === 1 && rates[0] ? ` · ${rates[0]}%` : ""
  const halfNote = rates.length === 1 && rates[0] ? ` · ${rates[0] / 2}%` : ""
  const phone = doc.customer?.phone
  const hasPhone = !!String(phone || "").replace(/\D/g, "")
  const lines = doc.lines || []
  const left = doc.validUntil ? daysUntil(doc.validUntil) : null
  const validity = validityNote(doc.validUntil, doc.issueDate, left)
  const status = statusMeta(QUOTATION_STATUS, doc.status)
  const who = doc.customer?.company || doc.customer?.name || "-"
  const pitch = `Hello${doc.customer?.name ? ` ${doc.customer.name}` : ""}, here is quotation ${
    doc.number
  } for ${formatCurrency(totals?.grandTotal || 0)}. ${settings.company.name}`

  return (
    <View style={[styles.root, { backgroundColor: t.surface }]}>
      <View style={{ backgroundColor: t.surface, paddingTop: insets.top }}>
        <MainHeader
          title="Quotation Details"
          onBack={() => navigation.goBack()}
          right={
            <>
              <IconButton
                name="edit"
                onPress={() => navigation.navigate("QuotationEditor", { id: doc.id })}
                accessibilityLabel="Edit quotation"
              />
              <IconButton
                name="more"
                style={styles.moreRotated}
                onPress={() => {
                  feedback.tap()
                  setMenuOpen(true)
                }}
                accessibilityLabel="More actions"
              />
            </>
          }
        />
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 116 }]}>
        {/* The head block is loose content on a full-bleed page, so it carries
            the gutter itself. */}
        <View style={styles.pageBlock}>
          {/* WHO it is for, WHAT it is worth, and whether it is still live — the
            three things asked before anything is tapped. */}
          <Text style={[styles.who, { color: t.text }]}>{who}</Text>
          <Text style={[styles.meta, { color: t.textTertiary }]}>{doc.number}</Text>
          {(hasPhone || (doc.customer?.company && doc.customer?.name)) && (
            <View style={styles.contactRow}>
              {!!(doc.customer?.company && doc.customer?.name) && (
                <Text style={[styles.whoSub, { color: t.textSecondary }]}>{doc.customer.name}</Text>
              )}
              {hasPhone && (
                <Pressable
                  onPress={() => void callNumber(phone)}
                  accessibilityRole="button"
                  accessibilityLabel={`Call ${prettyPhone(phone)}`}
                  style={({ pressed }) => [styles.whoPhoneRow, { opacity: pressed ? 0.6 : 1 }]}
                >
                  <Icon name="call" size={14} color={t.primary} variant="Bulk" />
                  <Text style={[styles.whoPhone, { color: t.primary }]}>{prettyPhone(phone)}</Text>
                </Pressable>
              )}
            </View>
          )}
          <View style={styles.amountRow}>
            <Text style={[styles.amount, { color: t.text }]}>{formatCurrency(totals?.grandTotal || 0)}</Text>
            <Text style={[styles.amountNote, { color: t.textTertiary }]}>
              {totals?.interState ? "incl. IGST" : "incl. CGST + SGST"}
            </Text>
          </View>

          <View style={styles.pills}>
            {/* The status pill IS the status picker. */}
            <Pressable
              onPress={() => {
                feedback.tap()
                setStatusOpen(true)
              }}
              accessibilityRole="button"
              accessibilityLabel={`Status ${status.label}. Change`}
              style={({ pressed }) => [
                styles.pill,
                { backgroundColor: t.tones[status.tone].bg, opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Text style={[styles.pillText, { color: t.tones[status.tone].fg }]}>{status.label}</Text>
              <Icon name="down" size={14} color={t.tones[status.tone].fg} />
            </Pressable>
          </View>

          <View style={[styles.dates, { borderColor: t.divider }]}>
            <View style={styles.dateCol}>
              <Text style={[styles.dateLabel, { color: t.textTertiary }]}>ISSUED</Text>
              <Text style={[styles.dateValue, { color: t.text }]}>{formatDate(doc.issueDate)}</Text>
              <Text style={[styles.dateSub, { color: t.textTertiary }]}>{relativeTime(doc.issueDate)}</Text>
            </View>
            <View style={[styles.dateRule, { backgroundColor: t.divider }]} />
            <View style={styles.dateCol}>
              <Text style={[styles.dateLabel, { color: t.textTertiary }]}>VALID UNTIL</Text>
              <Text style={[styles.dateValue, { color: t.text }]}>
                {doc.validUntil ? formatDate(doc.validUntil) : "Not set"}
              </Text>
              <Text style={[styles.dateSub, { color: t.tones[validity.tone].fg }]}>
                {validityCountdown(left)}
              </Text>
            </View>
          </View>

          {/* Reaching the customer, one thumb-reach in. Quiet wells rather than
            saturated pills: on a white sheet the amount should be the loudest
            thing, and four solid colours next to it flatten that. */}
          <View style={styles.actions}>
            <ActionButton
              icon="call"
              label="Call"
              tone="blue"
              disabled={!hasPhone}
              onPress={() => void outcome.reach("call", () => callNumber(phone))}
            />
            <ActionButton
              icon="whatsapp"
              label="WhatsApp"
              tone="emerald"
              disabled={!hasPhone}
              onPress={() => void outcome.reach("whatsapp", () => whatsapp(phone, pitch))}
            />
            <ActionButton
              icon="print"
              label="Print"
              tone="violet"
              onPress={() => void printQuotation(doc, settings)}
            />
            {/* The document itself, before it goes anywhere. */}
            <ActionButton
              icon="preview"
              label="Preview"
              tone="slate"
              onPress={() => {
                feedback.tap()
                setPreviewOpen(true)
              }}
            />
          </View>
        </View>

        <PanelBand />
        <FollowUpTimeline record={doc as never} thread={thread} onLog={() => outcome.setOpen("call")} />

        <SectionTitle text="Items" meta={lines.length ? String(lines.length) : undefined} />
        {lines.map((line, i) => {
          const computed = totals?.lines?.[i]
          return (
            // eslint-disable-next-line react/no-array-index-key -- lines are positional
            <View key={i} style={[styles.row, i > 0 && { borderTopColor: t.divider, borderTopWidth: RULE }]}>
              <View style={styles.lineTop}>
                <Text style={[styles.lineName, { color: t.text }]}>{line.description || "Item"}</Text>
                <Text style={[styles.lineAmount, { color: t.text }]}>
                  {formatCurrency(computed?.taxable ?? 0)}
                </Text>
              </View>
              <View style={styles.lineMid}>
                <Text style={[styles.lineQty, { color: t.textSecondary }]}>
                  {formatNumber(Number(line.quantity) || 0)} {line.unit} × {formatCurrency(line.rate)}
                </Text>
                {!!computed?.total && (
                  <Text style={[styles.lineQty, { color: t.textTertiary }]}>
                    {formatCurrency(computed.total)} with GST
                  </Text>
                )}
              </View>
              <Text style={[styles.lineTag, { color: t.textTertiary }]}>
                {[line.hsn ? `HSN ${line.hsn}` : "", `${line.gstRate}% GST`].filter(Boolean).join(" · ")}
                {!!line.discountPercent && (
                  <Text style={{ color: t.successText }}>{` · ${line.discountPercent}% off`}</Text>
                )}
              </Text>
            </View>
          )
        })}
        {!lines.length && (
          <Text style={[styles.empty, { color: t.textTertiary }]}>
            No itemised lines. This quotation carries totals only.
          </Text>
        )}

        <SectionTitle text="Summary" />
        <TotalRow label="Subtotal" value={formatCurrency(totals?.subTotal)} />
        {(totals?.totalDiscount || 0) > 0 && (
          <TotalRow label="Discount" value={`-${formatCurrency(totals?.totalDiscount)}`} tone="success" />
        )}
        {totals?.interState ? (
          <TotalRow label={`IGST${rateNote}`} value={formatCurrency(totals?.igst)} />
        ) : (
          <>
            <TotalRow label={`CGST${halfNote}`} value={formatCurrency(totals?.cgst)} />
            <TotalRow label={`SGST${halfNote}`} value={formatCurrency(totals?.sgst)} />
          </>
        )}
        {!!totals?.roundOff && <TotalRow label="Round off" value={formatCurrency(totals.roundOff)} />}
        {/* The one number read aloud. A rule above it and a size step are enough
            to separate it — it does not need a tinted strip to be found. */}
        <View style={[styles.grand, { borderTopColor: t.borderStrong }]}>
          <Text style={[styles.grandLabel, { color: t.textSecondary }]}>Grand total</Text>
          <Text style={[styles.grandValue, { color: t.text }]}>{formatCurrency(totals?.grandTotal)}</Text>
        </View>

        <SectionTitle text="Details" />
        <View style={styles.pad}>
          <FactList>
            {!!settings.company.name && (
              <Fact icon="company" label="Issued by" value={settings.company.name} />
            )}
            {!!doc.customer?.gstin && <Fact icon="gst" label="GSTIN" value={doc.customer.gstin} />}
            {!!doc.customer?.email && <Fact icon="mail" label="Email" value={doc.customer.email} />}
            {!!doc.customer?.address && <Fact icon="address" label="Address" value={doc.customer.address} />}
            <Fact
              icon="address"
              label={`Place of supply · ${totals?.interState ? "Taxed as IGST" : "Taxed as CGST + SGST"}`}
              value={stateLabel(doc.shipTo?.stateCode || doc.customer?.stateCode) || "Not set"}
            />
          </FactList>
        </View>

        {!!doc.notes && (
          <>
            <SectionTitle text="Notes" />
            <Text style={[styles.body, { color: t.textSecondary }]}>{doc.notes}</Text>
          </>
        )}
        {!!doc.terms && (
          <>
            <SectionTitle text="Terms" />
            <Text style={[styles.body, { color: t.textSecondary }]}>{doc.terms}</Text>
          </>
        )}
        {/* The PDF's To Pay box, the same rows in the same order. */}
        {!!settings.company.bankName && (
          <>
            <SectionTitle text="To Pay" />
            <View style={{ paddingBottom: spacing.sm }}>
              {(
                [
                  ["Bank name", settings.company.bankName],
                  ["Account number", settings.company.bankAccount],
                  ["IFSC code", settings.company.bankIfsc],
                  ["Branch", settings.company.bankBranch],
                  ["UPI ID", settings.company.upi],
                ] as const
              )
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <TotalRow key={k} label={k} value={v} />
                ))}
            </View>
          </>
        )}

        {/* Who raised this quotation and who changed it since — the question a
            disputed rate always comes down to. `bare` because this page is a
            receipt of ruled rows, not a stack of panels. */}
        <SectionTitle text="Activity" />
        <RecordActivityPanel collection="quotations" record={doc} bare />
      </ScrollView>

      <View
        style={[
          styles.footer,
          { backgroundColor: t.surface, borderTopColor: t.divider, paddingBottom: insets.bottom + 12 },
        ]}
      >
        {doc.status === "draft" && (
          <Text style={[styles.footNote, { color: t.textTertiary }]}>
            After sharing you can mark it sent.
          </Text>
        )}
        <Button
          label={sharing ? "Preparing…" : "Share quotation"}
          icon="share"
          onPress={share}
          loading={sharing}
          fullWidth
        />
      </View>

      <CallOutcomeSheet
        channel={outcome.open}
        rows={[]}
        quotation={doc as never}
        history={thread?.touches}
        lead={link.lead}
        siblings={link.quotes as never[]}
        me={profile?.name || ""}
        onClose={() => outcome.setOpen(null)}
      />
      <PopupMenu
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        top={insets.top + sizes.appBar - 4}
        items={[
          {
            key: "print",
            label: "Print",
            icon: "print",
            onPress: () => {
              setMenuOpen(false)
              void printQuotation(doc, settings)
            },
          },
          {
            key: "preview",
            label: "Preview",
            icon: "preview",
            onPress: () => {
              setMenuOpen(false)
              setPreviewOpen(true)
            },
          },
          {
            key: "followup",
            label: "Log follow-up",
            icon: "call" as const,
            onPress: () => {
              setMenuOpen(false)
              outcome.setOpen("call")
            },
          },
          {
            key: "status",
            label: "Change status",
            icon: "tick",
            onPress: () => {
              setMenuOpen(false)
              setStatusOpen(true)
            },
          },
          // Last in the menu and destructive: the irreversible item never sits
          // where a thumb lands on the way to something else.
          ...(canDelete
            ? [
                {
                  key: "delete",
                  label: "Delete quotation",
                  icon: "trash" as const,
                  destructive: true,
                  onPress: () => {
                    setMenuOpen(false)
                    setConfirmDelete(true)
                  },
                },
              ]
            : []),
        ]}
      />

      {/* WhatsApp keeps a caption on an IMAGE and drops it on a DOCUMENT, which
          is why the quotation goes twice on purpose: page one as a picture
          carrying the covering message (one message, both things), then the
          real PDF so they can download and forward it. This is the prompt for
          that second half. It doubles as the answer to WhatsApp's App lock
          eating the first intent — sending again lands instantly once the
          fingerprint has cleared, rather than making somebody start over. */}
      <Dialog
        visible={offerMessage}
        onClose={() => setOfferMessage(false)}
        title="Send the PDF as well?"
        message={`The quotation went to ${who} as a picture with your message written on it. Send the PDF too, so they can download and forward a proper document.`}
        actions={[
          { label: "Not now", onPress: () => setOfferMessage(false) },
          {
            label: "Message only",
            onPress: () => {
              setOfferMessage(false)
              void sendQuotationMessage(doc.customer?.phone || "", pitch)
            },
          },
          {
            label: "Send PDF",
            onPress: () => {
              setOfferMessage(false)
              void attachQuotationPdf(doc, settings, doc.customer?.phone || "")
            },
          },
        ]}
      />

      <Dialog
        visible={!!askSent}
        onClose={() => setAskSent(null)}
        title="Did you send it?"
        message={`Mark ${doc.number} as sent to ${who}? Leave it as a draft if it did not go.`}
        actions={[
          {
            label: "Not yet",
            onPress: () => setAskSent(null),
          },
          { label: "Yes, sent", onPress: () => void markSent() },
        ]}
      />

      <Dialog
        visible={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Delete this quotation?"
        message={`${doc.number} and its line items are removed for everyone. This cannot be undone.`}
        actions={[
          { label: "Cancel", onPress: () => setConfirmDelete(false) },
          { label: deleting ? "Deleting…" : "Delete", tone: "danger", onPress: () => void remove() },
        ]}
      />

      <QuotationPreview
        visible={previewOpen}
        onClose={() => setPreviewOpen(false)}
        doc={doc}
        settings={settings}
      />

      <OptionSheet
        visible={statusOpen}
        title="Quotation status"
        options={QUOTATION_STATUS.map((s) => s.label)}
        value={status.label}
        onClose={() => setStatusOpen(false)}
        onPick={(label) => {
          const id = QUOTATION_STATUS.find((s) => s.label === label)?.id || doc.status
          if (id === "rejected") {
            setStatusOpen(false)
            setLostOpen(true)
          } else void setStatus(id)
        }}
      />

      {/* Every loss is captured with a reason, so the console's lost-reason
          report stays honest whether the quote was rejected at a desk or here. */}
      <OptionSheet
        visible={lostOpen}
        title="Why was it rejected?"
        options={LOST_REASONS}
        onClose={() => setLostOpen(false)}
        onPick={(reason) => void setStatus("rejected", reason)}
      />
    </View>
  )
}

/**
 * "Valid until 20 Sep" makes the reader do the subtraction. This does it for
 * them, and carries the tone that goes with the answer.
 */
function validityCountdown(left: number | null): string {
  if (left == null) return "No expiry"
  if (left < 0) return `Expired ${-left} day${left === -1 ? "" : "s"} ago`
  if (left === 0) return "Expires today"
  return `${left} day${left === 1 ? "" : "s"} left`
}

function validityNote(
  validUntil: string | undefined,
  issueDate: string | undefined,
  left: number | null,
): { label: string; tone: StatusTone } {
  if (!validUntil || left == null) return { label: `Issued ${formatDate(issueDate)}`, tone: "slate" }
  if (left < 0) return { label: `Expired ${formatDate(validUntil)}`, tone: "rose" }
  if (left === 0) return { label: "Expires today", tone: "rose" }
  if (left <= EXPIRING_SOON) return { label: `${left} day${left === 1 ? "" : "s"} left`, tone: "amber" }
  return { label: `Valid to ${formatDate(validUntil)}`, tone: "emerald" }
}

/** A section: the 3px band, then a 20 medium title with its count, as every Panel on the lead pages. */
function SectionTitle({ text, meta }: { text: string; meta?: string }) {
  const t = useTheme()
  return (
    <>
      <PanelBand />
      <View style={styles.sectionHead}>
        <Text accessibilityRole="header" style={[styles.sectionText, { color: t.text }]}>
          {text}
        </Text>
        {!!meta && <Text style={[textVariants.caption, { color: t.textTertiary }]}>{meta}</Text>}
      </View>
    </>
  )
}

function TotalRow({ label, value, tone }: { label: string; value: string; tone?: "success" }) {
  const t = useTheme()
  return (
    <View style={styles.totalRow}>
      <Text style={[styles.totalLabel, { color: t.textSecondary }]}>{label}</Text>
      <Text style={[styles.totalValue, { color: tone === "success" ? t.successText : t.text }]}>{value}</Text>
    </View>
  )
}

const RULE = StyleSheet.hairlineWidth

const styles = StyleSheet.create({
  // The three dots stand vertical, the Android overflow glyph.
  moreRotated: { transform: [{ rotate: "90deg" }] },
  root: { flex: 1 },
  centre: { alignItems: "center", justifyContent: "center" },

  // Full bleed: each section head draws the 2dp band that parts it from the one
  // above (the app panel language, ui/Panel.tsx), so only the rows carry the
  // gutter.
  content: { paddingTop: 0 },
  // The head block opens the page, so it breathes below the app bar rather than
  // starting flush against its rule — the same 16dp the lead detail pages use.
  pageBlock: { paddingHorizontal: gutter, paddingTop: spacing.md },

  meta: { ...textVariants.small, marginTop: 2 },
  contactRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: 12,
    rowGap: 4,
    marginTop: 8,
  },
  amountRow: { flexDirection: "row", alignItems: "baseline", gap: 8, marginTop: 14 },
  who: { fontFamily: font.semibold, fontSize: 24, lineHeight: 30 },
  whoSub: { ...textVariants.body },
  whoPhoneRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  whoPhone: { fontFamily: font.medium, fontSize: 15, lineHeight: 22 },
  amount: { fontFamily: font.bold, fontSize: 28, lineHeight: 34 },
  amountNote: { ...textVariants.small },

  dates: {
    flexDirection: "row",
    marginTop: spacing.md,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  dateCol: { flex: 1, gap: 2 },
  dateRule: { width: StyleSheet.hairlineWidth, marginHorizontal: 16 },
  dateLabel: { ...textVariants.captionStrong, letterSpacing: 0.4 },
  dateValue: { fontFamily: font.semibold, fontSize: 17, lineHeight: 23 },
  dateSub: { ...textVariants.small, fontFamily: font.medium },
  pills: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 999,
  },
  pillText: { fontSize: 14, fontFamily: font.semibold },

  // Space-between rather than a fixed gap: at four actions a 24dp gap plus four
  // 64dp columns is 328dp, which is the whole 360dp screen less the gutters — one
  // more action, or a wider phone, and a fixed gap would either clip or look
  // arbitrary. This lets the row breathe on a big screen and tighten on a small one.
  actions: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },

  pad: { paddingHorizontal: gutter },
  sectionHead: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 8,
    paddingHorizontal: gutter,
    paddingTop: gutter,
    paddingBottom: spacing.sm,
  },
  sectionText: { fontFamily: font.medium, fontSize: 20, lineHeight: 26 },

  row: { paddingHorizontal: gutter, paddingVertical: 14 },
  lineTop: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  lineMid: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 },
  lineName: { flex: 1, fontSize: 16, lineHeight: 22, fontFamily: font.semibold },
  lineQty: { fontSize: 14, lineHeight: 20, fontFamily: font.regular, marginTop: 2 },
  lineTag: { fontSize: 12, lineHeight: 17, fontFamily: font.regular, marginTop: 2 },
  lineAmount: { fontSize: 16, lineHeight: 22, fontFamily: font.bold },
  empty: { paddingVertical: 14, fontSize: 14, lineHeight: 20, fontFamily: font.regular },

  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: gutter,
    paddingVertical: 8,
  },
  totalLabel: { fontSize: 15, lineHeight: 22, fontFamily: font.regular },
  totalValue: { fontSize: 15, lineHeight: 22, fontFamily: font.medium },
  grand: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginHorizontal: gutter,
    marginTop: 10,
    paddingTop: 12,
    marginBottom: spacing.sm,
    borderTopWidth: RULE,
  },
  grandLabel: { fontSize: 16, fontFamily: font.semibold },
  grandValue: { fontSize: 22, lineHeight: 28, fontFamily: font.bold },

  body: {
    fontSize: 14,
    lineHeight: 22,
    paddingHorizontal: gutter,
    paddingBottom: gutter,
    fontFamily: font.regular,
  },

  footer: {
    paddingHorizontal: gutter,
    paddingTop: 12,
    borderTopWidth: RULE,
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
  },
  footNote: { marginBottom: 8, fontSize: 12, textAlign: "center", fontFamily: font.regular },
})

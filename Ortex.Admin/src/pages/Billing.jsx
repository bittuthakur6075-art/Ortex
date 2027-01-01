import { useMemo, useState } from "react"
import { useNavigate, useParams, useSearchParams } from "react-router-dom"
import { ReceiptIndianRupee, Wallet, ImportFile } from "../components/ui/Icons"
import { useProfile } from "../hooks/useProfile"
import { useCollections } from "../hooks/useCollection"
import { canAccess } from "../data/domain/modules"
import { outstandingBalance, paymentsOrStored } from "../data/domain/domain"
import PageHeader, { HeaderBand } from "../components/layout/PageHeader"
import { Tabs, Button } from "../components/ui/Ui"
import { isAdmin } from "../lib/roles"
import TallyImport from "./billing/TallyImport"
import Invoices from "./Invoices"
import Payments from "./Payments"

// One Billing workspace. The two tabs are the former Invoices and Payments
// pages, embedded unchanged. Access is still granted per tab through the
// original module keys, so a user's permissions carry over without migration.
const TABS = [
  { value: "invoices", moduleKey: "invoices", label: "Invoices", icon: ReceiptIndianRupee, Page: Invoices },
  { value: "payments", moduleKey: "payments", label: "Payments", icon: Wallet, Page: Payments },
]

export const BILLING_MODULE_KEYS = TABS.map((t) => t.moduleKey)

export default function Billing() {
  const profile = useProfile()
  const [params] = useSearchParams()
  const { tab } = useParams()
  const navigate = useNavigate()
  const [importing, setImporting] = useState(false)
  // An invoice open on screen takes the whole page, like a lead: no hub header or tabs above it.
  const [focused, setFocused] = useState(false)
  const { data } = useCollections(["invoices", "payments"])

  const allowed = useMemo(() => TABS.filter((t) => canAccess(profile, t.moduleKey)), [profile])
  const current = allowed.find((t) => t.value === (tab || params.get("tab"))) || allowed[0]

  const counts = useMemo(() => {
    const invoices = data.invoices || []
    const payments = data.payments || []
    const paid = paymentsOrStored(invoices, payments, canAccess(profile, "payments"))
    const now = new Date()
    const thisMonth = (ts) => {
      const d = ts ? new Date(ts) : null
      return !!d && d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()
    }
    return {
      invoices: invoices.filter((inv) => outstandingBalance(inv, paid) > 0).length,
      payments: payments.filter((p) => thisMonth(p.date)).length,
    }
  }, [data, profile])

  if (!current) return null

  const items = allowed.map((t) => ({ value: t.value, icon: t.icon, label: t.label, count: counts[t.value] || undefined }))

  const Page = current.Page

  return (
    <div>
      {!focused && (
      <HeaderBand className="billing-band relative">
        <PageHeader title="Billing" subtitle="Invoices, receipts and payouts">
          {/* Admins only: the database keeps an import's "already in Tally" stamp
              for an admin alone (0070); anyone else's would be posted to Tally again. */}
          {isAdmin(profile) && (
            <Button variant="outline" size="sm" onClick={() => setImporting(true)} aria-label="Import from Tally">
              <ImportFile className="h-4 w-4" /> <span className="max-sm:hidden">Import from Tally</span>
            </Button>
          )}
        </PageHeader>
        <Tabs
          items={items}
          value={current.value}
          onChange={(v) => navigate(`/billing?tab=${v}`, { replace: true })}
        />
      </HeaderBand>
      )}
      <div key={current.value} className="page-enter">
        <Page embedded onFocusChange={setFocused} />
      </div>
      {importing && <TallyImport open onClose={() => setImporting(false)} />}
    </div>
  )
}

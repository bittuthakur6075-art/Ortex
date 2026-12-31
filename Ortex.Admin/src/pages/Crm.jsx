import { useMemo } from "react"
import { useNavigate, useParams, useSearchParams } from "react-router-dom"
import { Inbox, Mic } from "../components/ui/Icons"
import { useProfile } from "../hooks/useProfile"
import { useCollections } from "../hooks/useCollection"
import { canAccess } from "../data/domain/modules"
import { VOICE_SOURCE } from "./voice-leads/helpers"
import PageHeader, { HeaderBand } from "../components/layout/PageHeader"
import { Tabs } from "../components/ui/Ui"
import Enquiries from "./Enquiries"
import VoiceLeads from "./VoiceLeads"
import PipelineBoard from "./leads/PipelineBoard"
import FollowUps from "./leads/FollowUps"

// The Leads hub (/crm): two tabs over the same `enquiries` collection. Leads
// is the V2 list (pages/Enquiries.jsx); Voice calls folds Anu's captures per
// caller (pages/VoiceLeads.jsx). Each tab is granted by its own module key
// ("enquiries", "voice-leads").
const TABS = [
  { value: "enquiries", moduleKey: "enquiries", label: "Leads", icon: Inbox, Page: Enquiries },
  { value: "pipeline", moduleKey: "enquiries", label: "Pipeline", icon: Inbox, Page: PipelineBoard, hidden: true },
  { value: "followups", moduleKey: "enquiries", label: "Follow-ups", icon: Inbox, Page: FollowUps, hidden: true },
  { value: "voice", moduleKey: "voice-leads", label: "Voice calls", icon: Mic, Page: VoiceLeads },
]

export const CRM_MODULE_KEYS = TABS.map((t) => t.moduleKey)

export default function Crm() {
  const profile = useProfile()
  const [params, setParams] = useSearchParams()
  const { tab } = useParams()
  const navigate = useNavigate()
  const { data } = useCollections(["enquiries"])

  const allowed = useMemo(() => TABS.filter((t) => canAccess(profile, t.moduleKey)), [profile])
  const current = allowed.find((t) => t.value === (tab || params.get("tab"))) || allowed[0]

  const counts = useMemo(() => {
    const enquiries = data.enquiries || []
    return {
      enquiries: enquiries.filter((e) => e.status === "new" && e.source !== VOICE_SOURCE).length,
      voice: enquiries.filter((e) => e.status === "new" && e.source === VOICE_SOURCE).length,
    }
  }, [data])

  if (!current) return null

  const items = allowed.filter((t) => !t.hidden).map((t) => ({ value: t.value, icon: t.icon, label: t.label, count: counts[t.value] || undefined }))

  const Page = current.Page

  // The board and the follow-up queue have their own headers and a way back.
  if (current.hidden) return <Page onList={() => setParams({}, { replace: true })} />

  // The Leads list (Figma V2) carries its own title, smart views and a link to
  // Voice calls, so it takes the page without the hub band.
  if (current.value === "enquiries") return <Page embedded />

  return (
    <div>
      <HeaderBand>
        <PageHeader title="Leads" subtitle="Everything customers send in, from the website and from Alisha's calls" />
        <Tabs
          items={items}
          value={current.value}
          onChange={(v) => navigate(`/crm?tab=${v}`, { replace: true })}
        />
      </HeaderBand>
      <div key={current.value} className="page-enter">
        <Page embedded />
      </div>
    </div>
  )
}

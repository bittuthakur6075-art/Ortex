import React from "react"
import { View } from "react-native"

// Deep imports (not the barrel `iconsax-react-native`) — the barrel re-exports all
// 995 icons and Metro cannot tree-shake it, which added ~4 MB to the bundle.
import Add from "iconsax-react-native/dist/esm/Add"
import CloseCircle from "iconsax-react-native/dist/esm/CloseCircle"
import Calculator from "iconsax-react-native/dist/esm/Calculator"
import Bank from "iconsax-react-native/dist/esm/Bank"
import Card from "iconsax-react-native/dist/esm/Card"
import CardPos from "iconsax-react-native/dist/esm/CardPos"
import ExportSquare from "iconsax-react-native/dist/esm/ExportSquare"
import ImportSquare from "iconsax-react-native/dist/esm/ImportSquare"
import Moneys from "iconsax-react-native/dist/esm/Moneys"
import Receipt2 from "iconsax-react-native/dist/esm/Receipt2"
import WalletMoney from "iconsax-react-native/dist/esm/WalletMoney"
import Additem from "iconsax-react-native/dist/esm/Additem"
import DocumentUpload from "iconsax-react-native/dist/esm/DocumentUpload"
import ArrowDown2 from "iconsax-react-native/dist/esm/ArrowDown2"
import ArrowLeft from "iconsax-react-native/dist/esm/ArrowLeft"
import ArrowLeft2 from "iconsax-react-native/dist/esm/ArrowLeft2"
import ArrowRight2 from "iconsax-react-native/dist/esm/ArrowRight2"
import ArrowUp2 from "iconsax-react-native/dist/esm/ArrowUp2"
import Box from "iconsax-react-native/dist/esm/Box"
import Buildings2 from "iconsax-react-native/dist/esm/Buildings2"
import Calendar from "iconsax-react-native/dist/esm/Calendar"
import Camera from "iconsax-react-native/dist/esm/Camera"
import Call from "iconsax-react-native/dist/esm/Call"
import Category from "iconsax-react-native/dist/esm/Category"
import Clock from "iconsax-react-native/dist/esm/Clock"
import Copy from "iconsax-react-native/dist/esm/Copy"
import Danger from "iconsax-react-native/dist/esm/Danger"
import DirectInbox from "iconsax-react-native/dist/esm/DirectInbox"
import DiscountShape from "iconsax-react-native/dist/esm/DiscountShape"
import DocumentText from "iconsax-react-native/dist/esm/DocumentText"
import Edit2 from "iconsax-react-native/dist/esm/Edit2"
import Export from "iconsax-react-native/dist/esm/Export"
import Eye from "iconsax-react-native/dist/esm/Eye"
import EyeSlash from "iconsax-react-native/dist/esm/EyeSlash"
import Filter from "iconsax-react-native/dist/esm/Filter"
import FingerScan from "iconsax-react-native/dist/esm/FingerScan"
import Gallery from "iconsax-react-native/dist/esm/Gallery"
import Home2 from "iconsax-react-native/dist/esm/Home2"
import Chart21 from "iconsax-react-native/dist/esm/Chart21"
import Global from "iconsax-react-native/dist/esm/Global"
import InfoCircle from "iconsax-react-native/dist/esm/InfoCircle"
import Location from "iconsax-react-native/dist/esm/Location"
import Lock from "iconsax-react-native/dist/esm/Lock"
import Logout from "iconsax-react-native/dist/esm/Logout"
import Mobile from "iconsax-react-native/dist/esm/Mobile"
import Monitor from "iconsax-react-native/dist/esm/Monitor"
import Microphone2 from "iconsax-react-native/dist/esm/Microphone2"
import MicrophoneSlash1 from "iconsax-react-native/dist/esm/MicrophoneSlash1"
import MagicStar from "iconsax-react-native/dist/esm/MagicStar"
import Minus from "iconsax-react-native/dist/esm/Minus"
import Money from "iconsax-react-native/dist/esm/Money"
import Notification from "iconsax-react-native/dist/esm/Notification"
import Moon from "iconsax-react-native/dist/esm/Moon"
import Sun1 from "iconsax-react-native/dist/esm/Sun1"
import CloudSunny from "iconsax-react-native/dist/esm/CloudSunny"
import Cloud from "iconsax-react-native/dist/esm/Cloud"
import CloudFog from "iconsax-react-native/dist/esm/CloudFog"
import CloudDrizzle from "iconsax-react-native/dist/esm/CloudDrizzle"
import CloudLightning from "iconsax-react-native/dist/esm/CloudLightning"
import CloudSnow from "iconsax-react-native/dist/esm/CloudSnow"
import More from "iconsax-react-native/dist/esm/More"
import Pause from "iconsax-react-native/dist/esm/Pause"
import PercentageSquare from "iconsax-react-native/dist/esm/PercentageSquare"
import Play from "iconsax-react-native/dist/esm/Play"
import Personalcard from "iconsax-react-native/dist/esm/Personalcard"
import Printer from "iconsax-react-native/dist/esm/Printer"
import Profile2User from "iconsax-react-native/dist/esm/Profile2User"
import ProfileCircle from "iconsax-react-native/dist/esm/ProfileCircle"
import Receipt21 from "iconsax-react-native/dist/esm/Receipt21"
import Refresh from "iconsax-react-native/dist/esm/Refresh"
import SearchNormal1 from "iconsax-react-native/dist/esm/SearchNormal1"
import Send from "iconsax-react-native/dist/esm/Send"
import Setting2 from "iconsax-react-native/dist/esm/Setting2"
import Sms from "iconsax-react-native/dist/esm/Sms"
import Messages2 from "iconsax-react-native/dist/esm/Messages2"
import Sort from "iconsax-react-native/dist/esm/Sort"
import Star1 from "iconsax-react-native/dist/esm/Star1"
import TickCircle from "iconsax-react-native/dist/esm/TickCircle"
import Trash from "iconsax-react-native/dist/esm/Trash"
import Whatsapp from "iconsax-react-native/dist/esm/Whatsapp"

import { useTheme } from "@/store/ThemeContext"
import CallAdd from "iconsax-react-native/dist/esm/CallAdd"
import ColorSwatch from "iconsax-react-native/dist/esm/ColorSwatch"
import Gift from "iconsax-react-native/dist/esm/Gift"
import PasswordCheck from "iconsax-react-native/dist/esm/PasswordCheck"
import People from "iconsax-react-native/dist/esm/People"
import ReceiptText from "iconsax-react-native/dist/esm/ReceiptText"
import TaskSquare from "iconsax-react-native/dist/esm/TaskSquare"
import ReceiptEdit from "iconsax-react-native/dist/esm/ReceiptEdit"
import SecurityUser from "iconsax-react-native/dist/esm/SecurityUser"
import ShieldSecurity from "iconsax-react-native/dist/esm/ShieldSecurity"
import UserEdit from "iconsax-react-native/dist/esm/UserEdit"

/** Iconsax variants: Linear (idle) and Bold (active/filled). */
export type IconVariant = "Linear" | "Outline" | "Bold" | "Bulk" | "Broken" | "TwoTone"

const GLYPHS = {
  // navigation & chrome
  // Capnix's app bar uses the ARROW, not a chevron: at 24 a chevron reads as a
  // list affordance rather than "leave this screen".
  back: ArrowLeft,
  backChevron: ArrowLeft2,
  forward: ArrowRight2,
  down: ArrowDown2,
  up: ArrowUp2,
  more: More,
  search: SearchNormal1,
  filter: Filter,
  sort: Sort,
  // Iconsax has no bare cross: a plus turned 45 degrees (see Icon below).
  close: Add,
  clear: CloseCircle,
  add: Add,
  calculator: Calculator,
  minus: Minus,
  addItem: Additem,
  upload: DocumentUpload,
  tick: TickCircle,
  edit: Edit2,
  trash: Trash,
  refresh: Refresh,
  settings: Setting2,
  copy: Copy,
  share: Export,
  print: Printer,
  preview: Eye,
  hidden: EyeSlash,
  send: Send,
  // business objects — one per tab, plus the record types behind them
  home: Home2,
  insights: Chart21,
  website: Global,
  quote: DocumentText,
  invoice: Receipt21,
  product: Box,
  catalogue: Category,
  customer: Profile2User,
  company: Buildings2,
  enquiry: Sms,
  // The Leads tab, which is enquiries AND voice calls: what came IN, not mail.
  leads: DirectInbox,
  voice: Microphone2,
  voiceOff: MicrophoneSlash1,
  // Anu. The sparkle is the glyph people now read as "AI" (Galaxy AI, Gemini).
  assistant: MagicStar,
  play: Play,
  pause: Pause,
  gst: Personalcard,
  money: Money,
  // payments: money in and out, and how it moved (the console uses the same glyphs)
  moneyIn: ImportSquare,
  moneyOut: ExportSquare,
  wallet: WalletMoney,
  bank: Bank,
  card: Card,
  cardPos: CardPos,
  cash: Moneys,
  cheque: Receipt2,
  discount: DiscountShape,
  percent: PercentageSquare,
  // contact actions
  call: Call,
  whatsapp: Whatsapp,
  mail: Sms,
  // Team chat: two bubbles, a conversation, not an inbox.
  chat: Messages2,
  address: Location,
  // state
  star: Star1,
  clock: Clock,
  calendar: Calendar,
  warning: Danger,
  info: InfoCircle,
  image: Gallery,
  camera: Camera,
  theme: Moon,
  bell: Notification,
  // account
  profile: ProfileCircle,
  lock: Lock,
  fingerprint: FingerScan,
  logout: Logout,
  mobile: Mobile,
  monitor: Monitor,
  userEdit: UserEdit,
  password: PasswordCheck,
  team: People,
  approvals: TaskSquare,
  quotes: ReceiptText,
  staff: Profile2User,
  access: SecurityUser,
  quoteDefaults: ReceiptEdit,
  swatch: ColorSwatch,
  gift: Gift,
  shield: ShieldSecurity,
  callAdd: CallAdd,
  // weather (Home greeting)
  sun: Sun1,
  moon: Moon,
  cloudSun: CloudSunny,
  cloud: Cloud,
  fog: CloudFog,
  rain: CloudDrizzle,
  storm: CloudLightning,
  snow: CloudSnow,
} as const

export type IconName = keyof typeof GLYPHS

type Props = {
  name: IconName
  size?: number
  color?: string
  variant?: IconVariant
}

export default function Icon({ name, size = 22, color, variant = "Linear" }: Props) {
  const t = useTheme()
  const Glyph = GLYPHS[name]
  const glyph = <Glyph size={size} color={color ?? t.text} variant={variant} />
  return name === "close" ? <View style={{ transform: [{ rotate: "45deg" }] }}>{glyph}</View> : glyph
}

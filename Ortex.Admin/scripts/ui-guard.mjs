// Design-system rules oxlint cannot express, run after it by `npm run lint`
// (and so in CI). Each rule was brought to zero by the 2026-10-03 UI audit;
// this keeps it there. Prints every hit and exits 1 if there is any.
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"

const SRC = fileURLToPath(new URL("../src", import.meta.url))

// The kit itself, the Components page that shows it, and printed documents may
// use raw elements; every other screen goes through them.
const KIT = new RegExp(`^(components\\${sep}ui\\${sep}|components\\${sep}sales\\${sep}(ListParts|CrmParts|StatusTimeline)\\.jsx|pages\\${sep}Components\\.jsx|components\\${sep}documents\\${sep})`)
const notScreen = (f) => KIT.test(f)

const RULES = [
  // Owner's rule: no em dash in on-screen text (a full stop, comma or colon instead).
  { name: "em dash in code (on-screen text)", re: /—/ },
  // Button has three sizes; an unknown one silently renders at md.
  { name: 'size="xs" (Button has sm, md, lg)', re: /size="xs"/ },
  // Flat surfaces: only the kit's overlay tokens may cast a shadow.
  { name: "in-page shadow", re: /\bshadow-(?:sm|md|lg|xl|2xl)\b/, skip: (f) => f.startsWith(`components${sep}ui${sep}`) },
  // Semantic tokens only; printed documents keep their fixed print colours.
  { name: "raw hex colour in a class", re: /-\[#[0-9a-fA-F]{3,8}\]/, skip: (f) => f.startsWith(`components${sep}documents${sep}`) },
  // Added 2026-12-15 at zero: colours come from tokens (bg-primary, text-muted-foreground, bg-success/12).
  {
    name: "raw Tailwind colour (use a token)",
    re: /\b(?:bg|text|border|ring|fill|stroke|from|to|via|outline|divide|decoration|placeholder|accent|caret)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-\d{2,3}\b/,
    skip: (f) => f.startsWith(`components${sep}documents${sep}`),
  },
  { name: "rgb()/hsl() colour in a class (use a token)", re: /-\[(?:rgb|rgba|hsl|hsla)\(/, skip: (f) => f.startsWith(`components${sep}documents${sep}`) },
  { name: "odd or under-12px font size", re: /\btext-\[(?:[0-9]|1[013579])px\]/, skip: (f) => f.startsWith(`components${sep}documents${sep}`) },
  // Inline styles carry only values computed at run time (a position, a measured width, a
  // data colour); a fixed value is a class or an index.css rule.
  { name: "fixed inline padding or margin (use a class)", re: /style=\{\{[^}]*\b(?:padding|margin)\w*\s*:\s*["'`]?\d/, skip: (f) => f.startsWith(`components${sep}documents${sep}`) },
  { name: "fixed inline column width (use w-[..] on <col>)", re: /<col style=\{\{ width: ["'`]?\d/ },
  // Added 2026-12-19 at zero: every control on a screen is a shared piece from the kit
  // (Ui.jsx and the list, CRM and dashboard parts), so a change there reaches all of them.
  // The Components page lists them; each rule names what to use.
  { name: "browser pop-up (use askConfirm, askText or showNotice)", re: /\bwindow\.(?:confirm|alert|prompt)\(|(?<![\w.^])(?:confirm|alert|prompt)\(/, skip: notScreen },
  { name: "<button> drawn by hand (use Button, RoundButton, LinkButton, MiniButton, MenuItem, RowButton...)", re: /<button\b(?!\s+type="submit"\s+hidden)/, skip: notScreen },
  { name: "<input>/<textarea>/<select> drawn by hand (use Input, Textarea, Select, Checkbox, Radio, FileInput or a Bare field)", re: /<(?:input|textarea|select)\b/, skip: notScreen },
  { name: "<kbd> drawn by hand (use Kbd)", re: /<kbd\b/, skip: notScreen },
  { name: "<details> drawn by hand (use Disclosure)", re: /<details\b/, skip: notScreen },
  { name: "full-screen layer drawn by hand (use Modal, Drawer or Overlay)", re: /\bfixed inset-0\b/, skip: notScreen },
  // Added 2026-12-31 at zero: six Tiles, five Sections and four Empties had grown on pages.
  { name: "a page's own copy of a shared piece (use Tile, Block, Pair, Badge, LegendItem, Unset, EmptyNote, Banner, StatStrip, Pager from the kit)", re: /^(?:export )?(?:default )?function (?:Tile|Tiles|Stat|StatStrip|StatCard|Metric|Pill|Tag|MovePill|Seg|Initials|Pair|Empty|Notice|Pager|TablePager|Check|Toggle|Spinner|Skeleton|Badge|Avatar|Modal|Drawer)\(/, skip: notScreen },
  { name: "pulse drawn by hand (use Skeleton or LiveDot)", re: /\banimate-pulse\b/, skip: notScreen },
]

// Comments may say anything: blank them out, keeping line numbers.
const stripComments = (s) =>
  s
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1")

const files = []
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path)
    else if (/\.(jsx?|tsx?)$/.test(name) && !/\.test\./.test(name)) files.push(path)
  }
}
walk(SRC)

const hits = []
for (const path of files) {
  const file = relative(SRC, path)
  const lines = stripComments(readFileSync(path, "utf8")).split("\n")
  for (const rule of RULES) {
    if (rule.skip?.(file)) continue
    lines.forEach((line, i) => rule.re.test(line) && hits.push(`src${sep}${file}:${i + 1}  ${rule.name}`))
  }
}

if (hits.length) {
  console.error(`ui-guard: ${hits.length} design-system breach${hits.length === 1 ? "" : "es"}\n${hits.join("\n")}`)
  process.exit(1)
}
console.log(`ui-guard: ${files.length} files clean`)

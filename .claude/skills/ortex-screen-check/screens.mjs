// Opens every console screen on demo data at one window width, saves a picture of
// each, and lists what runs off the page, is cut short or throws. See SKILL.md.
//   node <this file> <output folder> <width> [only pages containing this text]
// Run it from a scratch folder that has playwright-core installed.
import { createRequire } from "node:module"
import fs from "node:fs"

const { chromium } = createRequire(`${process.cwd()}/`)("playwright-core")

const BASE = process.env.BASE || "http://127.0.0.1:5199"
const OUT = process.argv[2] || "before"
const WIDTH = Number(process.argv[3] || 375)
const only = process.argv[4]
fs.mkdirSync(OUT, { recursive: true })

let PAGES = [
  "/", "/components", "/profile", "/whats-new", "/chat", "/crm?tab=enquiries", "/crm?tab=voice", "/crm?tab=followups", "/crm?tab=pipeline",
  "/customers", "/catalog?tab=products", "/catalog?tab=categories", "/catalog?tab=work", "/marketing", "/telecaller",
  "/quotations", "/billing?tab=invoices", "/billing?tab=payments", "/attendance", "/my-records", "/payroll", "/users",
  ...["companies", "company", "documents", "attendance", "payroll", "access", "notifications", "integrations", "data"].map((s) => `/control?section=${s}`),
  "/insights?tab=growth", "/insights?tab=sales", "/insights?tab=events",
]
if (only) PAGES = PAGES.filter((p) => p.includes(only))

const browser = await chromium.launch({ channel: "chrome", headless: true })
const opts = { viewport: { width: WIDTH, height: 812 }, deviceScaleFactor: 1, isMobile: WIDTH < 1024, hasTouch: WIDTH < 1024 }
const guard = (ctx) => ctx.route(/supabase\.co|googleapis|emailjs/, (r) => r.abort())

const first = await browser.newContext(opts)
await guard(first)
const p0 = await first.newPage()
await p0.goto(BASE + "/login")
await p0.screenshot({ path: `${OUT}/login.png` })
await p0.fill('input[type="email"]', "demo@example.com")
await p0.fill('input[autocomplete="current-password"], input[type="password"]', "ortex@admin")
await p0.click('button[type="submit"]')
await p0.waitForURL((u) => !u.pathname.includes("login"), { timeout: 15000 })
await p0.waitForTimeout(1500)
await p0.goto(BASE + "/control?section=data")
await p0.getByRole("button", { name: /Load demo data/ }).click()
await p0.getByText("Demo data loaded").waitFor({ timeout: 20000 })
const ids = await p0.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => { try { const v = JSON.parse(localStorage[k]); return [k, Array.isArray(v) ? v[0]?.id : null] } catch { return [k, null] } }).filter((x) => x[1])))
const idOf = (w) => Object.entries(ids).find(([k]) => k.endsWith(w))?.[1]
console.log(JSON.stringify(ids))
if (!only || only === "detail") PAGES.push(...["enquiries", "customers"].filter(idOf).map((k) => `/${k}/${idOf(k)}`), `/quotations/${idOf("quotations")}`, `/billing/invoices/${idOf("invoices")}`)
const state = await first.storageState()
const session = await p0.evaluate(() => ({ ...sessionStorage }))
console.log("signed in; storage keys:", state.origins[0]?.localStorage.map((x) => x.name + ":" + x.value.length).join(" "))
await first.close()

const measure = () => {
  const vw = window.innerWidth
  const desc = (e) => `${e.tagName.toLowerCase()}.${String(e.className?.baseVal ?? e.className).slice(0, 90)} "${(e.innerText || e.getAttribute("aria-label") || "").replace(/\s+/g, " ").slice(0, 40)}"`
  const scroller = (e) => {
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const o = getComputedStyle(p).overflowX
      if ((o === "auto" || o === "scroll") && p.scrollWidth > p.clientWidth + 1) return p
    }
  }
  const out = [], clipped = [], scrollers = new Map()
  for (const e of document.querySelectorAll("body *")) {
    const r = e.getBoundingClientRect()
    if (!r.width || !r.height) continue
    const cs = getComputedStyle(e)
    if (cs.visibility === "hidden" || cs.opacity === "0") continue
    if (r.right > vw + 1 && r.left < vw + 400 && r.right > 0) {
      const s = scroller(e)
      if (s) scrollers.set(s, `${s.scrollWidth}/${s.clientWidth} ${desc(s)}`)
      else if (!e.parentElement || e.parentElement.getBoundingClientRect().right <= vw + 1) out.push(`right=${Math.round(r.right)} ${desc(e)}`)
    }
    if (["BUTTON", "A", "H1", "H2", "H3"].includes(e.tagName) && e.scrollWidth > e.clientWidth + 3 && e.clientWidth > 0 && cs.display !== "inline") clipped.push(`${e.scrollWidth}/${e.clientWidth} ${desc(e)}`)
  }
  return { docW: document.documentElement.scrollWidth, vw: document.documentElement.clientWidth, lay: vw, out: [...new Set(out)].slice(0, 6), clipped: [...new Set(clipped)].slice(0, 6), scrollers: [...scrollers.values()].slice(0, 6) }
}

const results = []
const queue = [...PAGES]
const worker = async () => {
  const ctx = await browser.newContext({ ...opts, storageState: state })
  await guard(ctx)
  await ctx.addInitScript((s) => { for (const k in s) sessionStorage.setItem(k, s[k]) }, session)
  const page = await ctx.newPage()
  let errs = []
  page.on("pageerror", (e) => errs.push(e.message.slice(0, 150)))
  const shot = async (name) => {
    await page.waitForTimeout(900)
    const m = await page.evaluate(measure)
    results.push({ name, ...m, errs }); errs = []
    // Grow the window to the content so one picture holds the page.
    const h = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, ...[...document.querySelectorAll("main, main *")].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY)).map((e) => e.scrollHeight)))
    await page.setViewportSize({ width: WIDTH, height: Math.min(Math.max(h + 80, 812), 3200) })
    await page.screenshot({ path: `${OUT}/${name}.png` })
    await page.setViewportSize({ width: WIDTH, height: 812 })
  }
  while (queue.length) {
    const url = queue.shift()
    const name = url === "/" ? "dashboard" : url.slice(1).replace(/[?=&/]/g, "_")
    try {
      await page.goto(BASE + url, { waitUntil: "load" })
      await page.waitForTimeout(700)
      await page.keyboard.press("Escape")
      await shot(name)
      const ACTS = {
        "/": [["menu", '[aria-label="Open menu"]:visible, .phone-tabs button:has-text("Menu")'], ["create", '.phone-tabs [aria-label="New"]'], ["search", '[aria-label^="Search ("]'], ["newmenu", 'header button:has-text("New"), header [aria-label^="New"], header [aria-label^="Create"]'], ["bell", 'header [aria-label*="otification"]']],
        "/quotations": [["new", 'main button:has-text("New quotation"), main a:has-text("New quotation")']],
        "/billing?tab=invoices": [["new", 'main button:has-text("New invoice")']],
        "/billing?tab=payments": [["new", 'main button:has-text("payment")']],
        "/crm?tab=enquiries": [["new", 'main button:has-text("New lead"), main button:has-text("Add lead")'], ["filter", 'main button:has-text("Filter")'], ["sort", 'main button:has-text("Sort")']],
        "/customers": [["new", 'main button:has-text("New customer"), main button:has-text("Add customer")']],
        "/catalog?tab=products": [["new", 'main button:has-text("New product"), main button:has-text("Add product")']],
      }
      for (const [n, sel] of ACTS[url] || []) {
        await page.goto(BASE + url); await page.waitForTimeout(700)
        const ok = await page.locator(sel).first().click({ timeout: 2000 }).then(() => true, () => false)
        if (ok) await shot(`${name}__${n}`); else results.push({ name: `${name}__${n}`, fail: "control not found" })
      }
      if (["/attendance", "/my-records", "/payroll"].includes(url)) {
        const n = await page.locator('main [role="tab"]').count()
        for (let i = 1; i < n; i++) {
          await page.locator('main [role="tab"]').nth(i).click({ timeout: 2000 }).catch(() => {})
          await shot(`${name}_tab${i}`)
        }
      }
    } catch (e) { results.push({ name, fail: e.message.slice(0, 200) }) }
  }
  await ctx.close()
}
await Promise.all(Array.from({ length: 5 }, worker))
await browser.close()
results.sort((a, b) => a.name.localeCompare(b.name))
fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 1))
for (const r of results) {
  if (r.fail) { console.log("FAIL", r.name, r.fail); continue }
  console.log(`${r.docW > WIDTH ? "WIDE" : "ok  "} ${r.name} doc=${r.docW}`)
  for (const k of ["out", "clipped", "scrollers", "errs"]) for (const x of r[k]) console.log(`     ${k}: ${x}`)
}

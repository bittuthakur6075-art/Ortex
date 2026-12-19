// HTML for every email Ortex sends: the ones the functions send themselves, and
// the body of Supabase Auth's password reset code (supabase/templates/
// magic-link.html is GENERATED from resetCodeEmail() below by
// `npm run build:emails`; edit here, build, then push).
//
// THE DESIGN (owner, 2026-12-19): quiet and receipt-like. An Ortex blue bar
// with the white logo, a flat illustration, an eyebrow line, a large bold
// heading on the left, slate body text, grouped receipt rows (label left, value
// right, hairline between), a blue main button, and a footer that says who sent
// it and why. Ortex blue (#2567E8, .ortex/decisions.json) is the accent: the
// bar, the eyebrow, the main button, the step numbers, links and the total's
// rule. Body text is ink and slate, never blue.
//
// SCALE. Spacing 8, 16, 24, 32, 48 (SP). Type: heading 30/38 (26/34 on a small
// phone), section title 18/26, body 16/26, rows 15/22, small 14/20, footer
// 12/18. Weights: 800 heading and big values, 700 titles and values, 600
// buttons, 400 text. Every text colour passes WCAG AA on white and on the wash.
//
// PHONES. Every layout fits a 320px screen with NO media query (Gmail drops
// <style> in some apps and accounts): buttons are inline-block links that wrap
// by themselves, labels wrap, big values are sized to fit. The <style> block
// only refines where a client keeps it (wider margins on desktop, a smaller
// heading on small phones).
//
// LEGAL. Every email names the sender (legal name, city, GSTIN), says why it
// came, links Ortex's Privacy Policy and Terms of Service (ortexindustries.in,
// checked live 2026-12-19) and never asks for a password or code. A customer
// quotation repeats what the printed proforma says (DocumentSheet.jsx: not a
// tax invoice, no input tax credit) and the company's SAVED terms; it never
// invents terms. Internal emails that carry a customer's personal details say
// to use them only for that enquiry (purpose limitation, DPDP Act 2023). Not
// in the saved company details, so never printed: a full registered address
// and a CIN (owner to add in Control centre -> Company).
//
// Tables and inline styles, because Outlook and several webmail clients strip
// <style> blocks. Images are PNGs on the console's own deployment (Gmail will
// not render SVG): public/img/logo-email-white.png and public/img/email/<name>.png
// (600x260, drawn at 2x). The logo's alt text is styled, because most clients
// block remote images on a first open.

const ACCENT = "#2567E8"
const INK = "#0B1220"
const BODY = "#344054"
const MUTED = "#5B6478"
const LINE = "#E3E8F2"
const WASH = "#EEF3FD"
const FONT = "Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
const MONO = "'SF Mono',SFMono-Regular,Menlo,Consolas,'Liberation Mono',monospace"
const ASSETS = "https://ortex-admin.vercel.app/img"
export const LOGO_URL = `${ASSETS}/logo-email-white.png`
export const ART = {
  code: `${ASSETS}/email/code.png`,
  welcome: `${ASSETS}/email/welcome.png`,
  reset: `${ASSETS}/email/reset.png`,
  lead: `${ASSETS}/email/lead.png`,
  invoice: `${ASSETS}/email/invoice.png`,
  quote: `${ASSETS}/email/quote.png`,
} as const

/** Who an email is from. Ortex's own emails use ORTEX; a document passes its company. */
export type Sender = {
  name: string
  legalName?: string
  city?: string
  gstin?: string
  address?: string
  phone?: string
  email?: string
  /** Only Ortex has the logo image and the legal pages. */
  ortex?: boolean
}
export const ORTEX: Sender = {
  name: "Ortex Industries",
  legalName: "Ortex Industries Private Limited",
  city: "New Delhi, India",
  gstin: "07AADCO6923A1ZR",
  phone: "+91-9211947188",
  email: "sales@ortexindustries.in",
  ortex: true,
}
const PRIVACY_URL = "https://ortexindustries.in/privacy"
const TERMS_URL = "https://ortexindustries.in/terms"

const SP = { xs: 8, s: 16, m: 24, l: 32, xl: 48 } as const
const X = `padding-left:${SP.m}px;padding-right:${SP.m}px`

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

const firstName = (name?: string) => (name?.trim() ? esc(name.trim().split(/\s+/)[0]) : "")
const tenDigits = (phone: string) => phone.replace(/\D/g, "").slice(-10)
const prettyPhone = (phone: string) => {
  const d = tenDigits(phone)
  return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : phone
}

const TABLE = `width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation"`

// Refinements only: every email already fits a phone without this block.
const CSS = `
  body { margin: 0 !important; padding: 0 !important; width: 100% !important; -webkit-text-size-adjust: 100%; }
  @media only screen and (min-width: 520px) {
    .ox-x, .ox-bar { padding-left: 40px !important; padding-right: 40px !important; }
  }
  @media only screen and (max-width: 400px) {
    .ox-frame { padding: 12px 8px !important; }
    .ox-x, .ox-bar { padding-left: 20px !important; padding-right: 20px !important; }
    .ox-h1 { font-size: 26px !important; line-height: 34px !important; }
    .ox-big { font-size: 30px !important; line-height: 38px !important; }
    .ox-code { font-size: 34px !important; letter-spacing: 6px !important; }
  }`

type Shell = {
  title: string
  preheader: string
  label: string
  art: string
  /** The footer's first sentence: why this person got it. */
  why: string
  to: string
  sender?: Sender
  /** Customer-facing: replies go to the sender, so do not say they are unread. */
  replyable?: boolean
}

const shell = (o: Shell, inner: string) => {
  const s = o.sender || ORTEX
  const mark = s.ortex
    ? `<img src="${LOGO_URL}" alt="Ortex Industries" width="108" height="32"
           style="display:block;width:108px;height:32px;border:0;outline:none;text-decoration:none;
                  font-family:${FONT};font-size:18px;font-weight:800;line-height:32px;color:#FFFFFF">`
    : `<span style="font-family:${FONT};font-size:18px;line-height:32px;font-weight:800;color:#FFFFFF">${esc(s.name)}</span>`
  const contact = [
    s.email ? `<a href="mailto:${esc(s.email)}" style="color:${ACCENT};text-decoration:underline">${esc(s.email)}</a>` : "",
    s.phone ? `<a href="tel:+91${tenDigits(s.phone)}" style="color:${ACCENT};text-decoration:underline;white-space:nowrap">${esc(prettyPhone(s.phone))}</a>` : "",
  ].filter(Boolean).join(" &middot; ")
  const where = [s.address ? esc(s.address) : s.city ? esc(s.city) : "", s.gstin ? `GSTIN ${esc(s.gstin)}` : ""].filter(Boolean).join(" &middot; ")
  return `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${o.title}</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>${CSS}
</style>
</head>
<body style="margin:0;padding:0;background:#FFFFFF">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${o.preheader}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<div lang="en" role="article" aria-label="${esc(o.label)}">
<table ${TABLE} bgcolor="#FFFFFF" style="background:#FFFFFF;margin:0;padding:0;font-family:${FONT}">
  <tr><td class="ox-frame" align="center" style="padding:${SP.m}px ${SP.s}px">
    <!-- The card: a light outline with rounded corners (square in Outlook, which ignores radius). -->
    <table ${TABLE} bgcolor="#FFFFFF" style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid ${LINE};border-radius:16px;border-collapse:separate;overflow:hidden">
      <tr><td class="ox-bar" bgcolor="${ACCENT}" style="background:${ACCENT};padding:18px ${SP.m}px;border-radius:15px 15px 0 0">
        <table ${TABLE}><tr>
          <td align="left" valign="middle">${mark}</td>
          <td align="right" valign="middle" style="font-family:${FONT};font-size:12px;line-height:16px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#FFFFFF">${o.label}</td>
        </tr></table>
      </td></tr>
      <tr><td bgcolor="${WASH}" style="background:${WASH};line-height:0;font-size:0">
        <img src="${o.art}" alt="" width="600" height="260"
             style="display:block;width:100%;max-width:600px;height:auto;border:0;outline:none">
      </td></tr>
      ${inner}
      <tr><td class="ox-x" style="${X};padding-top:${SP.xl}px">
        <table ${TABLE}><tr><td style="border-top:1px solid ${LINE};font-size:0;line-height:0">&nbsp;</td></tr></table>
      </td></tr>
      <tr><td class="ox-x" style="${X};padding-top:${SP.m}px;padding-bottom:${SP.xl}px;font-family:${FONT};font-size:12px;line-height:18px;color:${MUTED}">
        <div style="font-size:14px;line-height:20px;font-weight:700;color:${INK}">${esc(s.legalName || s.name)}</div>
        ${where ? `<div style="margin-top:4px">${where}</div>` : ""}
        ${contact ? `<div style="margin-top:4px">${contact}</div>` : ""}
        <div style="margin-top:${SP.s}px">${o.why} This email was sent to ${o.to}.
          ${o.replyable ? "You can reply to it directly." : `Replies to this address are not read${s.email ? `; please write to ${esc(s.email)} instead` : ""}.`}</div>
        ${s.ortex ? `<div style="margin-top:${SP.xs}px">
          <a href="${PRIVACY_URL}" style="color:${MUTED};text-decoration:underline">Privacy Policy</a> &middot;
          <a href="${TERMS_URL}" style="color:${MUTED};text-decoration:underline">Terms of Service</a>
        </div>` : ""}
      </td></tr>
    </table>
  </td></tr>
</table>
</div>
</body>
</html>`
}

const eyebrow = (text: string) => `
  <tr><td class="ox-x" style="${X};padding-top:${SP.l}px;font-family:${FONT};font-size:14px;line-height:20px;font-weight:600;color:${ACCENT}">${text}</td></tr>`

const heading = (title: string, sub?: string) => `
  <tr><td class="ox-x" style="${X};padding-top:${SP.xs}px;font-family:${FONT}">
    <h1 class="ox-h1" style="margin:0;font-size:30px;line-height:38px;font-weight:800;color:${INK};letter-spacing:-0.6px">${title}</h1>
    ${sub ? `<p style="margin:${SP.s}px 0 0 0;font-size:16px;line-height:26px;color:${BODY}">${sub}</p>` : ""}
  </td></tr>`

const section = (title: string) => `
  <tr><td class="ox-x" style="${X};padding-top:${SP.l}px;font-family:${FONT}">
    <h2 style="margin:0;font-size:18px;line-height:26px;font-weight:700;color:${INK};letter-spacing:-0.2px">${title}</h2>
  </td></tr>`

const para = (html: string, top: number = SP.xs) => `
  <tr><td class="ox-x" style="${X};padding-top:${top}px;font-family:${FONT};font-size:16px;line-height:26px;color:${BODY}">${html}</td></tr>`

const small = (html: string, top: number = SP.s) => `
  <tr><td class="ox-x" style="${X};padding-top:${top}px;font-family:${FONT};font-size:14px;line-height:20px;color:${MUTED}">${html}</td></tr>`

/** Receipt rows: label left (wraps), value right. Rows with no value are left out. */
const rows = (items: [string, string | undefined][], top: number = SP.s) => {
  const kept = items.filter(([, v]) => v && v.trim())
  if (!kept.length) return ""
  return `
  <tr><td class="ox-x" style="${X};padding-top:${top}px">
    <table ${TABLE} style="border-top:1px solid ${LINE}">
      ${kept.map(([label, value]) => `
      <tr>
        <td width="38%" valign="top" style="padding:14px 12px 14px 0;border-bottom:1px solid ${LINE};font-family:${FONT};
                   font-size:15px;line-height:22px;color:${MUTED}">${label}</td>
        <td valign="top" align="right" style="padding:14px 0;border-bottom:1px solid ${LINE};font-family:${FONT};
                   font-size:15px;line-height:22px;font-weight:700;color:${INK};overflow-wrap:anywhere;word-break:break-word">${value}</td>
      </tr>`).join("")}
    </table>
  </td></tr>`
}

/**
 * Buttons that wrap onto a new line on a narrow screen without any CSS: each is
 * an inline-block link. The first is the main one (blue), the rest are quiet.
 */
const buttons = (items: { label: string; url: string }[], top: number = SP.m) => `
  <tr><td class="ox-x" style="${X};padding-top:${top}px;font-size:0;line-height:0">
    ${items.map((b, i) => `<a href="${esc(b.url)}" target="_blank"
       style="display:inline-block;margin:0 ${SP.xs}px ${SP.xs}px 0;padding:14px 22px;border-radius:10px;
              background:${i ? WASH : ACCENT};color:${i ? INK : "#FFFFFF"};font-family:${FONT};font-size:16px;line-height:20px;
              font-weight:600;text-decoration:none;white-space:nowrap">${b.label}</a>`).join("")}
  </td></tr>`

const steps = (items: string[]) => `
  <tr><td class="ox-x" style="${X};padding-top:${SP.s}px">
    <table ${TABLE}>
      ${items.map((text, i) => `
      <tr>
        <td width="36" valign="top" style="padding:0 0 ${i < items.length - 1 ? SP.s : 0}px 0">
          <div style="width:24px;height:24px;border-radius:12px;background:${ACCENT};color:#FFFFFF;font-family:${FONT};
                      font-size:12px;font-weight:700;line-height:24px;text-align:center">${i + 1}</div>
        </td>
        <td valign="top" style="padding:1px 0 ${i < items.length - 1 ? SP.s : 0}px 0;font-family:${FONT};font-size:16px;line-height:22px;color:${BODY}">${text}</td>
      </tr>`).join("")}
    </table>
  </td></tr>`

/** A tinted panel for one safety or caution line. */
const note = (html: string, top: number = SP.l) => `
  <tr><td class="ox-x" style="${X};padding-top:${top}px">
    <table ${TABLE}><tr>
      <td bgcolor="${WASH}" style="background:${WASH};border-radius:10px;padding:${SP.s}px 18px;font-family:${FONT};
                 font-size:14px;line-height:21px;color:${BODY}">${html}</td>
    </tr></table>
  </td></tr>`

/** The one value the reader came for (a code, an amount), alone and large. */
const bigValue = (label: string, value: string, sub?: string, code = false) => `
  <tr><td class="ox-x" style="${X};padding-top:${SP.m}px">
    <table ${TABLE}><tr>
      <td bgcolor="${WASH}" style="background:${WASH};border-radius:12px;padding:20px;font-family:${FONT}">
        <div style="font-size:14px;line-height:20px;font-weight:600;color:${MUTED}">${label}</div>
        <div class="${code ? "ox-code" : "ox-big"}" style="margin-top:${SP.xs}px;font-size:${code ? 38 : 32}px;line-height:${code ? 46 : 40}px;font-weight:800;
                    letter-spacing:${code ? "8px" : "-0.6px"};color:${INK};font-variant-numeric:tabular-nums;white-space:nowrap">${value}</div>
        ${sub ? `<div style="margin-top:${SP.xs}px;font-size:14px;line-height:20px;color:${MUTED}">${sub}</div>` : ""}
      </td>
    </tr></table>
  </td></tr>`

const strong = (s: string) => `<strong style="color:${INK};font-weight:700">${s}</strong>`
const link = (url: string, text = url.replace(/^https?:\/\//, "").replace(/\/$/, "")) =>
  `<a href="${esc(url)}" style="color:${ACCENT};text-decoration:underline">${esc(text)}</a>`
const valueLink = (href: string, text: string) =>
  `<a href="${esc(href)}" style="color:${INK};text-decoration:underline">${esc(text)}</a>`
const mono = (s: string) => `<span style="font-family:${MONO};font-weight:700;letter-spacing:0.5px">${esc(s)}</span>`

const NEVER_ASK = "Ortex will never ask you for your password or a code by phone, email or WhatsApp."

/**
 * The body of Supabase Auth's Magic Link template: the password reset code.
 * Signing in is by password only; signInWithOtp runs only for Forgot password.
 * Called with the template variables themselves ("{{ .Token }}", "{{ .Email }}"),
 * so the output is the template. The code's lifetime is Supabase's OTP expiry,
 * which this file cannot read, so the email states no number.
 */
export function resetCodeEmail(opts: { token: string; email: string }) {
  return shell(
    {
      title: "Your Ortex password reset code",
      preheader: `Your password reset code is ${opts.token}. Use it once, on the screen where you asked for it.`,
      label: "Password reset",
      art: ART.code,
      why: "You are receiving this because a password reset was requested for your Ortex account.",
      to: esc(opts.email),
    },
    `
    ${eyebrow("Password reset")}
    ${heading("Reset your password", `We received a request to reset the password for ${strong(esc(opts.email))}. Enter this code on the screen where you asked for it.`)}
    ${bigValue("Your one-time code", opts.token, "It works once, for a limited time. If it has expired, request a new one.", true)}
    ${section("Next steps")}
    ${steps([
      "Return to the Ortex console or the Ortex app.",
      "Enter the six-digit code shown above.",
      "Choose a new password of at least 8 characters that you do not use anywhere else.",
    ])}
    ${note(`${strong("Did not request this?")} You can safely ignore this email. Your password will not change, and the code expires on its own. Never share this code with anyone. ${NEVER_ASK}`)}`,
  )
}

/**
 * The email a new colleague receives when an admin creates their login.
 * Carries the temporary password because that is what was asked for; the
 * console and the phone make the person choose their own at the first sign-in
 * (migration 0088, must_change_password), and the email says so.
 */
export function inviteEmail(opts: {
  email: string
  password: string
  name?: string
  roleLabel: string
  modules: string[]
  url: string
}) {
  const name = firstName(opts.name)
  return shell(
    {
      title: "Your Ortex account is ready",
      preheader: `${name ? `${name}, your` : "Your"} Ortex account is ready. Your sign-in details are inside.`,
      label: "New account",
      art: ART.welcome,
      why: "You are receiving this because an administrator created an Ortex account for you.",
      to: esc(opts.email),
    },
    `
    ${eyebrow(`New account &middot; ${esc(opts.roleLabel)}`)}
    ${heading(
      `Welcome to Ortex${name ? `, ${name}` : ""}`,
      "Your account has been set up. Use the details below to sign in to the Ortex console in your browser, or to the Ortex app on your phone.",
    )}
    ${rows([
      ["Email", esc(opts.email)],
      ["Temporary password", mono(opts.password)],
    ], SP.m)}
    ${small("Passwords are case sensitive. Enter it exactly as shown.", SP.xs)}
    ${buttons([{ label: "Sign in to Ortex", url: opts.url }])}
    ${small(`Or copy this address into your browser: ${link(opts.url)}`, SP.xs)}
    ${section("Getting started")}
    ${steps([
      "Sign in with your email address and the temporary password.",
      `${strong("Set your own password")} when prompted. This happens straight away, and it must be at least 8 characters.`,
      "Delete this email once you have signed in, so the temporary password is not left in your inbox.",
    ])}
    ${section("Your access")}
    ${para(opts.modules.length ? opts.modules.map((m) => esc(m)).join(" &middot; ") : "The dashboard for now. An administrator can give you more access.")}
    ${small("Use this account only for your work at the company and keep your password to yourself. What you can see depends on your role, and changes you make are recorded.", SP.s)}
    ${note(`${strong("Not expecting this email?")} Please tell the person who manages Ortex at your company, so the account can be removed. ${NEVER_ASK}`)}`,
  )
}

/**
 * Sent when an admin resets someone's password from the Users page. An
 * unrequested reset is the one email that should make a person suspicious, so
 * it says exactly what to do if it was not expected.
 */
export function passwordResetEmail(opts: {
  email: string
  password: string
  name?: string
  url: string
}) {
  const name = firstName(opts.name)
  return shell(
    {
      title: "Your Ortex password was reset",
      preheader: "An administrator set a new temporary password on your Ortex account.",
      label: "Password reset",
      art: ART.reset,
      why: "You are receiving this because an administrator reset the password on your Ortex account.",
      to: esc(opts.email),
    },
    `
    ${eyebrow("Security notice")}
    ${heading(
      "Your password has been reset",
      `${name ? `Hi ${name}, an` : "An"} administrator has set a new temporary password on your Ortex account. Your previous password no longer works.`,
    )}
    ${rows([
      ["Email", esc(opts.email)],
      ["Temporary password", mono(opts.password)],
    ], SP.m)}
    ${small("Passwords are case sensitive. Enter it exactly as shown.", SP.xs)}
    ${buttons([{ label: "Sign in to Ortex", url: opts.url }])}
    ${section("Next steps")}
    ${steps([
      "Sign in with the temporary password.",
      `${strong("Set your own password")} when prompted. This happens straight away.`,
      "Delete this email once you have signed in.",
    ])}
    ${note(`${strong("Did not expect this?")} Contact the person who manages Ortex at your company straight away, so they can check your account. ${NEVER_ASK}`)}`,
  )
}

/**
 * A new lead, for the people who follow them up. Not sent yet: wired in once
 * the owner decides who gets it and how often (push-notify is the place, and
 * the source should go through sourceLabel() there).
 */
export function newLeadEmail(opts: {
  to: string
  name?: string
  company?: string
  phone?: string
  email?: string
  city?: string
  product?: string
  quantity?: string | number
  source: string
  message?: string
  receivedAt: string
  leadUrl: string
}) {
  const who = esc(opts.name?.trim() || opts.company?.trim() || "A new customer")
  const product = opts.product?.trim()
  const want = product ? `${opts.quantity ? `${esc(String(opts.quantity))} ` : ""}${esc(product)}` : "a quotation"
  const national = tenDigits(opts.phone || "")
  const callable = national.length === 10
  const actions = [{ label: "Open lead", url: opts.leadUrl }]
  if (callable) {
    actions.push({ label: "Call", url: `tel:+91${national}` })
    actions.push({ label: "WhatsApp", url: `https://wa.me/91${national}` })
  }
  const message = opts.message?.trim()

  return shell(
    {
      title: `New lead: ${who}`,
      preheader: `${who} is asking about ${want}. Reply while the enquiry is fresh.`,
      label: "New lead",
      art: ART.lead,
      why: "You are receiving this because you follow up new Ortex leads.",
      to: esc(opts.to),
    },
    `
    ${eyebrow(`${esc(opts.source)} &middot; ${esc(opts.receivedAt)}`)}
    ${heading(`${who} is asking about ${want}`, "A new enquiry has arrived. Please get in touch soon, while the requirement is fresh, and log the outcome in Ortex.")}
    ${buttons(actions)}
    ${section("Requirement")}
    ${rows([
      ["Product", product ? esc(product) : undefined],
      ["Quantity", opts.quantity ? esc(String(opts.quantity)) : undefined],
    ])}
    ${message ? `
    <tr><td class="ox-x" style="${X};padding-top:${SP.s}px">
      <table ${TABLE}><tr>
        <td style="border-left:3px solid ${ACCENT};padding:2px 0 2px ${SP.s}px;font-family:${FONT};font-size:16px;line-height:26px;color:${BODY}">
          ${esc(message).replace(/\n/g, "<br>")}
        </td>
      </tr></table>
    </td></tr>` : ""}
    ${section("Contact details")}
    ${rows([
      ["Name", opts.name?.trim() ? esc(opts.name.trim()) : undefined],
      ["Company", opts.company?.trim() ? esc(opts.company.trim()) : undefined],
      ["Phone", opts.phone?.trim() ? (callable ? valueLink(`tel:+91${national}`, opts.phone.trim()) : esc(opts.phone.trim())) : undefined],
      ["Email", opts.email?.trim() ? valueLink(`mailto:${opts.email.trim()}`, opts.email.trim()) : undefined],
      ["City", opts.city?.trim() ? esc(opts.city.trim()) : undefined],
    ])}
    ${note(`${strong("Confidential.")} This email contains a customer's personal details. Use them only to answer this enquiry, and do not forward them outside the company. The message is shown as the customer typed it: confirm any price or date in Ortex before you commit to it.`)}`,
  )
}

type DocLine = { description: string; quantity: number | string; rate: string; total: string }
type DocTotals = { taxable: string; tax: [string, string][]; grandTotal: string }

const items = (lines: DocLine[]) => `
  <tr><td class="ox-x" style="${X};padding-top:${SP.s}px">
    <table ${TABLE} style="border-top:1px solid ${LINE}">
      ${lines.map((l) => `
      <tr>
        <td valign="top" style="padding:14px ${SP.s}px 14px 0;border-bottom:1px solid ${LINE};font-family:${FONT}">
          <div style="font-size:15px;line-height:22px;font-weight:600;color:${INK}">${esc(l.description)}</div>
          <div style="margin-top:2px;font-size:14px;line-height:20px;color:${MUTED}">${esc(String(l.quantity))} &times; ${esc(l.rate)}</div>
        </td>
        <td valign="top" align="right" style="padding:14px 0;border-bottom:1px solid ${LINE};font-family:${FONT};font-size:15px;
                   line-height:22px;font-weight:600;color:${INK};white-space:nowrap;font-variant-numeric:tabular-nums">${esc(l.total)}</td>
      </tr>`).join("")}
    </table>
  </td></tr>`

const totals = (t: DocTotals) => `
  <tr><td class="ox-x" style="${X};padding-top:${SP.xs}px">
    <table ${TABLE}>
      ${([[t.tax.length ? "Taxable value" : "Subtotal", t.taxable], ...t.tax] as [string, string][]).map(([k, v]) => `
      <tr>
        <td style="padding:6px 0;font-family:${FONT};font-size:15px;line-height:22px;color:${MUTED}">${esc(k)}</td>
        <td align="right" style="padding:6px 0;font-family:${FONT};font-size:15px;line-height:22px;color:${BODY};font-variant-numeric:tabular-nums;white-space:nowrap">${esc(v)}</td>
      </tr>`).join("")}
      <tr>
        <td style="padding:${SP.s}px 0 0 0;border-top:2px solid ${ACCENT};font-family:${FONT};font-size:18px;line-height:26px;font-weight:700;color:${INK}">Grand total</td>
        <td align="right" style="padding:${SP.s}px 0 0 0;border-top:2px solid ${ACCENT};font-family:${FONT};font-size:22px;line-height:28px;
                   font-weight:800;color:${INK};font-variant-numeric:tabular-nums;white-space:nowrap">${esc(t.grandTotal)}</td>
      </tr>
    </table>
  </td></tr>`

/** The company's saved terms, one paragraph per line, small and readable. */
const termsList = (text: string) => `
  <tr><td class="ox-x" style="${X};padding-top:${SP.xs}px;font-family:${FONT};font-size:14px;line-height:21px;color:${BODY}">
    ${text.split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => `<p style="margin:0 0 ${SP.xs}px 0">${esc(l)}</p>`).join("")}
  </td></tr>`

/**
 * A new invoice, for the company's own records (the Control centre recipient).
 * Design only: the console still sends a plain-text notice from the browser
 * (src/services/notify.js) until that moves to a function.
 */
export function invoiceNoticeEmail(opts: {
  to: string
  number: string
  issueDate: string
  dueDate?: string
  customer: string
  contact?: string
  gstin?: string
  lines: DocLine[]
  totals: DocTotals
  url: string
  sender?: Sender
}) {
  const s = opts.sender || ORTEX
  return shell(
    {
      title: `Invoice ${esc(opts.number)} issued`,
      preheader: `${esc(opts.number)} for ${esc(opts.customer)}: ${esc(opts.totals.grandTotal)}${opts.dueDate ? `, due ${esc(opts.dueDate)}` : ""}.`,
      label: "Invoice issued",
      art: ART.invoice,
      why: `You are receiving this because you get a copy of every invoice ${esc(s.name)} issues.`,
      to: esc(opts.to),
      sender: s,
    },
    `
    ${eyebrow(`Invoice ${esc(opts.number)} &middot; ${esc(opts.issueDate)}`)}
    ${heading(`Invoice issued to ${esc(opts.customer)}`)}
    ${bigValue("Amount due", esc(opts.totals.grandTotal), opts.dueDate ? `Payment due by ${esc(opts.dueDate)}` : undefined)}
    ${buttons([{ label: "View invoice", url: opts.url }])}
    ${section("Billed to")}
    ${rows([
      ["Customer", esc(opts.customer)],
      ["Contact", opts.contact ? esc(opts.contact) : undefined],
      ["GSTIN", opts.gstin ? mono(opts.gstin) : undefined],
      ["Invoice date", esc(opts.issueDate)],
      ["Due date", opts.dueDate ? esc(opts.dueDate) : undefined],
    ])}
    ${section(`Items (${opts.lines.length})`)}
    ${items(opts.lines)}
    ${totals(opts.totals)}
    ${note(`${strong("For internal use.")} This summary is not the tax invoice. Open the invoice and choose Preview to print it or send the PDF to the customer. It contains customer details, so do not forward it outside the company.`)}`,
  )
}

/**
 * A quotation for the customer, from the quotation's OWN company. Design only.
 * Says what the printed proforma says (DocumentSheet.jsx) and lists the
 * company's saved terms (settings quotation.terms); when wired, send it with
 * Reply-To set to the company's sales email, and add the mail provider to the
 * website's Privacy Policy processor list.
 */
export function quotationEmail(opts: {
  to: string
  number: string
  issueDate: string
  validUntil?: string
  paymentTerms?: string
  customerName?: string
  lines: DocLine[]
  totals: DocTotals
  terms?: string
  notes?: string
  sender?: Sender
}) {
  const s = opts.sender || ORTEX
  const name = firstName(opts.customerName)
  const phone = s.phone ? tenDigits(s.phone) : ""
  const taxed = opts.totals.tax.length > 0
  return shell(
    {
      title: `Quotation ${esc(opts.number)} from ${esc(s.name)}`,
      preheader: `Quotation ${esc(opts.number)}: ${esc(opts.totals.grandTotal)}${opts.validUntil ? `, valid until ${esc(opts.validUntil)}` : ""}.`,
      label: "Quotation",
      art: ART.quote,
      why: `You are receiving this because you asked ${esc(s.name)} for a quotation.`,
      to: esc(opts.to),
      sender: s,
      replyable: true,
    },
    `
    ${eyebrow(`Quotation ${esc(opts.number)} &middot; ${esc(opts.issueDate)}`)}
    ${heading(
      "Your quotation",
      `${name ? `Dear ${name}, thank` : "Thank"} you for your enquiry. Please find our quotation below. To confirm the order, reply to this email, message us on WhatsApp or call us.`,
    )}
    ${bigValue(taxed ? "Grand total, including GST" : "Grand total", esc(opts.totals.grandTotal), opts.validUntil ? `Valid until ${esc(opts.validUntil)}` : undefined)}
    ${phone.length === 10 ? buttons([
      { label: "Confirm on WhatsApp", url: `https://wa.me/91${phone}?text=${encodeURIComponent(`Hello, I would like to confirm quotation ${opts.number}.`)}` },
      { label: "Call us", url: `tel:+91${phone}` },
    ]) : ""}
    ${section(`Items (${opts.lines.length})`)}
    ${items(opts.lines)}
    ${totals(opts.totals)}
    ${section("Details")}
    ${rows([
      ["Quotation no.", esc(opts.number)],
      ["Date", esc(opts.issueDate)],
      ["Valid until", opts.validUntil ? esc(opts.validUntil) : undefined],
      ["Payment terms", opts.paymentTerms ? esc(opts.paymentTerms) : undefined],
      ["Supplier", esc(s.legalName || s.name)],
      ["Supplier GSTIN", s.gstin ? mono(s.gstin) : undefined],
    ])}
    ${opts.notes?.trim() ? `${section("Notes")}${para(esc(opts.notes.trim()).replace(/\n/g, "<br>"))}` : ""}
    ${opts.terms?.trim() ? `${section("Terms and conditions")}${termsList(opts.terms)}` : ""}
    ${note("This is a proforma quotation, not a tax invoice. No input tax credit can be claimed on it. A tax invoice is issued at dispatch.", SP.m)}`,
  )
}

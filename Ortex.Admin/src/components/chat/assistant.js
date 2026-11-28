import { canAccess } from "../../data/domain/modules"
import { RELEASES } from "../../data/domain/whatsNew"

// Anu in TEAM CHAT answers from rules and data (anuEngine.js), never a model.
// This file holds what she knows that is not in the database: how to do things
// in the console (HELP) and what changed in it (whatsNew.js).

// Help articles. `module` gates an article the same way the sidebar does, so
// Anu never explains a page the person cannot open. Keep the wording in step
// with the real buttons when a page changes.
export const HELP = [
  { id: "quotation-new", module: "quotations", path: "/quotations", title: "Create a quotation",
    steps: ["Open Quotations in the sidebar and press New quotation.", "Pick the customer (or create one from the picker), then add line items. Choosing a product fills its rate, HSN and GST and lifts the quantity to its minimum order.", "Set the place of supply: it decides CGST and SGST versus IGST.", "Save. The live preview on the right is exactly what the customer will see."] },
  { id: "quotation-share", module: "quotations", path: "/quotations", title: "Send a quotation on WhatsApp or as a PDF",
    steps: ["Open the quotation from the list and press Send.", "Pick WhatsApp or Email, check the message, then press Send on WhatsApp or Send email. Download PDF saves it to attach yourself.", "Sending a draft marks it as sent."] },
  { id: "quotation-invoice", module: "invoices", path: "/quotations", title: "Turn an accepted quotation into an invoice",
    steps: ["Open the quotation and press Convert to invoice.", "Check the invoice number, dates and lines, then save it under Billing, Invoices."] },
  { id: "invoice-new", module: "invoices", path: "/billing?tab=invoices", title: "Create an invoice",
    steps: ["Open Billing, Invoices and press New invoice.", "Pick the customer and add the lines, exactly as for a quotation.", "Admins can bring in invoices, receipts, payouts, customers and stock items from TallyPrime XML with Import from Tally at the top of Billing."] },
  { id: "payment", module: "payments", path: "/billing?tab=payments", title: "Record a payment",
    steps: ["Open Billing, Payments and press Record payment (or Record payout for money paid out). From an open invoice, press Record payment at the top.", "Drop, paste or click to add a UPI or bank screenshot: it is read on your computer and fills the amount, date, method, reference and payer, each marked with a sparkle. Check them; the X removes the screenshot and what it filled.", "Enter or check the Amount, Received from, Date, Method and Reference, and pick the Invoice it pays if it is not already chosen.", "Press Save. The invoice's balance and status update by themselves."] },
  { id: "enquiries", module: "enquiries", path: "/crm?tab=enquiries", title: "Work a website enquiry",
    steps: ["Open Leads in the sidebar. New enquiries from the website and the quote calculator arrive at the top.", "Open one: the advice at the top says what to ask before you call.", "Move its status as you go (contacted, qualified, quoted) and press Create quotation when they are ready for a price."] },
  { id: "voice", module: "voice-leads", path: "/crm?tab=voice", title: "Return a call Alisha took on the website",
    steps: ["Open Leads, Voice calls. Each row is one caller, however many times Alisha saved their details.", "Open it to read what they asked for, play the recording and call them back from the drawer."] },
  { id: "customer", module: "customers", path: "/customers", title: "Add or find a customer",
    steps: ["Open Customers and press New customer, or search by name, company, phone or GSTIN.", "Website enquiries and Alisha's calls also become customers automatically."] },
  { id: "product", module: "products", path: "/catalog?tab=products", title: "Add a product or import many",
    steps: ["Open Products & work under Catalogue and press New product for one.", "For many, use Import: download the template, fill it (photos can be pasted into the sheet) and upload it back.", "A product shows on the website unless you switch website visibility off."] },
  { id: "attendance", module: "attendance", path: "/attendance", title: "Mark attendance",
    steps: ["Attendance is marked in the Ortex phone app, not on the web: open the app and scan the QR code on the office screen.", "Field staff check in from the app without a code.", "Your own days are under My records, My attendance. A missed check-out is fixed with a correction request from the phone app."] },
  { id: "leave", module: "attendance", path: "/my-records?tab=leave", title: "Apply for leave",
    steps: ["Open My records, My leave and press Apply for leave.", "Pick the leave type and dates. Weekly offs and holidays are not counted.", "An admin approves it; you see the decision there and on your phone."] },
  { id: "payslips", module: "payslips", path: "/my-records?tab=payslips", title: "See your payslips",
    steps: ["Open My records, My payslips. A payslip appears once that month's pay run is marked paid."] },
  { id: "marketing", module: "social", path: "/marketing", title: "See our posts, DMs and follow-ups",
    steps: ["Open Marketing in the sidebar. It shows what the marketing team has posted and scheduled on Instagram and LinkedIn, the DMs and comments sent, and the follow-ups.", "Posts, DMs, Comments and Follow-ups each have a tab; search and filter by platform.", "The page is read only. It fills in when the marketing machine runs its sync."] },
  { id: "users", module: "users", path: "/users", title: "Add a user or change their access",
    steps: ["Open Users and press Add user: set their email, a starting password and their role. They can be emailed their sign-in details.", "A role decides their pages; extra pages can be ticked for one person.", "Deactivating a user signs them out everywhere."] },
  { id: "chat", module: "chat", path: "/chat", title: "Use Team chat",
    steps: ["Open Team chat in the sidebar. Press the pencil to message a colleague or make a group.", "Enter sends, Shift and Enter adds a new line. Attach photos and files with the paperclip.", "Two blue ticks mean everyone in the chat has read it. Point at a message (on a phone the buttons are always shown) to reply to it; your own can also be edited for 15 minutes or deleted for everyone.", "Chats are private to their members; admins cannot read them."] },
  { id: "teams", module: "chat", path: "/chat", title: "Team channels and Alisha's updates",
    steps: ["Every team has a channel in Team chat (Sales team, Accounts team, Staff, Management, Everyone). You are added to your team automatically; admins are in all of them.", "Alisha posts each team's daily update in the morning and the attendance status after check-in time and again in the evening.", "To reach another team, ask Alisha: tell accounts that INV-12 is paid. She shows it to you first and sends it when you press Send. Only admins can post to Everyone."] },
  { id: "ask-anu", module: "chat", path: "/chat", title: "What you can ask Alisha",
    steps: ["Alisha reads the database directly, so her answers are always current: what needs my attention today, who is not in today, daily update for sales, quotations for Sharma, new leads this week, customer 9876543210, price of satin lanyard, sales this month, what's new.", "She only reads. To change something, open the record from the card under her answer."] },
  { id: "search", module: "dashboard", path: "/", title: "Find anything fast",
    steps: ["Press Ctrl K (Cmd K on a Mac) anywhere for search across customers, enquiries, calls, quotations, invoices and products.", "Press Ctrl J to talk to Alisha by voice."] },
]

export function helpFor(topic, profile) {
  const words = String(topic || "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2)
  const visible = HELP.filter((a) => canAccess(profile, a.module))
  const scored = visible
    .map((a) => {
      const hay = `${a.title} ${a.steps.join(" ")} ${a.id}`.toLowerCase()
      return { a, score: words.reduce((n, w) => n + (hay.includes(w) ? (a.title.toLowerCase().includes(w) ? 3 : 1) : 0), 0) }
    })
    .filter((x) => x.score > 0)
    .sort((x, y) => y.score - x.score)
    .slice(0, 2)
    .map((x) => x.a)
  return {
    ok: true,
    articles: scored.map(({ title, steps, path }) => ({ title, steps, page: path })),
    other_topics: scored.length ? undefined : visible.map((a) => a.title),
    next: scored.length ? "Explain the steps briefly in your own words. The page link is shown to them as a card." : "Nothing matched. Offer the closest of other_topics, or say an admin can help.",
  }
}

export function whatsNew(count = 1) {
  const n = Math.min(3, Math.max(1, Number(count) || 1))
  return {
    ok: true,
    releases: RELEASES.slice(0, n).map((r) => ({
      version: r.version, date: r.date, title: r.title, summary: r.summary,
      items: (r.items || []).map((i) => `${i.kind}: ${i.title}. ${i.detail}`),
    })),
  }
}

// Release notes for the console, newest first, rendered by pages/WhatsNew.jsx.
//
// Written for the people who use the console, not for developers: say what
// changed and what it means for their day, in a sentence or two. Add a release
// at the TOP when you bump package.json. `version` is optional because the
// early releases shipped before the console carried a real version number.
// The phone keeps its own list (Ortex.Mobile/src/constants/whatsNew.ts).
//
// `kind` is one of "new" | "improved" | "fixed".

export const RELEASES = [
  {
    id: "1.72.1",
    version: "1.72.1",
    date: "2027-01-02",
    title: "Quicker saves and a faster start",
    items: [
      { kind: "improved", title: "Quotations, invoices and payments save quicker", detail: "The console no longer asks the server the same question twice while you wait." },
      { kind: "improved", title: "The console opens with less to download", detail: "Icon styles nobody sees are no longer downloaded, which helps most on a phone connection." },
      { kind: "improved", title: "Orty answers from what is already loaded", detail: "Questions about leads, quotations and customers fetch only what changed." },
    ],
  },
  {
    id: "1.72.0",
    version: "1.72.0",
    date: "2027-01-01",
    title: "Clearer lists and figures on laptops and tablets",
    items: [
      { kind: "improved", title: "Quick actions are always in view", detail: "Call, WhatsApp and the other buttons stay at the right of every list. On a smaller screen a list shows the columns that matter most; open a record for the rest." },
      { kind: "improved", title: "Figures you can read in full", detail: "The figures at the top of each page no longer cut off their amounts or names on a laptop or tablet." },
      { kind: "improved", title: "Roomier quotation and invoice lines", detail: "Where space is tight, the item's name takes its own row and the quantity, rate, discount and GST sit under it." },
      { kind: "fixed", title: "Tidier headers and settings", detail: "Customer and lead details show in full, the deal strip fits a laptop, and the company preview in Control centre no longer overlaps." },
    ],
  },
  {
    id: "1.71.0",
    version: "1.71.0",
    date: "2027-01-01",
    title: "The console, redrawn for your phone",
    items: [
      { kind: "new", title: "A bottom bar on the phone", detail: "Your everyday pages sit at the bottom of the screen, with New in the middle. Menu opens every other page, your profile and Sign out." },
      { kind: "new", title: "Back works like an app", detail: "The header shows the page and a Back button. Your phone's own Back closes an open menu or form first, and asks before unsaved work is lost." },
      { kind: "improved", title: "Menus, pickers and forms slide up", detail: "On a phone they open from the bottom of the screen at full width. Pull a form down by its title to close it." },
      { kind: "improved", title: "Quotation and invoice lines fit the screen", detail: "Each item is a card with its quantity, rate, discount, GST and amount, so nothing is hidden to the side. Other lists show cards too." },
      { kind: "fixed", title: "Tabs and switches on touch screens", detail: "Tab names no longer print over each other, and on/off switches have their proper shape." },
      { kind: "fixed", title: "Deal strip and product panels", detail: "The lead, quotation, invoice and payment strip always shows every number. Product, category and work photo panels fit a phone screen." },
    ],
  },
  {
    id: "1.70.1",
    version: "1.70.1",
    date: "2026-12-31",
    title: "Terms line up on the PDF",
    items: [
      { kind: "fixed", title: "Terms and conditions start at the left edge", detail: "On quotations and invoices every term, wrapped lines too, starts directly under its heading." },
    ],
  },
  {
    id: "1.70.0",
    version: "1.70.0",
    date: "2026-12-31",
    title: "See who added a user",
    items: [
      { kind: "new", title: "Access history on every user", detail: "Open a person in Users to see who added them, and who changed their role, modules, companies or sign-in, with the date and what changed. It starts now: earlier changes were not recorded." },
      { kind: "improved", title: "One look for every label", detail: "Status and tag labels are the same shape and size on every page." },
      { kind: "fixed", title: "The invoice email opens the invoice", detail: "The link in the invoice copy opens that invoice, not the list." },
    ],
  },
  {
    id: "1.69.0",
    version: "1.69.0",
    date: "2026-12-31",
    title: "Every record has its own link",
    items: [
      { kind: "new", title: "A link for every record", detail: "Quotations, invoices, payments, products, categories, work photos and Alisha's calls each open at their own address. Refresh keeps you there, Back returns to the list, and Ctrl-click opens one in a new tab. A link shows no name, number or amount, and only works for someone who may see the record." },
      { kind: "fixed", title: "Refreshing a lead or customer page", detail: "Refreshing one, or opening it from an email or a phone notification, showed a blank page." },
      { kind: "improved", title: "Back asks before losing your changes", detail: "Leaving an invoice or a customer with unsaved changes asks first, also with the browser's Back button, search and the New menu." },
      { kind: "fixed", title: "A failed load says so", detail: "When a list cannot be read it says it could not be loaded, with Try again. It used to look empty, or show ₹0." },
      { kind: "improved", title: "Easier to read", detail: "Amber, green, red and blue wording is darker, every page title is the same size, and Quick actions fit on a laptop screen without scrolling." },
      { kind: "fixed", title: "Search finds a record straight away", detail: "Searching just after opening a page could say No matches for a record that exists." },
      { kind: "fixed", title: "Several people saving one record", detail: "Saves made at the same moment wait their turn, so each person's change is kept." },
    ],
  },
  {
    id: "1.67.3",
    version: "1.67.3",
    date: "2026-12-31",
    title: "A Dashboard for your job",
    items: [
      { kind: "improved", title: "Each role sees its own work", detail: "Accounts get payments to chase, cash flow, payroll and the team's attendance. Staff get their own attendance, leave and payslips. Sales no longer see cards they cannot open." },
      { kind: "fixed", title: "Late payments never drop off", detail: "An invoice more than 30 days late stays in Follow-ups until it is paid. It used to move to Gone cold, out of the Dashboard." },
      { kind: "fixed", title: "Open quotations means waiting for the customer", detail: "Only quotations sent and still valid are counted. Drafts are shown as drafts to send, and lapsed ones stay in Follow-ups to extend or revise." },
      { kind: "improved", title: "A fair comparison early in the month", detail: "This month is compared with the same days of last month, not the whole of it." },
      { kind: "fixed", title: "Pay runs waiting for approval show up", detail: "Whoever can approve one sees it in Needs you today." },
    ],
  },
  {
    id: "1.67.2",
    version: "1.67.2",
    date: "2026-12-31",
    title: "Safer money, payroll and follow-ups",
    items: [
      { kind: "fixed", title: "Two people can work on one record", detail: "When two people save different details of the same lead, quotation or customer, both changes are kept. Undo takes back only your own entry." },
      { kind: "fixed", title: "Tally invoices keep Tally's total", detail: "Correcting a note or an HSN on an invoice imported from Tally no longer changes its total. A receipt links only to an invoice of the same party, and a voucher cancelled in Tally is pointed out in the import." },
      { kind: "fixed", title: "Numbers follow the document's date", detail: "An invoice or quotation dated in March takes that financial year's number, even when you make it in April. A company with no GSTIN can no longer turn a quotation that charges GST into an invoice." },
      { kind: "fixed", title: "The bank file lists only bank payments", detail: "People paid by cash or cheque, or with no account saved, are left out of the bank file, and you are told who they are." },
      { kind: "fixed", title: "Extending a lapsed quotation works", detail: "The new validity counts from today, so the quotation is open again." },
      { kind: "improved", title: "Fairer attendance and leave", detail: "Half a day of unpaid leave with the other half worked is half a day's pay. Switching off Always present keeps the days already marked. Sundays before joining or after leaving are not paid. New joiners get casual and sick leave at once, for the months left in the year, and a holiday inside approved leave gives the day back." },
      { kind: "improved", title: "Withheld salaries are shown apart", detail: "A pay run's gross, deductions and net pay count only what is being paid. A withheld salary has its own figure and joins the net pay when it is released." },
      { kind: "improved", title: "Easier on a phone", detail: "The Control centre shows the section you are in, and the stages on a lead no longer overlap. Fields carry their names for screen readers." },
    ],
  },
  {
    id: "1.67.1",
    version: "1.67.1",
    date: "2026-12-19",
    title: "Emails in a card",
    items: [
      { kind: "improved", title: "A neat outline on every email", detail: "Every email from Ortex (leads, quotations, invoice copies, welcome, password and reset code) now sits in a card with a light border and rounded corners, on a computer and on a phone." },
    ],
  },
  {
    id: "1.67.0",
    version: "1.67.0",
    date: "2026-12-19",
    title: "One look everywhere",
    items: [
      { kind: "improved", title: "Questions asked in the console's own box", detail: "\"Delete this?\", \"Discard your changes?\" and \"Leave without saving?\" now open in the console's own window, with a red button named for what it does (Delete, Discard, Leave) and Cancel beside it, instead of the browser's grey pop-up. Escape or Cancel always leaves things as they were." },
      { kind: "improved", title: "Every button, field and menu matches", detail: "Links, small buttons, menus, chips, day cells, search boxes and key labels on every screen are now the same shared pieces, so they look and behave alike: the same hover, the same focus ring for keyboard users, the same disabled look." },
      { kind: "improved", title: "Components page shows every piece", detail: "For the Owner: the Components page now shows every new piece with all its states, and its Custom list shows that no screen draws its own controls any more." },
    ],
  },
  {
    id: "1.66.0",
    version: "1.66.0",
    date: "2026-12-19",
    title: "Emails that look like Ortex",
    items: [
      { kind: "new", title: "An email for every new lead", detail: "Every new enquiry or Alisha call now sends an email to the address in Control centre, Notifications, as it arrives. It shows what they want, their message and their details, with Open lead, Call and WhatsApp buttons. Switch it off there if you do not want it." },
      { kind: "improved", title: "Quotations and invoice copies are sent for you", detail: "Sending a quotation by email, and the copy of each new invoice, now go out from Ortex's own mail server in the new Ortex design, with the items, the GST and your terms. Your mail app opens only if the server cannot send." },
      { kind: "improved", title: "New design for every email", detail: "Welcome, password and reset code emails have a new Ortex blue design that reads well on a phone, with your company details and the privacy and terms links at the foot." },
      { kind: "new", title: "Send a test email", detail: "Control centre, Notifications has a Send a test email button that sends a sample to you, so you can check that email is working." },
    ],
  },
  {
    id: "1.65.0",
    version: "1.65.0",
    date: "2026-12-19",
    title: "Components page for the Owner",
    items: [
      { kind: "new", title: "Every building block on one page", detail: "The Owner's account menu has a new Components page. It shows every shared button, field, card, badge, menu, chart and icon the console is made of, working, with the file where each one is changed and how many places use it. Change a piece there and every screen that uses it changes too. Pieces that some screens still draw on their own are marked." },
    ],
  },
  {
    id: "1.64.2",
    version: "1.64.2",
    date: "2026-12-15",
    title: "Tidier lists",
    items: [
      { kind: "fixed", title: "Follow-ups line up", detail: "In the Follow-ups list the amounts, due dates and buttons now sit in the same place on every row. Payment rows used to sit a little to the right of quotation rows." },
      { kind: "improved", title: "Same buttons everywhere", detail: "Call, WhatsApp, Email and the star on the lead page and in the quotation editor are now the same size and look as everywhere else in the console." },
      { kind: "fixed", title: "Welcome and password emails open the console", detail: "The link in a new user's welcome email and in a password reset email now opens the console at ortex-admin.vercel.app. It used to point at an address that did not open." },
    ],
  },
  {
    id: "1.64.1",
    version: "1.64.1",
    date: "2026-12-15",
    title: "Opens faster",
    items: [
      { kind: "improved", title: "Pages open sooner", detail: "The console remembers who you are and how big each list was, so it asks the server for everything at once instead of one piece after another. Leads and customers, the two biggest lists, now arrive in one go." },
      { kind: "improved", title: "Lighter refreshes", detail: "When a list refreshes (every minute, or when you come back to the tab), only the records that changed are downloaded, not the whole list again." },
    ],
  },
  {
    id: "1.64.0",
    version: "1.64.0",
    date: "2026-12-15",
    title: "One follow-up history per customer",
    items: [
      { kind: "improved", title: "Leads and quotations share their follow-ups", detail: "A lead and the quotations made for that customer now show one follow-up history. Every call or message appears on both, marked with where it was logged, and the next follow-up is the same on both: whichever was decided last. Sending a quotation counts, so an old call date on the lead no longer outranks a quotation sent after it." },
      { kind: "improved", title: "Follow-ups: Mine, the whole month, clearer steps", detail: "Mine shows only the follow-ups you own, and is remembered. The calendar now shows dates set beyond this week. A lead whose quotation lapsed says Quotation lapsed, extend or revise it. An accepted quotation is overdue from the day after it was accepted until it is billed, and moving its follow-up now works. Sending a quotation clears a date set while it was a draft, so it is not overdue the moment it goes out." },
      { kind: "improved", title: "One reminder, not two", detail: "In the Follow-ups queue a customer waiting on a sent quotation is one row, not a lead row and a quotation row. A draft to send or an accepted quotation to bill still has its own row. Follow up on a quotation row logs the call with the full history." },
      { kind: "fixed", title: "HSN fills in by itself", detail: "A product with no HSN now takes its category's, so a quotation line picked from the catalogue no longer says HSN is missing. An older quotation or draft invoice whose line was left blank fills it from the product when you open it: save to keep it. The message now also says exactly what is missing and on which line, for example HSN code missing on lines 1 and 2." },
      { kind: "new", title: "HSN suggested from the name", detail: "Typing a product or category name fills a blank HSN code from a built-in list of the codes Ortex uses (Ceramic Mug 6912, Lanyard 6307 and so on), with what the code means under the field. Check it, and type your own whenever it is different." },
      { kind: "improved", title: "Closing a quotation closes the lead", detail: "Logging Order confirmed on a quotation also marks its lead won. Not interested or Wrong number marks the lead lost when the customer has no other open quotation. Undo puts both back." },
    ],
  },
  {
    id: "1.63.2",
    version: "1.63.2",
    date: "2026-12-15",
    title: "Same blue as the phone",
    items: [
      { kind: "improved", title: "One brand colour", detail: "Buttons, links and highlights in the console now use the same blue as the Ortex Sales phone app, so both look like one product. The Ortex logo is unchanged." },
      { kind: "improved", title: "Alisha and Orty by name", detail: "Calls from the website now show as Voice assistant (Alisha) in leads, customers and Insights, and Orty's daily team update counts Alisha's calls. The assistant in the console is Orty everywhere." },
    ],
  },
  {
    id: "1.63.1",
    version: "1.63.1",
    date: "2026-12-13",
    title: "Faster pages",
    items: [
      { kind: "improved", title: "Pages open faster", detail: "A list you have just seen shows at once and refreshes quietly, big lists load in less time, and the console refreshes every minute instead of every 30 seconds." },
      { kind: "improved", title: "Quicker start and updates", detail: "The notification bell and the assistant now load after the page is on screen, and the console downloads less again after each update." },
    ],
  },
  {
    id: "1.63.0",
    version: "1.63.0",
    date: "2026-12-13",
    title: "Follow-ups on a calendar",
    items: [
      { kind: "new", title: "Follow-ups calendar", detail: "Switch the Follow-ups queue between List and Calendar. Every follow-up sits on the day it is due. Tap a day and its follow-ups open in a panel on the right, where you can call, message, log or move them." },
      { kind: "improved", title: "Clearer follow-up cards", detail: "In the day panel each follow-up shows the name, the due time, the company, what to do and the amount, with Call, WhatsApp, Follow up and More in one row." },
    ],
  },
  {
    id: "1.62.0",
    version: "1.62.0",
    date: "2026-12-13",
    title: "Made for phones, and clearer forms",
    items: [
      { kind: "improved", title: "Lists on a phone", detail: "Leads, Quotations, Customers, Invoices, Payments and Products show one card per row on a phone, with the amount, status and Call or WhatsApp buttons, so nothing is cut off." },
      { kind: "improved", title: "Easier to tap", detail: "On a touch screen every button, tab and link is at least 40px tall, page buttons sit in a tidy grid, and figures no longer get cut short." },
      { kind: "improved", title: "Forms", detail: "Phone, email and amount fields open the right keyboard, the page no longer zooms in on an iPhone when you tap a field, and every field has a label." },
      { kind: "new", title: "Add user, step by step", detail: "Add user is now a side panel in plain steps: who they are, first sign-in, their job, companies and any extra access." },
      { kind: "new", title: "Follow-ups on quotations", detail: "Log a follow-up on a quotation like on a lead. Marking it won or lost updates the quotation too." },
      { kind: "improved", title: "Invoice and customer pages", detail: "The invoice page has the same header, figures and tabs as leads and quotations. Contact and GST on a customer is read-only until you press Edit." },
      { kind: "improved", title: "Terms and conditions", detail: "Terms are edited clause by clause, with suggested clauses and a clearer standard wording. Companies that already saved their own terms keep them." },
      { kind: "improved", title: "Import from Tally", detail: "Remove a file before importing, drag files in, and check them again after an import." },
      { kind: "improved", title: "New leads go to S L Thakur", detail: "A lead you add by hand is assigned to S L Thakur unless you change it." },
    ],
  },
  {
    id: "1.61.0",
    version: "1.61.0",
    date: "2026-12-13",
    title: "A product tour, a calmer look and a faster console",
    items: [
      { kind: "new", title: "Product tour", detail: "A short guided tour of the console shows where things are and what is new. It starts once after you sign in, and you can replay it any time from your account menu." },
      { kind: "improved", title: "Pipeline board", detail: "Each column shows the freshest leads first, long-cold leads wait at the bottom, and a Show more button replaces hundreds of cards at once." },
      { kind: "improved", title: "Notifications", detail: "Grouped by Today, Yesterday and Earlier, with filled tabs, a coloured edge on unread items and one-click mark as read." },
      { kind: "improved", title: "Record pages look alike", detail: "Customers, leads, quotations, invoices and users share one header, one row of figures and the same deal chain. Team chat now uses the whole screen." },
      { kind: "improved", title: "Smoother and faster", detail: "Pages fade in, scrolling eases, loading screens look like the page that is coming, and the console opens faster because the voice assistant loads only when you use it." },
    ],
  },
  {
    id: "1.60.0",
    version: "1.60.0",
    date: "2026-11-28",
    title: "IDs for every lead and customer, and smoother quote-to-cash",
    items: [
      {
        kind: "new",
        title: "A readable ID on every lead and customer",
        detail:
          "Leads now carry an ID like LD-2627-0001 and customers like CUS-00001, with their own prefix for each company. Existing ones have been numbered too. The ID shows under the name in the lists, on the customer page, in search and in the Excel exports.",
      },
      {
        kind: "improved",
        title: "Leads, quotations, invoices and payments stay in step",
        detail:
          "A lead now follows its quotation: sent moves it to Quoted, accepted or invoiced to Won. A quotation offers to link the customer's open lead. Cancelling or deleting an invoice reopens its quotation, and one quotation can have only one live invoice.",
      },
      {
        kind: "improved",
        title: "Safer invoicing",
        detail:
          "Only an accepted quotation turns into an invoice, and it is checked first. An invoice's total can no longer be cut below what was already received, and changing the customer or state on a paid invoice asks first.",
      },
      {
        kind: "improved",
        title: "Forms check what you type",
        detail:
          "New customer, new lead, company details, products, users and salary advances now say what is wrong beside the field, as you leave it. Phone numbers, emails, GSTIN, bank account, IFSC, UPI ID, HSN and amounts must be real values, and double-clicking Add no longer saves twice.",
      },
      {
        kind: "improved",
        title: "Calmer loading",
        detail: "Pages now show grey placeholder rows while they load instead of a spinner, so nothing jumps when the data arrives.",
      },
      {
        kind: "improved",
        title: "State is a list",
        detail: "A customer's state is now chosen from the GST state list instead of typed as a code.",
      },
    ],
  },
  {
    id: "1.59.0",
    version: "1.59.0",
    date: "2026-11-28",
    title: "Excel exports, Alisha and a safer sign-in",
    items: [
      {
        kind: "new",
        title: "Proper Excel files",
        detail:
          "Invoices, Quotations, Payments, Customers and Leads now export as formatted Excel files with a title block, totals, filter arrows, real dates and rupee amounts, and coloured statuses. They print neatly on A4.",
      },
      {
        kind: "new",
        title: "Choose your own password",
        detail:
          "When an Admin creates your login or resets your password, you pick your own password the first time you sign in. Passwords must now be at least 8 characters.",
      },
      {
        kind: "improved",
        title: "Anu is now Alisha",
        detail:
          "Our assistant is called Alisha everywhere in the console. You can still say Anu and she will answer.",
      },
      {
        kind: "fixed",
        title: "All quotations in one tap",
        detail: "The Quotations summary cards now include All quotations, so you can get back to the full list at once.",
      },
      {
        kind: "improved",
        title: "Tighter security",
        detail:
          "Customer artwork can be opened only by people who work on enquiries and quotations, the console is protected from being shown inside other sites, and calls placed by the Call agent are limited per person.",
      },
    ],
  },
  {
    id: "1.58.0",
    version: "1.58.0",
    date: "2026-10-26",
    title: "Safer, steadier and easier on a phone",
    items: [
      {
        kind: "improved",
        title: "Lists in a sensible order",
        detail:
          "Customers and products are listed A to Z, and leads, quotations, invoices and payments newest first. Customers, Leads and Quotations have a Sort menu, and the console remembers your choice for each list.",
      },
      {
        kind: "new",
        title: "Who made it and who changed it",
        detail:
          "Payments now show who recorded them, who last edited them and the full history, as customers, leads, quotations and invoices already did.",
      },
      {
        kind: "improved",
        title: "Clear messages instead of technical errors",
        detail:
          "When something cannot be saved, you now see a plain sentence saying why, not a database message. If a page fails to load after an update, the console offers Reload instead of a blank screen, and a slow connection no longer leaves Saving spinning for ever.",
      },
      {
        kind: "improved",
        title: "Your changes are protected",
        detail:
          "The invoice editor and the customer, category and user forms now ask before closing with unsaved changes. A payment larger than the invoice's due amount asks you to confirm, and the amount box refuses a minus sign or a mistyped number instead of changing it quietly.",
      },
      {
        kind: "fixed",
        title: "Works properly on a phone",
        detail:
          "Billing no longer slides sideways and the Record payment drawer fits the screen. The Dashboard fits a phone, a new quotation keeps its Create button at the bottom of the screen, and a very long name no longer pushes table columns off the page.",
      },
      {
        kind: "improved",
        title: "Each company has its own numbers",
        detail:
          "Aman, Medinetix and Nidhi get their own prefixes, for example AMN-2627-0001, so their invoices and quotations never look like Ortex's. Control centre, Documents checks any prefix you type: letters, numbers and hyphens only, and short enough for a GST invoice number.",
      },
      {
        kind: "improved",
        title: "Tighter access",
        detail:
          "Only the Super Admin can give someone payroll or leave-balance access, or manage a user who has it. Documents will not print while company details have failed to load, so a placeholder GSTIN can never reach a customer.",
      },
      {
        kind: "fixed",
        title: "IndiaMART removed",
        detail:
          "The unused IndiaMART connection, its Control centre cards and the IndiaMART product export are gone.",
      },
    ],
  },
  {
    id: "1.57.1",
    version: "1.57.1",
    date: "2026-10-17",
    title: "Lighter product photos",
    items: [
      {
        kind: "improved",
        title: "Photos are saved as WebP",
        detail:
          "Product, category and work photos you upload are now saved in WebP, about a third smaller than before at the same quality, so the website's catalogue pages open faster on a phone. Transparent PNGs keep their transparency. Nothing changes in how you add a photo.",
      },
    ],
  },
  {
    id: "1.57.0",
    version: "1.57.0",
    date: "2026-10-03",
    title: "A quicker way to build a quotation",
    items: [
      {
        kind: "improved",
        title: "One place to add items",
        detail:
          "Under the item table there is now a single Add item bar. Search the catalogue to bring in a product with its HSN, rate and GST, or type any name for something that is not in the catalogue. Press / anywhere on the page to jump to it. Each line takes one row, and its boxes look like plain text until you point at them.",
      },
      {
        kind: "new",
        title: "Save a custom item to the catalogue",
        detail:
          "If you quoted something that is not in the catalogue, Save to catalogue on that line keeps it as a draft product, with the HSN, rate and GST you typed, ready for next time. It is hidden from the website until someone publishes it. You need access to the Catalogue to see it.",
      },
      {
        kind: "improved",
        title: "Terms in a few clicks",
        detail:
          "Validity is 7, 15 or 30 days with one click, and the date the customer sees is shown under it. Payment terms have the usual choices as buttons, and Custom takes anything else. Terms and the note under the totals sit side by side as tabs, and Reset to my defaults puts your own wording back.",
      },
      {
        kind: "improved",
        title: "Totals and checks you can act on",
        detail:
          "The Totals card shows the amount each GST rate is charged on and your average discount. On a new quotation, Create and send, Create as draft and Preview sit right under the total. Ready to send lists everything still missing in one place, problems first, with a Fix or Review link that takes you to the field. Ctrl+S saves and Ctrl+Enter sends.",
      },
    ],
  },
  {
    id: "1.56.0",
    version: "1.56.0",
    date: "2026-09-30",
    title: "Tidier exports and a cleaner Control centre",
    items: [
      {
        kind: "improved",
        title: "One Export button on the Register",
        detail:
          "Four near-identical buttons sat in a row, and the only way to tell them apart was to read all four. One Export button now opens a short menu: Excel for this month, Excel for every month, then the two CSVs. While a workbook builds it says so, and counts the months as it goes.",
      },
      {
        kind: "improved",
        title: "Holidays live in one place",
        detail:
          "You could add a holiday from Attendance and again from the settings, which meant two lists to keep straight. Holidays are managed on Attendance, where the people who add them already work.",
      },
      {
        kind: "improved",
        title: "On duty",
        detail: "The status read \"On duty (field)\". It is now just \"On duty\", on screen and in the exports.",
      },
    ],
  },
  {
    id: "1.55.3",
    version: "1.55.3",
    date: "2026-09-30",
    title: "The same headings everywhere",
    items: [
      {
        kind: "fixed",
        title: "Modules & roles is grouped like the sidebar",
        detail:
          "A module sat under CRM on the Modules list and under Sales in the sidebar, and there was a System heading that no longer exists anywhere else. The headings now match, and the links that still pointed at the old Settings, Modules and payslip addresses were corrected.",
      },
    ],
  },
  {
    id: "1.55.2",
    version: "1.55.2",
    date: "2026-09-30",
    title: "Roles and People open again",
    items: [
      {
        kind: "fixed",
        title: "The Roles and People tabs in Modules & roles",
        detail:
          "Pressing Roles or People in the Control centre threw you back to Company instead of opening the tab. Moving Modules into the Control centre put two menus on the same address, and the tab was wiping the section out of it.",
      },
    ],
  },
  {
    id: "1.55.1",
    version: "1.55.1",
    date: "2026-09-30",
    title: "A quieter dashboard",
    items: [
      {
        kind: "improved",
        title: "The settings warning strip is gone",
        detail:
          "The Dashboard carried an orange strip telling the Super Admin the call agent was on Simulate. It said the same thing every day, nothing was broken, and it sat above the work. The Call agent page still says which provider it is using.",
      },
    ],
  },
  {
    id: "1.55.0",
    version: "1.55.0",
    date: "2026-09-30",
    title: "Everything in one place, and a tidier sidebar",
    items: [
      {
        kind: "new",
        title: "Control centre",
        detail:
          "Everything the Super Admin sets is now on one page. Company and document details, attendance and leave rules, payroll rules, who can open which module, connections and data used to be spread across four places, with a list of links at the bottom of Settings apologising for the other three. Old links still work.",
      },
      {
        kind: "improved",
        title: "Attendance, Payroll and My records are separate",
        detail:
          "They were three sections stacked inside one page, so looking for your own payslip took you through the whole company's register, and payroll (which has its own permission) hid inside a page called Attendance. Each is its own item in the sidebar now.",
      },
      {
        kind: "improved",
        title: "The sidebar groups things by what they are",
        detail:
          "The catalogue was filed under Marketing, next to the Instagram page. It now has its own heading. The call agent, Marketing and Insights sit together under Growth, because all three are about reaching people and seeing what came of it.",
      },
      {
        kind: "improved",
        title: "Insights is visible",
        detail: "It was reachable only from the Dashboard or by pressing Ctrl K. It is now in the sidebar under Growth, and it is one module instead of two.",
      },
    ],
  },
  {
    id: "1.54.0",
    version: "1.54.0",
    date: "2026-09-30",
    title: "Selfie attendance removed",
    items: [
      {
        kind: "improved",
        title: "No more empty camera boxes on attendance",
        detail:
          "Selfies stopped being taken in September, when scanning the code on the office screen replaced them. The console kept drawing an empty camera box on every punch and kept a setting for deleting old photos. All of it is gone, along with the last four photos on record.",
      },
      {
        kind: "improved",
        title: "Stations show where they are, not a fence",
        detail:
          "The radius slider and the blue circles on the station map are gone. Nobody has been measured against a location since codes replaced the geofence, so a circle on a map only looked like a rule that was still being enforced.",
      },
    ],
  },
  {
    id: "1.53.1",
    version: "1.53.1",
    date: "2026-09-30",
    title: "The attendance Excel file is readable",
    items: [
      {
        kind: "fixed",
        title: "Every column in the Excel export fits again",
        detail:
          "The day by day grid was squeezing the summary columns down to four characters, so the headings read \"R\", \"Ho\" and \"ay\" and the hours showed as ###. The summary and the grid are now separate sheets in the same file, each sized for what it holds.",
      },
      {
        kind: "improved",
        title: "Columns say what they are",
        detail:
          "The summary is headed Present, Half day, Missed punch, Hours worked and so on, with the short letter underneath, instead of single letters you had to hover to understand. Hours read as \"161.0 h\" and days as \"27.5 d\".",
      },
      {
        kind: "improved",
        title: "The month is easier to read",
        detail:
          "The day by day sheet now has a weekday letter over every date, greys the weekly offs and holidays, carries a key under the grid, and shows the hours worked when you hover a square.",
      },
    ],
  },
  {
    id: "1.53.0",
    version: "1.53.0",
    date: "2026-09-30",
    title: "Attendance timing, overtime and an Excel register",
    items: [
      {
        kind: "improved",
        title: "Check in from 8:30 AM, counted from the shift start",
        detail:
          "The gate opens earlier, at 8:30 AM. Coming in before the shift starts no longer adds to the hours: the day counts from the shift start, so nobody banks time by arriving early. The punch is still recorded at the minute it happened.",
      },
      {
        kind: "improved",
        title: "Forgetting to check out is an absence",
        detail:
          "A day that was never checked out used to sit in the register as a missed punch. It is now marked Absent, with the check-in time kept and \"Did not check out\" against it, and a correction is the way to fix it. There is no automatic clock-out any more: midnight is the only thing that closes a day.",
      },
      {
        kind: "improved",
        title: "Five corrections a month",
        detail: "Everyone may ask for up to five days to be corrected in a calendar month, up from three. The Super Admin can change the figure under Attendance, Settings.",
      },
      {
        kind: "new",
        title: "Always present, for people who do not punch",
        detail:
          "The Super Admin can tick someone as always present under Attendance, Settings, People. Their working days are marked P with the shift's hours, without scanning anything. Holidays and weekly offs are untouched.",
      },
      {
        kind: "new",
        title: "Overtime, for admins only",
        detail:
          "Time past the shift on a working day, and every minute worked on a holiday or a weekly off, is now recorded per day and totalled in the Register. Only admins can see it, on screen and in the exports.",
      },
      {
        kind: "new",
        title: "Attendance as an Excel workbook",
        detail:
          "Attendance, Register has two new buttons: this month as a formatted Excel file, or every month in one workbook with a sheet each. Both carry the summary, the day by day grid in colour and a legend.",
      },
    ],
  },
  {
    id: "1.52.0",
    version: "1.52.0",
    date: "2026-09-30",
    title: "Holidays, leave balances and Sunday work",
    items: [
      {
        kind: "new",
        title: "Holidays under Attendance, Team",
        detail: "Admins can now add, edit, switch off and remove holidays from Attendance, Team, Holidays. Before, only the Super Admin could.",
      },
      {
        kind: "improved",
        title: "Choose who manages holidays",
        detail: "Manage holidays is a module on the Modules page, so the Super Admin can take it off Admins, give it to a role or to one person, or hide it from someone.",
      },
      {
        kind: "new",
        title: "Choose who manages leave balances",
        detail:
          "Manage leave balances is a new module. Only the Super Admin has it until they tick the Admins who may. Balances can be added to, reduced or set to an exact figure, and any adjustment can be undone from the ledger, always with a note.",
      },
      {
        kind: "improved",
        title: "Working on a Sunday or holiday is extra time",
        detail:
          "Sunday stays the weekend. If someone comes in on a Sunday or a holiday, their check-in, check-out and hours are recorded, but the day stays a weekly off or holiday and is never marked absent or half day for leaving early.",
      },
    ],
  },
  {
    id: "1.51.0",
    version: "1.51.0",
    date: "2026-09-30",
    title: "Gate QR code for Admins, and hide per person",
    items: [
      {
        kind: "improved",
        title: "Admins can show the gate QR code",
        detail: "Every Admin now sees Attendance, QR code and the gate card on the Dashboard. The Super Admin can still take it away on Modules, Roles.",
      },
      {
        kind: "new",
        title: "Show or hide any module for one person",
        detail:
          "On Modules, People, untick a box to hide that module from that person, even when their role gives it. A shield marks what comes from the role.",
      },
    ],
  },
  {
    id: "1.50.0",
    version: "1.50.0",
    date: "2026-09-30",
    title: "One place for who opens what",
    items: [
      {
        kind: "new",
        title: "Modules page for the Super Admin",
        detail:
          "Admin, Modules brings module access together: switch a module off for the whole company, see who can open each one and why, and tick access for many people at once.",
      },
      {
        kind: "new",
        title: "Choose what Admins open",
        detail: "On Modules, Roles, the Admin column can now be unticked, so Admins stop reaching a module unless you give it to one of them on the People tab.",
      },
      {
        kind: "improved",
        title: "Roles and permissions moved",
        detail: "What each role can open is now on the Modules page instead of Users. Old links still land in the right place.",
      },
    ],
  },
  {
    id: "1.49.1",
    version: "1.49.1",
    date: "2026-09-30",
    title: "Holidays on My leave",
    items: [
      {
        kind: "improved",
        title: "Everyone sees the coming holidays",
        detail: "My leave now lists the next holidays beside your requests, so you can plan leave around them whatever your role.",
      },
    ],
  },
  {
    id: "1.49.0",
    version: "1.49.0",
    date: "2026-09-27",
    title: "Attendance and pay, together",
    items: [
      {
        kind: "improved",
        title: "Attendance, payslips and payroll in one place",
        detail:
          "The sidebar's Attendance is now Attendance & pay, grouped into My records (your attendance, leave and payslips), Team, Payroll and Settings. Most people see only My records, with nothing else in the way.",
      },
      {
        kind: "improved",
        title: "Requests waiting for you are counted",
        detail: "Corrections and leave requests waiting for a decision show their count on the Team tab, and the Dashboard's leave link opens the requests directly.",
      },
      {
        kind: "improved",
        title: "Insights opens from the Dashboard",
        detail: "Insights has left the sidebar. Open it with the Insights button at the top of the Dashboard, or search for it with Ctrl K.",
      },
    ],
  },
  {
    id: "1.48.0",
    version: "1.48.0",
    date: "2026-09-27",
    title: "Marketing, in one place",
    items: [
      {
        kind: "new",
        title: "A new Marketing page",
        detail:
          "Social is now Marketing. It shows every post the marketing team has put live or scheduled on Instagram and LinkedIn, with its picture and caption, plus the DMs and comments sent and where each follow-up stands. Search it, or filter by platform.",
      },
      {
        kind: "improved",
        title: "No more posting from the console",
        detail: "Posts are now made and published by the marketing team. The old post editor, AI ideas and account connections are gone.",
      },
    ],
  },
  {
    id: "1.47.0",
    version: "1.47.0",
    date: "2026-09-27",
    title: "A simpler menu, a new Settings page, and enquiry import",
    items: [
      {
        kind: "improved",
        title: "A shorter menu",
        detail:
          "The sidebar keeps the seven pages you use every day. Everything else sits under More, and Settings and your account are at the bottom. The top bar has one search box (Ctrl K) and a New button to start a quotation, invoice, payment or customer from anywhere.",
      },
      {
        kind: "improved",
        title: "Settings, one section at a time",
        detail:
          "Company, Documents, Notifications, Integrations, Security and Data each have their own page. The GSTIN is checked as you type, a preview shows how your details print on a quotation, and a bar at the bottom tells you when something is not saved yet.",
      },
      {
        kind: "new",
        title: "Import enquiries from Excel",
        detail:
          "Enquiries, Import reads your call log (Date, Name, Mobile No., Status, Product, Quantity, Rate, City, Company, Email). Each row keeps its own date and its status words, and rows already in the console are skipped.",
      },
      {
        kind: "new",
        title: "Quantity, rate and a second mobile on enquiries",
        detail: "Every enquiry now has a quantity, the rate discussed, an alternate mobile and a city, and the CSV export includes them.",
      },
    ],
  },
  {
    id: "1.46.1",
    version: "1.46.1",
    date: "2026-09-26",
    title: "Bank details on quotations",
    items: [
      {
        kind: "improved",
        title: "Customers know how to pay the advance",
        detail:
          "A quotation now carries your bank name, account number, IFSC and UPI ID under the amount in words, as an invoice always has. It shows once they are filled in under Settings, Company, and the same line is on quotations sent from the phone.",
      },
    ],
  },
  {
    id: "2026-09-26",
    version: "1.46",
    date: "2026-09-26",
    title: "A new dashboard, and a gate screen you can read across the room",
    summary: "Everything waiting on you is now in one list, and live operations sit in a column on the right.",
    items: [
      {
        kind: "new",
        title: "One list for everything that needs you",
        detail:
          "Needs you today now includes leave requests, attendance corrections, pay runs waiting for approval, social posts in review and calls the Call agent hands to a person, next to overdue invoices, new leads and quotations about to lapse. Approve leave right from the list.",
      },
      {
        kind: "new",
        title: "The gate QR code on your dashboard",
        detail:
          "If you show the attendance code, it now sits at the top right of your dashboard with its countdown, today's scans and the last person in. Open full screen puts it straight on the gate display.",
      },
      {
        kind: "improved",
        title: "A gate screen made for the wall",
        detail:
          "Full screen is now a dark display with a large code, the time, three simple steps and the latest scans. When someone scans, it greets them by name, and if the connection drops it dims the code and says so.",
      },
      {
        kind: "new",
        title: "Team today, cash flow and automation at a glance",
        detail:
          "See who is in, late or on leave, invoiced against collected week by week or month by month, where leads come from, and whether Anu, the Call agent, Social and the team bot are running smoothly.",
      },
    ],
  },
  {
    id: "2026-09-23",
    version: "1.45",
    date: "2026-09-23",
    title: "Team chat, and Anu in it",
    summary:
      "Message colleagues and groups without leaving the console, and ask Anu for help and updates in writing.",
    items: [
      {
        kind: "new",
        title: "Team chat",
        detail:
          "Open Team chat in the sidebar to message a colleague or make a group. Send photos and files, reply to a message, edit it for 15 minutes or delete it for everyone. Two ticks show when everyone has read it, and you can see who is online and typing.",
      },
      {
        kind: "new",
        title: "Anu, pinned at the top of your chats",
        detail:
          "Type a question: today's briefing, a customer, a quotation, a product, this month's numbers, how to do something in the console, or what is new. Her answers come with cards that open the record.",
      },
      {
        kind: "new",
        title: "Never miss a message",
        detail:
          "A count on Team chat and in the browser tab shows what is unread, a pop-up tells you about new messages while you work elsewhere, and desktop alerts can be switched on for when the console is in the background. Mute a busy chat from its header.",
      },
      {
        kind: "improved",
        title: "Private by design",
        detail: "Only the people in a chat can read it. Admins cannot open other people's conversations, and your Anu thread is yours alone.",
      },
    ],
  },
  {
    id: "2026-09-14",
    version: "1.44",
    date: "2026-09-14",
    title: "A dashboard for the next hour",
    summary:
      "The home page now leads with what needs doing today, and much of the field-sales app's thinking has come across to the console.",
    items: [
      {
        kind: "new",
        title: "Needs you today",
        detail:
          "Overdue invoices, Anu's complaints and unreturned calls, new web enquiries and quotations about to lapse, in one list with the most urgent first. Call from the row, or open the record in one click.",
      },
      {
        kind: "new",
        title: "Performance, pipeline and receivables",
        detail:
          "Pick 7, 30 or 90 days and see how you compare with the period before, stated in plain words. Receivables show an aging bar and days sales outstanding.",
      },
      {
        kind: "new",
        title: "Insights, Sales tab",
        detail:
          "Lead sources, most-quoted products, top customers, lost reasons, median time to quote and a weekday by time-of-day grid of when leads arrive.",
      },
      {
        kind: "new",
        title: "Ask Anu from the console",
        detail:
          "Press Ctrl J (or the Ask Anu button) and speak or type a question. She looks up customers, enquiries, quotations and products, and opens a record without ending the conversation. Anything she would change waits for your Confirm.",
      },
      {
        kind: "new",
        title: "Send a quotation on WhatsApp",
        detail:
          "Download the PDF, copy a ready message and open the customer's chat from the quotation. Sharing a draft marks it as sent.",
      },
      {
        kind: "new",
        title: "Forgot password",
        detail: "Reset your password from the sign-in page with a code sent to your email.",
      },
      {
        kind: "improved",
        title: "Search finds more",
        detail:
          "Ctrl K now searches customers, web enquiries, Anu calls, quotations, invoices and products, and opens the exact record.",
      },
      {
        kind: "improved",
        title: "Your own quotation defaults",
        detail:
          "Set your payment terms, terms and conditions and notes on My profile, and every new quotation starts with them. Unsaved quotations are kept as a draft you can resume or discard.",
      },
      {
        kind: "improved",
        title: "Safer customer records",
        detail:
          "The console checks the GSTIN format, that its state matches the place of supply, and warns you before you create a customer who already exists.",
      },
      {
        kind: "improved",
        title: "Advice before you call",
        detail:
          "Enquiries and voice calls list what to know first: a support complaint, a missing name or city, an item with no quantity, a repeat caller, or a rate that no longer matches the catalogue.",
      },
      {
        kind: "improved",
        title: "Catalogue",
        detail:
          "A full-screen photo viewer, read-only views of categories and work photos, and an Add to quote button on every product.",
      },
    ],
  },
  {
    id: "2026-09-12",
    date: "2026-09-12",
    title: "Who changed what",
    summary: "Every record now remembers who created it, who edited it and what they changed.",
    items: [
      {
        kind: "new",
        title: "Activity on every record",
        detail:
          "Quotations, invoices, products, enquiries, voice calls and customers show a history of each change, with the person and the time. Older records read Not recorded.",
      },
      {
        kind: "new",
        title: "A page for each user",
        detail: "Admins can open a colleague from Users to see their access and everything they have done in the console.",
      },
      {
        kind: "new",
        title: "Listen to website calls",
        detail:
          "The Voice calls drawer plays the recording of each call Anu took on the website, and shows whether she read the details back to the caller.",
      },
      {
        kind: "improved",
        title: "Only admins can delete a quotation",
        detail: "The rule is now enforced by the database itself, so a quotation number is never lost by accident.",
      },
      {
        kind: "fixed",
        title: "Web events name the right page",
        detail:
          "Visits to About, Get a quote and the legal pages were logged under the wrong labels. Test visits from the team's own computers no longer count.",
      },
    ],
  },
  {
    id: "2026-09-06",
    date: "2026-09-06",
    title: "A new look, and safer accounts",
    summary: "The console was redesigned and account management moved into it.",
    items: [
      {
        kind: "new",
        title: "Redesigned console",
        detail: "A cleaner layout, a sidebar grouped by Sales, Marketing and Admin, and tabbed hubs for CRM, Catalog, Billing and Insights.",
      },
      {
        kind: "new",
        title: "Manage users",
        detail:
          "Admins can deactivate an account, reset its password or delete it. New users receive their sign-in details by email, and module access is grouped so it is quicker to grant.",
      },
      {
        kind: "new",
        title: "Branded sign-in emails",
        detail: "The sign-in code now arrives in an Ortex email with the code clearly shown.",
      },
      {
        kind: "new",
        title: "Seller details on quotations",
        detail: "Quotations carry the selling company's details as well as the customer's.",
      },
      {
        kind: "improved",
        title: "Daily backups",
        detail: "The live database is backed up every day, with old copies cleared on a schedule.",
      },
    ],
  },
  {
    id: "2026-09-04",
    date: "2026-09-04",
    title: "The AI call agent",
    summary: "The console can now ring customers for you.",
    items: [
      {
        kind: "new",
        title: "Call agent",
        detail:
          "Queue follow-ups, pitches, feedback and upsell calls. The agent speaks the customer's language, summarises every call and updates the lead. A practice mode lets you try it in the browser first.",
      },
      {
        kind: "new",
        title: "Global search",
        detail: "Press Ctrl K anywhere to jump to a page or a record.",
      },
      {
        kind: "new",
        title: "Our work gallery",
        detail: "Manage the website's photos of past jobs from Catalog, with captions written by AI.",
      },
    ],
  },
]

export const KIND_LABEL = { new: "New", improved: "Improved", fixed: "Fixed" }

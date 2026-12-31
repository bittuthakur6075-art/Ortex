// The address of every record in the console, in one place. An address carries
// only the record's random id (a uuid), never a name, phone, number or amount:
// addresses end up in browser history, chat messages and screenshots. Holding
// an address gives nobody access; the database decides that on every read.

const BASE = {
  enquiry: "/enquiries",
  customer: "/customers",
  user: "/users",
  quotation: "/quotations",
  invoice: "/billing/invoices",
  payment: "/billing/payments",
  product: "/catalog/products",
  category: "/catalog/categories",
  work: "/catalog/work",
  voice: "/crm/voice",
}

// Where closing a record goes when there is no page to go back to.
const LIST = {
  enquiry: "/crm",
  invoice: "/billing?tab=invoices",
  payment: "/billing?tab=payments",
  product: "/catalog?tab=products",
  category: "/catalog?tab=categories",
  work: "/catalog?tab=work",
  voice: "/crm?tab=voice",
}

export const listPath = (kind) => LIST[kind] || BASE[kind]

/** `/quotations/<id>`; `recordPath("quotation", "new")` is a record not saved yet. */
export const recordPath = (kind, id) => (id ? `${BASE[kind]}/${encodeURIComponent(id)}` : listPath(kind))

/** The shape of an id (a uuid; the demo store's `quo_…`). Anything else in an address is not looked up. */
export const isRecordId = (id) => typeof id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(id)

// A list and the record opened from it are one page (the list keeps its
// filters and scroll): the address changes, the page is not mounted again.
export const pageKey = (pathname) => {
  const hub = /^\/(quotations|billing|catalog|crm)(?=\/|$)/.exec(pathname)
  return hub ? hub[0] : pathname
}

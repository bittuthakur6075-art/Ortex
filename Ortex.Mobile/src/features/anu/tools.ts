/**
 * Anu's staff tools, as Gemini Live function declarations.
 *
 * READ tools answer from the phone's own collections (see useAnuSession's
 * `runTool`); the two WRITE tools only PROPOSE: the executor puts a Confirm card
 * on screen and nothing is saved until the person taps it, whatever `confirmed`
 * the model sends (tool results carry anonymous website text).
 */

const S = (description: string) => ({ type: "STRING", description })

export const ANU_TOOLS = [
  {
    functionDeclarations: [
      {
        name: "get_briefing",
        description:
          "What needs the person's attention today: new website enquiries not yet handled, Alisha's customer calls nobody has returned (support complaints flagged), sent quotations expiring within 3 days or already expired, quotations waiting a week for a decision, and the open pipeline value. Use for 'what's pending', 'what should I do today', 'any new leads'.",
      },
      {
        name: "find_customers",
        description:
          "Search customers by name, company, phone number, email or GSTIN. Returns contact details, how many quotations they have, their won value and their last quotation.",
        parameters: {
          type: "OBJECT",
          properties: { query: S("Name, company, phone or email as the person said it") },
          required: ["query"],
        },
      },
      {
        name: "find_enquiries",
        description:
          "Search leads: website enquiries AND Alisha's recorded customer calls. Filter by words (customer, company, phone, product), by status and by how recent. With no query it lists the most recent. Returns a total and up to 5 results.",
        parameters: {
          type: "OBJECT",
          properties: {
            query: S("Optional words to match, for example 'Sharma' or 'acrylic trophy'"),
            status: {
              type: "STRING",
              format: "enum",
              enum: ["new", "contacted", "qualified", "quoted", "won", "lost"],
              description: "Optional status filter",
            },
            days: { type: "NUMBER", description: "Optional: only leads from the last N days" },
          },
        },
      },
      {
        name: "find_quotations",
        description:
          "Search quotations by number, customer, company, phone or item, optionally by status. With no query it lists the most recent. Returns a total, the total value and up to 5 results.",
        parameters: {
          type: "OBJECT",
          properties: {
            query: S("Optional: quotation number, customer or item"),
            status: {
              type: "STRING",
              format: "enum",
              enum: ["draft", "sent", "accepted", "rejected", "expired", "invoiced"],
              description: "Optional status filter",
            },
          },
        },
      },
      {
        name: "get_quotation",
        description:
          "The full detail of one quotation: every line with quantity, rate and GST, the totals and validity. Use after find_quotations when they ask what is in it.",
        parameters: {
          type: "OBJECT",
          properties: { id: S("The quotation id from a previous result") },
          required: ["id"],
        },
      },
      {
        name: "find_products",
        description:
          "Search the Ortex catalogue by name, category, material or SKU. Returns price excluding and including GST, GST rate, minimum order and dispatch days.",
        parameters: {
          type: "OBJECT",
          properties: { query: S("Product words, for example 'satin lanyard' or 'MDF keychain'") },
          required: ["query"],
        },
      },
      {
        name: "sales_summary",
        description:
          "Quoted value, won value, win rate, website enquiries and Alisha calls over the last N days. Use for 'how are we doing', 'this month's numbers'.",
        parameters: {
          type: "OBJECT",
          properties: {
            days: { type: "NUMBER", description: "Period length in days, for example 7, 30 or 90" },
          },
          required: ["days"],
        },
      },
      {
        name: "set_enquiry_status",
        description:
          "Propose a status change for one enquiry or Alisha call. Nothing is saved by this call: it shows Confirm and Cancel on screen, and only the person's tap on Confirm saves it. Read the change back and ask them to tap Confirm.",
        parameters: {
          type: "OBJECT",
          properties: {
            id: S("The enquiry or voice_call id from a previous result"),
            kind: {
              type: "STRING",
              format: "enum",
              enum: ["enquiry", "voice_call"],
              description: "The kind given with that result",
            },
            status: {
              type: "STRING",
              format: "enum",
              enum: ["new", "contacted", "qualified", "quoted", "won", "lost"],
              description: "The new status",
            },
            confirmed: {
              type: "BOOLEAN",
              description:
                "true if the person has said yes; it does not save anything, the on-screen Confirm does",
            },
          },
          required: ["id", "kind", "status", "confirmed"],
        },
      },
      {
        name: "start_quotation",
        description:
          "Propose a NEW quotation draft, pre-filled with a customer and items. This call shows Confirm and Cancel on screen; only the person's tap on Confirm opens the draft for them to review and save.",
        parameters: {
          type: "OBJECT",
          properties: {
            customer_id: S("Optional: a customer id from find_customers"),
            customer_name: S("The customer's name or company, when there is no customer id"),
            items: {
              type: "ARRAY",
              description: "Each item with its quantity",
              items: {
                type: "OBJECT",
                properties: {
                  product: S("Product as said, matched to the catalogue"),
                  quantity: S("Quantity in digits"),
                },
                required: ["product"],
              },
            },
            confirmed: {
              type: "BOOLEAN",
              description: "true if the person agreed; it does not open anything, the on-screen Confirm does",
            },
          },
          required: ["items", "confirmed"],
        },
      },
      {
        name: "open_record",
        description:
          "Show a record on screen once the call ends: a customer, enquiry, Alisha call, quotation or product. Say you are opening it, then call end_call.",
        parameters: {
          type: "OBJECT",
          properties: {
            kind: {
              type: "STRING",
              format: "enum",
              enum: ["customer", "enquiry", "voice_call", "quotation", "product"],
              description: "The kind given with the result",
            },
            id: S("The id from a previous result"),
          },
          required: ["kind", "id"],
        },
      },
      {
        name: "end_call",
        description:
          "Hang up after a short goodbye, or right after saying you are opening a record or a draft.",
      },
    ],
  },
]

// Who a new lead belongs to when nobody picked an owner (owner's decision,
// 2026-12-13). The database applies the same default to website and Anu leads
// in migration 0094 (`enquiry_default_owner`): change both together.
export const DEFAULT_LEAD_OWNER = "S L Thakur"

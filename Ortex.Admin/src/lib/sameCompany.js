// Two records of the same company, or either with none (demo data, rows from
// before companies). One phone number can be a customer of two of the companies:
// two customers, whose money and documents are never added together.
export const sameCompany = (a, b) => !a?.companyId || !b?.companyId || a.companyId === b.companyId

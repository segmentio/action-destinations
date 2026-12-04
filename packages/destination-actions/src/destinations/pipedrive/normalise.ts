export interface Contact {
  value: string
  primary: boolean
  label?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function hasValue(value: unknown): boolean {
  if (value === undefined || value === null || value === '') return false
  if (Array.isArray(value)) return value.length > 0
  return true
}

// Accepts a string, an array of strings, or an array of { value, primary, label } and returns
// a clean list with exactly one primary entry. Entries without a value are dropped.
export function normaliseContacts(input: unknown): Contact[] | undefined {
  const list = Array.isArray(input) ? input : input === undefined || input === null ? [] : [input]
  const contacts: Contact[] = []
  for (const item of list) {
    const value = isRecord(item) ? item.value : item
    if (typeof value !== 'string' && typeof value !== 'number') continue
    const text = String(value).trim()
    if (!text) continue
    const label = isRecord(item) && typeof item.label === 'string' && item.label ? item.label : undefined
    const primary = isRecord(item) && item.primary === true
    contacts.push({ value: text, primary, ...(label ? { label } : {}) })
  }
  if (contacts.length === 0) return undefined
  const firstPrimary = Math.max(
    0,
    contacts.findIndex((contact) => contact.primary)
  )
  return contacts.map((contact, index) => ({ ...contact, primary: index === firstPrimary }))
}

export function addressText(input: unknown): string | undefined {
  const value = isRecord(input) ? input.value : input
  return typeof value === 'string' && value ? value : undefined
}

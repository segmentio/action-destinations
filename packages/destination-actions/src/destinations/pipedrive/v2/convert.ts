export interface Contact {
  value: string
  primary: boolean
}

export function toInteger(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isInteger(value) ? value : undefined
  if (typeof value === 'string' && /^\s*-?\d+\s*$/.test(value)) return parseInt(value, 10)
  return undefined
}

export function toRfc3339(value: unknown): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number' && !(value instanceof Date)) return undefined
  const spaced = typeof value === 'string' ? /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/.exec(value.trim()) : null
  const date = new Date(spaced ? `${spaced[1]}T${spaced[2]}Z` : value)
  return isNaN(date.getTime()) ? undefined : `${date.toISOString().slice(0, 19)}Z`
}

export function toContacts(input: unknown): Contact[] | undefined {
  const list = Array.isArray(input) ? input : input === undefined || input === null ? [] : [input]
  const values = list
    .filter((item): item is string | number => typeof item === 'string' || typeof item === 'number')
    .map((item) => String(item).trim())
    .filter((item) => item !== '')
  if (values.length === 0) return undefined
  return values.map((value, index) => ({ value, primary: index === 0 }))
}

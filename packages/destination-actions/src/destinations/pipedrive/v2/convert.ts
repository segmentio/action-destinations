import type { FieldDefinition, FieldOption } from './definitions'

export function toInteger(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isInteger(value) ? value : undefined
  if (typeof value === 'string' && /^\s*-?\d+\s*$/.test(value)) return parseInt(value, 10)
  return undefined
}

export function toNumber(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value)
  return undefined
}

export function toText(value: unknown): string | undefined {
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return undefined
}

function toDate(value: unknown): Date | undefined {
  if (typeof value !== 'string' && typeof value !== 'number' && !(value instanceof Date)) return undefined
  const spaced = typeof value === 'string' ? /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/.exec(value.trim()) : null
  const date = new Date(spaced ? `${spaced[1]}T${spaced[2]}Z` : value)
  return isNaN(date.getTime()) ? undefined : date
}

export function toRfc3339(value: unknown): string | undefined {
  const date = toDate(value)
  return date ? `${date.toISOString().slice(0, 19)}Z` : undefined
}

export function toDateOnly(value: unknown): string | undefined {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = toDate(value)
  return date ? date.toISOString().slice(0, 10) : undefined
}

export function toTimeOfDay(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim())
    if (match) return `${match[1]}:${match[2]}:${match[3] ?? '00'}`
  }
  const date = toDate(value)
  return date ? date.toISOString().slice(11, 19) : undefined
}

export function toBoolean(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value
  if (value === 1 || value === '1' || value === 'true') return true
  if (value === 0 || value === '0' || value === 'false') return false
  return undefined
}

export function resolveOption(value: unknown, options?: FieldOption[]): number | undefined {
  const id = toInteger(value)
  if (id !== undefined) return id
  if (typeof value !== 'string' || !options) return undefined
  return options.find((option) => option.label === value)?.id
}

export function resolveOptions(values: unknown, options?: FieldOption[]): number[] | undefined {
  const list = Array.isArray(values) ? values : [values]
  const ids = list.map((value) => resolveOption(value, options)).filter((id): id is number => id !== undefined)
  return ids.length > 0 ? ids : undefined
}

function range(
  value: unknown,
  convert: (v: unknown) => string | undefined
): { value: string; until: string } | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const { value: from, until } = value as { value?: unknown; until?: unknown }
  const start = convert(from)
  const end = convert(until)
  return start && end ? { value: start, until: end } : undefined
}

export function convertCustomValue(definition: FieldDefinition, value: unknown): unknown {
  switch (definition.field_type) {
    case 'varchar':
    case 'varchar_auto':
    case 'text':
    case 'phone':
      return toText(value)
    case 'double':
    case 'int':
      return toNumber(value)
    case 'monetary': {
      if (typeof value === 'object' && value !== null) {
        const { value: amount, currency } = value as { value?: unknown; currency?: unknown }
        const converted = toNumber(amount)
        if (converted === undefined) return undefined
        return typeof currency === 'string' && currency
          ? { value: converted, currency: currency.toUpperCase() }
          : { value: converted }
      }
      const amount = toNumber(value)
      return amount === undefined ? undefined : { value: amount }
    }
    case 'date':
      return toDateOnly(value)
    case 'time': {
      const time = typeof value === 'object' && value !== null ? (value as { value?: unknown }).value : value
      const converted = toTimeOfDay(time)
      return converted ? { value: converted } : undefined
    }
    case 'daterange':
      return range(value, toDateOnly)
    case 'timerange':
      return range(value, toTimeOfDay)
    case 'address': {
      const text = typeof value === 'object' && value !== null ? (value as { value?: unknown }).value : value
      const converted = toText(text)
      return converted ? { value: converted } : undefined
    }
    case 'enum':
      return resolveOption(value, definition.options)
    case 'set':
      return resolveOptions(value, definition.options)
    case 'user':
    case 'org':
    case 'people':
      return toInteger(value)
    default:
      return value
  }
}

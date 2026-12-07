import { toInteger } from '../../v2/convert'
import type { PersonV2 } from './types'

const TEXT_KEYS = ['job_title', 'marketing_status', 'first_name', 'last_name'] as const

function hasValue(value: unknown): boolean {
  return value !== undefined && value !== null && value !== ''
}

function asInteger(value: unknown): unknown {
  const integer = toInteger(value)
  return integer === undefined ? value : integer
}

export function hoistPersonFields(custom: Record<string, unknown>): {
  fields: PersonV2
  custom: Record<string, unknown>
} {
  const fields: PersonV2 = {}
  const remaining = { ...custom }

  const take = (key: string): unknown => {
    const value = remaining[key]
    delete remaining[key]
    return value
  }

  for (const key of TEXT_KEYS) {
    if (!(key in remaining)) continue
    const value = take(key)
    if (hasValue(value)) fields[key] = String(value)
  }

  if ('org_id' in remaining) {
    const value = take('org_id')
    if (hasValue(value)) fields.org_id = asInteger(value)
  }

  if ('label' in remaining) {
    const value = take('label')
    if (hasValue(value)) fields.label_ids = (Array.isArray(value) ? value : [value]).map(asInteger)
  }

  return { fields, custom: remaining }
}

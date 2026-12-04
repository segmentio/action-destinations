import { addressText, normaliseContacts } from '../normalise'

export function toV1DateTime(value: unknown): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number' && !(value instanceof Date)) return undefined
  const date = new Date(value)
  return isNaN(date.getTime()) ? undefined : date.toISOString().slice(0, 19).replace('T', ' ')
}

export const toV1Contacts = normaliseContacts

export const toV1Address = addressText

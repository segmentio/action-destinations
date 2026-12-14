import { PayloadValidationError } from '@segment/actions-core'
import type { ModifiedResponse, RequestClient } from '@segment/actions-core'
import type { Payload } from '../generated-types'
import { MARKETING_STATUSES, NON_CUSTOM_KEYS, NOTES_MAX_LENGTH, TRACKING_CONSENTS } from './constants'
import type { ContactV2, PersonV2 } from './types'

export function buildPersonV2(payload: Payload, personId: number | null): PersonV2 {
  // When creating a person, the match value is written to the match field so the next lookup finds them.
  const newPersonMatch =
    !personId && payload.match_field && payload.match_field !== 'id' && hasValue(payload.match_value)
      ? { [payload.match_field]: payload.match_value }
      : undefined

  // v1 sent fields flat, so standard fields may be in custom_fields. v2 rejects them there, so they are hoisted.
  // Hoisted: name, first_name, last_name, email, phone, add_time, visible_to, owner_id, org_id,
  //   label, label_ids, job_title, marketing_status, track_open, track_click, birthday, notes.
  // Not hoisted (dropped from custom_fields): postal_address, im. Their v1 text format is not supported in v2.
  // Later entries win: custom_fields, then the action's own fields, then the new person's match value.
  const fields: Record<string, unknown> = {
    ...payload.custom_fields,
    ...withContent(payload),
    ...newPersonMatch
  }

  const names = toNames(fields, personId === null)
  const emails = toContacts('email', fields.email)
  const phones = toContacts('phone', fields.phone)
  // Pipedrive v2 only accepts add_time when creating a person, and needs it in RFC 3339 format.
  const addTime = personId ? undefined : toRfc3339(fields.add_time)
  const visibleTo = toInteger(fields.visible_to)
  const ownerId = toId('owner_id', fields.owner_id)
  const orgId = toId('org_id', fields.org_id)
  const labelIds = toLabelIds(fields.label, fields.label_ids)
  const jobTitle = toText('job_title', fields.job_title)
  const marketingStatus = toChoice('marketing_status', fields.marketing_status, MARKETING_STATUSES)
  const trackOpen = toChoice('track_open', fields.track_open, TRACKING_CONSENTS)
  const trackClick = toChoice('track_click', fields.track_click, TRACKING_CONSENTS)
  // Pipedrive does not document a birthday format (its example is YYYY-MM-DD), so the value is sent as given.
  const birthday = toText('birthday', fields.birthday)
  const notes = toNotes(fields.notes)
  const customFields = Object.fromEntries(Object.entries(fields).filter(([key]) => !NON_CUSTOM_KEYS.includes(key)))

  return {
    ...names,
    ...(emails !== undefined ? { emails } : undefined),
    ...(phones !== undefined ? { phones } : undefined),
    ...(addTime !== undefined ? { add_time: addTime } : undefined),
    ...(visibleTo !== undefined ? { visible_to: visibleTo } : undefined),
    ...(ownerId !== undefined ? { owner_id: ownerId } : undefined),
    ...(orgId !== undefined ? { org_id: orgId } : undefined),
    ...(labelIds !== undefined ? { label_ids: labelIds } : undefined),
    ...(jobTitle !== undefined ? { job_title: jobTitle } : undefined),
    ...(marketingStatus !== undefined ? { marketing_status: marketingStatus } : undefined),
    ...(trackOpen !== undefined ? { track_open: trackOpen } : undefined),
    ...(trackClick !== undefined ? { track_click: trackClick } : undefined),
    ...(birthday !== undefined ? { birthday } : undefined),
    ...(notes !== undefined ? { notes } : undefined),
    ...(Object.keys(customFields).length > 0 ? { custom_fields: customFields } : undefined)
  }
}

export async function createOrUpdatePersonByIdV2(
  request: RequestClient,
  domain: string,
  personId: number | null,
  person: PersonV2
): Promise<ModifiedResponse<void>> {
  if (personId) {
    // Update a person
    return request(`https://${domain}.pipedrive.com/api/v2/persons/${personId}`, {
      method: 'patch',
      json: person
    })
  } else {
    // Create a person
    return request(`https://${domain}.pipedrive.com/api/v2/persons`, {
      method: 'post',
      json: person
    })
  }
}

// Each to* function returns undefined when there is no value, and throws when the value is invalid.

export function toContacts(key: string, value: unknown): ContactV2[] | undefined {
  if (!hasValue(value)) return undefined
  const contacts = (Array.isArray(value) ? value : [value])
    .map((item) => (typeof item === 'object' ? undefined : toText(key, item)?.trim()))
    .filter((item): item is string => item !== undefined && item !== '')
    .map((item, index) => ({ value: item, primary: index === 0 }))

  return contacts.length > 0 ? contacts : undefined
}

// Pipedrive v2 takes either name, or first_name and last_name, never both.
// first_name and last_name together win over name, and name wins over a lone part.
// A lone part with no name is paired with an empty part on create, because create needs both.
// On update it is sent alone, which changes only that part.
export function toNames(
  fields: Record<string, unknown>,
  isCreate: boolean
): Pick<PersonV2, 'name' | 'first_name' | 'last_name'> {
  const firstName = toText('first_name', fields.first_name)
  const lastName = toText('last_name', fields.last_name)
  if (firstName !== undefined && lastName !== undefined) return { first_name: firstName, last_name: lastName }

  const name = toText('name', fields.name)
  if (name !== undefined) return { name }
  if (firstName === undefined && lastName === undefined) return {}
  if (isCreate) return { first_name: firstName ?? '', last_name: lastName ?? '' }

  return firstName !== undefined ? { first_name: firstName } : { last_name: lastName }
}

export function toText(key: string, value: unknown): string | undefined {
  if (!hasValue(value)) return undefined
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value)
  throw new PayloadValidationError(`${key} must be text.`)
}

// Pipedrive fails the event when the record does not exist.
export function toId(key: string, value: unknown): number | undefined {
  if (!hasValue(value)) return undefined
  const id = toInteger(value)
  if (id === undefined) throw new PayloadValidationError(`${key} must be a whole number.`)
  return id
}

// Label ids only. Pipedrive fails the event when a label does not exist.
export function toLabelIds(...values: unknown[]): number[] | undefined {
  const ids = values
    .flatMap((value) => (Array.isArray(value) ? value : [value]))
    .map((item) => toInteger(item))
    .filter((id): id is number => id !== undefined && id > 0)
  return ids.length > 0 ? ids : undefined
}

export function toChoice<T extends string>(key: string, value: unknown, choices: readonly T[]): T | undefined {
  if (!hasValue(value)) return undefined
  const choice = choices.find((item) => item === value)
  if (choice === undefined) throw new PayloadValidationError(`${key} must be one of: ${choices.join(', ')}.`)
  return choice
}

export function toNotes(value: unknown): string | undefined {
  const notes = toText('notes', value)
  if (notes !== undefined && notes.length > NOTES_MAX_LENGTH) {
    throw new PayloadValidationError(`notes must be ${NOTES_MAX_LENGTH} characters or fewer.`)
  }
  return notes
}

export function hasValue(value: unknown): boolean {
  return value !== undefined && value !== null && value !== ''
}

export function hasContent(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0
  if (typeof value === 'object' && value !== null) return Object.values(value).some(hasValue)
  return hasValue(value)
}

export function withContent(values: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => hasContent(value)))
}

/**
 * Pipedrive API v2 requires real integers for fields such as visible_to and org_id,
 * but Segment sends them as strings (e.g. '3').
 * Returns the value as an integer, or undefined if it is not a whole number
 * (decimals, text, empty strings, null), so callers can omit or pass the value through unchanged.
 */
export function toInteger(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isInteger(value) ? value : undefined
  // Whole-number string only: optional surrounding spaces, optional minus sign, digits.
  if (typeof value === 'string' && /^\s*-?\d+\s*$/.test(value)) return parseInt(value, 10)
  return undefined
}

/**
 * Pipedrive API v2 requires add_time as an RFC 3339 UTC timestamp with no milliseconds,
 * e.g. 2021-01-02T03:04:05Z. v1 used 'YYYY-MM-DD HH:MM:SS'.
 * Returns the value in that format, or undefined if it is not a valid date.
 * An epoch timestamp (number or digit string) is read by its length: 10 digits as seconds,
 * 13 digits as milliseconds. A number or digit string of any other length is not a date.
 */
export function toRfc3339(value: unknown): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number' && !(value instanceof Date)) return undefined

  const date = new Date(toDateInput(value))
  if (isNaN(date.getTime())) return undefined

  // toISOString() gives '2026-12-07T12:09:39.225Z'. Keep the first 19 characters,
  // '2026-12-07T12:09:39', which drops the milliseconds, then add the Z back.
  return `${date.toISOString().slice(0, 19)}Z`
}

function toDateInput(value: string | number | Date): string | number | Date {
  if (value instanceof Date) return value
  const text = String(value).trim()

  if (/^\d{10}$/.test(text)) return Number(text) * 1000
  if (/^\d{13}$/.test(text)) return Number(text)
  if (typeof value === 'number' || /^\d+$/.test(text)) return NaN

  // '2021-01-02 03:04:05' (v1 format) becomes '2021-01-02T03:04:05Z'.
  // The Z makes it UTC. Without it, JavaScript would read it as local time.
  // Any other text, such as '2026-12-07T12:09:39.225Z', is used as it is.
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text)) return `${text.replace(' ', 'T')}Z`
  return value
}

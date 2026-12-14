import { PayloadValidationError } from '@segment/actions-core'
import type { ModifiedResponse, RequestClient } from '@segment/actions-core'
import type { Payload } from '../generated-types'
import { MARKETING_STATUSES, NON_CUSTOM_KEYS, NOTES_MAX_LENGTH, TRACKING_CONSENTS } from './constants'
import type { ContactV2, NonCustomFields, NonCustomKey, PersonV2 } from './types'

export function buildPersonV2(payload: Payload, personId: number | null): PersonV2 {
  // When creating a person, the match value is written to the match field so the next lookup finds them.
  const newPersonMatch =
    !personId && payload.match_field && payload.match_field !== 'id' && hasValue(payload.match_value)
      ? { [payload.match_field]: payload.match_value }
      : undefined

  // v1 sent fields flat, so standard fields may be in custom_fields. v2 rejects them there,
  // so every key in NON_CUSTOM_KEYS is moved out of custom_fields. postal_address and im are then not sent.
  // Later entries win: custom_fields, then the action's own fields, then the new person's match value.
  const fields: Record<string, unknown> = {
    ...payload.custom_fields,
    ...withContent(payload),
    ...newPersonMatch
  }

  // Split the keys: NON_CUSTOM_KEYS go to `standard`, and all other keys are sent in custom_fields.
  const standard: NonCustomFields = {}
  const customFields: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(fields)) {
    if (isNonCustomKey(key)) {
      standard[key] = value
    } else {
      customFields[key] = value
    }
  }

  const isCreate = personId === null
  // On update, null, '' or [] blanks out the field, sent as the empty value Pipedrive v2 accepts for it.
  const clearTo = <T>(empty: T): T | undefined => (isCreate ? undefined : empty)

  const names = toNames(standard.name, standard.first_name, standard.last_name, isCreate)
  const emails = isEmpty(standard.email) ? clearTo<ContactV2[]>([]) : toContacts('email', standard.email)
  const phones = isEmpty(standard.phone) ? clearTo<ContactV2[]>([]) : toContacts('phone', standard.phone)
  // Pipedrive v2 only accepts add_time when creating a person, and needs it in RFC 3339 format.
  const addTime = personId ? undefined : toRfc3339(standard.add_time)
  const visibleTo = toInteger(standard.visible_to)
  const ownerId = toId('owner_id', standard.owner_id)
  const orgId = isEmpty(standard.org_id) ? clearTo(null) : toId('org_id', standard.org_id)
  // Labels are blanked out only when every label key that is set is empty.
  // A label key with a value that gives no id, such as a label name, keeps the current labels.
  const labelValues = [standard.label, standard.label_ids].filter((value) => value !== undefined)
  const labelIds =
    toLabelIds(standard.label, standard.label_ids) ??
    (labelValues.length > 0 && labelValues.every(isEmpty) ? clearTo<number[]>([]) : undefined)
  const jobTitle = isEmpty(standard.job_title) ? clearTo(null) : toText('job_title', standard.job_title)
  const marketingStatus = toChoice('marketing_status', standard.marketing_status, MARKETING_STATUSES)
  const trackOpen = toChoice('track_open', standard.track_open, TRACKING_CONSENTS)
  const trackClick = toChoice('track_click', standard.track_click, TRACKING_CONSENTS)
  // Pipedrive does not document a birthday format (its example is YYYY-MM-DD), so the value is sent as given.
  const birthday = isEmpty(standard.birthday) ? clearTo(null) : toText('birthday', standard.birthday)
  const notes = isEmpty(standard.notes) ? clearTo(null) : toNotes(standard.notes)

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

/**
 * Pipedrive v2 takes either name, or first_name and last_name, never both.
 * first_name and last_name together win over name, and name wins over a lone part.
 * A lone part with no name is paired with an empty part on create, because create needs both.
 * On update it is sent alone, which changes only that part.
 *
 * Blanking out a name part (first_name or last_name set to null, '' or [] in custom_fields):
 * - On create, the empty part is left out. There is nothing to blank out.
 * - On update, the empty part is sent as ''. Pipedrive v2 blanks out that part. It rejects null.
 *   Example: { first_name: null } sends { first_name: '' }, so 'Ann Smith' becomes 'Smith'.
 * - The other rules still apply to an empty part. With the other part set, both are sent:
 *   { first_name: null, last_name: 'Lee' } sends { first_name: '', last_name: 'Lee' }.
 *   With name set and no other part, name wins and the empty part is not sent.
 * - Pipedrive rejects both parts empty, so if both are empty neither part is sent.
 *   name is sent if it has a value, otherwise nothing is sent.
 * - name itself cannot be blanked out: Pipedrive requires it. An empty name is not sent.
 */
export function toNames(
  name: unknown,
  firstName: unknown,
  lastName: unknown,
  isCreate: boolean
): Pick<PersonV2, 'name' | 'first_name' | 'last_name'> {
  const toNamePart = (key: 'first_name' | 'last_name', value: unknown): string | undefined => {
    if (!isEmpty(value)) {
      // The part has a value: send it as text.
      return toText(key, value)
    } else if (isCreate) {
      // Create, empty part: leave it out. There is nothing to blank out.
      return undefined
    } else {
      // Update, empty part: send '' to blank it out. Pipedrive v2 rejects null.
      return ''
    }
  }

  let firstPart = toNamePart('first_name', firstName)
  let lastPart = toNamePart('last_name', lastName)

  if (firstPart === '' && lastPart === '') {
    // Update, both parts empty: Pipedrive rejects this, so send neither part.
    firstPart = undefined
    lastPart = undefined
  }

  if (firstPart !== undefined && lastPart !== undefined) {
    // Both parts: send both. They win over name.
    return { first_name: firstPart, last_name: lastPart }
  }

  const nameText = toText('name', name)

  if (nameText !== undefined) {
    // name, with one part or no part: send name. It wins over a lone part.
    return { name: nameText }
  } else if (firstPart === undefined && lastPart === undefined) {
    // No name and no part: send nothing.
    return {}
  } else if (isCreate) {
    // Create, one part and no name: pair the part with '', because create needs both parts.
    return { first_name: firstPart ?? '', last_name: lastPart ?? '' }
  } else if (firstPart !== undefined) {
    // Update, only first_name: send it alone. Pipedrive keeps the current last_name.
    return { first_name: firstPart }
  } else {
    // Update, only last_name: send it alone. Pipedrive keeps the current first_name.
    return { last_name: lastPart }
  }
}

export function toText(key: string, value: unknown): string | undefined {
  if (!hasValue(value)) return undefined
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value)
  throw new PayloadValidationError(`${key} must be text.`)
}

// Pipedrive fails the event when the record does not exist. Pipedrive ids are always more than 0.
export function toId(key: string, value: unknown): number | undefined {
  if (!hasValue(value)) return undefined
  const id = toInteger(value)
  if (id === undefined || id <= 0) throw new PayloadValidationError(`${key} must be a positive whole number.`)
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

function isNonCustomKey(key: string): key is NonCustomKey {
  return (NON_CUSTOM_KEYS as readonly string[]).includes(key)
}

export function isEmpty(value: unknown): boolean {
  return value === null || value === '' || (Array.isArray(value) && value.length === 0)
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

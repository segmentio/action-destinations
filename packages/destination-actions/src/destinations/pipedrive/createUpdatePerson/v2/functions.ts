import { PayloadValidationError } from '@segment/actions-core'
import type { ModifiedResponse, RequestClient } from '@segment/actions-core'
import type { Payload } from '../generated-types'
import { toInteger, toRfc3339 } from '../../v2/shared-functions'
import {
  MARKETING_STATUSES,
  NON_CUSTOM_KEYS,
  NOTES_MAX_LENGTH,
  POSTAL_ADDRESS_KEYS,
  TRACKING_CONSENTS
} from './constants'
import type { ContactV2, PersonV2, PostalAddressV2 } from './types'

export function buildPersonV2(payload: Payload, personId: number | null): PersonV2 {
  // When creating a person, the match value is written to the match field so the next lookup finds them.
  const newPersonMatch =
    !personId && payload.match_field && payload.match_field !== 'id' && hasValue(payload.match_value)
      ? { [payload.match_field]: payload.match_value }
      : undefined

  // v1 sent fields flat, so standard fields may be in custom_fields. v2 rejects them there, so they are hoisted.
  // Hoisted: name, first_name, last_name, email, phone, add_time, visible_to, owner_id, org_id,
  //   label (sent as label_ids), job_title, marketing_status, track_open, track_click, birthday, notes.
  // Not hoisted (dropped from custom_fields): postal_address, im.
  // Later entries win: custom_fields, then the action's own fields, then the new person's match value.
  const fields: Record<string, unknown> = {
    ...payload.custom_fields,
    ...withContent(payload),
    ...newPersonMatch
  }

  const firstName = toText('first_name', fields.first_name)
  const lastName = toText('last_name', fields.last_name)
  // Pipedrive v2 rejects name when first_name or last_name is also sent.
  const name = firstName !== undefined || lastName !== undefined ? undefined : toText('name', fields.name)
  const emails = toContacts('email', fields.email)
  const phones = toContacts('phone', fields.phone)
  // Pipedrive v2 only accepts add_time when creating a person, and needs it in RFC 3339 format.
  const addTime = personId ? undefined : toRfc3339(fields.add_time)
  const visibleTo = toInteger(fields.visible_to)
  const ownerId = toWholeNumber('owner_id', fields.owner_id)
  const orgId = toWholeNumber('org_id', fields.org_id)
  const labelIds = toLabelIds(fields.label)
  const jobTitle = toText('job_title', fields.job_title)
  const marketingStatus = toChoice('marketing_status', fields.marketing_status, MARKETING_STATUSES)
  const trackOpen = toChoice('track_open', fields.track_open, TRACKING_CONSENTS)
  const trackClick = toChoice('track_click', fields.track_click, TRACKING_CONSENTS)
  // Pipedrive does not document a birthday format (its example is YYYY-MM-DD), so the value is sent as given.
  const birthday = toText('birthday', fields.birthday)
  const notes = toNotes(fields.notes)
  // postal_address and im are not taken from custom_fields: their v1 text format is not supported in v2.
  const postalAddress = toPostalAddress(payload.postal_address)
  const im = toInstantMessengers(payload.im)
  const customFields = Object.fromEntries(Object.entries(fields).filter(([key]) => !NON_CUSTOM_KEYS.includes(key)))

  return {
    ...(name !== undefined ? { name } : undefined),
    ...(emails !== undefined ? { emails } : undefined),
    ...(phones !== undefined ? { phones } : undefined),
    ...(addTime !== undefined ? { add_time: addTime } : undefined),
    ...(visibleTo !== undefined ? { visible_to: visibleTo } : undefined),
    ...(firstName !== undefined ? { first_name: firstName } : undefined),
    ...(lastName !== undefined ? { last_name: lastName } : undefined),
    ...(ownerId !== undefined ? { owner_id: ownerId } : undefined),
    ...(orgId !== undefined ? { org_id: orgId } : undefined),
    ...(labelIds !== undefined ? { label_ids: labelIds } : undefined),
    ...(jobTitle !== undefined ? { job_title: jobTitle } : undefined),
    ...(marketingStatus !== undefined ? { marketing_status: marketingStatus } : undefined),
    ...(trackOpen !== undefined ? { track_open: trackOpen } : undefined),
    ...(trackClick !== undefined ? { track_click: trackClick } : undefined),
    ...(birthday !== undefined ? { birthday } : undefined),
    ...(notes !== undefined ? { notes } : undefined),
    ...(postalAddress !== undefined ? { postal_address: postalAddress } : undefined),
    ...(im !== undefined ? { im } : undefined),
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

function toContacts(key: string, value: unknown): ContactV2[] | undefined {
  if (!hasValue(value)) return undefined
  const contacts = (Array.isArray(value) ? value : [value])
    .map((item) => toText(key, item)?.trim())
    .filter((item): item is string => item !== undefined && item !== '')
    .map((item, index) => ({ value: item, primary: index === 0 }))

  return contacts.length > 0 ? contacts : undefined
}

function toText(key: string, value: unknown): string | undefined {
  if (!hasValue(value)) return undefined
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value)
  throw new PayloadValidationError(`${key} must be text.`)
}

function toWholeNumber(key: string, value: unknown): number | undefined {
  if (!hasValue(value)) return undefined
  const integer = toInteger(value)
  if (integer === undefined) throw new PayloadValidationError(`${key} must be a whole number.`)
  return integer
}

function toChoice<T extends string>(key: string, value: unknown, choices: readonly T[]): T | undefined {
  if (!hasValue(value)) return undefined
  const choice = choices.find((item) => item === value)
  if (choice === undefined) throw new PayloadValidationError(`${key} must be one of: ${choices.join(', ')}.`)
  return choice
}

function toLabelIds(value: unknown): number[] | undefined {
  if (!hasValue(value)) return undefined
  return (Array.isArray(value) ? value : [value]).flatMap((id) => toWholeNumber('label', id) ?? [])
}

function toNotes(value: unknown): string | undefined {
  const notes = toText('notes', value)
  if (notes !== undefined && notes.length > NOTES_MAX_LENGTH) {
    throw new PayloadValidationError(`notes must be ${NOTES_MAX_LENGTH} characters or fewer.`)
  }
  return notes
}

// The action's field schema has already checked that the address is an object of string parts
// and removed any unknown keys, so only the blank parts need dropping here.
function toPostalAddress(address: Payload['postal_address']): PostalAddressV2 | undefined {
  if (!address) return undefined
  const result: PostalAddressV2 = {}
  for (const key of POSTAL_ADDRESS_KEYS) {
    const part = address[key]
    if (hasValue(part)) result[key] = part
  }
  return Object.keys(result).length > 0 ? result : undefined
}

// The action's field schema has already checked that im is a list of objects with a string value,
// and removed any unknown keys. Blank accounts are dropped. If no account is marked primary, the first one is.
function toInstantMessengers(im: Payload['im']): ContactV2[] | undefined {
  const accounts = (im ?? []).filter((account) => hasValue(account.value))
  if (accounts.length === 0) return undefined
  const hasPrimary = accounts.some((account) => account.primary === true)
  return accounts.map((account, index) => ({
    value: account.value,
    // If an account is marked primary, only that one is primary. If none is marked, the first account is primary.
    primary: hasPrimary ? account.primary === true : index === 0,
    ...(hasValue(account.label) ? { label: account.label } : undefined)
  }))
}

function hasValue(value: unknown): boolean {
  return value !== undefined && value !== null && value !== ''
}

function hasContent(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0
  if (typeof value === 'object' && value !== null) return Object.values(value).some(hasValue)
  return hasValue(value)
}

function withContent(values: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => hasContent(value)))
}

import type { ModifiedResponse, RequestClient } from '@segment/actions-core'
import type { Payload } from '../generated-types'
import { toInteger, toRfc3339 } from '../../v2/shared-functions'
import type { PersonV2 } from './types'

export function buildPersonV2(payload: Payload, personId: number | null): PersonV2 {
  const { name, email, phone, add_time, visible_to, match_field, match_value, custom_fields } = payload

  const newPersonMatchField = !personId && match_field !== 'id' ? match_field : undefined

  // name, email and phone are typed fields and are handled below. Any other match field is a custom field.
  const customMatchField =
    newPersonMatchField && !['name', 'email', 'phone'].includes(newPersonMatchField)
      ? { [newPersonMatchField]: match_value }
      : undefined

  // In v1 every field was sent flat, so customers may have put standard fields such as org_id
  // or first_name in custom_fields, or chosen one as the match field.
  // Pipedrive v2 rejects those inside custom_fields, so these six are taken out here
  // and sent at the top level below. Everything else stays in custom, which is sent as custom_fields.
  const { job_title, marketing_status, first_name, last_name, org_id, label, ...custom }: Record<string, unknown> = {
    ...customMatchField,
    ...custom_fields
  }

  const hasSplitName = hasValue(first_name) || hasValue(last_name)
  // Pipedrive v2 rejects name when first_name or last_name is also sent.
  const personName = hasSplitName ? undefined : newPersonMatchField === 'name' ? match_value : name
  const emails = toContacts(newPersonMatchField === 'email' ? [match_value] : email)
  const phones = toContacts(newPersonMatchField === 'phone' ? [match_value] : phone)
  const addTime = personId ? undefined : toRfc3339(add_time)
  const visibleTo = toInteger(visible_to)

  return {
    ...(personName !== undefined ? { name: personName } : undefined),
    ...(emails ? { emails } : undefined),
    ...(phones ? { phones } : undefined),
    ...(addTime ? { add_time: addTime } : undefined),
    ...(visibleTo !== undefined ? { visible_to: visibleTo } : undefined),
    ...(hasValue(job_title) ? { job_title: String(job_title) } : undefined),
    ...(hasValue(marketing_status) ? { marketing_status: String(marketing_status) } : undefined),
    ...(hasValue(first_name) ? { first_name: String(first_name) } : undefined),
    ...(hasValue(last_name) ? { last_name: String(last_name) } : undefined),
    ...(hasValue(org_id) ? { org_id: asInteger(org_id) } : undefined),
    ...(hasValue(label) ? { label_ids: (Array.isArray(label) ? label : [label]).map(asInteger) } : undefined),
    ...(Object.keys(custom).length > 0 ? { custom_fields: custom } : undefined)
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

function toContacts(values: string[] = []): { value: string; primary: boolean }[] | undefined {
  const contacts = values
    .map((value) => value.trim())
    .filter((value) => value !== '')
    .map((value, index) => ({ value, primary: index === 0 }))

  return contacts.length > 0 ? contacts : undefined
}

function hasValue(value: unknown): boolean {
  return value !== undefined && value !== null && value !== ''
}

function asInteger(value: unknown): unknown {
  const integer = toInteger(value)
  return integer === undefined ? value : integer
}

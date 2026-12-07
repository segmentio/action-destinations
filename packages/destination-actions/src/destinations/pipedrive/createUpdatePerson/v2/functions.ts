import type { ModifiedResponse, RequestClient } from '@segment/actions-core'
import type { Payload } from '../generated-types'
import { toContacts, toInteger, toRfc3339 } from '../../v2/convert'
import { hoistPersonFields } from './hoist'
import type { PersonV2 } from './types'

export function buildPersonV2(payload: Payload, personId: number | null): PersonV2 {
  const person: PersonV2 = {
    name: payload.name,
    emails: toContacts(payload.email),
    phones: toContacts(payload.phone),
    add_time: personId ? undefined : toRfc3339(payload.add_time),
    visible_to: toInteger(payload.visible_to)
  }

  const custom: Record<string, unknown> = {}
  const matchField = !personId && payload.match_field !== 'id' ? payload.match_field : undefined

  if (matchField === 'name') person.name = payload.match_value
  else if (matchField === 'email') person.emails = toContacts([payload.match_value])
  else if (matchField === 'phone') person.phones = toContacts([payload.match_value])
  else if (matchField) custom[matchField] = payload.match_value

  Object.assign(custom, payload.custom_fields)

  const { fields, custom: customFields } = hoistPersonFields(custom)
  Object.assign(person, fields)

  if (person.first_name !== undefined || person.last_name !== undefined) delete person.name

  if (Object.keys(customFields).length > 0) person.custom_fields = customFields

  return person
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

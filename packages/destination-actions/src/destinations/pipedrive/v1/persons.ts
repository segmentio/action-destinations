import { ModifiedResponse } from '@segment/actions-core'
import type { RequestClient } from '@segment/actions-core'
import type { Payload } from '../createUpdatePerson/generated-types'
import { addCustomFieldsFromPayloadToEntity } from './utils'

export interface Person {
  name?: string
  email?: string[]
  phone?: string[]
  add_time?: string
  visible_to?: string
}

export function buildPerson(payload: Payload, personId: number | null): Person {
  const person: Person = {
    name: payload.name,
    email: payload.email,
    phone: payload.phone,
    add_time: payload.add_time ? `${payload.add_time}` : undefined,
    visible_to: payload.visible_to
  }

  if (!personId)
    if (payload.match_field)
      // if doing a create, include the match_field and match_value data so that it gets written to the new object
      Object.assign(person, { [payload.match_field]: payload.match_value })

  addCustomFieldsFromPayloadToEntity(payload, person)

  return person
}

export async function createOrUpdatePersonById(
  request: RequestClient,
  domain: string,
  personId: number | null,
  person: Person
): Promise<ModifiedResponse<void>> {
  if (personId) {
    // Update a person
    return request(`https://${domain}.pipedrive.com/api/v1/persons/${personId}`, {
      method: 'put',
      json: person
    })
  } else {
    // Create a person
    return request(`https://${domain}.pipedrive.com/api/v1/persons`, {
      method: 'post',
      json: person
    })
  }
}

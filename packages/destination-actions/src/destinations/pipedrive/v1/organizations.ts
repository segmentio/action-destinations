import { ModifiedResponse } from '@segment/actions-core'
import type { RequestClient } from '@segment/actions-core'
import type { Payload } from '../createUpdateOrganization/generated-types'
import { addCustomFieldsFromPayloadToEntity } from './utils'

export interface Organization {
  name?: string
  add_time?: string
  visible_to?: string
}

export function buildOrganization(payload: Payload, organizationId: number | null): Organization {
  const organization: Organization = {
    name: payload.name,
    add_time: payload.add_time ? `${payload.add_time}` : undefined,
    visible_to: payload.visible_to
  }

  if (!organizationId)
    if (payload.match_field && payload.match_value)
      // if doing a create, write the match_field and match_value data to the new Organization object's custom field
      Object.assign(organization, { [payload.match_field]: payload.match_value })

  addCustomFieldsFromPayloadToEntity(payload, organization)

  return organization
}

export async function createOrUpdateOrganizationById(
  request: RequestClient,
  domain: string,
  organizationId: number | null,
  organization: Organization
): Promise<ModifiedResponse<void>> {
  if (organizationId) {
    // Update an organization
    return request(`https://${domain}.pipedrive.com/api/v1/organizations/${organizationId}`, {
      method: 'put',
      json: organization
    })
  } else {
    // Create an organization
    return request(`https://${domain}.pipedrive.com/api/v1/organizations`, {
      method: 'post',
      json: organization
    })
  }
}

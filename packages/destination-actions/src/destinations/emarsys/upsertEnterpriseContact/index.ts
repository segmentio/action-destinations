import {
  ActionDefinition,
  APIError,
  InvalidAuthenticationError,
  PayloadValidationError,
  RetryableError
} from '@segment/actions-core'
import type { Settings } from '../generated-types'
import type { Payload } from './generated-types'
import { createEmarsysRequest, getApiBaseUrl, isLegacyAuth } from '../emarsys-helper'

const encodeIdentifier = (value: string): string =>
  encodeURIComponent(value).replace(/[!'()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)

const validateBusinessAreas = (value: unknown): string[] | undefined => {
  if (value === undefined) return undefined
  if (!Array.isArray(value) || value.length === 0 || value.some((id) => typeof id !== 'string' || !id.trim())) {
    throw new PayloadValidationError('Business Area IDs must be a non-empty list of non-empty strings.')
  }
  return value as string[]
}

const action: ActionDefinition<Settings, Payload> = {
  title: 'Upsert Enterprise Contact',
  description:
    'Insert or update a SAP Engagement Cloud Enterprise contact using named fields and OAuth authentication. Uses the Enterprise Contact API PUT upsert contract.',
  fields: {
    key_field: {
      label: 'Contact Identifier Field',
      description: 'The field string ID used to identify the contact, such as primaryEmail.',
      type: 'string',
      required: true,
      default: 'primaryEmail'
    },
    key_value: {
      label: 'Contact Identifier',
      description: 'The value of the identifier field, such as the contact email address.',
      type: 'string',
      required: true
    },
    contact_data: {
      label: 'Contact Data',
      description:
        'Contact JSON using Enterprise field names, such as primaryEmail, firstName, gender.code and extensionFields. Supply the fields required by your account for a PUT upsert; omitted-field behavior must be verified before migrating existing mappings.',
      type: 'object',
      required: true,
      additionalProperties: true
    },
    businessAreaIds: {
      label: 'Business Area IDs',
      description:
        'Optional list of Business Area IDs assigned to this contact. Omit when Business Areas are disabled. Use IDs, not display names or UUIDs. Must match businessAreaIds if already supplied in Contact Data.',
      type: 'string',
      multiple: true,
      required: false
    }
  },
  perform: async (request, { settings, payload }) => {
    if (isLegacyAuth(settings)) {
      throw new InvalidAuthenticationError('Upsert Enterprise Contact requires Emarsys OAuth authentication.')
    }
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(payload.key_field) || !payload.key_value.trim()) {
      throw new PayloadValidationError('Supply a contact field string ID and a non-empty contact identifier.')
    }
    const contact = { ...payload.contact_data }
    const mappedAreas = validateBusinessAreas(payload.businessAreaIds)
    const contactAreas = validateBusinessAreas(contact.businessAreaIds)
    if (mappedAreas !== undefined) {
      if (contactAreas !== undefined && JSON.stringify(mappedAreas) !== JSON.stringify(contactAreas)) {
        throw new PayloadValidationError('Business Area IDs must match businessAreaIds in Contact Data.')
      }
      contact.businessAreaIds = mappedAreas
    }
    const response = await createEmarsysRequest(request, settings)(
      `${getApiBaseUrl(settings, '/api/contact/v1/')}contacts(${payload.key_field}=${encodeIdentifier(
        payload.key_value
      )})`,
      { method: 'put', json: contact, throwHttpErrors: false }
    )
    switch (response.status) {
      case 201:
      case 204:
        return response
      case 401:
        throw new InvalidAuthenticationError('Emarsys rejected the API credentials.')
      case 403:
        throw new APIError('Please check the permissions of your Enterprise Contact API credentials.', 403)
      case 429:
        throw new RetryableError('Rate limit reached.')
      default:
        if (response.status >= 500) throw new RetryableError('Emarsys API is temporarily unavailable.')
        throw new APIError(
          'The Enterprise contact could not be upserted. Check the identifier and contact data.',
          response.status
        )
    }
  }
}

export default action

import type { ActionDefinition } from '@segment/actions-core'
import type { Settings } from '../generated-types'
import type { Payload } from './generated-types'
import {
  getFields,
  createEmarsysRequest,
  handleEmarsysResponse,
  getApiBaseUrl,
  ContactData,
  ContactsApiPayload,
  BufferBatchContacts,
  BufferBatchContactItem
} from '../emarsys-helper'

const action: ActionDefinition<Settings, Payload> = {
  title: 'Upsert Contact',
  description: 'Insert or update a contact on the Emarsys platform',
  fields: {
    key_field: {
      label: 'Key field',
      description: 'The field to use to find the contact',
      type: 'string',
      required: true,
      dynamic: true
    },
    key_value: {
      label: 'Key value',
      description: 'Value for the key field used to find the contact. E.g. the email address ',
      type: 'string',
      required: true,
      dynamic: false
    },
    write_field: {
      label: 'Fields to write',
      description:
        'Use the emarsys field id (number) as key and set a value (string) (static, function or event variable)',
      type: 'object',
      required: true,
      additionalProperties: true,
      properties: {},
      default: {
        1: { '@path': '$.traits.firstName' },
        2: { '@path': '$.traits.lastName' },
        3: { '@path': '$.traits.email' }
      }
    }
  },
  dynamicFields: {
    key_field: async (request, data) => {
      return getFields(request, data.settings)
    }
  },
  perform: async (request, data) => {
    const emarsysRequest = createEmarsysRequest(request, data.settings)
    const contact: ContactData = {}

    contact[data.payload.key_field] = data.payload.key_value
    Object.assign(contact, data.payload.write_field)
    const payload: ContactsApiPayload = {
      key_id: data.payload.key_field,
      contacts: [contact]
    }
    const response = await emarsysRequest(`${getApiBaseUrl(data.settings)}contact/?create_if_not_exists=1`, {
      method: 'put',
      json: payload,
      throwHttpErrors: false
    })

    return handleEmarsysResponse(response, 'Contact could not be upserted')
  },
  performBatch: async (request, data) => {
    if (data && data.payload && Array.isArray(data.payload)) {
      const emarsysRequest = createEmarsysRequest(request, data.settings)
      const batches: BufferBatchContacts = {}
      data.payload.forEach((payload: Payload) => {
        if (!batches[`${payload.key_field}`]) {
          batches[`${payload.key_field}`] = {
            key_id: payload.key_field,
            contacts: []
          }
        }
        let contact: ContactData = {}
        contact[payload.key_field] = payload.key_value
        contact = Object.assign(contact, payload.write_field)
        batches[`${payload.key_field}`].contacts.push(contact)
      })

      const requests = []
      for (const key in batches) {
        const batch: BufferBatchContactItem = batches[key]
        const payload: ContactsApiPayload = {
          key_id: batch.key_id,
          contacts: batch.contacts
        }
        const response = emarsysRequest(`${getApiBaseUrl(data.settings)}contact/?create_if_not_exists=1`, {
          method: 'put',
          json: payload,
          throwHttpErrors: false
        })
        requests.push(response.then((result) => handleEmarsysResponse(result, 'Contact could not be upserted')))
      }
      if (requests.length > 0) {
        return Promise.all(requests)
      }
    }
    return 0
  }
}

export default action

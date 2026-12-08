import { PayloadValidationError, ActionDefinition } from '@segment/actions-core'
import type { Settings } from '../generated-types'
import type { Payload } from './generated-types'
import {
  getContactLists,
  getFields,
  createEmarsysRequest,
  handleEmarsysResponse,
  getApiBaseUrl,
  ContactListApiPayload,
  BufferBatchContactList,
  BufferBatchContactListItem
} from '../emarsys-helper'

const action: ActionDefinition<Settings, Payload> = {
  title: 'Add to Contact List',
  description: 'Add a contact to a contact list. The contact must exist before it can be added.',
  fields: {
    contactlistid: {
      label: 'Id of the contact list',
      description: 'The Id of the contactlist',
      type: 'integer',
      required: true,
      dynamic: true
    },
    key_field: {
      label: 'Key field',
      description: 'The field to use to find the contact',
      type: 'string',
      required: true,
      dynamic: true
    },
    key_value: {
      label: 'Key value',
      description: 'Value for the key field used to find the contact. E.g. the email address  ',
      type: 'string',
      required: true,
      dynamic: false
    }
  },
  dynamicFields: {
    contactlistid: async (request, data) => {
      return getContactLists(request, data.settings)
    },
    key_field: async (request, data) => {
      return getFields(request, data.settings)
    }
  },
  perform: async (request, data) => {
    data.payload.contactlistid = parseInt(data.payload.contactlistid.toString().replace(/[^0-9]/g, ''))

    if (data.payload.contactlistid > 0) {
      const emarsysRequest = createEmarsysRequest(request, data.settings)
      const payload: ContactListApiPayload = {
        key_id: data.payload.key_field,
        external_ids: [data.payload.key_value]
      }
      const response = await emarsysRequest(
        `${getApiBaseUrl(data.settings)}contactlist/${data.payload.contactlistid}/add`,
        {
          method: 'post',
          json: payload,
          throwHttpErrors: false
        }
      )

      return handleEmarsysResponse(response, 'The contact could not be added to the contact list')
    } else {
      throw new PayloadValidationError('ContactlistId must be >0')
    }
  },
  performBatch: async (request, data) => {
    if (data && data.payload && Array.isArray(data.payload)) {
      const emarsysRequest = createEmarsysRequest(request, data.settings)
      const batches: BufferBatchContactList = {}
      data.payload.forEach((payload: Payload) => {
        if (!batches[`${payload.contactlistid}-${payload.key_field}`]) {
          batches[`${payload.contactlistid}-${payload.key_field}`] = {
            contactlistid: payload.contactlistid,
            key_id: payload.key_field,
            external_ids: []
          }
        }
        if (payload.key_value && payload.key_value !== '') {
          batches[`${payload.contactlistid}-${payload.key_field}`].external_ids.push(payload.key_value)
        }
      })

      const requests = []
      for (const key in batches) {
        const batch: BufferBatchContactListItem = batches[key]
        const payload: ContactListApiPayload = {
          key_id: batch.key_id,
          external_ids: batch.external_ids
        }
        const response = emarsysRequest(`${getApiBaseUrl(data.settings)}contactlist/${batch.contactlistid}/add`, {
          method: 'post',
          json: payload,
          throwHttpErrors: false
        })
        requests.push(
          response.then((result) => handleEmarsysResponse(result, 'The contact could not be added to the contact list'))
        )
      }
      if (requests.length > 0) {
        return Promise.all(requests)
      }
    }
    return 0
  }
}

export default action

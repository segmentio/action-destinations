import { ActionDefinition, PayloadValidationError } from '@segment/actions-core'
import type { Settings } from '../generated-types'
import type { Payload } from './generated-types'
import {
  getEvents,
  getFields,
  createEmarsysRequest,
  handleEmarsysResponse,
  getApiBaseUrl,
  BufferBatchTriggerEvent,
  BufferBatchTriggerEventItem,
  TriggerEventData,
  TriggerEventApiPayload,
  TriggerEventsApiPayload
} from '../emarsys-helper'

const action: ActionDefinition<Settings, Payload> = {
  title: 'Trigger Event',
  description:
    'Trigger an external event on the Emarsys platform to launch automation programs. Note: You can only pass objects to event_payload (no literals, no arrays).',
  fields: {
    eventid: {
      label: 'Id of the external event',
      description: 'The Id of the external event',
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
      description: 'Value for the key field used to find the contact. E.g. the email address ',
      type: 'string',
      required: true,
      dynamic: false
    },
    event_payload: {
      label: 'Event payload',
      description:
        'A JSON object that will be passed to the Emarsys template engine and can be used for personalization',
      type: 'object',
      additionalProperties: true,
      required: false,
      allowNull: true
    }
  },
  dynamicFields: {
    eventid: async (request, data) => {
      return getEvents(request, data.settings)
    },
    key_field: async (request, data) => {
      return getFields(request, data.settings)
    }
  },
  perform: async (request, data) => {
    data.payload.eventid = parseInt(data.payload.eventid.toString().replace(/[^0-9]/g, ''))

    if (data.payload.eventid > 0) {
      const emarsysRequest = createEmarsysRequest(request, data.settings)
      const payload: TriggerEventApiPayload = {
        key_id: data.payload.key_field,
        external_id: data.payload.key_value,
        data: <TriggerEventData>data.payload.event_payload ?? null
      }

      const response = await emarsysRequest(`${getApiBaseUrl(data.settings)}event/${data.payload.eventid}/trigger`, {
        method: 'post',
        json: payload,
        throwHttpErrors: false
      })

      return handleEmarsysResponse(response, 'The event could not be triggered')
    } else {
      throw new PayloadValidationError('eventid must be >0')
    }
  },
  performBatch: async (request, data) => {
    if (data && data.payload && Array.isArray(data.payload)) {
      const emarsysRequest = createEmarsysRequest(request, data.settings)
      const batches: BufferBatchTriggerEvent = {}
      data.payload.forEach((payload: Payload) => {
        if (!batches[`${payload.eventid}-${payload.key_field}`]) {
          batches[`${payload.eventid}-${payload.key_field}`] = {
            event_id: payload.eventid,
            key_id: payload.key_field,
            keys: []
          }
        }
        batches[`${payload.eventid}-${payload.key_field}`].keys.push({
          external_id: payload.key_value,
          data: (payload.event_payload as TriggerEventData) ?? null
        })
      })

      const requests = []
      for (const key in batches) {
        const batch: BufferBatchTriggerEventItem = batches[key]
        const payload: TriggerEventsApiPayload = {
          key_id: batch.key_id,
          contacts: batch.keys
        }
        const response = emarsysRequest(`${getApiBaseUrl(data.settings)}event/${batch.event_id}/trigger`, {
          method: 'post',
          json: payload,
          throwHttpErrors: false
        })
        requests.push(response.then((result) => handleEmarsysResponse(result, 'The event could not be triggered')))
      }
      if (requests.length > 0) {
        return Promise.all(requests)
      }
    }
    return 0
  }
}

export default action

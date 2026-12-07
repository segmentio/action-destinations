import {
  APIError,
  ActionDefinition,
  RetryableError,
  InvalidAuthenticationError,
  PayloadValidationError
} from '@segment/actions-core'
import type { Settings } from '../generated-types'
import type { Payload } from './generated-types'
import { createEmarsysRequest, getApiBaseUrl, isLegacyAuth, TriggerEventData } from '../emarsys-helper'

const action: ActionDefinition<Settings, Payload> = {
  title: 'Trigger Engagement Event',
  description:
    'Trigger an engagement event (only available with new authentication). JSON schema must be configured in Engagement cloud before it can be used here.',
  fields: {
    integrationId: {
      label: 'Id of the integration',
      description: 'The id of the integration',
      type: 'string',
      required: true,
      dynamic: false
    },
    eventConfigurationId: {
      label: 'Id of the event configuration',
      description: 'The id of the event configuration',
      type: 'string',
      required: true,
      dynamic: false
    },
    business_area_id: {
      label: 'Business Area ID',
      description:
        'Optional Business Area ID for Enterprise event schemas that use event.business_area_id. Use the ID of the campaign or resource associated with this event. Leave empty for other schemas.',
      type: 'string',
      required: false
    },
    event_payload: {
      label: 'Event payload',
      description: 'A JSON object that will be passed to the Engagement Cloud',
      type: 'object',
      additionalProperties: true,
      required: false,
      allowNull: true
    }
  },
  perform: async (request, data) => {
    if (isLegacyAuth(data.settings)) {
      throw new InvalidAuthenticationError('Trigger Engagement Event requires Emarsys OAuth authentication.')
    }
    const { integrationId, eventConfigurationId } = data.payload
    if (![integrationId, eventConfigurationId].every((id) => /^[A-Za-z0-9-]+$/.test(id))) {
      throw new PayloadValidationError(
        'Integration and event configuration IDs must contain only letters, numbers and hyphens.'
      )
    }
    let payload = <TriggerEventData>data.payload.event_payload ?? null
    const businessAreaId = data.payload.business_area_id
    if (businessAreaId !== undefined) {
      if (!businessAreaId.trim()) {
        throw new PayloadValidationError('Business Area ID must be a non-empty string.')
      }
      const event = payload?.event
      if (event !== undefined && (event === null || typeof event !== 'object' || Array.isArray(event))) {
        throw new PayloadValidationError('The event payload must contain an event object when using Business Area ID.')
      }
      const eventData = (event ?? {}) as TriggerEventData
      if (eventData.business_area_id !== undefined && eventData.business_area_id !== businessAreaId) {
        throw new PayloadValidationError('Business Area ID must match event.business_area_id in the event payload.')
      }
      payload = { ...payload, event: { ...eventData, business_area_id: businessAreaId } }
    }
    const emarsysRequest = createEmarsysRequest(request, data.settings)

    const response = await emarsysRequest(
      `${getApiBaseUrl(
        data.settings,
        '/api/engagementevent/v1/'
      )}integrations/${integrationId}/eventConfigurations/${eventConfigurationId}/events`,
      {
        method: 'post',
        json: payload,
        throwHttpErrors: false
      }
    )

    switch (response?.status) {
      case 200:
      case 202:
        return response
      case 400:
        throw new APIError(
          'The engagement event could not be triggered. Check its configuration and program connection.',
          400
        )
      case 401:
        throw new InvalidAuthenticationError('Emarsys rejected the API credentials.')
      case 403:
        throw new APIError('Please check the permissions of your API credentials.', 403)
      case 422: {
        let errorbody: { error?: { message?: string } } = {}
        try {
          errorbody = await response.json()
        } catch {
          throw new APIError('Unprocessable entity. Invalid JSON response', 422)
        }
        throw new APIError(
          `Unprocessable entity: ${errorbody?.error?.message ?? 'Emarsys rejected the event payload.'}`,
          422
        )
      }

      case 429:
        throw new RetryableError('Rate limit reached.')
      default:
        if (response.status >= 500) throw new RetryableError('Emarsys API is temporarily unavailable.')
        throw new APIError('The engagement event could not be triggered.', response.status)
    }
  }
}

export default action

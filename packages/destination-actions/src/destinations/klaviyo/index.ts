import {
  IntegrationError,
  AudienceDestinationDefinition,
  PayloadValidationError,
  APIError,
  defaultValues
} from '@segment/actions-core'
import type { Settings, AudienceSettings } from './generated-types'

import { API_URL } from './config'
import upsertProfile from './upsertProfile'
import addProfileToList from './addProfileToList'
import removeProfileFromList from './removeProfileFromList'
import trackEvent from './trackEvent'
import orderCompleted from './orderCompleted'
import subscribeProfile from './subscribeProfile'
import { buildHeaders, getRevisionDate, trackRevisionUsage } from './functions'
import removeProfile from './removeProfile'
import addOrRemoveProfilesFromList from './addOrRemoveProfilesFromList'

import unsubscribeProfile from './unsubscribeProfile'

const destination: AudienceDestinationDefinition<Settings, AudienceSettings> = {
  name: 'Klaviyo (Actions)',
  slug: 'actions-klaviyo',
  mode: 'cloud',

  authentication: {
    scheme: 'custom',
    fields: {
      api_key: {
        type: 'password',
        label: 'API Key',
        description: `You can find this by going to Klaviyo's UI and clicking Account > Settings > API Keys > Create API Key`,
        required: true
      }
    },
    testAuthentication: (request) => {
      return request(`${API_URL}/accounts/`, {
        method: 'get'
      })
    }
  },

  onDelete: async (request, { payload }) => {
    return request(`${API_URL}/data-privacy-deletion-jobs/`, {
      method: 'post',
      json: {
        data: {
          type: 'data-privacy-deletion-job',
          attributes: {
            profile: {
              data: {
                type: 'profile',
                id: payload.userId
              }
            }
          }
        }
      }
    })
  },

  extendRequest({ settings, features, statsContext }) {
    trackRevisionUsage(getRevisionDate(features), statsContext)
    return {
      headers: buildHeaders(settings.api_key, features)
    }
  },
  audienceFields: {
    listId: {
      label: 'List Id',
      description: `The default List ID to subscribe users to. This list takes precedence over the new list segment auto creates when attaching this destination to an audience.`,
      type: 'string'
    }
  },
  audienceConfig: {
    mode: {
      type: 'synced',
      full_audience_sync: false
    },
    async createAudience(request, createAudienceInput) {
      const audienceName = createAudienceInput.audienceName
      const apiKey = createAudienceInput.settings.api_key
      const defaultAudienceId = createAudienceInput.audienceSettings?.listId

      if (defaultAudienceId) {
        return { externalId: defaultAudienceId }
      }

      if (!audienceName) {
        throw new PayloadValidationError('Missing audience name value')
      }

      if (!apiKey) {
        throw new PayloadValidationError('Missing Api Key value')
      }

      trackRevisionUsage(getRevisionDate(createAudienceInput.features), createAudienceInput.statsContext)
      const response = await request(`${API_URL}/lists`, {
        method: 'POST',
        headers: buildHeaders(apiKey, createAudienceInput.features),
        json: {
          data: { type: 'list', attributes: { name: audienceName } }
        }
      })
      const r = await response.json()
      return {
        externalId: r.data.id
      }
    },
    async getAudience(request, getAudienceInput) {
      const defaultAudienceId = getAudienceInput.audienceSettings?.listId

      if (defaultAudienceId) {
        getAudienceInput.externalId = defaultAudienceId
      }

      const listId = getAudienceInput.externalId
      const apiKey = getAudienceInput.settings.api_key

      trackRevisionUsage(getRevisionDate(getAudienceInput.features), getAudienceInput.statsContext)
      const response = await request(`${API_URL}/lists/${listId}`, {
        method: 'GET',
        headers: buildHeaders(apiKey, getAudienceInput.features),
        throwHttpErrors: false
      })

      if (!response.ok) {
        const errorResponse = await response.json()
        const klaviyoErrorDetail = errorResponse.errors[0].detail
        throw new APIError(klaviyoErrorDetail, response.status)
      }

      const r = await response.json()
      const externalId = r.data.id

      if (externalId !== getAudienceInput.externalId) {
        throw new IntegrationError(
          "Unable to verify ownership over audience. Segment Audience ID doesn't match The Klaviyo List Id.",
          'INVALID_REQUEST_DATA',
          400
        )
      }

      return {
        externalId
      }
    }
  },
  actions: {
    upsertProfile,
    addProfileToList,
    removeProfileFromList,
    trackEvent,
    orderCompleted,
    subscribeProfile,
    unsubscribeProfile,
    removeProfile,
    addOrRemoveProfilesFromList
  },
  presets: [
    {
      name: 'Entities Audience Entered',
      partnerAction: 'addProfileToList',
      mapping: defaultValues(addProfileToList.fields),
      type: 'specificEvent',
      eventSlug: 'warehouse_audience_entered_track'
    },
    {
      name: 'Entities Audience Exited',
      partnerAction: 'removeProfileFromList',
      mapping: defaultValues(removeProfileFromList.fields),
      type: 'specificEvent',
      eventSlug: 'warehouse_audience_exited_track'
    },
    {
      name: 'Associated Entity Added',
      partnerAction: 'addProfileToList',
      mapping: defaultValues(addProfileToList.fields),
      type: 'specificEvent',
      eventSlug: 'warehouse_entity_added_track'
    },
    {
      name: 'Associated Entity Removed',
      partnerAction: 'removeProfileFromList',
      mapping: defaultValues(removeProfileFromList.fields),
      type: 'specificEvent',
      eventSlug: 'warehouse_entity_removed_track'
    },
    {
      name: 'Journeys Step Entered',
      partnerAction: 'addProfileToList',
      mapping: defaultValues(addProfileToList.fields),
      type: 'specificEvent',
      eventSlug: 'journeys_step_entered_track'
    },
    {
      name: 'Journeys Step Entered',
      partnerAction: 'trackEvent',
      mapping: defaultValues(trackEvent.fields),
      type: 'specificEvent',
      eventSlug: 'journeys_step_entered_track'
    },
    {
      name: 'Journeys Step Entered',
      partnerAction: 'orderCompleted',
      mapping: defaultValues(orderCompleted.fields),
      type: 'specificEvent',
      eventSlug: 'journeys_step_entered_track'
    },
    {
      name: 'Journeys Step Entered',
      partnerAction: 'subscribeProfile',
      mapping: defaultValues(subscribeProfile.fields),
      type: 'specificEvent',
      eventSlug: 'journeys_step_entered_track'
    },
    {
      name: 'Journeys Step Entered',
      partnerAction: 'unsubscribeProfile',
      mapping: defaultValues(unsubscribeProfile.fields),
      type: 'specificEvent',
      eventSlug: 'journeys_step_entered_track'
    },
    {
      name: 'Journey Step All Events',
      partnerAction: 'addOrRemoveProfilesFromList',
      mapping: defaultValues(addOrRemoveProfilesFromList.fields),
      type: 'specificEvent',
      eventSlug: 'journey_step_all_events_track'
    }
  ]
}

export default destination

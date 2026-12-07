import { InvalidAuthenticationError } from '@segment/actions-core'
import type { DestinationDefinition } from '@segment/actions-core'
import type { Settings } from './generated-types'
import addToContactList from './addToContactList'
import removeFromContactList from './removeFromContactList'
import triggerEvent from './triggerEvent'
import upsertContact from './upsertContact'
import upsertEnterpriseContact from './upsertEnterpriseContact'
import { getApiBaseUrl, createEmarsysRequest } from './emarsys-helper'
import { USER_AGENT_HEADER } from './constants'

import triggerEngagementEvent from './triggerEngagementEvent'

const destination: DestinationDefinition<Settings> = {
  name: 'Emarsys (Actions)',
  slug: 'actions-emarsys',
  mode: 'cloud',

  authentication: {
    scheme: 'custom',
    fields: {
      auth_type: {
        label: 'Authentication Method',
        description: 'Select which authentication method to use.',
        type: 'string',
        default: 'new',
        choices: [
          { label: 'New (Recommended)', value: 'new' },
          { label: 'Legacy', value: 'legacy' }
        ]
      },
      api_user: {
        label: 'API username (legacy)',
        description: 'Your Emarsys API username. Required when using legacy authentication.',
        type: 'string',
        required: false,
        depends_on: {
          match: 'any',
          conditions: [
            { fieldKey: 'auth_type', operator: 'is', value: undefined },
            { fieldKey: 'auth_type', operator: 'is', value: 'legacy' }
          ]
        }
      },
      api_password: {
        label: 'API password (legacy)',
        description: 'Your Emarsys API password. Required when using legacy authentication.',
        type: 'password',
        required: false,
        depends_on: {
          match: 'any',
          conditions: [
            { fieldKey: 'auth_type', operator: 'is', value: undefined },
            { fieldKey: 'auth_type', operator: 'is', value: 'legacy' }
          ]
        }
      },
      apiAuthEndpoint: {
        label: 'Auth endpoint',
        description: 'Authentication endpoint URL. Required when using new (OIDC) authentication.',
        type: 'string',
        format: 'uri',
        required: false,
        default: 'https://auth.emarsys.net/oauth2/token',
        depends_on: {
          conditions: [{ fieldKey: 'auth_type', operator: 'is', value: 'new' }]
        }
      },
      apiBaseUrl: {
        label: 'API base URL',
        description:
          'The Suite API base URL, including /api/v3/. Use the regional host supplied for your Emarsys or SAP Engagement Cloud account. Engagement Events and Enterprise Contacts use their service paths on this host. Required when using new (OIDC) authentication.',
        type: 'string',
        format: 'uri',
        required: false,
        default: 'https://api.emarsys.net/api/v3/',
        depends_on: {
          conditions: [{ fieldKey: 'auth_type', operator: 'is', value: 'new' }]
        }
      },
      apiClientId: {
        label: 'API ClientId',
        description: 'The ClientId for API authentication. Required when using new (OIDC) authentication.',
        type: 'string',
        required: false,
        depends_on: {
          conditions: [{ fieldKey: 'auth_type', operator: 'is', value: 'new' }]
        }
      },
      apiClientSecret: {
        label: 'API Client Secret',
        description: 'The Client Secret for API authentication. Required when using new (OIDC) authentication.',
        type: 'password',
        required: false,
        depends_on: {
          conditions: [{ fieldKey: 'auth_type', operator: 'is', value: 'new' }]
        }
      }
    },
    testAuthentication: async (request, { settings }) => {
      const response = await createEmarsysRequest(request, settings)(`${getApiBaseUrl(settings)}settings`, {
        method: 'get',
        throwHttpErrors: false
      })
      if (response.status === 200) {
        try {
          const body = await response.json()
          if (body?.replyCode === 0 && body?.data?.id > 0) return true
        } catch {
          throw new InvalidAuthenticationError('Emarsys returned an invalid authentication response.')
        }
      }
      throw new InvalidAuthenticationError('Emarsys authentication failed.')
    }
  },

  actions: {
    upsertContact,
    upsertEnterpriseContact,
    addToContactList,
    removeFromContactList,
    triggerEvent,
    triggerEngagementEvent
  },

  extendRequest: () => ({
    headers: { 'User-Agent': USER_AGENT_HEADER }
  })
}

export default destination

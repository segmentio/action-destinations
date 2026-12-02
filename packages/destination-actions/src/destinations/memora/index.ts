import type { DestinationDefinition } from '@segment/actions-core'
import type { Settings } from './generated-types'

import upsertProfile from './upsertProfile'
import trackEvent from './trackEvent'
import { API_VERSION } from './versioning-info'
import { getMemoryBaseUrl } from './constants'

const destination: DestinationDefinition<Settings> = {
  name: 'Memora',
  slug: 'actions-memora',
  mode: 'cloud',

  authentication: {
    scheme: 'basic',
    fields: {
      username: {
        label: 'API Key',
        description:
          'Your Twilio API Key. You can find this in your [Twilio Console](https://console.twilio.com/) under Account > API Keys & Tokens.',
        type: 'string',
        required: true
      },
      password: {
        label: 'API Secret',
        description:
          'Your Twilio API Secret. This is provided when you create an API Key in your [Twilio Console](https://console.twilio.com/) under Account > API Keys & Tokens.',
        type: 'password',
        required: true
      },
      twilioAccount: {
        label: 'Twilio Account ID',
        description:
          'Your Twilio Account ID. This can be found at the top of your [Twilio Console Dashboard](https://console.twilio.com/).',
        type: 'string',
        required: true
      },
      producerId: {
        label: 'Event Producer ID',
        description:
          'The ID of the Twilio Event Producer that Track Event sends behavioral events to (starts with `events_producer_`). Required only for the Track Event action.',
        type: 'string',
        required: false
      },
      producerWriteKey: {
        label: 'Event Producer Write Key',
        description:
          'The write key of the Twilio Event Producer (starts with `events_writekey_`). Required only for the Track Event action.',
        type: 'password',
        required: false
      },
      twilioEnvironment: {
        label: 'Twilio Environment',
        description:
          'For internal Twilio testing only. Leave empty. Selects the Twilio environment this destination calls; it is ignored in production, where the destination always uses Twilio production.',
        type: 'string',
        required: false,
        choices: [
          { label: 'Development', value: 'dev' },
          { label: 'Stage', value: 'stage' },
          { label: 'Production', value: 'production' }
        ]
      }
    },
    testAuthentication: (request, { settings }) => {
      return request(`${getMemoryBaseUrl(settings)}/${API_VERSION}/ControlPlane/Stores?pageSize=1`, {
        method: 'GET',
        username: settings.username,
        password: settings.password,
        headers: {
          'X-Pre-Auth-Context': settings.twilioAccount
        }
      })
    }
  },

  actions: {
    upsertProfile,
    trackEvent
  }
}

export default destination

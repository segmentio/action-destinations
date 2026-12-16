import type { DestinationDefinition } from '@segment/actions-core'
import { defaultValues } from '@segment/actions-core'
import type { Settings } from './generated-types'
import { FERNDESK_URL } from './constants'
import identifyContact from './identifyContact'
import trackEvent from './trackEvent'
import identifyCompany from './identifyCompany'

const destination: DestinationDefinition<Settings> = {
  name: 'Ferndesk (Actions)',
  slug: 'actions-ferndesk',
  mode: 'cloud',
  description:
    "Send Segment identify, track and group calls to Ferndesk, so your support team and AI agent see each customer's traits, company and latest product events.",
  authentication: {
    scheme: 'custom',
    fields: {
      apiKey: {
        label: 'API Key',
        description: 'Your Ferndesk Segment key. In Ferndesk, go to Integrations, then Segment, then Connect.',
        type: 'password',
        required: true
      }
    },
    testAuthentication: (request) => request(`${FERNDESK_URL}/me`)
  },
  extendRequest({ settings }) {
    return { headers: { Authorization: `Bearer ${settings.apiKey}` } }
  },
  presets: [
    {
      name: 'Identify Contact',
      subscribe: 'type = "identify"',
      partnerAction: 'identifyContact',
      mapping: defaultValues(identifyContact.fields),
      type: 'automatic'
    },
    {
      name: 'Track Event',
      subscribe: 'type = "track"',
      partnerAction: 'trackEvent',
      mapping: defaultValues(trackEvent.fields),
      type: 'automatic'
    },
    {
      name: 'Identify Company',
      subscribe: 'type = "group"',
      partnerAction: 'identifyCompany',
      mapping: defaultValues(identifyCompany.fields),
      type: 'automatic'
    }
  ],
  actions: {
    identifyContact,
    trackEvent,
    identifyCompany
  }
}

export default destination

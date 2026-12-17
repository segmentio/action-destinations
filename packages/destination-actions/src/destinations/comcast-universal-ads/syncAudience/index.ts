import type { ActionDefinition } from '@segment/actions-core'
import { MAX_USERS_PER_REQUEST } from '../constants'
import { syncAudience } from '../functions'
import type { Settings } from '../generated-types'
import type { Payload } from './generated-types'

const action: ActionDefinition<Settings, Payload> = {
  title: 'Sync Audience',
  description:
    'Adds profiles to, and removes them from, a Universal Ads audience as they enter and exit an Engage audience.',
  defaultSubscription: 'type = "identify" or type = "track"',
  fields: {
    email: {
      label: 'Email',
      description: "The profile's email address. Universal Ads matches audience members by email.",
      type: 'string',
      required: true,
      default: {
        '@if': {
          exists: { '@path': '$.traits.email' },
          then: { '@path': '$.traits.email' },
          else: { '@path': '$.properties.email' }
        }
      }
    },
    segment_audience_key: {
      label: 'Audience Key',
      description:
        'The Engage audience key. Engage sets it automatically; it also becomes the audience name in Universal Ads.',
      type: 'string',
      required: true,
      readOnly: true,
      default: { '@path': '$.context.personas.computation_key' }
    },
    segment_audience_id: {
      label: 'Audience ID',
      description:
        'The Engage audience ID. Engage sets it automatically; it links the Engage audience to its Universal Ads audience.',
      type: 'string',
      required: true,
      readOnly: true,
      default: { '@path': '$.context.personas.computation_id' }
    },
    traits_or_props: {
      label: 'Traits or Properties',
      description:
        "The event's traits or properties, which carry the true/false audience membership value. This field should not need to be edited.",
      type: 'object',
      required: true,
      unsafe_hidden: true,
      default: {
        '@if': {
          exists: { '@path': '$.properties' },
          then: { '@path': '$.properties' },
          else: { '@path': '$.traits' }
        }
      }
    },
    enable_batching: {
      label: 'Enable Batching',
      description: 'When enabled, Segment sends events to Universal Ads in batches.',
      type: 'boolean',
      required: true,
      default: true,
      unsafe_hidden: true
    },
    batch_size: {
      label: 'Batch Size',
      description: 'Maximum number of events to include in each batch. Actual batch sizes may be lower.',
      type: 'number',
      required: false,
      default: MAX_USERS_PER_REQUEST,
      minimum: 100,
      maximum: MAX_USERS_PER_REQUEST,
      unsafe_hidden: true
    },
    batch_keys: {
      label: 'Batch Keys',
      description: 'The keys used to group events into batches. Every batch holds one Engage audience.',
      type: 'string',
      required: false,
      multiple: true,
      unsafe_hidden: true,
      default: ['segment_audience_id']
    }
  },
  perform: async (request, { settings, payload }) => {
    await syncAudience(request, settings, [payload], false)
  },
  performBatch: async (request, { settings, payload }) => {
    return syncAudience(request, settings, payload, true)
  }
}

export default action

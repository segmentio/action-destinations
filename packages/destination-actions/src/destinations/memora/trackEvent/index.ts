import type { ActionDefinition, DynamicFieldResponse } from '@segment/actions-core'
import type { Settings } from '../generated-types'
import type { Payload } from './generated-types'
import { schemaHook } from './hooks'
import { MAX_EVENTS_PER_REQUEST, sendBatch, sendOne } from './functions'

const action: ActionDefinition<Settings, Payload> = {
  title: 'Track Event',
  description:
    'Send a Segment Track event to Twilio Behavioral Events. Each mapping sends one event type, validated against the event schema connected to the mapping.',
  defaultSubscription: 'type = "track"',
  fields: {
    eventId: {
      label: 'Event ID',
      description:
        'A unique ID for the event, stable across retries so Twilio can deduplicate. IDs longer than 50 characters are hashed.',
      type: 'string',
      required: true,
      default: { '@path': '$.messageId' }
    },
    occurredAt: {
      label: 'Occurred At',
      description: 'When the event happened. Sent as an ISO 8601 UTC timestamp.',
      type: 'datetime',
      required: true,
      default: { '@path': '$.timestamp' }
    },
    anonymousId: {
      label: 'Anonymous ID',
      description: 'Anonymous identifier for the user or device (1 to 50 characters). Required by Twilio.',
      type: 'string',
      required: true,
      default: { '@path': '$.anonymousId' }
    },
    sessionId: {
      label: 'Session ID',
      description:
        'Identifies the client session the event belongs to (1 to 50 characters). Required by Twilio. Defaults to context.sessionId, or the Anonymous ID when there is none.',
      type: 'string',
      required: true,
      default: {
        '@if': {
          exists: { '@path': '$.context.sessionId' },
          then: { '@path': '$.context.sessionId' },
          else: { '@path': '$.anonymousId' }
        }
      }
    },
    identifiers: {
      label: 'Identifiers',
      description:
        'Identifiers that resolve the event to a Twilio profile. Keys must be identifiers declared by the connected event schema; at least one is required.',
      type: 'object',
      required: true,
      dynamic: true,
      additionalProperties: true,
      defaultObjectUI: 'keyvalue',
      default: {
        userId: { '@path': '$.userId' },
        email: {
          '@if': {
            exists: { '@path': '$.context.traits.email' },
            then: { '@path': '$.context.traits.email' },
            else: { '@path': '$.properties.email' }
          }
        },
        phone: {
          '@if': {
            exists: { '@path': '$.context.traits.phone' },
            then: { '@path': '$.context.traits.phone' },
            else: { '@path': '$.properties.phone' }
          }
        }
      }
    },
    properties: {
      label: 'Properties',
      description:
        'The event properties to send, renamed to the keys declared by the connected event schema. Keys the schema does not declare are dropped.',
      type: 'object',
      required: false,
      dynamic: true,
      additionalProperties: true,
      defaultObjectUI: 'keyvalue:only'
    },
    enable_batching: {
      label: 'Enable Batching',
      description: `Send events in batches of up to ${MAX_EVENTS_PER_REQUEST}.`,
      type: 'boolean',
      default: true,
      unsafe_hidden: true
    },
    batch_size: {
      label: 'Batch Size',
      description: `Maximum number of events per batch. Twilio accepts at most ${MAX_EVENTS_PER_REQUEST} events per request.`,
      type: 'number',
      default: MAX_EVENTS_PER_REQUEST,
      minimum: 1,
      maximum: MAX_EVENTS_PER_REQUEST,
      unsafe_hidden: true
    }
  },
  hooks: {
    onMappingSave: schemaHook
  },
  dynamicFields: {
    identifiers: {
      __keys__: async (_request, { payload }) => schemaKeyChoices(payload, 'identifierKeys')
    },
    properties: {
      __keys__: async (_request, { payload }) => schemaKeyChoices(payload, 'propertyKeys')
    }
  },
  perform: async (request, { settings, payload, hookOutputs }) => {
    return sendOne(request, settings, payload, hookOutputs)
  },
  performBatch: async (request, { settings, payload, hookOutputs }) => {
    return sendBatch(request, settings, payload, hookOutputs)
  }
}

/**
 * Offers the keys of the schema version the hook attached, so customers only map keys that
 * version declares. Read from the hook outputs rather than the API, which returns the latest
 * version and could disagree with what is attached.
 */
function schemaKeyChoices(payload: unknown, outputKey: 'propertyKeys' | 'identifierKeys'): DynamicFieldResponse {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const outputs = (payload as any)?.onMappingSave?.outputs
  if (!outputs?.schemaId) {
    return {
      choices: [],
      error: { message: 'Connect an event schema to this mapping first.', code: 'SCHEMA_REQUIRED' }
    }
  }
  let keys: string[] = []
  try {
    const parsed = JSON.parse(outputs[outputKey] ?? '[]')
    keys = Array.isArray(parsed) ? parsed.map(String) : []
  } catch {
    keys = []
  }
  return { choices: keys.map((key) => ({ label: key, value: key })) }
}

export default action

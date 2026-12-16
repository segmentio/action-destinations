import type { ActionDefinition } from '@segment/actions-core'
import type { Settings } from '../generated-types'
import type { Payload } from './generated-types'
import { messageId, timestamp, userId } from '../fields'
import { isoTime, send } from '../functions'
import type { FerndeskCall } from '../types'

function toCall(payload: Payload): FerndeskCall {
  return {
    type: 'track',
    userId: payload.userId,
    messageId: payload.messageId,
    timestamp: isoTime(payload.timestamp),
    event: payload.event,
    properties: payload.properties ?? {}
  }
}

const action: ActionDefinition<Settings, Payload> = {
  title: 'Track Event',
  description: "Add a product event to the customer's timeline in Ferndesk.",
  defaultSubscription: 'type = "track"',
  fields: {
    userId,
    messageId,
    timestamp,
    event: {
      label: 'Event Name',
      description: 'The name of the event, such as Export Failed.',
      type: 'string',
      required: true,
      default: { '@path': '$.event' }
    },
    properties: {
      label: 'Properties',
      description: 'Properties of the event.',
      type: 'object',
      defaultObjectUI: 'keyvalue',
      default: { '@path': '$.properties' }
    },
    enable_batching: {
      label: 'Batch Data to Ferndesk',
      description: 'When enabled, Segment sends calls to Ferndesk in batches.',
      type: 'boolean',
      default: true
    },
    batch_size: {
      label: 'Batch Size',
      description: 'The largest number of calls in one batch.',
      type: 'number',
      unsafe_hidden: true,
      default: 1000,
      maximum: 4000
    }
  },
  perform: (request, { payload }) => send(request, [toCall(payload)]),
  performBatch: (request, { payload }) => send(request, payload.map(toCall))
}

export default action

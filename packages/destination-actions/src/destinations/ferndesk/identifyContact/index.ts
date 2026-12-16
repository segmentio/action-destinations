import type { ActionDefinition } from '@segment/actions-core'
import type { Settings } from '../generated-types'
import type { Payload } from './generated-types'
import { email, messageId, timestamp, userId } from '../fields'
import { isoTime, send } from '../functions'
import type { FerndeskCall } from '../types'

function toCall(payload: Payload): FerndeskCall {
  return {
    type: 'identify',
    userId: payload.userId,
    messageId: payload.messageId,
    timestamp: isoTime(payload.timestamp),
    traits: { ...payload.traits, ...(payload.email ? { email: payload.email } : {}) }
  }
}

const action: ActionDefinition<Settings, Payload> = {
  title: 'Identify Contact',
  description: 'Create or update a customer in Ferndesk with their traits.',
  defaultSubscription: 'type = "identify"',
  fields: {
    userId,
    messageId,
    timestamp,
    email,
    traits: {
      label: 'Traits',
      description: 'Traits of the user, such as plan, role or signup date.',
      type: 'object',
      defaultObjectUI: 'keyvalue',
      default: { '@path': '$.traits' }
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

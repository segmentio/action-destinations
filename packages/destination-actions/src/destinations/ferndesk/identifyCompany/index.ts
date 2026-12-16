import type { ActionDefinition } from '@segment/actions-core'
import type { Settings } from '../generated-types'
import type { Payload } from './generated-types'
import { groupId, messageId, timestamp, userId } from '../fields'
import { isoTime, send } from '../functions'
import type { FerndeskCall } from '../types'

function toCall(payload: Payload): FerndeskCall {
  return {
    type: 'group',
    userId: payload.userId,
    messageId: payload.messageId,
    timestamp: isoTime(payload.timestamp),
    groupId: payload.groupId,
    traits: { ...payload.traits, ...(payload.name ? { name: payload.name } : {}) }
  }
}

const action: ActionDefinition<Settings, Payload> = {
  title: 'Identify Company',
  description: "Create or update the customer's company in Ferndesk and link the customer to it.",
  defaultSubscription: 'type = "group"',
  fields: {
    userId,
    messageId,
    timestamp,
    groupId,
    name: {
      label: 'Company Name',
      description: 'The name of the company.',
      type: 'string',
      default: { '@path': '$.traits.name' }
    },
    traits: {
      label: 'Company Traits',
      description: 'Traits of the company, such as plan or number of employees.',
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

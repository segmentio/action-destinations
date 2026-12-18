import type { Settings } from '../generated-types'
import type { Payload } from './generated-types'
import { ActionDefinition } from '@segment/actions-core'
import { sendBatch, sendSingle, validateIdentifiers, VALIDATE_IDENTIFIERS_FLAG } from '../utils'
import { eventProperties } from '../customerio-properties'

const action: ActionDefinition<Settings, Payload> = {
  title: 'Create or Update Person',
  description: 'Create a person in Customer.io or update them if they exist.',
  defaultSubscription: 'type = "identify"',
  fields: {
    id: {
      label: 'Person ID',
      description:
        'The ID used to uniquely identify a person in Customer.io. [Learn more](https://customer.io/docs/identifying-people/#identifiers).',
      type: 'string',
      default: {
        '@if': {
          exists: { '@path': '$.userId' },
          then: { '@path': '$.userId' },
          else: { '@path': '$.traits.email' }
        }
      }
    },
    anonymous_id: {
      label: 'Anonymous ID',
      description:
        'An optional anonymous ID. This is used to tie anonymous events to this person. [Learn more](https://customer.io/docs/anonymous-events/).',
      type: 'string',
      default: {
        '@path': '$.anonymousId'
      }
    },
    email: {
      label: 'Email Address',
      description: "The person's email address.",
      type: 'string',
      default: {
        '@template': '{{traits.email}}'
      }
    },
    created_at: {
      label: 'Created At',
      description: 'A timestamp of when the person was created.',
      type: 'string',
      default: {
        '@if': {
          exists: { '@path': '$.traits.created_at' },
          then: { '@path': '$.traits.created_at' },
          else: { '@path': '$.traits.createdAt' }
        }
      }
    },
    group_id: {
      label: 'Object ID',
      description:
        'The ID used to uniquely identify an object in Customer.io. [Learn more](https://customer.io/docs/object-relationships).',
      type: 'string',
      default: {
        '@path': '$.traits.objectId'
      }
    },
    custom_attributes: {
      label: 'Person Attributes',
      description:
        'Optional attributes for the person. When updating a person, attributes are added or updated, not removed.',
      type: 'object',
      default: {
        '@path': '$.traits'
      }
    },
    relationship_attributes: {
      label: 'Relationship Attributes',
      description:
        'Optional attributes for the relationship between the object and the user. When updating an object, attributes are added or updated, not removed.',
      type: 'object',
      default: {
        '@path': '$.traits.relationshipAttributes'
      }
    },
    timestamp: {
      label: 'Timestamp',
      description:
        'A timestamp of when the person was identified. Default is current date and time. Used for ordering updates to the person.',
      type: 'string',
      default: {
        '@path': '$.timestamp'
      }
    },
    convert_timestamp: {
      label: 'Convert Timestamps',
      description: 'Convert dates to Unix timestamps (seconds since Epoch).',
      type: 'boolean',
      default: true
    },
    customer_ip: {
      label: 'IP Address',
      description:
        "The person's IP address. Customer.io uses it to derive geolocation attributes (city, region, country, timezone) when geolocation is enabled in your workspace. Defaults to `context.ip`. Only forwarded for events from Segment's web and mobile libraries, where `context.ip` is the end user's address; events from server-side libraries are skipped unless **Forward IP from server-side sources** is enabled.",
      type: 'string',
      default: {
        '@path': '$.context.ip'
      }
    },
    forward_server_ip: {
      label: 'Forward IP from server-side sources',
      description:
        "Send the IP Address for events from Segment's server-side libraries too. Only enable this if your server sets `context.ip` to the end user's address; otherwise Customer.io would geolocate people to your server's location.",
      type: 'boolean',
      default: false
    },
    source_library: {
      label: 'Segment Library',
      description: 'The Segment library that sent the event. Used to decide whether the IP Address is forwarded.',
      type: 'string',
      unsafe_hidden: true,
      default: {
        '@path': '$.context.library.name'
      }
    },
    object_type_id: {
      label: 'Object Type Id',
      description:
        'The ID used to uniquely identify a custom object type in Customer.io. [Learn more](https://customer.io/docs/object-relationships).',
      type: 'string',
      default: {
        '@if': {
          exists: { '@path': '$.traits.object_type_id' },
          then: { '@path': '$.traits.object_type_id' },
          else: { '@path': '$.traits.objectTypeId' }
        }
      }
    },
    update_only: {
      label: 'Update Existing People Only',
      description:
        'When enabled, Customer.io only updates people who already exist. If an identify request does not match a person, Customer.io retries the update for about 40 minutes, so the update still applies if another source creates that person in that time. After that, Customer.io discards the update and records a Failed Attribute Change, with no person attached, in your workspace activity log. [Learn more](https://docs.customer.io/integrations/api/track/tag/track-customers/identify/).',
      type: 'boolean',
      default: false
    },
    ...eventProperties
  },

  performBatch: (request, { payload: payloads, settings, features }) => {
    return sendBatch(
      request,
      payloads.map((payload) => ({ action: 'identify', payload: mapPayload(payload), settings, type: 'person' })),
      features
    )
  },

  perform: (request, { payload, settings, features }) => {
    const body = mapPayload(payload)
    if (features && features[VALIDATE_IDENTIFIERS_FLAG]) {
      validateIdentifiers(body, ['Person ID', 'Email Address', 'Anonymous ID'])
    }

    return sendSingle(request, { action: 'identify', payload: body, settings, type: 'person' })
  }
}

function mapPayload(payload: Payload) {
  const {
    id,
    custom_attributes = {},
    relationship_attributes,
    created_at,
    group_id,
    object_type_id,
    update_only,
    ...rest
  } = payload

  // This is mapped to a field below.
  delete custom_attributes.createdAt
  delete custom_attributes.created_at
  delete custom_attributes?.object_type_id
  delete custom_attributes?.relationshipAttributes
  delete custom_attributes?.objectTypeId

  if (created_at) {
    custom_attributes.created_at = created_at
  }

  if (payload.email) {
    custom_attributes.email = payload.email
  }

  // Tells Customer.io to only update an existing person and never create a new one.
  if (update_only === true) {
    custom_attributes._update = true
  }

  const body: Record<string, unknown> = {
    ...rest,
    person_id: id,
    attributes: custom_attributes
  }

  // Adding Object Person relationship if group_id exists in the call. If the object_type_id is not given, default it to "1"
  if (group_id) {
    const relationship: { [key: string]: unknown } = {
      identifiers: { object_type_id: object_type_id ?? '1', object_id: group_id }
    }
    // Adding relationship attributes if they exist
    if (relationship_attributes) {
      relationship.relationship_attributes = relationship_attributes
    }
    body.cio_relationships = [relationship]
  }

  return body
}

export default action

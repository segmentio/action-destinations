import type { ActionDefinition } from '@segment/actions-core'
import type { Settings } from '../generated-types'
import type { Payload } from './generated-types'
import PipedriveClient from '../pipedriveApi/pipedrive-client'
import { createOrUpdatePersonById } from '../pipedriveApi/persons'
import { buildV1, buildV2 } from '../build'
import { personSpec } from '../entities'
import { customFieldsDescription, personFields } from '../fields'
import { useApiV2 } from '../flags'

const fieldHandler = PipedriveClient.fieldHandler

const action: ActionDefinition<Settings, Payload> = {
  title: 'Create or Update Person',
  description: "Update a person in Pipedrive or create them if they don't exist yet.",
  defaultSubscription: 'type = "identify"',
  fields: {
    match_field: {
      label: 'Match field',
      description: 'If present, used instead of field in settings to find existing person in Pipedrive.',
      type: 'string',
      required: false,
      dynamic: true
    },
    match_value: {
      label: 'Match value',
      description: 'Value to find existing person by',
      type: 'string',
      required: true,
      default: {
        '@path': '$.userId'
      }
    },
    name: {
      label: 'Person Name',
      description: 'Name of the person',
      type: 'string',
      required: false,
      default: {
        '@path': '$.traits.name'
      }
    },
    email: {
      label: 'Email Address',
      description: 'Email addresses for this person.',
      type: 'string',
      required: false,
      multiple: true,
      default: {
        '@path': '$.traits.email'
      }
    },
    phone: {
      label: 'Phone Number',
      description: 'Phone numbers for the person.',
      type: 'string',
      required: false,
      multiple: true,
      default: {
        '@path': '$.traits.phone'
      }
    },
    visible_to: {
      label: 'Visible To',
      description:
        "Visibility of the Person. If omitted, visibility will be set to the default visibility setting of this item type for the authorized user. 'Owner's visibility group and sub-groups' and 'Entire company' options only available with Professional or Enterprise plans",
      type: 'string',
      choices: [
        { label: 'Owner & followers (private)', value: '1' },
        { label: 'Entire company (shared)', value: '3' },
        { label: "Owner's visibility group and sub-groups", value: '5' },
        { label: 'Entire company', value: '7' }
      ],
      required: false
    },
    add_time: {
      label: 'Created At',
      description:
        'If the person is created, use this timestamp as the creation timestamp. Ignored when the person is updated. Format: YYY-MM-DD HH:MM:SS',
      type: 'datetime'
    },
    ...personFields,
    custom_fields: {
      label: 'Custom fields',
      description: customFieldsDescription,
      type: 'object',
      required: false
    }
  },

  dynamicFields: {
    match_field: fieldHandler('person')
  },

  perform: async (request, { payload, settings, features }) => {
    const apiV2 = useApiV2(features)
    const searchField = payload.match_field || settings.personField || 'id'

    const client = new PipedriveClient(settings, request, apiV2)

    const personId = await client.getId('person', searchField, payload.match_value)

    const input = {
      spec: personSpec,
      payload,
      custom: payload.custom_fields,
      // if doing a create, include the match_field and match_value data so that it gets written to the new object
      match: !personId && payload.match_field ? { key: payload.match_field, value: payload.match_value } : undefined,
      isUpdate: !!personId,
      request,
      domain: settings.domain
    }

    if (apiV2) {
      return client.createUpdateV2('persons', personId, await buildV2(input))
    }
    return createOrUpdatePersonById(request, settings.domain, personId, await buildV1(input))
  }
}

export default action

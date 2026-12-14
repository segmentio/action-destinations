import type { ActionDefinition } from '@segment/actions-core'
import type { Settings } from '../generated-types'
import type { Payload } from './generated-types'
import PipedriveClient from '../pipedriveApi/v1/pipedrive-client'
import PipedriveClientV2 from '../pipedriveApi/v2/pipedrive-client'
import { buildPerson, createOrUpdatePersonById } from './v1/functions'
import { buildPersonV2, createOrUpdatePersonByIdV2 } from './v2/functions'
import { fetchAndCoerceCustomFieldsV2 } from '../v2/custom-fields-coercion-functions'
import { usePersonApiV2 } from '../flags'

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
      description: 'If the person is created, use this timestamp as the creation timestamp. Format: YYY-MM-DD HH:MM:SS',
      type: 'datetime'
    },

    custom_fields: {
      label: 'Custom fields',
      description: 'New values for custom fields.',
      type: 'object',
      required: false
    }
  },

  dynamicFields: {
    match_field: fieldHandler('person')
  },

  perform: async (request, { payload, settings, features }) => {
    const searchField = payload.match_field || settings.personField || 'id'

    if (usePersonApiV2(features)) {
      const clientV2 = new PipedriveClientV2(settings, request)

      const personIdV2 = await clientV2.getId('person', searchField, payload.match_value)

      const personV2 = buildPersonV2(payload, personIdV2)

      const customFieldsV2 = await fetchAndCoerceCustomFieldsV2(
        clientV2,
        settings.domain,
        'person',
        personV2.custom_fields
      )

      return createOrUpdatePersonByIdV2(request, settings.domain, personIdV2, {
        ...personV2,
        custom_fields: customFieldsV2
      })
    }

    const client = new PipedriveClient(settings, request)

    const personId = await client.getId('person', searchField, payload.match_value)

    const person = buildPerson(payload, personId)

    return createOrUpdatePersonById(request, settings.domain, personId, person)
  }
}

export default action

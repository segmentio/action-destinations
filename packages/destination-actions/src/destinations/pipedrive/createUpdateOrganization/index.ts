import type { ActionDefinition } from '@segment/actions-core'
import type { Settings } from '../generated-types'
import type { Payload } from './generated-types'
import PipedriveClient from '../pipedriveApi/pipedrive-client'
import { createOrUpdateOrganizationById } from '../pipedriveApi/organizations'
import { buildV1, buildV2 } from '../build'
import { organizationSpec } from '../entities'
import { addressObject, customFieldsDescription, labelIds, optionNote, ownerId } from '../fields'
import { useApiV2 } from '../flags'

const fieldHandler = PipedriveClient.fieldHandler
const optionHandler = PipedriveClient.optionHandler

const action: ActionDefinition<Settings, Payload> = {
  title: 'Create or Update Organization',
  description: "Update an organization in Pipedrive or create it if it doesn't exist yet.",
  defaultSubscription: 'type = "group"',
  fields: {
    match_field: {
      label: 'Match field',
      description: 'If present, used instead of field in settings to find existing organization in Pipedrive.',
      type: 'string',
      required: false,
      dynamic: true
    },
    match_value: {
      label: 'Match value',
      description: 'Value to find existing organization by',
      type: 'string',
      required: true,
      default: {
        '@path': '$.groupId'
      }
    },
    name: {
      label: 'Organization Name',
      description: 'Name of the organization',
      type: 'string',
      required: false,
      default: {
        '@path': '$.traits.name'
      }
    },
    visible_to: {
      label: 'Visible To',
      description:
        "Visibility of the Organization. If omitted, visibility will be set to the default visibility setting of this item type for the authorized user. 'Owner's visibility group and sub-groups' and 'Entire company' options only available with Professional or Enterprise plans",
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
        'If the organization is created, use this timestamp as the creation timestamp. Ignored when the organization is updated. Format: YYY-MM-DD HH:MM:SS',
      type: 'datetime'
    },
    address: {
      label: 'Address',
      description: 'Address of the organization.',
      type: 'object',
      defaultObjectUI: 'keyvalue',
      properties: addressObject('organization')
    },
    annual_revenue: {
      label: 'Annual Revenue',
      description: `Annual revenue option.${optionNote}`,
      type: 'string',
      dynamic: true
    },
    employee_count: {
      label: 'Employee Count',
      description: 'Number of employees.',
      type: 'integer'
    },
    industry: {
      label: 'Industry',
      description: `Industry option.${optionNote}`,
      type: 'string',
      dynamic: true
    },
    label_ids: labelIds,
    linkedin: {
      label: 'LinkedIn',
      description: 'LinkedIn URL of the organization.',
      type: 'string'
    },
    owner_id: ownerId,
    website: {
      label: 'Website',
      description: 'Website of the organization.',
      type: 'string'
    },
    custom_fields: {
      label: 'Custom fields',
      description: customFieldsDescription,
      type: 'object',
      required: false
    }
  },

  dynamicFields: {
    match_field: fieldHandler('organization'),
    industry: optionHandler('organization', 'industry'),
    annual_revenue: optionHandler('organization', 'annual_revenue')
  },

  perform: async (request, { payload, settings, features }) => {
    const apiV2 = useApiV2(features)
    const searchField = payload.match_field || settings.organizationField || 'id'

    const client = new PipedriveClient(settings, request, apiV2)

    const organizationId = await client.getId('organization', searchField, payload.match_value)

    const input = {
      spec: organizationSpec,
      payload,
      custom: payload.custom_fields,
      // if doing a create, write the match_field and match_value data to the new Organization object
      match:
        !organizationId && payload.match_field && payload.match_value
          ? { key: payload.match_field, value: payload.match_value }
          : undefined,
      isUpdate: !!organizationId,
      request,
      domain: settings.domain
    }

    if (apiV2) {
      return client.createUpdateV2('organizations', organizationId, await buildV2(input))
    }
    return createOrUpdateOrganizationById(request, settings.domain, organizationId, await buildV1(input))
  }
}

export default action

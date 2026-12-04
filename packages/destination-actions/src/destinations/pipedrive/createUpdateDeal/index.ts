import type { ActionDefinition } from '@segment/actions-core'
import type { Settings } from '../generated-types'
import type { Payload } from './generated-types'
import PipedriveClient from '../pipedriveApi/pipedrive-client'
import { createUpdateDeal, Deal } from '../pipedriveApi/deals'
import { IntegrationError } from '@segment/actions-core'
import { buildV1, buildV2 } from '../build'
import { dealSpec } from '../entities'
import { customFieldsDescription, labelIds, ownerId } from '../fields'
import { useApiV2 } from '../flags'

const fieldHandler = PipedriveClient.fieldHandler
const optionHandler = PipedriveClient.optionHandler

const action: ActionDefinition<Settings, Payload> = {
  title: 'Create or update a Deal',
  description: "Update a Deal in Pipedrive or create it if it doesn't exist yet.",
  defaultSubscription: 'type = "track" and event = "Deal Upserted"',
  fields: {
    deal_match_field: {
      label: 'Deal match field',
      description: 'If present, used instead of field in settings to find existing deal in Pipedrive.',
      type: 'string',
      required: false,
      dynamic: true
    },
    deal_match_value: {
      label: 'Deal match value',
      description: 'Value to find existing deal by',
      type: 'string',
      required: false,
      default: {
        '@path': '$.properties.deal_id'
      }
    },
    person_match_field: {
      label: 'Person match field',
      description: 'If present, used instead of field in settings to find existing person in Pipedrive.',
      type: 'string',
      required: false,
      dynamic: true
    },
    person_match_value: {
      label: 'Person match value',
      description: 'Value to find existing person by. Required unless organization_match_value present',
      type: 'string',
      required: false,
      default: {
        '@path': '$.userId'
      }
    },
    organization_match_field: {
      label: 'Organization match field',
      description: 'If present, used instead of field in settings to find existing organization in Pipedrive.',
      type: 'string',
      required: false,
      dynamic: true
    },
    organization_match_value: {
      label: 'Organization match value',
      description: 'Value to find existing organization by. Required unless person_match_value present',
      type: 'string',
      required: false,
      default: {
        '@path': '$.context.groupId'
      }
    },
    title: {
      label: 'Title',
      description: 'Deal title  (required for new Leads)',
      type: 'string',
      required: true,
      default: {
        '@path': '$.properties.title'
      }
    },
    value: {
      label: 'Value',
      description: 'Value of the deal. If omitted, value will be set to 0.',
      type: 'string',
      required: false,
      default: {
        '@path': '$.properties.value'
      }
    },
    currency: {
      label: 'Currency',
      description:
        'Currency of the deal. Accepts a 3-character currency code. If omitted, currency will be set to the default currency of the authorized user.',
      type: 'string',
      required: false,
      default: {
        '@path': '$.properties.currency'
      }
    },
    stage_id: {
      label: 'Stage ID',
      description:
        "The ID of a stage this Deal will be placed in a pipeline (note that you can't supply the ID of the pipeline as this will be assigned automatically based on stage_id). If omitted, the deal will be placed in the first stage of the default pipeline.",
      type: 'number',
      required: false,
      default: {
        '@path': '$.properties.stage_id'
      }
    },
    status: {
      label: 'Status',
      description: 'Deal status - open, won, lost or deleted. If omitted, status will be set to open.',
      type: 'string',
      choices: [
        { label: 'Open', value: 'open' },
        { label: 'Won', value: 'won' },
        { label: 'Lost', value: 'lost' },
        { label: 'Deleted', value: 'deleted' }
      ],
      required: false
    },
    expected_close_date: {
      label: 'Expected Close Date',
      description: 'The expected close date of the Deal. In ISO 8601 format: YYYY-MM-DD.',
      type: 'string',
      required: false,
      default: {
        '@path': '$.properties.expected_close_date'
      }
    },
    probability: {
      label: 'Success Probability',
      description:
        'Deal success probability percentage. Used/shown only when deal_probability for the pipeline of the deal is enabled.',
      type: 'number',
      required: false,
      default: {
        '@path': '$.properties.success_probability'
      }
    },
    lost_reason: {
      label: 'Lost Reason',
      description: 'Optional message about why the deal was lost (to be used when status=lost)',
      type: 'string',
      required: false,
      default: {
        '@path': '$.properties.lost_reason'
      }
    },
    visible_to: {
      label: 'Visible To',
      description:
        "Visibility of the deal. If omitted, visibility will be set to the default visibility setting of this item type for the authorized user. 'Owner's visibility group and sub-groups' and 'Entire company' options only available with Professional or Enterprise plans",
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
        'If the deal is created, use this timestamp as the creation timestamp. Ignored when the deal is updated. Format: YYY-MM-DD HH:MM:SS',
      type: 'datetime',
      required: false
    },
    channel: {
      label: 'Channel',
      description: 'Source channel option. Pick an option, or enter an option ID or an option name (exact match).',
      type: 'string',
      dynamic: true
    },
    channel_id: {
      label: 'Channel ID',
      description: 'ID of the source channel.',
      type: 'string'
    },
    close_time: {
      label: 'Close Time',
      description: 'When the deal was closed.',
      type: 'datetime'
    },
    is_archived: {
      label: 'Archived',
      description: 'Whether the deal is archived.',
      type: 'boolean'
    },
    label_ids: labelIds,
    lost_time: {
      label: 'Lost Time',
      description: 'When the deal was marked as lost.',
      type: 'datetime'
    },
    owner_id: {
      ...ownerId,
      description: 'ID of the Pipedrive user who owns the deal.'
    },
    pipeline_id: {
      label: 'Pipeline ID',
      description: 'ID of the pipeline the deal is in.',
      type: 'integer'
    },
    won_time: {
      label: 'Won Time',
      description: 'When the deal was marked as won.',
      type: 'datetime'
    },
    custom_fields: {
      label: 'Custom fields',
      description: customFieldsDescription,
      type: 'object',
      required: false
    }
  },

  dynamicFields: {
    person_match_field: fieldHandler('person'),
    organization_match_field: fieldHandler('organization'),
    deal_match_field: fieldHandler('deal'),
    channel: optionHandler('deal', 'channel')
  },

  perform: async (request, { payload, settings, features }) => {
    const apiV2 = useApiV2(features)
    const client = new PipedriveClient(settings, request, apiV2)

    const personSearchField = payload.person_match_field || settings.personField || 'id'
    const organizationSearchField = payload.organization_match_field || settings.organizationField || 'id'
    const dealSearchField = payload.deal_match_field || settings.dealField || 'id'

    const [personId, organizationId, dealId] = await Promise.all([
      client.getId('person', personSearchField, payload.person_match_value),
      client.getId('organization', organizationSearchField, payload.organization_match_value),
      client.getId('deal', dealSearchField, payload.deal_match_value)
    ])

    if (!dealId && !personId && !organizationId) {
      throw new IntegrationError(
        'No related organization or person, unable to create deal!',
        'INVALID_REQUEST_DATA',
        400
      )
    }

    const input = {
      spec: dealSpec,
      payload: { ...payload, person_id: personId || undefined, org_id: organizationId || undefined },
      custom: payload.custom_fields,
      // if there's no deal id then we're doing a create operation, so we should include the deal_match field info so it's recorded on the new entity
      match:
        !dealId && payload.deal_match_field && payload.deal_match_value
          ? { key: payload.deal_match_field, value: payload.deal_match_value }
          : undefined,
      isUpdate: !!dealId,
      request,
      domain: settings.domain
    }

    if (apiV2) {
      return client.createUpdateV2('deals', dealId, await buildV2(input))
    }
    const deal: Deal = { title: payload.title, ...(await buildV1(input)) }
    if (dealId) deal.id = dealId
    return createUpdateDeal(client, deal)
  }
}

export default action

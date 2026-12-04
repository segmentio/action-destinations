import type { ActionDefinition } from '@segment/actions-core'
import type { Settings } from '../generated-types'
import type { Payload } from './generated-types'
import { Activity, createUpdateActivity } from '../pipedriveApi/activities'
import PipedriveClient from '../pipedriveApi/pipedrive-client'
import { buildV1, buildV2 } from '../build'
import { activitySpec } from '../entities'
import { optionNote, ownerId } from '../fields'
import { useApiV2 } from '../flags'

const fieldHandler = PipedriveClient.fieldHandler
const optionHandler = PipedriveClient.optionHandler

const action: ActionDefinition<Settings, Payload> = {
  title: 'Create or update an Activity',
  description: "Update an Activity in Pipedrive or create one if it doesn't exist.",
  defaultSubscription: 'type = "track" and event = "Activity Upserted"',
  fields: {
    activity_id: {
      label: 'Activity ID',
      description: 'ID of Activity in Pipedrive to Update. If left empty, a new one will be created',
      type: 'integer',
      required: false,
      default: {
        '@path': '$.properties.activity_id'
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
      description: 'Value to find existing person by',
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
      description: 'Value to find existing organization by',
      type: 'string',
      required: false,
      default: {
        '@path': '$.context.groupId'
      }
    },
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
    subject: {
      label: 'Activity Subject',
      description:
        'Subject of the Activity. When value for subject is not set, it will be given a default value `Call`.',
      type: 'string',
      required: false,
      default: {
        '@path': '$.properties.subject'
      }
    },
    type: {
      label: 'Type',
      description:
        'Type of the Activity. This is in correlation with the key_string parameter of ActivityTypes. When value for type is not set, it will be given a default value `Call`',
      type: 'string',
      required: false,
      default: {
        '@path': '$.properties.type'
      }
    },
    description: {
      label: 'Description',
      description:
        'Additional details about the Activity that is synced to your external calendar. Unlike the note added to the Activity, the description is publicly visible to any guests added to the Activity.',
      type: 'string',
      required: false,
      default: {
        '@path': '$.properties.description'
      }
    },
    note: {
      label: 'Note',
      description: 'Note of the Activity (Accepts plain text and HTML)',
      type: 'string',
      required: false,
      default: {
        '@path': '$.properties.note'
      }
    },
    due_date: {
      label: 'Due Date',
      description: 'Due date of the Activity. Format: YYYY-MM-DD',
      type: 'string',
      required: false,
      default: {
        '@path': '$.properties.due_date'
      }
    },
    due_time: {
      label: 'Due Time',
      description: 'Due time of the Activity. Format: HH:MM',
      type: 'string',
      required: false,
      default: {
        '@path': '$.properties.due_time'
      }
    },
    duration: {
      label: 'Duration',
      description: 'Duration of the Activity. Format: HH:MM',
      type: 'string',
      required: false,
      default: {
        '@path': '$.properties.duration'
      }
    },
    done: {
      label: 'Done',
      description: 'Whether the Activity is done or not.',
      type: 'boolean',
      required: false,
      default: {
        '@path': '$.properties.done'
      }
    },
    add_time: {
      label: 'Created At',
      description: 'If the activity is created, use this timestamp as the creation timestamp. Ignored on updates.',
      type: 'datetime'
    },
    busy: {
      label: 'Busy',
      description: 'Whether the activity marks the assignee as busy in the calendar.',
      type: 'boolean'
    },
    lead_id: {
      label: 'Lead ID',
      description: 'ID of the lead to link the activity to. Only used when the activity is created.',
      type: 'string'
    },
    marked_as_done_time: {
      label: 'Marked As Done Time',
      description: 'When the activity was marked as done.',
      type: 'datetime'
    },
    owner_id: {
      ...ownerId,
      description: 'ID of the Pipedrive user who owns the activity.'
    },
    priority: {
      label: 'Priority',
      description: `Priority option.${optionNote}`,
      type: 'string',
      dynamic: true
    }
  },

  dynamicFields: {
    person_match_field: fieldHandler('person'),
    organization_match_field: fieldHandler('organization'),
    deal_match_field: fieldHandler('deal'),
    type: async (request, { settings }) => {
      const client = new PipedriveClient(settings, request)
      return client.getActivityTypes()
    },
    priority: optionHandler('activity', 'priority')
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

    const input = {
      spec: activitySpec,
      payload: {
        ...payload,
        public_description: payload.description,
        person_id: personId || undefined,
        org_id: organizationId || undefined,
        deal_id: dealId || undefined
      },
      isUpdate: !!payload.activity_id,
      request,
      domain: settings.domain
    }

    if (apiV2) {
      return client.createUpdateV2('activities', payload.activity_id, await buildV2(input))
    }
    const activity: Activity = { id: payload.activity_id, ...(await buildV1(input)) }
    return createUpdateActivity(client, activity)
  }
}

export default action

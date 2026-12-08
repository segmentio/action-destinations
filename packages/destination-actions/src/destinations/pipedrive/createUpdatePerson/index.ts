import type { ActionDefinition } from '@segment/actions-core'
import type { Settings } from '../generated-types'
import type { Payload } from './generated-types'
import PipedriveClient from '../pipedriveApi/v1/pipedrive-client'
import PipedriveClientV2 from '../pipedriveApi/v2/pipedrive-client'
import { buildPerson, createOrUpdatePersonById } from './v1/functions'
import { buildPersonV2, createOrUpdatePersonByIdV2 } from './v2/functions'
import { useApiV2 } from '../flags'
import {
  MARKETING_STATUSES,
  MARKETING_STATUS_LABELS,
  NOTES_MAX_LENGTH,
  TRACKING_CONSENTS,
  TRACKING_CONSENT_LABELS
} from './v2/constants'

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
    first_name: {
      label: 'First Name',
      description:
        'First name of the person. Must be sent together with Last Name, and cannot be combined with Person Name.',
      type: 'string',
      required: false,
      unsafe_hidden: true
    },
    last_name: {
      label: 'Last Name',
      description:
        'Last name of the person. Must be sent together with First Name, and cannot be combined with Person Name.',
      type: 'string',
      required: false,
      unsafe_hidden: true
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

    job_title: {
      label: 'Job Title',
      description: 'The job title of the person. Only available when contact sync is enabled in Pipedrive.',
      type: 'string',
      required: false,
      unsafe_hidden: true
    },
    birthday: {
      label: 'Birthday',
      description: 'The birthday of the person. Only available when contact sync is enabled in Pipedrive.',
      type: 'string',
      required: false,
      unsafe_hidden: true
    },
    notes: {
      label: 'Notes',
      description: `Notes about the person, up to ${NOTES_MAX_LENGTH} characters. Only available when contact sync is enabled in Pipedrive.`,
      type: 'text',
      required: false,
      unsafe_hidden: true
    },
    postal_address: {
      label: 'Postal Address',
      description: 'The postal address of the person. Only available when contact sync is enabled in Pipedrive.',
      type: 'object',
      required: false,
      additionalProperties: false,
      defaultObjectUI: 'keyvalue',
      unsafe_hidden: true,
      properties: {
        value: { label: 'Full Address', type: 'string' },
        country: { label: 'Country', type: 'string' },
        admin_area_level_1: { label: 'State or Region', type: 'string' },
        admin_area_level_2: { label: 'County', type: 'string' },
        locality: { label: 'City', type: 'string' },
        sublocality: { label: 'District', type: 'string' },
        route: { label: 'Street', type: 'string' },
        street_number: { label: 'Street Number', type: 'string' },
        subpremise: { label: 'Apartment or Suite', type: 'string' },
        postal_code: { label: 'Postal Code', type: 'string' }
      }
    },
    im: {
      label: 'Instant Messengers',
      description:
        'Instant messenger accounts of the person. Only available when contact sync is enabled in Pipedrive.',
      type: 'object',
      multiple: true,
      required: false,
      additionalProperties: false,
      defaultObjectUI: 'arrayeditor',
      unsafe_hidden: true,
      properties: {
        value: { label: 'Account', type: 'string', required: true },
        primary: {
          label: 'Primary',
          type: 'boolean',
          description:
            'Whether this is the main account. Only one account can be primary: the first one marked, or the first account if none is marked.'
        },
        label: { label: 'Label', type: 'string' }
      }
    },
    marketing_status: {
      label: 'Marketing Status',
      description:
        'The marketing status of the person. Only available when the Pipedrive account uses Campaigns. The status can only be changed once, from an old status to a new one.',
      type: 'string',
      required: false,
      unsafe_hidden: true,
      choices: MARKETING_STATUSES.map((value) => ({ label: MARKETING_STATUS_LABELS[value], value }))
    },
    track_open: {
      label: 'Email Open Tracking Consent',
      description:
        'The email open tracking consent of the person. Only available when Email tracking consent is enabled in Pipedrive.',
      type: 'string',
      required: false,
      unsafe_hidden: true,
      choices: TRACKING_CONSENTS.map((value) => ({ label: TRACKING_CONSENT_LABELS[value], value }))
    },
    track_click: {
      label: 'Email Link Click Tracking Consent',
      description:
        'The email link click tracking consent of the person. Only available when Email tracking consent is enabled in Pipedrive.',
      type: 'string',
      required: false,
      unsafe_hidden: true,
      choices: TRACKING_CONSENTS.map((value) => ({ label: TRACKING_CONSENT_LABELS[value], value }))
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

    if (useApiV2(features)) {
      const clientV2 = new PipedriveClientV2(settings, request)

      const personIdV2 = await clientV2.getId('person', searchField, payload.match_value)

      const personV2 = buildPersonV2(payload, personIdV2)

      return createOrUpdatePersonByIdV2(request, settings.domain, personIdV2, personV2)
    }

    const client = new PipedriveClient(settings, request)

    const personId = await client.getId('person', searchField, payload.match_value)

    const person = buildPerson(payload, personId)

    return createOrUpdatePersonById(request, settings.domain, personId, person)
  }
}

export default action

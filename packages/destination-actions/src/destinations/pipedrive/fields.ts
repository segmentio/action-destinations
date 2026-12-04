import type { InputField } from '@segment/actions-core'

const contactItem = (what: string): InputField['properties'] => ({
  value: {
    label: `${what}`,
    description: `The ${what.toLowerCase()}.`,
    type: 'string',
    required: true
  },
  primary: {
    label: 'Primary',
    description: 'Whether this is the primary one. Only one can be primary.',
    type: 'boolean'
  },
  label: {
    label: 'Label',
    description: 'Label, for example work, home or other.',
    type: 'string'
  }
})

const addressObject = (what: string): InputField['properties'] => ({
  value: {
    label: 'Address',
    description: `Full ${what} address.`,
    type: 'string',
    required: true
  }
})

const optionNote = ' Pick an option, or enter an option ID or an option name (exact match).'

export const labelIds: InputField = {
  label: 'Labels',
  description: 'Labels to set. Enter label IDs or exact label names.',
  type: 'string',
  multiple: true
}

export const ownerId: InputField = {
  label: 'Owner ID',
  description: 'ID of the Pipedrive user who owns the record.',
  type: 'integer'
}

export const personFields: Record<string, InputField> = {
  emails: {
    label: 'Emails',
    description:
      'Email addresses, each with an optional label and primary flag. If set, this is used instead of Email Address.',
    type: 'object',
    multiple: true,
    defaultObjectUI: 'arrayeditor',
    properties: contactItem('Email')
  },
  phones: {
    label: 'Phones',
    description:
      'Phone numbers, each with an optional label and primary flag. If set, this is used instead of Phone Number.',
    type: 'object',
    multiple: true,
    defaultObjectUI: 'arrayeditor',
    properties: contactItem('Phone')
  },
  first_name: {
    label: 'First Name',
    description: 'First name. If set, Person Name is not sent.',
    type: 'string'
  },
  last_name: {
    label: 'Last Name',
    description: 'Last name. If set, Person Name is not sent.',
    type: 'string'
  },
  label_ids: labelIds,
  org_id: {
    label: 'Organization ID',
    description: 'ID of the organization the person belongs to.',
    type: 'integer'
  },
  owner_id: ownerId,
  job_title: {
    label: 'Job Title',
    description: 'Job title. Pipedrive only accepts this when contact sync is enabled in the account.',
    type: 'string'
  },
  notes: {
    label: 'Notes',
    description: 'Notes about the person. Pipedrive only accepts this when contact sync is enabled.',
    type: 'string'
  },
  birthday: {
    label: 'Birthday',
    description: 'Birthday. Format: YYYY-MM-DD. Pipedrive only accepts this when contact sync is enabled.',
    type: 'string'
  },
  postal_address: {
    label: 'Postal Address',
    description:
      'Postal address of the person. Pipedrive only accepts this when contact sync is enabled in the account.',
    type: 'object',
    defaultObjectUI: 'keyvalue',
    properties: addressObject('postal')
  },
  marketing_status: {
    label: 'Marketing Status',
    description: 'Marketing status. Only accepted when the Pipedrive marketing feature is enabled in the account.',
    type: 'string',
    choices: [
      { label: 'No consent', value: 'no_consent' },
      { label: 'Unsubscribed', value: 'unsubscribed' },
      { label: 'Subscribed', value: 'subscribed' },
      { label: 'Archived', value: 'archived' }
    ]
  }
}

export const organizationFields: Record<string, InputField> = {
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
  }
}

export const activityFields: Record<string, InputField> = {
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
}

export const customFieldsDescription =
  'New values for custom fields, keyed by the Pipedrive field key. Do not map standard Pipedrive fields here (for example job_title, label or org_id). Instead, use the dedicated field for each one.'

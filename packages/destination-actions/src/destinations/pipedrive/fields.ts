import type { InputField } from '@segment/actions-core'

export const addressObject = (what: string): InputField['properties'] => ({
  value: {
    label: 'Address',
    description: `Full ${what} address.`,
    type: 'string',
    required: true
  }
})

export const optionNote = ' Pick an option, or enter an option ID or an option name (exact match).'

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

export const customFieldsDescription =
  'New values for custom fields, keyed by the Pipedrive field key. Do not map standard Pipedrive fields here (for example job_title, label or org_id). Instead, use the dedicated field for each one.'

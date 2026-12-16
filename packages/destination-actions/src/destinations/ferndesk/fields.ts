import type { InputField } from '@segment/actions-core'

export const userId: InputField = {
  label: 'User ID',
  description: 'The unique identifier of the user in your product.',
  type: 'string',
  required: true,
  default: { '@path': '$.userId' }
}

export const messageId: InputField = {
  label: 'Message ID',
  description: 'The unique ID of the Segment event. Ferndesk uses it to ignore repeats.',
  type: 'string',
  required: true,
  default: { '@path': '$.messageId' }
}

export const timestamp: InputField = {
  label: 'Timestamp',
  description: 'When the event happened.',
  type: 'datetime',
  required: true,
  default: { '@path': '$.timestamp' }
}

export const email: InputField = {
  label: 'Email',
  description: 'The email address of the user. Ferndesk matches conversations to the user by email.',
  type: 'string',
  format: 'email',
  default: {
    '@if': {
      exists: { '@path': '$.traits.email' },
      then: { '@path': '$.traits.email' },
      else: { '@path': '$.context.traits.email' }
    }
  }
}

export const groupId: InputField = {
  label: 'Company ID',
  description: 'The unique identifier of the company in your product.',
  type: 'string',
  required: true,
  default: { '@path': '$.groupId' }
}

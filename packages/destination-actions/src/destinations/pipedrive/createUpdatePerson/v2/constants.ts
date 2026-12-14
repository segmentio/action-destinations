export const MARKETING_STATUSES = ['no_consent', 'unsubscribed', 'subscribed', 'archived'] as const

export const TRACKING_CONSENTS = ['no_preference_set', 'consent_given', 'consent_declined'] as const

export const NOTES_MAX_LENGTH = 10000

// Keys that are never sent inside custom_fields: the action's own fields and the Pipedrive v2 top-level person fields.
export const NON_CUSTOM_KEYS: readonly string[] = [
  'match_field',
  'match_value',
  'custom_fields',
  'name',
  'first_name',
  'last_name',
  'email',
  'phone',
  'add_time',
  'visible_to',
  'owner_id',
  'org_id',
  'label',
  'label_ids',
  'job_title',
  'marketing_status',
  'track_open',
  'track_click',
  'birthday',
  'notes',
  'postal_address',
  'im'
]

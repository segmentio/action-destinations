export const MARKETING_STATUSES = ['no_consent', 'unsubscribed', 'subscribed', 'archived'] as const

export const TRACKING_CONSENTS = ['no_preference_set', 'consent_given', 'consent_declined'] as const

export const NOTES_MAX_LENGTH = 10000

/**
 * Keys that are never sent inside custom_fields. This is the only list of them.
 * buildPersonV2 can read only these keys, so add a standard field here before it can be sent.
 */
export const NON_CUSTOM_KEYS = [
  // The action's own fields.
  'match_field',
  'match_value',
  'custom_fields',
  // Pipedrive v2 top-level person fields.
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
  // Not sent. Their v1 text format is not supported in v2.
  'postal_address',
  'im'
] as const

/** The parts of a Pipedrive address field. v1 takes each part as a flat '<code>_<part>' key. */
export const ADDRESS_PARTS = [
  'subpremise',
  'street_number',
  'route',
  'sublocality',
  'locality',
  'admin_area_level_1',
  'admin_area_level_2',
  'country',
  'postal_code',
  'formatted_address'
] as const

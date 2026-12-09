import type { MarketingStatus, PostalAddressKey, TrackingConsent } from './types'

export const MARKETING_STATUSES = ['no_consent', 'unsubscribed', 'subscribed', 'archived'] as const
export const MARKETING_STATUS_LABELS: Record<MarketingStatus, string> = {
  no_consent: 'No consent',
  unsubscribed: 'Unsubscribed',
  subscribed: 'Subscribed',
  archived: 'Archived'
}

export const TRACKING_CONSENTS = ['no_preference_set', 'consent_given', 'consent_declined'] as const
export const TRACKING_CONSENT_LABELS: Record<TrackingConsent, string> = {
  no_preference_set: 'No preference set',
  consent_given: 'Consent given',
  consent_declined: 'Consent declined'
}

export const POSTAL_ADDRESS_KEYS = [
  'value',
  'country',
  'admin_area_level_1',
  'admin_area_level_2',
  'locality',
  'sublocality',
  'route',
  'street_number',
  'subpremise',
  'postal_code'
] as const
export const POSTAL_ADDRESS_LABELS: Record<PostalAddressKey, string> = {
  value: 'Full Address',
  country: 'Country',
  admin_area_level_1: 'State or Region',
  admin_area_level_2: 'County',
  locality: 'City',
  sublocality: 'District',
  route: 'Street',
  street_number: 'Street Number',
  subpremise: 'Apartment or Suite',
  postal_code: 'Postal Code'
}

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

import type { MARKETING_STATUSES, POSTAL_ADDRESS_KEYS, TRACKING_CONSENTS } from './constants'

export type MarketingStatus = typeof MARKETING_STATUSES[number]

export type TrackingConsent = typeof TRACKING_CONSENTS[number]

export type PostalAddressKey = typeof POSTAL_ADDRESS_KEYS[number]

export interface ContactV2 {
  value: string
  primary: boolean
  label?: string
}

export type PostalAddressV2 = Partial<Record<PostalAddressKey, string>>

export interface PersonV2 {
  /** Cannot be sent with first_name or last_name. */
  name?: string
  /** On create, send with last_name. On update, a missing last_name keeps its current value. */
  first_name?: string
  /** On create, send with first_name. On update, a missing first_name keeps its current value. */
  last_name?: string
  /** Pipedrive user ID. */
  owner_id?: number
  /** Pipedrive organization ID, 1 or more. */
  org_id?: number
  /** RFC 3339 date-time, e.g. 2021-01-01T00:00:00Z. Create only. */
  add_time?: string
  emails?: ContactV2[]
  phones?: ContactV2[]
  visible_to?: number
  /** Replaces all labels on the person. */
  label_ids?: number[]
  /** Contact sync only. */
  job_title?: string
  /** Campaigns only. Can be changed once. */
  marketing_status?: MarketingStatus
  /** Email tracking consent setting only. */
  track_open?: TrackingConsent
  /** Email tracking consent setting only. */
  track_click?: TrackingConsent
  /** YYYY-MM-DD, e.g. 2000-12-31, per Pipedrive's response example (no documented rule). Contact sync only. */
  birthday?: string
  /** Up to NOTES_MAX_LENGTH characters. Contact sync only. */
  notes?: string
  /** Contact sync only. */
  postal_address?: PostalAddressV2
  /** Contact sync only. */
  im?: ContactV2[]
  /** Keyed by the field's 40-character hash. null clears a value. */
  custom_fields?: Record<string, unknown>
}

import type { ADDRESS_PARTS, MARKETING_STATUSES, NON_CUSTOM_KEYS, TRACKING_CONSENTS } from './constants'

export type MarketingStatus = typeof MARKETING_STATUSES[number]

export type TrackingConsent = typeof TRACKING_CONSENTS[number]

export type NonCustomKey = typeof NON_CUSTOM_KEYS[number]

/** The values of the NON_CUSTOM_KEYS keys in an event. */
export type NonCustomFields = Partial<Record<NonCustomKey, unknown>>

export type AddressPart = typeof ADDRESS_PARTS[number]

export interface ContactV2 {
  value: string
  primary: boolean
}

export interface PersonV2 {
  /** Cannot be sent with first_name or last_name. */
  name?: string
  /** On create, send with last_name. On update, a missing last_name keeps its current value. '' blanks it out. */
  first_name?: string
  /** On create, send with first_name. On update, a missing first_name keeps its current value. '' blanks it out. */
  last_name?: string
  /** RFC 3339 date-time, e.g. 2021-01-01T00:00:00Z. Create only. */
  add_time?: string
  emails?: ContactV2[]
  phones?: ContactV2[]
  visible_to?: number
  /** Id of a Pipedrive user. */
  owner_id?: number
  /** Id of an organization. null removes the organization. */
  org_id?: number | null
  /** Ids of the person's label options. [] removes all labels. */
  label_ids?: number[]
  /** Contact sync only. */
  job_title?: string | null
  /** Campaigns only. Can be changed once. */
  marketing_status?: MarketingStatus
  /** Email tracking consent setting only. */
  track_open?: TrackingConsent
  /** Email tracking consent setting only. */
  track_click?: TrackingConsent
  /** YYYY-MM-DD, e.g. 2000-12-31, per Pipedrive's response example (no documented rule). Contact sync only. */
  birthday?: string | null
  /** Up to NOTES_MAX_LENGTH characters. Contact sync only. */
  notes?: string | null
  /** Keyed by the field's 40-character hash. null clears a value. */
  custom_fields?: Record<string, unknown>
}

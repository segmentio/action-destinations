import { UNIVERSAL_ADS_API_VERSION } from './versioning-info'

/** Production Audience API. Dev and staging hosts are selected with API_BASE_URL_ENV, not an advertiser setting. */
export const DEFAULT_API_BASE_URL = `https://api.universalads.com/${UNIVERSAL_ADS_API_VERSION}`

export const API_BASE_URL_ENV = 'ACTIONS_COMCAST_UNIVERSAL_ADS_API_BASE_URL' // gitleaks:allow

/** TPA_INLINE_USERS_MAX. Every create and user update is chunked at this size. */
export const MAX_USERS_PER_REQUEST = 1000

export const MAX_AUDIENCE_NAME_LENGTH = 255

/** Ad account and audience list page size. The API max is 100; the default of 10 is not enough. */
export const AD_ACCOUNT_PAGE_SIZE = 100

export const SEGMENT_TYPE_EMAIL = 'email'

const ENGAGE_AUDIENCE_TAG_PREFIX = 'Synced from Twilio Segment Engage audience '

export function apiBaseUrl(): string {
  return process.env[API_BASE_URL_ENV] || DEFAULT_API_BASE_URL
}

/**
 * Description tag that links a Universal Ads audience to an Engage audience.
 * The string is visible in the Audience Library. Changing it orphans audiences already created.
 * The prefix is 43 characters and description max length is 255, so the Engage id can be at most 212 characters.
 * Do not shorten the tag.
 */
export function engageAudienceTag(engageAudienceId: string): string {
  return `${ENGAGE_AUDIENCE_TAG_PREFIX}${engageAudienceId}`
}

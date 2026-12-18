import { UNIVERSAL_ADS_API_VERSION } from './versioning-info'

export const API_BASE_URL = `https://api.universalads.com/${UNIVERSAL_ADS_API_VERSION}`

/** Ad account and audience list page size. The API max is 100; the default of 10 is not enough. */
export const AD_ACCOUNT_PAGE_SIZE = 100

export const ENGAGE_AUDIENCE_TAG_PREFIX = 'Synced from Twilio Segment Engage audience '

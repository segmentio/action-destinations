export const APP = 'app' 

export const APP_STATUS = {
    AUTHORIZED: 'AUTHORIZED',
    DENIED: 'DENIED',
    NOT_DETERMINED: 'NOT_DETERMINED',
    RESTRICTED: 'RESTRICTED',
    NOT_APPLICABLE: 'NOT_APPLICABLE',
    AUTO: 'AUTO'
} as const

// TikTok return codes: https://business-api.tiktok.com/portal/docs/return-codes-appendix/v1.3

// TikTok accepted the event
export const TT_SUCCESS_CODES = [
  0, // Successful
  20001, // Partially successful
  40050 // Duplicate request (TikTok already has the event)
]

// TikTok access token or account permission problem; customer must fix the Access Token
export const TT_AUTH_ERROR_CODES = [
  40001, // No permission to perform the operation
  40102, // Access token has expired
  40104, // Access token is empty
  40105, // Access token is invalid or incorrect
  40106, // Core user is invalid (access token not valid for the advertiser)
  40119 // Developer and advertiser do not belong to the same company
]

// TikTok rate limits hit at the app, advertiser, or field-value level
export const TT_RATE_LIMIT_ERROR_CODES = [
  40016, // Endpoint rate limit reached at the developer app level
  40100, // Endpoint rate limit reached at the developer app level
  40132, // Rate limit reached for a specific field value (e.g. one pixel or app ID)
  40133 // Endpoint rate limit reached at the advertiser level
]

// TikTok transient system errors
export const TT_RETRYABLE_ERROR_CODES = [
  50000, // System error
  50002, // Error processing the request on TikTok's side
  51305, // Satellite service error
  60001 // System is in maintenance
]

// App or advertiser not on the allowlist for App Events
export const TT_ALLOWLIST_ERROR_CODE = 40118






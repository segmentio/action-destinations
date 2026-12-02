export const BASE_URL_PRODUCTION = 'https://memory.twilio.com'
export const BASE_URL_STAGING = 'https://memory.stage.twilio.com'
export const BASE_URL = process.env.ACTIONS_MEMORA_ENV === 'production' ? BASE_URL_PRODUCTION : BASE_URL_STAGING

// Twilio Events domain (Behavioral Events). Hosts both the event ingestion API and the
// events control plane (producers, schemas, attachments).
// Set by ACTIONS_BEHAVIORAL_EVENTS_ENV: 'production' or 'staging'. Anything else (including unset)
// uses development.
export const EVENTS_BASE_URL_PRODUCTION = 'https://instrumentation.twilio.com'
export const EVENTS_BASE_URL_STAGING = 'https://instrumentation.stage.twilio.com'
export const EVENTS_BASE_URL_DEVELOPMENT = 'https://instrumentation.dev.twilio.com'
export const EVENTS_BASE_URL =
  process.env.ACTIONS_BEHAVIORAL_EVENTS_ENV === 'production'
    ? EVENTS_BASE_URL_PRODUCTION
    : process.env.ACTIONS_BEHAVIORAL_EVENTS_ENV === 'staging'
    ? EVENTS_BASE_URL_STAGING
    : EVENTS_BASE_URL_DEVELOPMENT

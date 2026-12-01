export const BASE_URL_PRODUCTION = 'https://memory.twilio.com'
export const BASE_URL_STAGING = 'https://memory.stage.twilio.com'
export const BASE_URL = process.env.ACTIONS_MEMORA_ENV === 'production' ? BASE_URL_PRODUCTION : BASE_URL_STAGING

// Twilio Events domain (Behavioral Events). Hosts both the event ingestion API and the
// events control plane (producers, schemas, attachments).
export const EVENTS_BASE_URL_PRODUCTION = 'https://instrumentation.twilio.com'
export const EVENTS_BASE_URL_STAGING = 'https://instrumentation.stage.twilio.com'
export const EVENTS_BASE_URL =
  process.env.ACTIONS_MEMORA_ENV === 'production' ? EVENTS_BASE_URL_PRODUCTION : EVENTS_BASE_URL_STAGING

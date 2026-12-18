import type { SessionStorage } from './sessionId/types'

export const integrationName = 'Altertable'
export const sessionIdIntegrationFieldName = 'session_id'

export const storageSessionIdKey = 'analytics_altertable_session_id'
export const storageLastEventAtKey = 'analytics_altertable_session_id.last_event_at'

// Matches PREFIX_SESSION_ID and SESSION_EXPIRATION_TIME_MS in @altertable/altertable-js
export const sessionIdPrefix = 'session'
export const sessionExpirationTimeMs = 30 * 60 * 1000

export const storageFallback: SessionStorage = {
  get: (key: string) => window.localStorage.getItem(key),
  set: (key: string, value: string) => window.localStorage.setItem(key, value)
}

import {
  APIError,
  HTTPError,
  IntegrationError,
  InvalidAuthenticationError,
  RetryableError
} from '@segment/actions-core'
import type { DynamicFieldResponse, ModifiedResponse, RequestClient, RequestOptions } from '@segment/actions-core'
import { LRUCache } from 'lru-cache'
import type { Settings } from './generated-types'
import getAccessToken from './auth'
import { randomBytes } from 'crypto'
import { processHashing } from '../../lib/hashing-utils'

export const LEGACY_API_BASE = 'https://api.emarsys.net/api/v2/'

interface CachedToken {
  accessToken: string
  expiresAt: number
}

// Pending promises coalesce concurrent misses; LRU eviction bounds per-worker memory.
export const tokenCache = new LRUCache<string, Promise<CachedToken>>({ max: 1000 })

export const isLegacyAuth = (settings: Settings): boolean => {
  if (settings.auth_type === undefined || settings.auth_type === 'legacy') return true
  if (settings.auth_type === 'new') return false
  throw new IntegrationError('Select a supported Emarsys authentication method.', 'INVALID_AUTH_TYPE', 400)
}

const validateUrl = (value: string | undefined, name: string): string => {
  if (!value) throw new InvalidAuthenticationError(`${name} is required.`)
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
      throw new InvalidAuthenticationError(`${name} must be an HTTPS URL without credentials, query or fragment.`)
    }
    return url.toString()
  } catch (error) {
    if (error instanceof InvalidAuthenticationError) throw error
    throw new InvalidAuthenticationError(`${name} must be a valid HTTPS URL.`)
  }
}

export const getApiBaseUrl = (settings: Settings, specialPath?: string): string => {
  const base = isLegacyAuth(settings) ? LEGACY_API_BASE : validateUrl(settings.apiBaseUrl, 'API base URL')
  if (specialPath) return new URL(specialPath, base).toString()
  return base.endsWith('/') ? base : `${base}/`
}

export const createWsseHeader = (settings: Settings): string => {
  if (!settings.api_user || !settings.api_password) {
    throw new InvalidAuthenticationError('Provide the Emarsys legacy API username and password.')
  }
  const nonce = randomBytes(16).toString('hex')
  const ts = new Date().toISOString()
  const secret = nonce + ts + settings.api_password
  const secretHex = processHashing(secret, 'sha1', 'hex')
  const secretHash = Buffer.from(secretHex, 'utf8').toString('base64')
  return `UsernameToken Username="${settings.api_user}", PasswordDigest="${secretHash}", Nonce="${nonce}", Created="${ts}"`
}

const getOAuthSettings = (settings: Settings) => {
  const endpoint = validateUrl(settings.apiAuthEndpoint, 'Authentication endpoint')
  const base = getApiBaseUrl(settings)
  if (!settings.apiClientId || !settings.apiClientSecret) {
    throw new InvalidAuthenticationError('Provide both the Emarsys OAuth client ID and client secret.')
  }
  const key = processHashing(
    JSON.stringify([endpoint, base, settings.apiClientId, settings.apiClientSecret]),
    'sha256',
    'hex'
  )
  return { endpoint, key, clientId: settings.apiClientId, clientSecret: settings.apiClientSecret }
}

const getToken = async (settings: Settings): Promise<CachedToken> => {
  // Validate before cache lookup, including when credentials have changed.
  const { endpoint, key, clientId, clientSecret } = getOAuthSettings(settings)
  const cached = tokenCache.get(key)
  if (cached) {
    const token = await cached
    if (Date.now() < token.expiresAt) return token
    if (tokenCache.get(key) === cached) tokenCache.delete(key)
    const replacement = tokenCache.get(key)
    if (replacement) return replacement
  }
  const pending = (async (): Promise<CachedToken> => {
    const { accessToken, expiresIn } = await getAccessToken(endpoint, clientId, clientSecret)
    return {
      accessToken,
      // Short-lived tokens still have a usable lifetime; measure from receipt.
      expiresAt: Date.now() + (expiresIn - Math.min(60, expiresIn / 2)) * 1000
    }
  })()
  tokenCache.set(key, pending)
  try {
    return await pending
  } catch (error) {
    if (tokenCache.get(key) === pending) tokenCache.delete(key)
    throw error
  }
}

export const getAuthHeader = async (settings: Settings): Promise<{ Authorization: string } | { 'X-WSSE': string }> => {
  if (isLegacyAuth(settings)) return { 'X-WSSE': createWsseHeader(settings) }
  return { Authorization: `Bearer ${(await getToken(settings)).accessToken}` }
}

export const createEmarsysRequest = (request: RequestClient, settings: Settings): RequestClient => {
  const legacy = isLegacyAuth(settings)
  return async <Data = unknown>(url: string, options?: RequestOptions) => {
    const token = legacy ? undefined : await getToken(settings)
    const headers: Record<string, string> = token
      ? { Authorization: `Bearer ${token.accessToken}` }
      : { 'X-WSSE': createWsseHeader(settings) }
    const invalidate = async () => {
      const key = getOAuthSettings(settings).key
      const cached = tokenCache.get(key)
      if (cached && (await cached) === token && tokenCache.get(key) === cached) tokenCache.delete(key)
    }
    try {
      const response = await request<Data>(url, { ...options, headers: { ...options?.headers, ...headers } })
      if (!legacy && response.status === 401) await invalidate()
      return response
    } catch (error) {
      if (!legacy && error instanceof HTTPError && error.response.status === 401) await invalidate()
      // The platform owns delivery retries; never replay a write here.
      throw error
    }
  }
}

export const handleEmarsysResponse = async (
  response: ModifiedResponse,
  failureMessage: string
): Promise<ModifiedResponse> => {
  switch (response.status) {
    case 200: {
      let body: { replyCode?: number; replyText?: string }
      try {
        body = JSON.parse(response.content)
      } catch {
        throw new APIError('Invalid JSON response', 400)
      }
      if (body?.replyCode === 0) return response
      // Keep API failures outside the JSON parsing catch.
      throw new APIError(`${failureMessage}: ${body?.replyText ?? 'UNKNOWN'}`, 500)
    }
    case 400:
      throw new APIError(failureMessage, 400)
    case 401:
      throw new InvalidAuthenticationError('Emarsys rejected the API credentials.')
    case 403:
      throw new APIError('Please check the permissions of your API credentials.', 403)
    case 429:
      throw new RetryableError('Rate limit reached.')
    default:
      if (response.status >= 500) throw new RetryableError('Emarsys API is temporarily unavailable.')
      throw new APIError(failureMessage, response.status)
  }
}

/**
 * Types triggerEvent
 */
export interface TriggerEventData {
  [k: string]: unknown
}

export interface BufferBatchTriggerEventItem {
  event_id: number
  key_id: string
  keys: {
    external_id: string
    data?: TriggerEventData
  }[]
}

export interface TriggerEventApiPayload {
  key_id: string
  external_id: string
  data?: TriggerEventData
}

export interface TriggerEventsApiPayload {
  key_id: string
  contacts: {
    external_id: string
    data?: TriggerEventData
  }[]
}

export interface BufferBatchTriggerEvent {
  [k: string]: BufferBatchTriggerEventItem
}

/**
 * Types (remove|add)ToContactList
 */
export interface ContactListApiPayload {
  contactlistid?: number
  key_id: string
  external_ids: string[]
}

export interface BufferBatchContactListItem {
  contactlistid: number
  key_id: string
  external_ids: string[]
}

export interface BufferBatchContactList {
  [k: string]: BufferBatchContactListItem
}

/**
 * Types upsertContact
 */
export interface ContactData {
  [k: string]: unknown
}

export interface BufferBatchContactItem {
  key_id: string
  contacts: ContactData[]
}

export interface BufferBatchContacts {
  [k: string]: BufferBatchContactItem
}

export interface ContactsApiPayload {
  key_id: string
  contacts: ContactData[]
}

const getChoices = async (request: RequestClient, settings: Settings, path: string): Promise<DynamicFieldResponse> => {
  const response = await createEmarsysRequest(request, settings)(`${getApiBaseUrl(settings)}${path}`, {
    throwHttpErrors: false
  })
  await handleEmarsysResponse(response, 'Unable to fetch Emarsys choices')
  const body: { data?: { name: string; id: string | number }[] } = JSON.parse(response.content)
  return {
    choices: Array.isArray(body.data)
      ? body.data.map((item: { name: string; id: string | number }) => ({
          label: item.name,
          value: String(item.id)
        }))
      : []
  }
}

export const getEvents = (request: RequestClient, settings: Settings): Promise<DynamicFieldResponse> =>
  getChoices(request, settings, 'event')

export const getFields = (request: RequestClient, settings: Settings): Promise<DynamicFieldResponse> =>
  getChoices(request, settings, 'field/translate/en')

export const getContactLists = (request: RequestClient, settings: Settings): Promise<DynamicFieldResponse> =>
  getChoices(request, settings, 'contactlist')

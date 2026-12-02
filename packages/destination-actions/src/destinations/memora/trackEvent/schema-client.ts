import { randomBytes } from 'crypto'
import type { RequestClient } from '@segment/actions-core'
import type { Settings } from '../generated-types'
import { getEventsBaseUrl } from '../constants'
import { API_VERSION } from '../versioning-info'

// Client for the Twilio Events control plane (events-domain control-plane API).
// Spec: twilio-internal/events-domain api/bundle/control-plane-api-bundle.gen.yaml

export const controlPlaneUrl = (settings: Settings) => `${getEventsBaseUrl(settings)}/${API_VERSION}/ControlPlane`

export type IdentifierDataType = 'STRING' | 'NUMBER'
export type PropertyDataType = 'STRING' | 'NUMBER' | 'BOOLEAN' | 'OBJECT' | 'ARRAY' | 'DATE'

export interface EventSchemaIdentifier {
  key: string
  dataType: IdentifierDataType
}

export interface EventSchemaProperty {
  key: string
  dataType: PropertyDataType
  isRequired: boolean
  description?: string
}

export interface EventSchema {
  schemaId: string
  version: number
  description?: string
  eventIdentifiers: EventSchemaIdentifier[]
  definition: {
    type: 'CUSTOM_SCHEMA' | 'AUTO_CAPTURE_SCHEMA'
    eventName: string
    eventProperties: EventSchemaProperty[]
  }
  createdAt: string
  updatedAt: string
}

export interface EventSchemaAttachment {
  attachmentId: string
  schemaId: string
  eventName: string
  version: number
  attachedAt: string
}

interface PaginationMeta {
  key: string
  pageSize: number
  nextToken?: string
}

/** Twilio control-plane error codes the hook branches on. */
export const ERROR_CODES = {
  SCHEMA_NAME_CONFLICT: 550102,
  VERSION_ALREADY_ATTACHED: 550105,
  LIMIT_EXCEEDED: 550111,
  PRECONDITION_FAILED: 550113,
  PRODUCER_NOT_FOUND: 550114,
  SCHEMA_NOT_FOUND: 550115,
  ATTACHMENT_NOT_FOUND: 550118
} as const

/** A control-plane error, normalized from the HTTP error the request client throws. */
export class ControlPlaneError extends Error {
  constructor(message: string, public status: number, public code?: number) {
    super(message)
    this.name = 'ControlPlaneError'
  }
}

/**
 * Idempotency-Key must be a UUIDv7 (the installed `uuid` package predates v7).
 * Layout: 48-bit unix ms timestamp, version 7, 12 random bits, variant 10, 62 random bits.
 */
export function uuidv7(): string {
  const bytes = randomBytes(16)
  const ms = BigInt(Date.now())
  for (let i = 0; i < 6; i++) {
    bytes[i] = Number((ms >> BigInt(8 * (5 - i))) & BigInt(0xff))
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x70
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = bytes.toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

function authOptions(settings: Settings) {
  // The Twilio gateway derives X-Pre-Auth-Context from these credentials, so it isn't sent.
  return { username: settings.username, password: settings.password }
}

/** Retries for 429/503 within one hook run. The control plane allows 3 requests/second per account. */
export const RETRY_POLICY = { attempts: 3, baseDelayMs: 400, maxDelayMs: 2000 }
const RETRYABLE_STATUSES = new Set([429, 503])

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Runs a control-plane request, retrying 429/503 with backoff (honouring Retry-After) and
 * normalizing failures to ControlPlaneError. `fn` must reuse the same Idempotency-Key on every
 * attempt, so a retry of a request that already committed is replayed rather than repeated.
 */
async function call<T>(fn: () => Promise<{ data: unknown; headers: Headers }>): Promise<{ data: T; etag?: string }> {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fn()
      return { data: response.data as T, etag: response.headers?.get?.('etag') ?? undefined }
    } catch (error) {
      const response = (
        error as {
          response?: { status?: number; headers?: Headers; data?: { message?: string; code?: number } }
        }
      )?.response
      if (!response) throw new ControlPlaneError(error instanceof Error ? error.message : String(error), 500)

      const status = response.status ?? 500
      if (RETRYABLE_STATUSES.has(status) && attempt < RETRY_POLICY.attempts) {
        const retryAfterSeconds = Number(response.headers?.get?.('retry-after'))
        const backoff = Number.isFinite(retryAfterSeconds)
          ? retryAfterSeconds * 1000
          : RETRY_POLICY.baseDelayMs * 2 ** (attempt - 1)
        await sleep(Math.min(Math.max(backoff, 0), RETRY_POLICY.maxDelayMs))
        continue
      }
      throw new ControlPlaneError(
        response.data?.message || `Twilio control plane request failed with status ${status}`,
        status,
        response.data?.code
      )
    }
  }
}

export async function listEventSchemas(request: RequestClient, settings: Settings): Promise<EventSchema[]> {
  const schemas: EventSchema[] = []
  let pageToken: string | undefined
  // An account has at most 100 schemas; the loop is bounded to be safe.
  for (let page = 0; page < 10; page++) {
    const query = new URLSearchParams({ pageSize: '100' })
    if (pageToken) query.set('pageToken', pageToken)
    const { data } = await call<{ eventSchemas: EventSchema[]; meta: PaginationMeta }>(() =>
      request(`${controlPlaneUrl(settings)}/EventSchemas?${query.toString()}`, {
        method: 'GET',
        ...authOptions(settings)
      })
    )
    schemas.push(...(data.eventSchemas ?? []))
    pageToken = data.meta?.nextToken
    if (!pageToken) break
  }
  return schemas
}

export async function fetchEventSchema(
  request: RequestClient,
  settings: Settings,
  schemaId: string
): Promise<{ schema: EventSchema; etag?: string }> {
  const { data, etag } = await call<EventSchema>(() =>
    request(`${controlPlaneUrl(settings)}/EventSchemas/${encodeURIComponent(schemaId)}`, {
      method: 'GET',
      ...authOptions(settings)
    })
  )
  return { schema: data, etag }
}

export async function createEventSchema(
  request: RequestClient,
  settings: Settings,
  body: {
    description?: string
    eventName: string
    eventIdentifiers: EventSchemaIdentifier[]
    eventProperties: EventSchemaProperty[]
  }
): Promise<EventSchema> {
  const idempotencyKey = uuidv7()
  const { data } = await call<EventSchema>(() =>
    request(`${controlPlaneUrl(settings)}/EventSchemas`, {
      method: 'POST',
      ...authOptions(settings),
      headers: { 'Idempotency-Key': idempotencyKey },
      json: {
        ...(body.description ? { description: body.description } : {}),
        eventIdentifiers: body.eventIdentifiers,
        definition: {
          type: 'CUSTOM_SCHEMA',
          eventName: body.eventName,
          eventProperties: body.eventProperties
        }
      }
    })
  )
  return data
}

/**
 * PATCH creates the next version when identifiers or properties change. Lists replace the whole
 * list. An update that matches the latest version is a no-op and returns that version.
 */
export async function updateEventSchema(
  request: RequestClient,
  settings: Settings,
  schemaId: string,
  etag: string,
  body: { eventIdentifiers?: EventSchemaIdentifier[]; eventProperties?: EventSchemaProperty[] }
): Promise<EventSchema> {
  const idempotencyKey = uuidv7()
  const { data } = await call<EventSchema>(() =>
    request(`${controlPlaneUrl(settings)}/EventSchemas/${encodeURIComponent(schemaId)}`, {
      method: 'PATCH',
      ...authOptions(settings),
      headers: { 'If-Match': etag, 'Idempotency-Key': idempotencyKey },
      json: {
        ...(body.eventIdentifiers ? { eventIdentifiers: body.eventIdentifiers } : {}),
        ...(body.eventProperties ? { definition: { eventProperties: body.eventProperties } } : {})
      }
    })
  )
  return data
}

export async function listAttachments(
  request: RequestClient,
  settings: Settings,
  producerId: string
): Promise<EventSchemaAttachment[]> {
  const attachments: EventSchemaAttachment[] = []
  let pageToken: string | undefined
  // A producer has attachments from at most 10 schemas (up to 20 versions each).
  for (let page = 0; page < 10; page++) {
    const query = new URLSearchParams({ pageSize: '100' })
    if (pageToken) query.set('pageToken', pageToken)
    const { data } = await call<{ eventSchemaAttachments: EventSchemaAttachment[]; meta: PaginationMeta }>(() =>
      request(
        `${controlPlaneUrl(settings)}/EventProducers/${encodeURIComponent(
          producerId
        )}/EventSchemaAttachments?${query.toString()}`,
        { method: 'GET', ...authOptions(settings) }
      )
    )
    attachments.push(...(data.eventSchemaAttachments ?? []))
    pageToken = data.meta?.nextToken
    if (!pageToken) break
  }
  return attachments
}

export async function attachSchemaVersion(
  request: RequestClient,
  settings: Settings,
  producerId: string,
  schemaId: string,
  version: number
): Promise<EventSchemaAttachment> {
  const idempotencyKey = uuidv7()
  const { data } = await call<EventSchemaAttachment>(() =>
    request(`${controlPlaneUrl(settings)}/EventProducers/${encodeURIComponent(producerId)}/EventSchemaAttachments`, {
      method: 'POST',
      ...authOptions(settings),
      headers: { 'Idempotency-Key': idempotencyKey },
      json: { schemaId, version }
    })
  )
  return data
}

export async function detachSchemaVersion(
  request: RequestClient,
  settings: Settings,
  producerId: string,
  attachmentId: string
): Promise<void> {
  await call<unknown>(() =>
    request(
      `${controlPlaneUrl(settings)}/EventProducers/${encodeURIComponent(
        producerId
      )}/EventSchemaAttachments/${encodeURIComponent(attachmentId)}`,
      { method: 'DELETE', ...authOptions(settings) }
    )
  )
}

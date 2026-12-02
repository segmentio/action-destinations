// Not PII hashing: createHash only shortens over-long event IDs. processHashing would return an
// already-hashed-looking ID (e.g. 64 hex chars) unchanged, leaving it over the 50-char limit.
// eslint-disable-next-line no-restricted-syntax
import { createHash } from 'crypto'
import {
  IntegrationError,
  InvalidAuthenticationError,
  MultiStatusResponse,
  PayloadValidationError,
  RequestClient
} from '@segment/actions-core'
import type { JSONLikeObject } from '@segment/actions-core'
import type { Settings } from '../generated-types'
import type { Payload } from './generated-types'
import type { SchemaHookOutputs } from './hooks'
import { getEventsBaseUrl } from '../constants'
import { API_VERSION } from '../versioning-info'

// Limits from the event ingestion spec (events-domain api/bundle/events-api-bundle.gen.yaml).
export const MAX_EVENTS_PER_REQUEST = 8
export const MAX_EVENT_BYTES = 8 * 1024
export const MAX_REQUEST_BYTES = 64 * 1024
const MAX_ID_LENGTH = 50
const MAX_IDENTIFIERS = 10
const MAX_PROPERTIES = 50

export interface BehavioralEvent {
  eventId: string
  sessionId: string
  anonymousId: string
  index: number
  occurredAt: string
  schemaName: string
  schemaVersion?: number
  identifiers: Record<string, string | number>
  properties: Record<string, unknown>
}

type BuildResult = { event: BehavioralEvent; dropped: string[] } | { error: string }

interface PropertySpec {
  dataType: string
  isRequired: boolean
}

interface ConnectedSchema {
  schemaName: string
  schemaVersion?: number
  propertyKeys?: Set<string>
  identifierKeys?: Set<string>
  propertySpecs?: Record<string, PropertySpec>
}

function parseSpecs(value: unknown): Record<string, PropertySpec> | undefined {
  if (typeof value !== 'string') return undefined
  try {
    const parsed = JSON.parse(value)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : undefined
  } catch {
    return undefined
  }
}

/** Whether a value matches a schema property data type. Unknown types are not checked. */
export function matchesDataType(value: unknown, dataType: string): boolean {
  switch (dataType) {
    case 'STRING':
      return typeof value === 'string'
    case 'NUMBER':
      return typeof value === 'number' && Number.isFinite(value)
    case 'BOOLEAN':
      return typeof value === 'boolean'
    case 'OBJECT':
      return typeof value === 'object' && value !== null && !Array.isArray(value)
    case 'ARRAY':
      return Array.isArray(value)
    case 'DATE':
      return typeof value === 'string' && !isNaN(Date.parse(value))
    default:
      return true
  }
}

/** Reads the schema the mapping's hook connected. Throws if the hook hasn't run. */
export function getConnectedSchema(hookOutputs: Record<string, any> | undefined): ConnectedSchema {
  const outputs = hookOutputs?.onMappingSave?.outputs as Partial<SchemaHookOutputs> | undefined
  if (!outputs?.schemaName) {
    throw new IntegrationError(
      'No event schema is connected to this mapping. Run "Create, Select or Update Event Schema" in the mapping first.',
      'INVALID_CONFIGURATION',
      400
    )
  }
  const version = Number(outputs.schemaVersion)
  return {
    schemaName: outputs.schemaName,
    schemaVersion: Number.isInteger(version) && version >= 1 ? version : undefined,
    propertyKeys: parseKeys(outputs.propertyKeys),
    identifierKeys: parseKeys(outputs.identifierKeys),
    propertySpecs: parseSpecs(outputs.propertySpecs)
  }
}

function parseKeys(value: unknown): Set<string> | undefined {
  if (typeof value !== 'string') return undefined
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : undefined
  } catch {
    return undefined
  }
}

/**
 * eventId is the downstream dedupe key and must be 1-50 chars and stable across retries.
 * Longer ids are replaced with a deterministic hash so retries still dedupe.
 */
export function toEventId(messageId: string): string {
  if (messageId.length <= MAX_ID_LENGTH) return messageId
  return createHash('sha256').update(messageId).digest('hex').slice(0, MAX_ID_LENGTH)
}

export function buildEvent(payload: Payload, schema: ConnectedSchema, index: number): BuildResult {
  const eventId = payload.eventId ? toEventId(String(payload.eventId)) : ''
  if (!eventId) return { error: 'Event ID is missing.' }

  const sessionId = payload.sessionId ? String(payload.sessionId) : ''
  if (!sessionId || sessionId.length > MAX_ID_LENGTH) return { error: 'Session ID must be 1 to 50 characters.' }

  const anonymousId = payload.anonymousId ? String(payload.anonymousId) : ''
  if (!anonymousId || anonymousId.length > MAX_ID_LENGTH) {
    return { error: 'Anonymous ID must be 1 to 50 characters.' }
  }

  const occurred = new Date(payload.occurredAt)
  if (isNaN(occurred.getTime())) return { error: 'Occurred At is not a valid timestamp.' }

  const dropped: string[] = []

  const identifiers: Record<string, string | number> = {}
  for (const [key, value] of Object.entries(payload.identifiers ?? {})) {
    if (value === undefined || value === null || value === '') continue
    if (schema.identifierKeys && !schema.identifierKeys.has(key)) {
      dropped.push(`identifiers.${key}`)
      continue
    }
    if (typeof value === 'number' && Number.isFinite(value)) identifiers[key] = value
    else if (typeof value === 'string') identifiers[key] = value
    else dropped.push(`identifiers.${key}`)
  }
  const identifierCount = Object.keys(identifiers).length
  if (identifierCount === 0) return { error: 'Event must contain at least one identifier declared by the schema.' }
  if (identifierCount > MAX_IDENTIFIERS) return { error: `Event can have at most ${MAX_IDENTIFIERS} identifiers.` }

  // The ingestion API accepts the request (202) and validates each event against its schema
  // asynchronously, silently dropping events that fail. So everything checkable is checked here,
  // where a failure shows in Delivery Overview: unknown keys are stripped, and missing required
  // properties or values of the wrong type reject the event.
  const properties: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(payload.properties ?? {})) {
    if (value === undefined || value === null) continue
    if (schema.propertyKeys && !schema.propertyKeys.has(key)) {
      dropped.push(`properties.${key}`)
      continue
    }
    const spec = schema.propertySpecs?.[key]
    if (spec && !matchesDataType(value, spec.dataType)) {
      return { error: `Property "${key}" must be of type ${spec.dataType}.` }
    }
    properties[key] = value
  }
  for (const [key, spec] of Object.entries(schema.propertySpecs ?? {})) {
    if (spec.isRequired && !(key in properties)) {
      return { error: `Required property "${key}" is missing.` }
    }
  }
  if (Object.keys(properties).length > MAX_PROPERTIES) {
    return { error: `Event can have at most ${MAX_PROPERTIES} properties.` }
  }

  const event: BehavioralEvent = {
    eventId,
    sessionId,
    anonymousId,
    index,
    occurredAt: occurred.toISOString(),
    schemaName: schema.schemaName,
    ...(schema.schemaVersion ? { schemaVersion: schema.schemaVersion } : {}),
    identifiers,
    properties
  }

  if (byteLength(event) > MAX_EVENT_BYTES) {
    return { error: `Event is larger than ${MAX_EVENT_BYTES / 1024}KB. Map fewer or smaller properties.` }
  }
  return { event, dropped }
}

const byteLength = (value: unknown) => Buffer.byteLength(JSON.stringify(value), 'utf8')

/** Splits events into requests of at most 8 events and 64KB. */
export function chunkEvents<T extends { event: BehavioralEvent }>(items: T[]): T[][] {
  const wrapperBytes = byteLength({ events: [] })
  const chunks: T[][] = []
  let current: T[] = []
  let currentBytes = wrapperBytes
  for (const item of items) {
    const size = byteLength(item.event)
    const separator = current.length > 0 ? 1 : 0 // comma between array items
    if (
      current.length > 0 &&
      (current.length >= MAX_EVENTS_PER_REQUEST || currentBytes + separator + size > MAX_REQUEST_BYTES)
    ) {
      chunks.push(current)
      current = []
      currentBytes = wrapperBytes
    }
    currentBytes += (current.length > 0 ? 1 : 0) + size
    current.push(item)
  }
  if (current.length > 0) chunks.push(current)
  return chunks
}

function requireProducer(settings: Settings): { producerId: string; writeKey: string } {
  if (!settings.producerId || !settings.producerWriteKey) {
    throw new InvalidAuthenticationError(
      'Event Producer ID and Event Producer Write Key are required in the destination settings for Track Event.'
    )
  }
  return { producerId: settings.producerId, writeKey: settings.producerWriteKey }
}

export function sendEvents(request: RequestClient, settings: Settings, events: BehavioralEvent[]) {
  const { producerId, writeKey } = requireProducer(settings)
  return request(
    `${getEventsBaseUrl(settings)}/${API_VERSION}/EventProducers/${encodeURIComponent(producerId)}/BehavioralEvents`,
    {
      method: 'POST',
      headers: { 'Twilio-Write-Key': writeKey },
      json: { events }
    }
  )
}

/**
 * Single event. Validation failures throw PayloadValidationError (not retried). HTTP errors are
 * left to the request client: 429 and 5xx are retried, 401/403/413 are not.
 */
export async function sendOne(
  request: RequestClient,
  settings: Settings,
  payload: Payload,
  hookOutputs: Record<string, any> | undefined
) {
  const schema = getConnectedSchema(hookOutputs)
  requireProducer(settings)
  const result = buildEvent(payload, schema, 0)
  if ('error' in result) throw new PayloadValidationError(result.error)
  return sendEvents(request, settings, [result.event])
}

/**
 * Batch. The ingestion API answers 202 for the whole request and validates each event
 * asynchronously, silently dropping invalid ones, so events are validated here first to show
 * failures in Delivery Overview. Invalid events are reported at their own index; the rest are
 * sent in requests of at most 8 events / 64KB.
 */
export async function sendBatch(
  request: RequestClient,
  settings: Settings,
  payloads: Payload[],
  hookOutputs: Record<string, any> | undefined
): Promise<MultiStatusResponse> {
  const schema = getConnectedSchema(hookOutputs)
  requireProducer(settings)
  const multiStatus = new MultiStatusResponse()

  const valid: { event: BehavioralEvent; position: number }[] = []
  payloads.forEach((payload, position) => {
    const result = buildEvent(payload, schema, position)
    if ('error' in result) {
      multiStatus.setErrorResponseAtIndex(position, {
        status: 400,
        errortype: 'PAYLOAD_VALIDATION_FAILED',
        errormessage: result.error
      })
    } else {
      valid.push({ event: result.event, position })
    }
  })

  for (const chunk of chunkEvents(valid)) {
    const events = chunk.map((c) => c.event)
    try {
      const response = await sendEvents(request, settings, events)
      chunk.forEach(({ event, position }) =>
        multiStatus.setSuccessResponseAtIndex(position, {
          status: response.status,
          sent: event as unknown as JSONLikeObject,
          body: 'accepted'
        })
      )
    } catch (error) {
      const status: number = (error as { response?: { status?: number } })?.response?.status ?? 500
      const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message
      chunk.forEach(({ event, position }) =>
        multiStatus.setErrorResponseAtIndex(position, {
          status,
          errormessage: message || (error instanceof Error ? error.message : 'Request failed'),
          sent: event as unknown as JSONLikeObject
        })
      )
    }
  }
  return multiStatus
}

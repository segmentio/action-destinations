import nock from 'nock'
import { createTestEvent, createTestIntegration } from '@segment/actions-core'
import Destination from '../../index'
import { getEventsBaseUrl } from '../../constants'
import { buildEvent, chunkEvents, toEventId, MAX_REQUEST_BYTES } from '../functions'
import { uuidv7 } from '../schema-client'

const EVENTS_BASE_URL = getEventsBaseUrl(undefined)

const testDestination = createTestIntegration(Destination)

const PRODUCER_ID = 'events_producer_01k88r4bjje2186b9wkbhh20p5'
const SCHEMA_ID = 'events_evsch_01k88r4bjje2186b9wkbhh20p5'
const WRITE_KEY = 'test-write-key'
const CP = '/v1/ControlPlane'

const settings = {
  username: 'test-api-key',
  password: 'test-api-secret',
  twilioAccount: 'AC1234567890',
  producerId: PRODUCER_ID,
  producerWriteKey: WRITE_KEY
}

const schemaVersion = (version: number, propertyKeys: string[] = ['productId', 'price']) => ({
  schemaId: SCHEMA_ID,
  version,
  eventIdentifiers: [{ key: 'email', dataType: 'STRING' }],
  definition: {
    type: 'CUSTOM_SCHEMA',
    eventName: 'Product Viewed',
    eventProperties: propertyKeys.map((key) => ({
      key,
      dataType: key === 'price' ? 'NUMBER' : 'STRING',
      isRequired: false
    }))
  },
  createdAt: '2026-11-25T10:00:00Z',
  updatedAt: '2026-11-25T10:00:00Z'
})

const attachment = (version: number) => ({
  attachmentId: `events_evatt_${String(version).padStart(26, '0')}`,
  schemaId: SCHEMA_ID,
  eventName: 'Product Viewed',
  version,
  attachedAt: '2026-11-25T10:00:00Z'
})

const cpError = (status: number, code: number, message: string) => ({ status, code, message, more_info: '' })

// By default the mapping already owns SCHEMA_ID, so select/update skip the in-use check.
const runHook = (
  hookInputs: Record<string, unknown>,
  hookSettings: Record<string, unknown> = settings,
  ownSchemaId: string | undefined = SCHEMA_ID
) =>
  testDestination.actions.trackEvent.executeHook('onMappingSave', {
    settings: hookSettings as any,
    hookInputs: hookInputs as any,
    hookOutputs: { onMappingSave: { inputs: {}, outputs: { schemaId: ownSchemaId } } } as any,
    payload: {} as any,
    mapping: {} as any
  } as any)

const hookOutputs = {
  schemaId: SCHEMA_ID,
  schemaName: 'Product Viewed',
  schemaVersion: 2,
  propertyKeys: JSON.stringify(['productId', 'price']),
  identifierKeys: JSON.stringify(['email']),
  propertySpecs: JSON.stringify({
    productId: { dataType: 'STRING', isRequired: true },
    price: { dataType: 'NUMBER', isRequired: false }
  })
}

const mapping = {
  identifiers: { email: { '@path': '$.properties.email' } },
  properties: {
    productId: { '@path': '$.properties.product_id' },
    price: { '@path': '$.properties.price' }
  },
  onMappingSave: { inputs: {}, outputs: hookOutputs }
}

// executeBatch does not apply field defaults, so batch tests map every field explicitly.
const batchMapping = {
  ...mapping,
  eventId: { '@path': '$.messageId' },
  occurredAt: { '@path': '$.timestamp' },
  anonymousId: { '@path': '$.anonymousId' },
  sessionId: { '@path': '$.anonymousId' }
}

const trackEvent = (overrides: Record<string, unknown> = {}) =>
  createTestEvent({
    type: 'track',
    event: 'Product Viewed',
    messageId: 'msg-1',
    anonymousId: 'anon-1',
    timestamp: '2026-11-25T10:30:00.123+02:00',
    properties: { product_id: 'bed-ortho-lg', price: 89.99, email: 'user@example.com' },
    ...overrides
  })

describe('Memora trackEvent', () => {
  beforeEach(() => nock.cleanAll())
  afterEach(() => {
    const pending = nock.pendingMocks()
    nock.cleanAll()
    expect(pending).toEqual([])
  })

  describe('onMappingSave hook', () => {
    it('creates a schema and attaches version 1', async () => {
      let createBody: any
      nock(EVENTS_BASE_URL)
        .post(`${CP}/EventSchemas`, (body) => {
          createBody = body
          return true
        })
        .matchHeader('idempotency-key', /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
        .basicAuth({ user: 'test-api-key', pass: 'test-api-secret' })
        .reply(201, schemaVersion(1))
      nock(EVENTS_BASE_URL)
        .post(`${CP}/EventProducers/${PRODUCER_ID}/EventSchemaAttachments`, { schemaId: SCHEMA_ID, version: 1 })
        .reply(201, attachment(1))

      const result = await runHook({
        operation: 'create',
        eventName: 'Product Viewed',
        schemaIdentifiers: [{ key: 'email', dataType: 'STRING' }],
        schemaProperties: [
          { key: 'productId', dataType: 'STRING', isRequired: false },
          { key: 'price', dataType: 'NUMBER' }
        ]
      })

      expect(createBody).toEqual({
        eventIdentifiers: [{ key: 'email', dataType: 'STRING' }],
        definition: {
          type: 'CUSTOM_SCHEMA',
          eventName: 'Product Viewed',
          eventProperties: [
            { key: 'productId', dataType: 'STRING', isRequired: false },
            { key: 'price', dataType: 'NUMBER', isRequired: false }
          ]
        }
      })
      expect(result.error).toBeUndefined()
      expect(result.savedData).toEqual({
        schemaId: SCHEMA_ID,
        schemaName: 'Product Viewed',
        schemaVersion: 1,
        propertyKeys: JSON.stringify(['productId', 'price']),
        identifierKeys: JSON.stringify(['email']),
        propertySpecs: JSON.stringify({
          productId: { dataType: 'STRING', isRequired: false },
          price: { dataType: 'NUMBER', isRequired: false }
        })
      })
    })

    it('retries a control-plane 429 with the same Idempotency-Key', async () => {
      const keys: string[] = []
      nock(EVENTS_BASE_URL)
        .post(`${CP}/EventSchemas`)
        .reply(function () {
          keys.push(String(this.req.headers['idempotency-key']))
          return [429, cpError(429, 20429, 'Too many requests'), { 'Retry-After': '0' }]
        })
      nock(EVENTS_BASE_URL)
        .post(`${CP}/EventSchemas`)
        .reply(function () {
          keys.push(String(this.req.headers['idempotency-key']))
          return [201, schemaVersion(1)]
        })
      nock(EVENTS_BASE_URL).post(`${CP}/EventProducers/${PRODUCER_ID}/EventSchemaAttachments`).reply(201, attachment(1))

      const result = await runHook({
        operation: 'create',
        eventName: 'Product Viewed',
        schemaIdentifiers: [{ key: 'email', dataType: 'STRING' }]
      })

      expect(result.error).toBeUndefined()
      expect(keys).toHaveLength(2)
      expect(keys[0]).toBe(keys[1])
    })

    it('points to select/update when the schema name is taken', async () => {
      nock(EVENTS_BASE_URL)
        .post(`${CP}/EventSchemas`)
        .reply(409, cpError(409, 550102, "The name 'Product Viewed' is already used by a schema in this account."))

      const result = await runHook({
        operation: 'create',
        eventName: 'Product Viewed',
        schemaIdentifiers: [{ key: 'email', dataType: 'STRING' }]
      })

      expect(result.error?.code).toBe('SCHEMA_NAME_CONFLICT')
      expect(result.error?.message).toContain('Select an existing event schema')
    })

    it('surfaces Twilio limit errors', async () => {
      nock(EVENTS_BASE_URL)
        .post(`${CP}/EventSchemas`)
        .reply(409, cpError(409, 550111, 'The account already has 100 schemas.'))

      const result = await runHook({
        operation: 'create',
        eventName: 'Product Viewed',
        schemaIdentifiers: [{ key: 'email', dataType: 'STRING' }]
      })

      expect(result.error).toEqual({ code: 'LIMIT_EXCEEDED', message: 'The account already has 100 schemas.' })
    })

    it('requires the producer ID setting', async () => {
      const result = await runHook({ operation: 'select', schemaId: SCHEMA_ID }, { ...settings, producerId: undefined })
      expect(result.error?.code).toBe('MISSING_PRODUCER_ID')
    })

    it('selects an existing schema, treating an already-attached version as attached', async () => {
      nock(EVENTS_BASE_URL).get(`${CP}/EventSchemas/${SCHEMA_ID}`).reply(200, schemaVersion(2), { ETag: '"v2"' })
      nock(EVENTS_BASE_URL)
        .post(`${CP}/EventProducers/${PRODUCER_ID}/EventSchemaAttachments`)
        .reply(409, cpError(409, 550105, 'Product Viewed v2 is already attached to this producer.'))

      const result = await runHook({ operation: 'select', schemaId: SCHEMA_ID })

      expect(result.error).toBeUndefined()
      expect(result.savedData?.schemaVersion).toBe(2)
    })

    it('selects a schema when the hidden identifier and property lists send a blank row', async () => {
      nock(EVENTS_BASE_URL).get(`${CP}/EventSchemas/${SCHEMA_ID}`).reply(200, schemaVersion(2), { ETag: '"v2"' })
      nock(EVENTS_BASE_URL).post(`${CP}/EventProducers/${PRODUCER_ID}/EventSchemaAttachments`).reply(201, attachment(2))

      const result = await runHook({
        operation: 'select',
        schemaId: SCHEMA_ID,
        schemaIdentifiers: [{}],
        schemaProperties: [{}]
      })

      expect(result.error).toBeUndefined()
      expect(result.savedData?.schemaVersion).toBe(2)
    })

    describe('one schema per mapping', () => {
      const OTHER_ID = 'events_evsch_other0000000000000000000000'
      const listAttachmentsReply = (attachments: unknown[]) =>
        nock(EVENTS_BASE_URL)
          .get(`${CP}/EventProducers/${PRODUCER_ID}/EventSchemaAttachments`)
          .query(true)
          .reply(200, { eventSchemaAttachments: attachments, meta: { key: 'x', pageSize: 50 } })

      it('rejects a schema another mapping uses', async () => {
        listAttachmentsReply([attachment(2)])

        const result = await runHook({ operation: 'select', schemaId: SCHEMA_ID }, settings, OTHER_ID)

        expect(result.error?.code).toBe('SCHEMA_IN_USE')
      })

      it('detaches the previous schema when the mapping switches schemas', async () => {
        const previous = { ...attachment(1), attachmentId: 'events_evatt_previous', schemaId: OTHER_ID }
        listAttachmentsReply([previous]) // in-use check: SCHEMA_ID is free
        nock(EVENTS_BASE_URL).get(`${CP}/EventSchemas/${SCHEMA_ID}`).reply(200, schemaVersion(2), { ETag: '"v2"' })
        nock(EVENTS_BASE_URL)
          .post(`${CP}/EventProducers/${PRODUCER_ID}/EventSchemaAttachments`)
          .reply(201, attachment(2))
        listAttachmentsReply([previous, attachment(2)])
        nock(EVENTS_BASE_URL)
          .delete(`${CP}/EventProducers/${PRODUCER_ID}/EventSchemaAttachments/events_evatt_previous`)
          .reply(204)

        const result = await runHook({ operation: 'select', schemaId: SCHEMA_ID }, settings, OTHER_ID)

        expect(result.error).toBeUndefined()
        expect(result.savedData?.schemaId).toBe(SCHEMA_ID)
      })
    })

    describe('update (add properties)', () => {
      it('creates the next version, attaches it, then detaches the old version', async () => {
        const order: string[] = []
        let patchBody: any
        nock(EVENTS_BASE_URL).get(`${CP}/EventSchemas/${SCHEMA_ID}`).reply(200, schemaVersion(1), { ETag: '"etag-v1"' })
        nock(EVENTS_BASE_URL)
          .patch(`${CP}/EventSchemas/${SCHEMA_ID}`, (body) => {
            patchBody = body
            return true
          })
          .matchHeader('if-match', '"etag-v1"')
          .reply(200, () => {
            order.push('patch')
            return schemaVersion(2, ['productId', 'price', 'color'])
          })
        nock(EVENTS_BASE_URL)
          .post(`${CP}/EventProducers/${PRODUCER_ID}/EventSchemaAttachments`, { schemaId: SCHEMA_ID, version: 2 })
          .reply(201, () => {
            order.push('attach')
            return attachment(2)
          })
        nock(EVENTS_BASE_URL)
          .get(`${CP}/EventProducers/${PRODUCER_ID}/EventSchemaAttachments`)
          .query(true)
          .reply(200, {
            eventSchemaAttachments: [attachment(1), attachment(2)],
            meta: { key: 'eventSchemaAttachments', pageSize: 2 }
          })
        nock(EVENTS_BASE_URL)
          .delete(`${CP}/EventProducers/${PRODUCER_ID}/EventSchemaAttachments/${attachment(1).attachmentId}`)
          .reply(204, () => {
            order.push('detach')
            return ''
          })

        const result = await runHook({
          operation: 'update',
          schemaId: SCHEMA_ID,
          schemaProperties: [{ key: 'color', dataType: 'STRING' }]
        })

        expect(order).toEqual(['patch', 'attach', 'detach'])
        expect(patchBody.definition.eventProperties.map((p: any) => p.key)).toEqual(['productId', 'price', 'color'])
        expect(result.error).toBeUndefined()
        expect(result.savedData?.schemaVersion).toBe(2)
        expect(result.savedData?.propertyKeys).toBe(JSON.stringify(['productId', 'price', 'color']))
      })

      it('keeps the old version attached when attaching the new version fails', async () => {
        nock(EVENTS_BASE_URL).get(`${CP}/EventSchemas/${SCHEMA_ID}`).reply(200, schemaVersion(1), { ETag: '"e1"' })
        nock(EVENTS_BASE_URL)
          .patch(`${CP}/EventSchemas/${SCHEMA_ID}`)
          .reply(200, schemaVersion(2, ['productId', 'price', 'color']))
        nock(EVENTS_BASE_URL)
          .post(`${CP}/EventProducers/${PRODUCER_ID}/EventSchemaAttachments`)
          .reply(409, cpError(409, 550111, 'The producer already has 10 schemas attached.'))
        // No list/DELETE mocks: a detach call would fail the test via an unmatched request.

        const result = await runHook({
          operation: 'update',
          schemaId: SCHEMA_ID,
          schemaProperties: [{ key: 'color', dataType: 'STRING' }]
        })

        expect(result.error?.code).toBe('LIMIT_EXCEEDED')
      })

      it('is safe to re-run after a partial failure: no new version, re-attach and detach', async () => {
        nock(EVENTS_BASE_URL)
          .get(`${CP}/EventSchemas/${SCHEMA_ID}`)
          .reply(200, schemaVersion(2, ['productId', 'price', 'color']), { ETag: '"e2"' })
        nock(EVENTS_BASE_URL)
          .post(`${CP}/EventProducers/${PRODUCER_ID}/EventSchemaAttachments`)
          .reply(409, cpError(409, 550105, 'already attached'))
        nock(EVENTS_BASE_URL)
          .get(`${CP}/EventProducers/${PRODUCER_ID}/EventSchemaAttachments`)
          .query(true)
          .reply(200, { eventSchemaAttachments: [attachment(1), attachment(2)], meta: { key: 'x', pageSize: 2 } })
        nock(EVENTS_BASE_URL)
          .delete(`${CP}/EventProducers/${PRODUCER_ID}/EventSchemaAttachments/${attachment(1).attachmentId}`)
          .reply(204)

        const result = await runHook({
          operation: 'update',
          schemaId: SCHEMA_ID,
          schemaProperties: [{ key: 'color', dataType: 'STRING' }]
        })

        expect(result.error).toBeUndefined()
        expect(result.successMessage).toContain('No new properties')
        expect(result.savedData?.schemaVersion).toBe(2)
      })

      it('rejects a new required property without calling PATCH', async () => {
        nock(EVENTS_BASE_URL).get(`${CP}/EventSchemas/${SCHEMA_ID}`).reply(200, schemaVersion(1), { ETag: '"e1"' })

        const result = await runHook({
          operation: 'update',
          schemaId: SCHEMA_ID,
          schemaProperties: [{ key: 'color', dataType: 'STRING', isRequired: true }]
        })

        expect(result.error?.message).toContain('must be optional')
      })

      it('rejects changing an existing property type', async () => {
        nock(EVENTS_BASE_URL).get(`${CP}/EventSchemas/${SCHEMA_ID}`).reply(200, schemaVersion(1), { ETag: '"e1"' })

        const result = await runHook({
          operation: 'update',
          schemaId: SCHEMA_ID,
          schemaProperties: [{ key: 'price', dataType: 'STRING' }]
        })

        expect(result.error?.message).toContain('already exists as NUMBER')
      })

      it('succeeds with a warning when detaching the old version fails', async () => {
        nock(EVENTS_BASE_URL).get(`${CP}/EventSchemas/${SCHEMA_ID}`).reply(200, schemaVersion(1), { ETag: '"e1"' })
        nock(EVENTS_BASE_URL)
          .patch(`${CP}/EventSchemas/${SCHEMA_ID}`)
          .reply(200, schemaVersion(2, ['productId', 'price', 'color']))
        nock(EVENTS_BASE_URL)
          .post(`${CP}/EventProducers/${PRODUCER_ID}/EventSchemaAttachments`)
          .reply(201, attachment(2))
        nock(EVENTS_BASE_URL)
          .get(`${CP}/EventProducers/${PRODUCER_ID}/EventSchemaAttachments`)
          .query(true)
          .reply(200, { eventSchemaAttachments: [attachment(1), attachment(2)], meta: { key: 'x', pageSize: 2 } })
        nock(EVENTS_BASE_URL)
          .delete(`${CP}/EventProducers/${PRODUCER_ID}/EventSchemaAttachments/${attachment(1).attachmentId}`)
          .reply(500, cpError(500, 20500, 'Internal error'))

        const result = await runHook({
          operation: 'update',
          schemaId: SCHEMA_ID,
          schemaProperties: [{ key: 'color', dataType: 'STRING' }]
        })

        expect(result.error).toBeUndefined()
        expect(result.savedData?.schemaVersion).toBe(2)
        expect(result.successMessage).toContain('Could not detach older version(s) 1')
      })

      it('asks to retry when the schema changed concurrently (412)', async () => {
        nock(EVENTS_BASE_URL).get(`${CP}/EventSchemas/${SCHEMA_ID}`).reply(200, schemaVersion(1), { ETag: '"e1"' })
        nock(EVENTS_BASE_URL)
          .patch(`${CP}/EventSchemas/${SCHEMA_ID}`)
          .reply(412, cpError(412, 550113, 'The resource has changed since this ETag was issued.'))

        const result = await runHook({
          operation: 'update',
          schemaId: SCHEMA_ID,
          schemaProperties: [{ key: 'color', dataType: 'STRING' }]
        })

        expect(result.error?.code).toBe('PRECONDITION_FAILED')
      })

      it('succeeds with a warning when listing attachments for detach fails', async () => {
        nock(EVENTS_BASE_URL).get(`${CP}/EventSchemas/${SCHEMA_ID}`).reply(200, schemaVersion(1), { ETag: '"e1"' })
        nock(EVENTS_BASE_URL)
          .patch(`${CP}/EventSchemas/${SCHEMA_ID}`)
          .reply(200, schemaVersion(2, ['productId', 'price', 'color']))
        nock(EVENTS_BASE_URL)
          .post(`${CP}/EventProducers/${PRODUCER_ID}/EventSchemaAttachments`)
          .reply(201, attachment(2))
        nock(EVENTS_BASE_URL)
          .get(`${CP}/EventProducers/${PRODUCER_ID}/EventSchemaAttachments`)
          .query(true)
          .reply(500, cpError(500, 20500, 'Internal error'))

        const result = await runHook({
          operation: 'update',
          schemaId: SCHEMA_ID,
          schemaProperties: [{ key: 'color', dataType: 'STRING' }]
        })

        expect(result.error).toBeUndefined()
        expect(result.savedData?.schemaVersion).toBe(2)
        expect(result.successMessage).toContain('could not be listed for detaching')
      })
    })
  })

  describe('perform', () => {
    it('sends one event in the Behavioral Events shape', async () => {
      let body: any
      nock(EVENTS_BASE_URL)
        .post(`/v1/EventProducers/${PRODUCER_ID}/BehavioralEvents`, (b) => {
          body = b
          return true
        })
        .matchHeader('twilio-write-key', WRITE_KEY)
        .reply(202, { status: 202, message: 'Events have been accepted for processing' })

      const responses = await testDestination.testAction('trackEvent', {
        event: trackEvent(),
        settings,
        mapping,
        useDefaultMappings: true
      })

      // The test integration also keeps responses from earlier hook calls, so check the last one.
      expect(responses[responses.length - 1].status).toBe(202)
      expect(body).toEqual({
        events: [
          {
            eventId: 'msg-1',
            sessionId: 'anon-1',
            anonymousId: 'anon-1',
            index: 0,
            occurredAt: '2026-11-25T08:30:00.123Z',
            schemaName: 'Product Viewed',
            schemaVersion: 2,
            identifiers: { email: 'user@example.com' },
            properties: { productId: 'bed-ortho-lg', price: 89.99 }
          }
        ]
      })
    })

    it('drops properties the connected schema does not declare', async () => {
      let body: any
      nock(EVENTS_BASE_URL)
        .post(`/v1/EventProducers/${PRODUCER_ID}/BehavioralEvents`, (b) => {
          body = b
          return true
        })
        .reply(202, {})

      await testDestination.testAction('trackEvent', {
        event: trackEvent(),
        settings,
        mapping: { ...mapping, properties: { ...mapping.properties, notInSchema: 'x' } },
        useDefaultMappings: true
      })

      expect(body.events[0].properties).toEqual({ productId: 'bed-ortho-lg', price: 89.99 })
    })

    it('fails when no schema is connected to the mapping', async () => {
      const { onMappingSave: _omit, ...withoutHook } = mapping
      await expect(
        testDestination.testAction('trackEvent', {
          event: trackEvent(),
          settings,
          mapping: withoutHook,
          useDefaultMappings: true
        })
      ).rejects.toThrow('No event schema is connected')
    })

    it('rejects an event with no identifier before sending', async () => {
      await expect(
        testDestination.testAction('trackEvent', {
          event: trackEvent({ properties: { product_id: 'x' } }),
          settings,
          mapping,
          useDefaultMappings: true
        })
      ).rejects.toThrow('at least one identifier')
    })

    it('rejects an event missing a required schema property before sending', async () => {
      await expect(
        testDestination.testAction('trackEvent', {
          event: trackEvent({ properties: { price: 89.99, email: 'user@example.com' } }),
          settings,
          mapping,
          useDefaultMappings: true
        })
      ).rejects.toThrow('Required property "productId" is missing')
    })

    it('rejects a property whose type does not match the schema before sending', async () => {
      await expect(
        testDestination.testAction('trackEvent', {
          event: trackEvent({ properties: { product_id: 'x', price: '89.99', email: 'user@example.com' } }),
          settings,
          mapping,
          useDefaultMappings: true
        })
      ).rejects.toThrow('Property "price" must be of type NUMBER')
    })

    it('rejects an event over 8KB before sending', async () => {
      await expect(
        testDestination.testAction('trackEvent', {
          event: trackEvent({ properties: { product_id: 'x'.repeat(9000), email: 'user@example.com' } }),
          settings,
          mapping,
          useDefaultMappings: true
        })
      ).rejects.toThrow('larger than 8KB')
    })

    it('requires the producer settings', async () => {
      await expect(
        testDestination.testAction('trackEvent', {
          event: trackEvent(),
          settings: { ...settings, producerWriteKey: undefined },
          mapping,
          useDefaultMappings: true
        })
      ).rejects.toThrow('Event Producer Write Key')
    })

    it('does not retry a 401 from the ingestion API', async () => {
      nock(EVENTS_BASE_URL)
        .post(`/v1/EventProducers/${PRODUCER_ID}/BehavioralEvents`)
        .reply(401, { status: 401, code: 550050, message: 'Invalid write key' })

      await expect(
        testDestination.testAction('trackEvent', {
          event: trackEvent(),
          settings,
          mapping,
          useDefaultMappings: true
        })
      ).rejects.toMatchObject({ response: { status: 401 } })
    })
  })

  describe('performBatch', () => {
    it('reports invalid events at their index and sends the rest', async () => {
      let body: any
      nock(EVENTS_BASE_URL)
        .post(`/v1/EventProducers/${PRODUCER_ID}/BehavioralEvents`, (b) => {
          body = b
          return true
        })
        .reply(202, {})

      const response = await testDestination.executeBatch('trackEvent', {
        events: [
          trackEvent({ messageId: 'm-0' }),
          trackEvent({ messageId: 'm-1', properties: { product_id: 'no-identifier' } }),
          trackEvent({ messageId: 'm-2' })
        ],
        settings,
        mapping: batchMapping
      })

      expect(body.events.map((e: any) => [e.eventId, e.index])).toEqual([
        ['m-0', 0],
        ['m-2', 2]
      ])
      expect(response[0]).toMatchObject({ status: 202 })
      expect(response[1]).toMatchObject({ status: 400, errortype: 'PAYLOAD_VALIDATION_FAILED' })
      expect(response[2]).toMatchObject({ status: 202 })
    })

    it('marks a retryable ingestion failure on every event in the request', async () => {
      nock(EVENTS_BASE_URL)
        .post(`/v1/EventProducers/${PRODUCER_ID}/BehavioralEvents`)
        .reply(429, { status: 429, message: 'Too many requests' })

      const response = await testDestination.executeBatch('trackEvent', {
        events: [trackEvent({ messageId: 'm-0' }), trackEvent({ messageId: 'm-1' })],
        settings,
        mapping: batchMapping
      })

      expect(response[0]).toMatchObject({ status: 429 })
      expect(response[1]).toMatchObject({ status: 429 })
    })
  })

  describe('helpers', () => {
    it('hashes event IDs over 50 characters to a stable 50-character ID', () => {
      const long = 'x'.repeat(80)
      expect(toEventId('short-id')).toBe('short-id')
      expect(toEventId(long)).toHaveLength(50)
      expect(toEventId(long)).toBe(toEventId(long))
    })

    it('splits batches to stay within 8 events and 64KB per request', () => {
      const schema = { schemaName: 'Product Viewed' }
      const build = (i: number, size: number) => {
        const result = buildEvent(
          {
            eventId: `e-${i}`,
            occurredAt: '2026-11-25T10:30:00Z',
            anonymousId: 'a',
            sessionId: 's',
            identifiers: { email: 'u@example.com' },
            properties: { blob: 'x'.repeat(size) }
          },
          schema,
          i
        )
        if ('error' in result) throw new Error(result.error)
        return result
      }

      // 10 small events -> 8 + 2
      expect(chunkEvents(Array.from({ length: 10 }, (_, i) => build(i, 10))).map((c) => c.length)).toEqual([8, 2])

      // chunkEvents enforces only the request limit, so use events larger than the per-event
      // limit to force a byte-based split.
      const big = Array.from({ length: 8 }, (_, i) => {
        const item = build(i, 10)
        return { ...item, event: { ...item.event, properties: { blob: 'x'.repeat(20000) } } }
      })
      const chunks = chunkEvents(big)
      expect(chunks.map((c) => c.length)).toEqual([3, 3, 2])
      expect(chunks.length).toBeGreaterThan(1)
      for (const chunk of chunks) {
        expect(Buffer.byteLength(JSON.stringify({ events: chunk.map((c) => c.event) }))).toBeLessThanOrEqual(
          MAX_REQUEST_BYTES
        )
      }
    })

    it('generates UUIDv7 idempotency keys', () => {
      expect(uuidv7()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    })
  })
})

import nock from 'nock'
import { createTestEvent, createTestIntegration, HTTPError, PayloadValidationError } from '@segment/actions-core'
import Destination from '../../index'
import { API_BASE_URL_ENV, DEFAULT_API_BASE_URL, engageAudienceTag } from '../../constants'
import {
  AD_ACCOUNT_ID,
  AUDIENCE_NAME,
  ENGAGE_AUDIENCE_ID,
  UA_AUDIENCE_ID,
  assertBearer,
  auth,
  engageIdentify,
  engageTrack,
  settings
} from '../../__tests__/__helpers__'

jest.setTimeout(30000)

const testDestination = createTestIntegration(Destination)
const origin = new URL(DEFAULT_API_BASE_URL).origin
const tag = engageAudienceTag(ENGAGE_AUDIENCE_ID)

type Headers = Record<string, string | string[] | undefined>
type ReplyThis = { req: { headers: Headers } }

function audience(overrides: Record<string, unknown> = {}) {
  return {
    id: UA_AUDIENCE_ID,
    status: 'ELIGIBLE',
    name: AUDIENCE_NAME,
    description: tag,
    segment_type: 'email',
    created_at: '2026-10-01T00:00:00Z',
    updated_at: '2026-10-01T00:00:00Z',
    ...overrides
  }
}

function listQuery(offset: string) {
  return {
    adaccount_id: AD_ACCOUNT_ID,
    description: tag,
    segment_type: 'email',
    limit: '100',
    offset
  }
}

function lookupReturns(audiences: Array<Record<string, unknown>>, offset = '0', count = audiences.length) {
  return nock(origin)
    .get('/v1/audience')
    .query(listQuery(offset))
    .reply(function (this: ReplyThis) {
      assertBearer(this.req.headers)
      return [200, { data: audiences, count, limit: 100, offset: Number(offset) }]
    })
}

function multistatus() {
  return testDestination.results[0].multistatus ?? []
}

function members(count: number, member: boolean) {
  return Array.from({ length: count }, (_, index) => engageTrack(`user${index}@example.com`, member))
}

describe('Universal Ads Audiences — Sync Audience', () => {
  afterEach(() => nock.cleanAll())

  it('creates the audience with the first batch of trimmed, lowercased emails and does not update when there are no remaining users', async () => {
    lookupReturns([])
    let created: Record<string, unknown> | undefined
    nock(origin)
      .post('/v1/audience')
      .reply(function (this: ReplyThis, _uri, body) {
        assertBearer(this.req.headers)
        created = body as Record<string, unknown>
        return [200, audience()]
      })

    await testDestination.testBatchAction('syncAudience', {
      events: [engageTrack('Ann@Example.com', true), engageTrack('bo@example.com', true)],
      settings,
      auth,
      useDefaultMappings: true
    })

    expect(created).toEqual({
      adaccount_id: AD_ACCOUNT_ID,
      name: AUDIENCE_NAME,
      segment_type: 'email',
      description: tag,
      users: ['ann@example.com', 'bo@example.com']
    })
    expect(created).not.toHaveProperty('identifier_type')
    expect(created).not.toHaveProperty('source')
    expect(multistatus().map((row) => row.status)).toEqual([200, 200])
    expect(nock.isDone()).toBe(true)
  })

  it('treats a batch of only removals as done when no audience exists yet', async () => {
    lookupReturns([])

    await testDestination.testBatchAction('syncAudience', {
      events: [engageTrack('a@example.com', false)],
      settings,
      auth,
      useDefaultMappings: true
    })

    expect(nock.isDone()).toBe(true)
    expect(nock.pendingMocks()).toEqual([])
    expect(multistatus().map((row) => row.status)).toEqual([200])
  })

  it('updates an existing audience with adds and then removes, for identify and track events', async () => {
    lookupReturns([audience()])
    const updates: Array<Record<string, unknown>> = []
    nock(origin)
      .put(`/v1/audience/${UA_AUDIENCE_ID}/users`)
      .times(2)
      .reply(function (this: ReplyThis, _uri, body) {
        assertBearer(this.req.headers)
        updates.push(body as Record<string, unknown>)
        return [204, '']
      })

    await testDestination.testBatchAction('syncAudience', {
      events: [
        engageTrack('a@example.com', true),
        engageTrack('b@example.com', false),
        engageIdentify('c@example.com', true)
      ],
      settings,
      auth,
      useDefaultMappings: true
    })

    expect(updates).toEqual([
      { users: ['a@example.com', 'c@example.com'], remove: false },
      { users: ['b@example.com'], remove: true }
    ])
    expect(multistatus().map((row) => row.status)).toEqual([200, 200, 200])
  })

  it('keeps the last change when a profile enters and then exits in the same batch', async () => {
    lookupReturns([audience()])
    const updates: Array<Record<string, unknown>> = []
    nock(origin)
      .put(`/v1/audience/${UA_AUDIENCE_ID}/users`)
      .reply(function (_uri, body) {
        updates.push(body as Record<string, unknown>)
        return [204, '']
      })

    await testDestination.testBatchAction('syncAudience', {
      events: [engageTrack('a@example.com', true), engageTrack('a@example.com', false)],
      settings,
      auth,
      useDefaultMappings: true
    })

    expect(updates).toEqual([{ users: ['a@example.com'], remove: true }])
    expect(nock.isDone()).toBe(true)
  })

  it('keeps the last change when a profile exits and then enters in the same batch', async () => {
    lookupReturns([audience()])
    const updates: Array<Record<string, unknown>> = []
    nock(origin)
      .put(`/v1/audience/${UA_AUDIENCE_ID}/users`)
      .reply(function (_uri, body) {
        updates.push(body as Record<string, unknown>)
        return [204, '']
      })

    await testDestination.testBatchAction('syncAudience', {
      events: [engageTrack('a@example.com', false), engageTrack('a@example.com', true)],
      settings,
      auth,
      useDefaultMappings: true
    })

    expect(updates).toEqual([{ users: ['a@example.com'], remove: false }])
  })

  it('treats differently cased copies of one email as one person', async () => {
    lookupReturns([audience()])
    const updates: Array<Record<string, unknown>> = []
    nock(origin)
      .put(`/v1/audience/${UA_AUDIENCE_ID}/users`)
      .reply(function (_uri, body) {
        updates.push(body as Record<string, unknown>)
        return [204, '']
      })

    await testDestination.testBatchAction('syncAudience', {
      events: [engageTrack('Ann@Example.com', true), engageTrack('ann@example.com', false)],
      settings,
      auth,
      useDefaultMappings: true
    })

    expect(updates).toEqual([{ users: ['ann@example.com'], remove: true }])
  })

  it('ignores a deleted audience with the same tag and creates a new one', async () => {
    lookupReturns([audience({ status: 'DELETED' })])
    nock(origin)
      .post('/v1/audience')
      .reply(200, audience({ id: 'new-audience-id' }))

    await testDestination.testBatchAction('syncAudience', {
      events: [engageTrack('a@example.com', true)],
      settings,
      auth,
      useDefaultMappings: true
    })

    expect(nock.isDone()).toBe(true)
  })

  it('ignores a listed row whose description only contains the tag as a substring', async () => {
    lookupReturns([audience({ description: `${tag} extra` })])
    nock(origin)
      .post('/v1/audience')
      .reply(200, audience({ id: 'new-audience-id' }))

    await testDestination.testBatchAction('syncAudience', {
      events: [engageTrack('a@example.com', true)],
      settings,
      auth,
      useDefaultMappings: true
    })

    expect(nock.isDone()).toBe(true)
  })

  it('finds an exact audience on a later page when the first page is full of substring matches', async () => {
    const filler = Array.from({ length: 100 }, (_, index) =>
      audience({ id: `filler-${index}`, description: `${tag} ${index}` })
    )
    lookupReturns(filler, '0', 101)
    nock(origin)
      .get('/v1/audience')
      .query(listQuery('100'))
      .reply(200, { data: [audience()], count: 101, limit: 100, offset: 100 })
    const updates: Array<Record<string, unknown>> = []
    nock(origin)
      .put(`/v1/audience/${UA_AUDIENCE_ID}/users`)
      .reply(function (_uri, body) {
        updates.push(body as Record<string, unknown>)
        return [204, '']
      })

    await testDestination.testBatchAction('syncAudience', {
      events: [engageTrack('a@example.com', true)],
      settings,
      auth,
      useDefaultMappings: true
    })

    expect(updates).toEqual([{ users: ['a@example.com'], remove: false }])
    expect(nock.isDone()).toBe(true)
  })

  it('reports invalid rows individually and still sends the valid row', async () => {
    lookupReturns([audience()])
    let update: Record<string, unknown> | undefined
    nock(origin)
      .put(`/v1/audience/${UA_AUDIENCE_ID}/users`)
      .reply(function (_uri, body) {
        update = body as Record<string, unknown>
        return [204, '']
      })

    const noMembership = engageTrack('c@example.com', true)
    noMembership.properties = { audience_key: AUDIENCE_NAME, email: 'c@example.com' }

    await testDestination.testBatchAction('syncAudience', {
      events: [engageTrack('not-an-email', true), engageTrack('b@example.com', true), noMembership],
      settings,
      auth,
      useDefaultMappings: true
    })

    expect(update).toEqual({ users: ['b@example.com'], remove: false })
    const results = multistatus()
    expect(results[0]).toMatchObject({ status: 400, errortype: 'PAYLOAD_VALIDATION_FAILED' })
    expect(results[1]).toMatchObject({ status: 200 })
    expect(results[2]).toMatchObject({
      status: 400,
      errortype: 'PAYLOAD_VALIDATION_FAILED',
      errormessage: expect.stringContaining(AUDIENCE_NAME)
    })
  })

  it('rejects a 64-character hex string as an invalid row and does not send it', async () => {
    lookupReturns([])
    let created: Record<string, unknown> | undefined
    nock(origin)
      .post('/v1/audience')
      .reply(function (_uri, body) {
        created = body as Record<string, unknown>
        return [200, audience()]
      })

    await testDestination.testBatchAction('syncAudience', {
      events: [engageTrack('a'.repeat(64), true), engageTrack('ok@example.com', true)],
      settings,
      auth,
      useDefaultMappings: true
    })

    expect(created).toMatchObject({ users: ['ok@example.com'] })
    expect(JSON.stringify(created)).not.toContain('a'.repeat(64))
    expect(multistatus()[0]).toMatchObject({ status: 400, errortype: 'PAYLOAD_VALIDATION_FAILED' })
    expect(multistatus()[1]).toMatchObject({ status: 200 })
  })

  it('syncs a single event without returning a multi-status body', async () => {
    lookupReturns([audience()])
    nock(origin)
      .put(`/v1/audience/${UA_AUDIENCE_ID}/users`, { users: ['a@example.com'], remove: false })
      .reply(204)

    const responses = await testDestination.testAction('syncAudience', {
      event: createTestEvent(engageTrack('a@example.com', true)),
      settings,
      auth,
      useDefaultMappings: true
    })

    expect(nock.isDone()).toBe(true)
    expect(responses.some((response) => response.status === 207)).toBe(false)
    const executed = testDestination.results.find((result) => result.output === 'Action Executed')
    expect(executed?.data).toBeUndefined()
  })

  it('throws PayloadValidationError for a single event with no usable email and does not call the API', async () => {
    await expect(
      testDestination.testAction('syncAudience', {
        event: createTestEvent(engageTrack('nope', true)),
        settings,
        auth,
        useDefaultMappings: true
      })
    ).rejects.toBeInstanceOf(PayloadValidationError)
    expect(nock.pendingMocks()).toEqual([])
  })

  it('rejects a 429 from PUT and does not turn it into a multi-status response', async () => {
    lookupReturns([audience()])
    nock(origin).put(`/v1/audience/${UA_AUDIENCE_ID}/users`).reply(429, { detail: 'slow down' })

    const caught = await testDestination
      .testBatchAction('syncAudience', {
        events: [engageTrack('a@example.com', true)],
        settings,
        auth,
        useDefaultMappings: true
      })
      .then(() => undefined)
      .catch((error: unknown) => error)

    expect(caught).toBeInstanceOf(HTTPError)
    expect((caught as HTTPError).response.status).toBe(429)
  })

  it('rejects a 503 from PUT instead of returning a 200 multi-status', async () => {
    lookupReturns([audience()])
    nock(origin).put(`/v1/audience/${UA_AUDIENCE_ID}/users`).reply(503, { detail: 'unavailable' })

    const caught = await testDestination
      .testBatchAction('syncAudience', {
        events: [engageTrack('a@example.com', true)],
        settings,
        auth,
        useDefaultMappings: true
      })
      .then(() => undefined)
      .catch((error: unknown) => error)

    expect(caught).toBeInstanceOf(HTTPError)
    expect((caught as HTTPError).response.status).toBe(503)
  })

  it('posts the first 1000 adds and puts the remainder when there is no existing audience', async () => {
    lookupReturns([])
    let created: { users?: string[] } | undefined
    const updates: Array<{ users?: string[]; remove?: boolean }> = []
    nock(origin)
      .post('/v1/audience')
      .reply(function (_uri, body) {
        created = body as { users?: string[] }
        return [200, audience()]
      })
    nock(origin)
      .put(`/v1/audience/${UA_AUDIENCE_ID}/users`)
      .reply(function (_uri, body) {
        updates.push(body as { users?: string[]; remove?: boolean })
        return [204, '']
      })

    await testDestination.testBatchAction('syncAudience', {
      events: members(1001, true),
      settings,
      auth,
      useDefaultMappings: true
    })

    expect(created?.users).toHaveLength(1000)
    expect(created?.users?.[0]).toBe('user0@example.com')
    expect(created?.users?.[999]).toBe('user999@example.com')
    expect(updates).toEqual([{ users: ['user1000@example.com'], remove: false }])
  })

  it('posts exactly 1000 adds and does not put', async () => {
    lookupReturns([])
    let userCount = 0
    nock(origin)
      .post('/v1/audience')
      .reply(function (_uri, body) {
        userCount = (body as { users: string[] }).users.length
        return [200, audience()]
      })

    await testDestination.testBatchAction('syncAudience', {
      events: members(1000, true),
      settings,
      auth,
      useDefaultMappings: true
    })

    expect(userCount).toBe(1000)
    expect(nock.isDone()).toBe(true)
  })

  it('puts 1001 removes on an existing audience as 1000 and then 1', async () => {
    lookupReturns([audience()])
    const updates: Array<{ users: string[]; remove: boolean }> = []
    nock(origin)
      .put(`/v1/audience/${UA_AUDIENCE_ID}/users`)
      .times(2)
      .reply(function (_uri, body) {
        updates.push(body as { users: string[]; remove: boolean })
        return [204, '']
      })

    await testDestination.testBatchAction('syncAudience', {
      events: members(1001, false),
      settings,
      auth,
      useDefaultMappings: true
    })

    expect(updates).toHaveLength(2)
    expect(updates[0].users).toHaveLength(1000)
    expect(updates[0].remove).toBe(true)
    expect(updates[1]).toEqual({ users: ['user1000@example.com'], remove: true })
    expect(nock.isDone()).toBe(true)
  })

  it('slices an audience name longer than 255 characters', async () => {
    const longKey = ` ${'n'.repeat(300)}`
    lookupReturns([])
    let created: { name?: string } | undefined
    nock(origin)
      .post('/v1/audience')
      .reply(function (_uri, body) {
        created = body as { name?: string }
        return [200, audience({ name: created.name })]
      })

    await testDestination.testBatchAction('syncAudience', {
      events: [engageTrack('a@example.com', true, longKey)],
      settings,
      auth,
      useDefaultMappings: true
    })

    expect(created?.name).toBe('n'.repeat(255))
  })

  it.each([
    ['https://api.connective-backend-api.com/v1', 'api.connective-backend-api.com'],
    ['https://stgapi.connective-backend-api.com/v1', 'stgapi.connective-backend-api.com']
  ])('finds and creates the audience on %s', async (baseUrl, host) => {
    const previous = process.env[API_BASE_URL_ENV]
    process.env[API_BASE_URL_ENV] = baseUrl
    try {
      nock(`https://${host}`).get('/v1/audience').query(true).reply(200, { data: [], count: 0, limit: 100, offset: 0 })
      nock(`https://${host}`).post('/v1/audience').reply(200, audience())

      const responses = await testDestination.testAction('syncAudience', {
        event: engageTrack('Ann@Example.com', true),
        settings,
        auth,
        useDefaultMappings: true
      })

      expect(responses.map((response) => new URL(response.url).host)).toEqual([host, host])
      expect(responses.every((response) => new URL(response.url).pathname === '/v1/audience')).toBe(true)
      expect(nock.isDone()).toBe(true)
    } finally {
      if (previous === undefined) delete process.env[API_BASE_URL_ENV]
      else process.env[API_BASE_URL_ENV] = previous
    }
  })
})

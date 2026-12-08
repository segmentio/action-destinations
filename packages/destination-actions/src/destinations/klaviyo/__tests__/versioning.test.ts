import nock from 'nock'
import { createRequestClient, createTestEvent, createTestIntegration, Features } from '@segment/actions-core'
import Definition from '../index'
import {
  API_URL,
  REVISION_DATE,
  CANARY_REVISION_DATE,
  KLAVIYO_CANARY_API_VERSION_FLAG,
  KLAVIYO_API_REVISION_METRIC
} from '../config'
import { KLAVIYO_REVISION_DATE, KLAVIYO_CANARY_REVISION_DATE } from '../versioning-info'
import { buildHeaders, createList, getList, getRevisionDate, trackRevisionUsage } from '../functions'

const testDestination = createTestIntegration(Definition)

const apiKey = 'fake-api-key'
const settings = { api_key: apiKey }

const STABLE_REVISION = '2025-01-15'
const CANARY_REVISION = '2026-10-15'

const flagOn: Features = { [KLAVIYO_CANARY_API_VERSION_FLAG]: true }
const flagOff: Features = { [KLAVIYO_CANARY_API_VERSION_FLAG]: false }

// [description, revision header Klaviyo should receive, features passed]
const flagStates: Array<[string, string, Features | undefined]> = [
  ['flag on', CANARY_REVISION, flagOn],
  ['flag off', STABLE_REVISION, flagOff],
  ['no features', STABLE_REVISION, undefined]
]

describe('Klaviyo API revision', () => {
  beforeEach(() => {
    nock.cleanAll()
  })

  afterEach(() => {
    expect(nock.isDone()).toBe(true)
  })

  describe('constants', () => {
    it('keeps 2025-01-15 as the default revision', () => {
      expect(KLAVIYO_REVISION_DATE).toBe(STABLE_REVISION)
      expect(REVISION_DATE).toBe(STABLE_REVISION)
    })

    it('uses 2026-10-15 as the canary revision', () => {
      expect(KLAVIYO_CANARY_REVISION_DATE).toBe(CANARY_REVISION)
      expect(CANARY_REVISION_DATE).toBe(CANARY_REVISION)
    })

    it('uses the klaviyo-canary-api-version flag name', () => {
      expect(KLAVIYO_CANARY_API_VERSION_FLAG).toBe('klaviyo-canary-api-version')
    })
  })

  describe('getRevisionDate', () => {
    it.each(flagStates)('%s -> %s', (_name: string, expected: string, features?: Features) => {
      expect(getRevisionDate(features)).toBe(expected)
    })

    it('ignores unrelated flags', () => {
      expect(getRevisionDate({ 'some-other-flag': true })).toBe(STABLE_REVISION)
    })
  })

  describe('buildHeaders', () => {
    it.each(flagStates)('%s sends revision %s', (_name: string, expected: string, features?: Features) => {
      expect(buildHeaders(apiKey, features)).toEqual({
        Authorization: `Klaviyo-API-Key ${apiKey}`,
        Accept: 'application/json',
        revision: expected,
        'Content-Type': 'application/json'
      })
    })
  })

  describe('action requests (extendRequest)', () => {
    it.each(flagStates)(
      'trackEvent with %s sends revision %s',
      async (_name: string, expected: string, features?: Features) => {
        nock(API_URL).post('/events/').matchHeader('revision', expected).reply(202, {})

        const event = createTestEvent({ type: 'track', timestamp: '2022-01-01T00:00:00.000Z' })
        const mapping = {
          profile: { email: 'test@example.com' },
          metric_name: 'Test Event',
          properties: {}
        }

        const responses = await testDestination.testAction('trackEvent', { event, mapping, settings, features })
        expect(responses[0].status).toBe(202)
      }
    )
  })

  describe('testAuthentication', () => {
    it('sends the default revision', async () => {
      nock(API_URL).get('/accounts/').matchHeader('revision', STABLE_REVISION).reply(200, {})

      await expect(testDestination.testAuthentication(settings)).resolves.not.toThrowError()
    })
  })

  describe('audience hooks (explicit headers)', () => {
    it.each(flagStates)(
      'createAudience with %s sends revision %s',
      async (_name: string, expected: string, features?: Features) => {
        nock(API_URL)
          .post('/lists')
          .matchHeader('revision', expected)
          .reply(200, { data: { id: 'XYZABC' } })

        const result = await testDestination.createAudience({
          settings,
          audienceName: 'Revision Test',
          audienceSettings: { listId: '' },
          features
        })
        expect(result).toEqual({ externalId: 'XYZABC' })
      }
    )

    it.each(flagStates)(
      'getAudience with %s sends revision %s',
      async (_name: string, expected: string, features?: Features) => {
        nock(API_URL)
          .get('/lists/XYZABC')
          .matchHeader('revision', expected)
          .reply(200, { data: { id: 'XYZABC' } })

        const result = await testDestination.getAudience({ settings, externalId: 'XYZABC', features })
        expect(result).toEqual({ externalId: 'XYZABC' })
      }
    )
  })

  describe('retlOnMappingSave list helpers (explicit headers)', () => {
    const request = createRequestClient()

    it.each(flagStates)(
      'getList with %s sends revision %s',
      async (_name: string, expected: string, features?: Features) => {
        nock(API_URL)
          .get('/lists/LIST1')
          .matchHeader('revision', expected)
          .reply(200, { data: { id: 'LIST1', attributes: { name: 'My List' } } })

        const result = await getList(request, settings, 'LIST1', features)
        expect(result.savedData).toEqual({ id: 'LIST1', name: 'My List' })
      }
    )

    it.each(flagStates)(
      'createList with %s sends revision %s',
      async (_name: string, expected: string, features?: Features) => {
        nock(API_URL)
          .post('/lists')
          .matchHeader('revision', expected)
          .reply(200, { data: { id: 'LIST2', attributes: { name: 'New List' } } })

        const result = await createList(request, settings, 'New List', features)
        expect(result).toMatchObject({ savedData: { id: 'LIST2' } })
      }
    )
  })

  describe('revision stats', () => {
    const makeStatsContext = (tags: string[] = ['destination:klaviyo']) => {
      const statsClient = { incr: jest.fn(), histogram: jest.fn(), observe: jest.fn(), set: jest.fn() }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return { statsClient, tags, statsContext: { statsClient, tags } as any }
    }

    it('uses the actions-klaviyo.api_revision metric name', () => {
      expect(KLAVIYO_API_REVISION_METRIC).toBe('actions-klaviyo.api_revision')
    })

    it('trackRevisionUsage increments the metric with a version tag', () => {
      const { statsClient, statsContext } = makeStatsContext()
      trackRevisionUsage(CANARY_REVISION, statsContext)
      expect(statsClient.incr).toHaveBeenCalledWith(KLAVIYO_API_REVISION_METRIC, 1, [
        'destination:klaviyo',
        `version:${CANARY_REVISION}`
      ])
    })

    it('trackRevisionUsage does not mutate the shared tags array', () => {
      const { tags, statsContext } = makeStatsContext()
      trackRevisionUsage(STABLE_REVISION, statsContext)
      expect(tags).toEqual(['destination:klaviyo'])
    })

    it('trackRevisionUsage is a no-op without a stats context', () => {
      expect(() => trackRevisionUsage(STABLE_REVISION, undefined)).not.toThrow()
      expect(() => trackRevisionUsage(STABLE_REVISION, {} as never)).not.toThrow()
    })

    it.each(flagStates)(
      'trackEvent with %s emits version:%s once',
      async (_name: string, expected: string, features?: Features) => {
        nock(API_URL).post('/events/').reply(202, {})
        const { statsClient, statsContext } = makeStatsContext()

        const event = createTestEvent({ type: 'track', timestamp: '2022-01-01T00:00:00.000Z' })
        const mapping = { profile: { email: 'test@example.com' }, metric_name: 'Test Event', properties: {} }
        await testDestination.testAction('trackEvent', { event, mapping, settings, features, statsContext })

        const revisionCalls = statsClient.incr.mock.calls.filter(([metric]) => metric === KLAVIYO_API_REVISION_METRIC)
        expect(revisionCalls).toEqual([
          [KLAVIYO_API_REVISION_METRIC, 1, ['destination:klaviyo', `version:${expected}`]]
        ])
      }
    )

    it.each(flagStates)(
      'createAudience with %s emits version:%s once',
      async (_name: string, expected: string, features?: Features) => {
        nock(API_URL)
          .post('/lists')
          .reply(200, { data: { id: 'XYZABC' } })
        const { statsClient, statsContext } = makeStatsContext()

        await testDestination.createAudience({
          settings,
          audienceName: 'Revision Test',
          audienceSettings: { listId: '' },
          features,
          statsContext
        })

        const revisionCalls = statsClient.incr.mock.calls.filter(([metric]) => metric === KLAVIYO_API_REVISION_METRIC)
        expect(revisionCalls).toEqual([
          [KLAVIYO_API_REVISION_METRIC, 1, ['destination:klaviyo', `version:${expected}`]]
        ])
      }
    )

    it.each(flagStates)(
      'getAudience with %s emits version:%s once',
      async (_name: string, expected: string, features?: Features) => {
        nock(API_URL)
          .get('/lists/XYZABC')
          .reply(200, { data: { id: 'XYZABC' } })
        const { statsClient, statsContext } = makeStatsContext()

        await testDestination.getAudience({ settings, externalId: 'XYZABC', features, statsContext })

        const revisionCalls = statsClient.incr.mock.calls.filter(([metric]) => metric === KLAVIYO_API_REVISION_METRIC)
        expect(revisionCalls).toEqual([
          [KLAVIYO_API_REVISION_METRIC, 1, ['destination:klaviyo', `version:${expected}`]]
        ])
      }
    )
  })
})

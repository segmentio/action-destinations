import nock from 'nock'
import { createTestEvent, createTestIntegration } from '@segment/actions-core'
import destination from '../index'
import { API_BASE_URL_ENV, DEFAULT_API_BASE_URL, engageAudienceTag } from '../constants'
import { AUDIENCE_NAME, ENGAGE_AUDIENCE_ID, UA_AUDIENCE_ID, auth, settings } from './__helpers__'

const testDestination = createTestIntegration(destination)
const origin = new URL(DEFAULT_API_BASE_URL).origin
const tag = engageAudienceTag(ENGAGE_AUDIENCE_ID)

delete process.env[API_BASE_URL_ENV]

describe('Universal Ads Audiences snapshot', () => {
  afterEach(() => nock.cleanAll())

  it('syncAudience request', async () => {
    nock(origin).get('/v1/audience').query(true).reply(200, { data: [], count: 0, limit: 100, offset: 0 })
    nock(origin).post('/v1/audience').reply(200, {
      id: UA_AUDIENCE_ID,
      status: 'PENDING',
      name: AUDIENCE_NAME,
      description: tag,
      segment_type: 'email'
    })

    const event = createTestEvent({
      type: 'track',
      event: 'Audience Entered',
      userId: 'user-1',
      timestamp: '2026-01-15T00:00:00.000Z',
      messageId: 'msg-universal-ads-snapshot',
      properties: {
        email: 'Ann@Example.com',
        [AUDIENCE_NAME]: true
      },
      context: {
        personas: {
          computation_class: 'audience',
          computation_id: ENGAGE_AUDIENCE_ID,
          computation_key: AUDIENCE_NAME
        }
      }
    })

    const responses = await testDestination.testAction('syncAudience', {
      event,
      settings,
      auth,
      useDefaultMappings: true
    })

    const snapshots = await Promise.all(
      responses.map(async (response) => {
        const raw = String(await response.request.text())
        let body: unknown = null
        if (raw) {
          try {
            body = JSON.parse(raw)
          } catch {
            body = raw
          }
        }
        return { url: response.url, body }
      })
    )

    expect(snapshots).toMatchSnapshot()
    expect(nock.isDone()).toBe(true)
  })
})

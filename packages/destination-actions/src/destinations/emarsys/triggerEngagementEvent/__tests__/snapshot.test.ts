import { createTestEvent, createTestIntegration } from '@segment/actions-core'
import { generateTestData } from '../../../../lib/test-data'
import destination from '../../index'
import nock from 'nock'
import { tokenCache } from '../../emarsys-helper'

const testDestination = createTestIntegration(destination)
const actionSlug = 'triggerEngagementEvent'
const destinationSlug = 'Emarsys'
const seedName = `${destinationSlug}#${actionSlug}`

const AUTH_HOST = 'https://auth.example.com'
const API_HOST = 'https://api.example.com'
const settings = {
  auth_type: 'new',
  apiAuthEndpoint: AUTH_HOST + '/oauth/token',
  apiBaseUrl: API_HOST + '/api/v3/',
  apiClientId: 'snapshot-client',
  apiClientSecret: 'snapshot-secret'
}

beforeEach(() => {
  nock.cleanAll()
  tokenCache.clear()
})

describe('Emarsys triggerEngagementEvent snapshots', () => {
  it.each([true, false])('body and headers (requiredOnly: %s)', async (requiredOnly: boolean) => {
    const [eventData] = generateTestData(seedName, destination, destination.actions[actionSlug], requiredOnly)
    // The generic fixture generator includes any field whose name contains "id".
    if (requiredOnly) delete eventData.business_area_id
    const mapping = { ...eventData, integrationId: 'Snapshot-Integration', eventConfigurationId: 'Snapshot-Event' }
    const apiPath =
      '/api/engagementevent/v1/integrations/Snapshot-Integration/eventConfigurations/Snapshot-Event/events'
    const token = nock(AUTH_HOST).post('/oauth/token').reply(200, { access_token: 'test-token', expires_in: 3600 })
    const api = nock(API_HOST, { reqheaders: { authorization: 'Bearer test-token' }, badheaders: ['x-wsse'] })
      .post(apiPath)
      .reply(200, {})

    const event = createTestEvent({ properties: mapping })
    const responses = await testDestination.testAction(actionSlug, { event, mapping, settings })
    const apiResponse = responses.find((response) => response.request.url === API_HOST + apiPath)
    expect(apiResponse).toBeDefined()
    if (!apiResponse) throw new Error('No Engagement API response found')
    const request = apiResponse.request
    const rawBody: string = await request.text()
    let body: unknown = rawBody
    try {
      body = JSON.parse(rawBody)
    } catch {
      // Empty payloads do not have a JSON body.
    }
    expect(body).toMatchSnapshot()
    expect(request.headers).toMatchSnapshot()
    expect(responses).toHaveLength(1)
    expect(token.isDone()).toBe(true)
    expect(api.isDone()).toBe(true)
  })
})

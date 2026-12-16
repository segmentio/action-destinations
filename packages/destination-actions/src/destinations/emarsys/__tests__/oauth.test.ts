import nock from 'nock'
import { createRequestClient, InvalidAuthenticationError, RetryableError } from '@segment/actions-core'
import { createEmarsysRequest, getAuthHeader, tokenCache } from '../emarsys-helper'
import type { Settings } from '../generated-types'

const API_HOST = 'https://api.emarsys.net'
const TOKEN_URL = 'https://auth.example.com/oauth/token'
const API_URL = API_HOST + '/api/v3/settings'
let clientSequence = 0
const credentials = (): Settings => ({
  auth_type: 'new',
  apiAuthEndpoint: TOKEN_URL,
  apiBaseUrl: API_HOST + '/api/v3/',
  apiClientId: `oauth-test-${++clientSequence}`,
  apiClientSecret: 'private-client-secret'
})

const tokenScope = (settings: Settings, accessToken = 'test-token', expiresIn = 3600) =>
  nock(new URL(settings.apiAuthEndpoint ?? TOKEN_URL).origin, {
    reqheaders: {
      authorization: `Basic ${Buffer.from(`${settings.apiClientId}:${settings.apiClientSecret}`).toString('base64')}`,
      'content-type': 'application/x-www-form-urlencoded',
      accept: 'application/json'
    }
  })
    .post(new URL(settings.apiAuthEndpoint ?? TOKEN_URL).pathname, 'grant_type=client_credentials')
    .reply(200, { access_token: accessToken, expires_in: expiresIn })

const apiScope = (accessToken = 'test-token') =>
  nock(API_HOST, { reqheaders: { authorization: `Bearer ${accessToken}` } })
    .get('/api/v3/settings')
    .reply(200, { replyCode: 0, data: { id: 123 } })

describe('Emarsys OAuth request client', () => {
  beforeEach(() => {
    tokenCache.clear()
    nock.cleanAll()
  })
  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('exchanges Basic client credentials and a form body for a Bearer-authenticated V3 request', async () => {
    const settings = credentials()
    const token = tokenScope(settings)
    const api = apiScope()
    const request = createEmarsysRequest(createRequestClient(), settings)

    const response = await request(API_URL)

    expect(response.status).toBe(200)
    expect(token.isDone()).toBe(true)
    expect(api.isDone()).toBe(true)
  })

  it('reuses a valid token and coalesces concurrent token requests', async () => {
    const settings = credentials()
    const token = tokenScope(settings)
    const api = nock(API_HOST, { reqheaders: { authorization: 'Bearer test-token' } })
      .get('/api/v3/settings')
      .times(3)
      .reply(200, {})
    const request = createEmarsysRequest(createRequestClient(), settings)

    await Promise.all([request(API_URL), request(API_URL)])
    await createEmarsysRequest(createRequestClient(), settings)(API_URL)

    expect(token.isDone()).toBe(true)
    expect(api.isDone()).toBe(true)
  })

  it('refreshes before expiry, including concurrent requests after expiry', async () => {
    const settings = credentials()
    const now = jest.spyOn(Date, 'now').mockReturnValue(1000000)
    const firstToken = tokenScope(settings, 'first-token', 120)
    const firstApi = apiScope('first-token')
    const request = createEmarsysRequest(createRequestClient(), settings)
    await request(API_URL)

    now.mockReturnValue(1060000)
    const refreshedToken = tokenScope(settings, 'refreshed-token', 120)
    const refreshedApi = nock(API_HOST, { reqheaders: { authorization: 'Bearer refreshed-token' } })
      .get('/api/v3/settings')
      .twice()
      .reply(200, {})
    await Promise.all([request(API_URL), request(API_URL)])

    expect(firstToken.isDone()).toBe(true)
    expect(firstApi.isDone()).toBe(true)
    expect(refreshedToken.isDone()).toBe(true)
    expect(refreshedApi.isDone()).toBe(true)
  })

  it('reuses short-lived tokens until their refresh window', async () => {
    const settings = credentials()
    const now = jest.spyOn(Date, 'now').mockReturnValue(1000000)
    const token = tokenScope(settings, 'short-token', 10)
    const api = nock(API_HOST, { reqheaders: { authorization: 'Bearer short-token' } })
      .get('/api/v3/settings')
      .twice()
      .reply(200, {})
    const request = createEmarsysRequest(createRequestClient(), settings)
    await request(API_URL)
    now.mockReturnValue(1004000)
    await request(API_URL)
    expect(token.isDone()).toBe(true)
    expect(api.isDone()).toBe(true)

    now.mockReturnValue(1006000)
    const replacement = tokenScope(settings, 'replacement-token', 10)
    const replacementApi = apiScope('replacement-token')
    await Promise.all([request(API_URL)])
    expect(replacement.isDone()).toBe(true)
    expect(replacementApi.isDone()).toBe(true)
  })

  it('isolates customers and obtains a new token after a secret rotation', async () => {
    const first = credentials()
    const other = credentials()
    const rotated = { ...first, apiClientSecret: 'rotated-private-secret' }
    for (const [settings, accessToken] of [
      [first, 'first-token'],
      [other, 'other-token'],
      [{ ...first, apiAuthEndpoint: 'https://other-auth.example.com/token' }, 'endpoint-token'],
      [{ ...first, apiBaseUrl: API_HOST + '/tenant/api/' }, 'base-token'],
      [rotated, 'rotated-token']
    ] as const) {
      const token = tokenScope(settings, accessToken)
      const api = apiScope(accessToken)
      await createEmarsysRequest(createRequestClient(), settings)(API_URL)
      expect(token.isDone()).toBe(true)
      expect(api.isDone()).toBe(true)
    }
  })

  it.each([
    [401, InvalidAuthenticationError],
    [429, RetryableError],
    [503, RetryableError]
  ])(
    'sanitizes token HTTP %s failures and does not cache them',
    async (status: number, errorClass: typeof InvalidAuthenticationError | typeof RetryableError) => {
      const settings = credentials()
      const failure = nock(new URL(TOKEN_URL).origin)
        .post(new URL(TOKEN_URL).pathname)
        .reply(status, { error: settings.apiClientSecret })
      const request = createEmarsysRequest(createRequestClient(), settings)

      const error = await request(API_URL).catch((error: Error) => error)
      expect(error).toBeInstanceOf(errorClass)
      expect(JSON.stringify(error)).not.toContain(settings.apiClientSecret)
      expect(error).not.toHaveProperty('request')
      expect(failure.isDone()).toBe(true)

      const token = tokenScope(settings)
      const api = apiScope()
      await request(API_URL)
      expect(token.isDone()).toBe(true)
      expect(api.isDone()).toBe(true)
    }
  )

  it.each([
    {},
    null,
    { access_token: 'token', expires_in: 3600, token_type: 'Basic' },
    { access_token: 'token', expires_in: 3600, token_type: 123 },
    { access_token: '', expires_in: 3600 },
    { access_token: 123, expires_in: 3600 },
    { access_token: 'token', expires_in: 0 },
    { access_token: 'token', expires_in: -1 },
    { access_token: 'token', expires_in: Number.MAX_VALUE },
    { access_token: 'token', expires_in: '3600' }
  ])('rejects malformed token responses: %j', async (body: unknown) => {
    const settings = credentials()
    const token = nock(new URL(TOKEN_URL).origin)
      .post(new URL(TOKEN_URL).pathname)
      .reply(200, JSON.stringify(body), { 'Content-Type': 'application/json' })
    await expect(createEmarsysRequest(createRequestClient(), settings)(API_URL)).rejects.toBeInstanceOf(
      InvalidAuthenticationError
    )
    expect(token.isDone()).toBe(true)
  })

  it('sanitizes transport failures without retaining a failed token request', async () => {
    const settings = credentials()
    const token = nock(new URL(TOKEN_URL).origin)
      .post(new URL(TOKEN_URL).pathname)
      .replyWithError(`Transport failed with ${settings.apiClientSecret}`)
    const request = createEmarsysRequest(createRequestClient(), settings)
    const error = await request(API_URL).catch((error: Error) => error)

    expect(error).toBeInstanceOf(RetryableError)
    expect(JSON.stringify(error)).not.toContain(settings.apiClientSecret)
    expect(error).not.toHaveProperty('request')
    expect(token.isDone()).toBe(true)

    const recoveredToken = tokenScope(settings)
    const api = apiScope()
    await request(API_URL)
    expect(recoveredToken.isDone()).toBe(true)
    expect(api.isDone()).toBe(true)
  })

  it('sanitizes a shared token failure for every concurrent caller', async () => {
    const settings = credentials()
    const token = nock(new URL(TOKEN_URL).origin)
      .post(new URL(TOKEN_URL).pathname)
      .replyWithError('Transport failed with ' + settings.apiClientSecret)
    const request = createEmarsysRequest(createRequestClient(), settings)
    const results = await Promise.allSettled([request(API_URL), request(API_URL)])
    for (const result of results) {
      expect(result.status).toBe('rejected')
      if (result.status === 'rejected') {
        expect(result.reason).toBeInstanceOf(RetryableError)
        expect(JSON.stringify(result.reason)).not.toContain(settings.apiClientSecret)
        expect(result.reason).not.toHaveProperty('request')
      }
    }
    expect(token.isDone()).toBe(true)
  })

  it.each([true, false])(
    'invalidates a rejected API token without replaying a write (throwHttpErrors: %s)',
    async (throwHttpErrors) => {
      const settings = credentials()
      const firstToken = tokenScope(settings, 'rejected-token')
      const rejectedApi = nock(API_HOST, { reqheaders: { authorization: 'Bearer rejected-token' } })
        .post('/api/v3/event/123/trigger', { external_id: 'customer@example.com' })
        .reply(401, {})
      const request = createEmarsysRequest(createRequestClient(), settings)

      const rejected = request(API_HOST + '/api/v3/event/123/trigger', {
        method: 'post',
        json: { external_id: 'customer@example.com' },
        throwHttpErrors
      })
      if (throwHttpErrors) {
        await expect(rejected).rejects.toMatchObject({ response: { status: 401 } })
      } else {
        await expect(rejected).resolves.toMatchObject({ status: 401 })
      }
      expect(firstToken.isDone()).toBe(true)
      expect(rejectedApi.isDone()).toBe(true)

      const replacement = tokenScope(settings, 'replacement-token')
      const api = apiScope('replacement-token')
      await request(API_URL)
      expect(replacement.isDone()).toBe(true)
      expect(api.isDone()).toBe(true)
    }
  )

  it('bounds cache capacity and refetches an evicted customer token', async () => {
    const settings = credentials()
    const firstToken = tokenScope(settings, 'first-token')
    await getAuthHeader(settings)
    expect(tokenCache.size).toBe(1)
    for (let index = 0; index < 1000; index++) {
      tokenCache.set(
        'other-customer-' + index,
        Promise.resolve({
          accessToken: 'other-token',
          expiresAt: Date.now() + 3600000
        })
      )
    }
    expect(tokenCache.size).toBe(1000)
    const replacement = tokenScope(settings, 'replacement-token')
    const api = apiScope('replacement-token')
    await createEmarsysRequest(createRequestClient(), settings)(API_URL)
    expect(tokenCache.size).toBe(1000)
    expect(firstToken.isDone()).toBe(true)
    expect(replacement.isDone()).toBe(true)
    expect(api.isDone()).toBe(true)
  })

  it('does not evict a replacement token when a concurrent stale request returns 401', async () => {
    const settings = credentials()
    const firstToken = tokenScope(settings, 'stale-token')
    await getAuthHeader(settings)
    const staleApi = nock(API_HOST, { reqheaders: { authorization: 'Bearer stale-token' } })
      .get('/api/v3/slow')
      .delay(100)
      .reply(401, {})
      .get('/api/v3/revoked')
      .reply(401, {})
    const request = createEmarsysRequest(createRequestClient(), settings)
    const slowResponse = request(API_HOST + '/api/v3/slow', { throwHttpErrors: false })
    await request(API_HOST + '/api/v3/revoked', { throwHttpErrors: false })
    const replacement = tokenScope(settings, 'replacement-token')
    const api = nock(API_HOST, { reqheaders: { authorization: 'Bearer replacement-token' } })
      .get('/api/v3/settings')
      .twice()
      .reply(200, {})
    await request(API_URL)
    await expect(slowResponse).resolves.toMatchObject({ status: 401 })
    await request(API_URL)
    expect(firstToken.isDone()).toBe(true)
    expect(staleApi.isDone()).toBe(true)
    expect(replacement.isDone()).toBe(true)
    expect(api.isDone()).toBe(true)
  })

  it('rejects malformed token JSON without caching or exposing it', async () => {
    const settings = credentials()
    const token = nock(new URL(TOKEN_URL).origin)
      .post(new URL(TOKEN_URL).pathname)
      .reply(200, 'malformed-json-with-' + settings.apiClientSecret)
    const error = await createEmarsysRequest(createRequestClient(), settings)(API_URL).catch((error: Error) => error)
    expect(error).toBeInstanceOf(InvalidAuthenticationError)
    expect(JSON.stringify(error)).not.toContain(settings.apiClientSecret)
    expect(tokenCache.size).toBe(0)
    expect(token.isDone()).toBe(true)
  })

  it.each(['apiAuthEndpoint', 'apiClientId', 'apiClientSecret'] as const)(
    'rejects missing %s before reusing a cached token',
    async (field) => {
      const settings = credentials()
      tokenScope(settings)
      apiScope()
      await createEmarsysRequest(createRequestClient(), settings)(API_URL)
      await expect(
        createEmarsysRequest(createRequestClient(), { ...settings, [field]: undefined })(API_URL)
      ).rejects.toBeInstanceOf(InvalidAuthenticationError)
      expect(nock.pendingMocks()).toEqual([])
    }
  )
  it.each([
    'http://auth.example.com/token',
    'https://user:password@auth.example.com/token',
    'https://auth.example.com/token?secret=value',
    'https://auth.example.com/token#fragment',
    'invalid-url'
  ])('rejects unsafe OAuth endpoint configuration before any request: %s', async (apiAuthEndpoint) => {
    await expect(
      createEmarsysRequest(createRequestClient(), { ...credentials(), apiAuthEndpoint })(API_URL)
    ).rejects.toBeInstanceOf(InvalidAuthenticationError)
    expect(tokenCache.size).toBe(0)
    expect(nock.pendingMocks()).toEqual([])
  })
})

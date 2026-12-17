import nock from 'nock'
import {
  createRequestClient,
  createTestIntegration,
  defaultValues,
  IntegrationError,
  InvalidAuthenticationError
} from '@segment/actions-core'
import Destination from '../index'
import syncAudience from '../syncAudience'
import { getAdAccountChoices } from '../api'
import { API_BASE_URL_ENV, DEFAULT_API_BASE_URL } from '../constants'
import {
  ACCESS_TOKEN,
  AD_ACCOUNT_ID,
  assertBearer,
  authSettings,
  headerValue,
  oauthCredentials,
  settings
} from './__helpers__'

const testDestination = createTestIntegration(Destination)
const origin = new URL(DEFAULT_API_BASE_URL).origin

type Headers = Record<string, string | string[] | undefined>
type ReplyThis = { req: { headers: Headers } }

function adAccount(
  id: string,
  authorizationStatus: string,
  name: string | null = 'Test account'
): Record<string, unknown> {
  return {
    id,
    name,
    organization_id: '11111111-2222-4333-8444-555555555555',
    organization_name: 'Test org',
    authorization_status: authorizationStatus,
    scope_level: 'adaccount',
    timezone: 'America/New_York'
  }
}

function adAccountsPage(accounts: Array<Record<string, unknown>>, count = accounts.length, offset = 0) {
  return { data: accounts, count, limit: 100, offset }
}

const tokenResponse = {
  access_token: 'new-access-token',
  token_type: 'Bearer',
  expires_in: 3600,
  refresh_token: 'new-refresh-token',
  scope: 'custom_segment:read custom_segment:create custom_segment:edit'
}

describe('Universal Ads Audiences', () => {
  it('subscribes Engage sources to audience membership changes', () => {
    const engage = Destination.presets?.find((preset) => preset.type === 'specificEvent')
    const automatic = Destination.presets?.find((preset) => preset.type === 'automatic')

    expect(Destination.presets).toHaveLength(2)
    expect(automatic).toMatchObject({
      name: 'Sync Engage Audience',
      type: 'automatic',
      partnerAction: 'syncAudience',
      subscribe: 'type = "identify" or type = "track"'
    })
    expect(engage).toMatchObject({
      name: 'Engage Audience Membership Changed',
      partnerAction: 'syncAudience',
      type: 'specificEvent',
      eventSlug: 'warehouse_audience_membership_changed_identify'
    })
    expect(engage?.mapping).toEqual(defaultValues(syncAudience.fields))
  })

  const originalBaseUrl = process.env[API_BASE_URL_ENV]

  afterEach(() => {
    if (originalBaseUrl === undefined) delete process.env[API_BASE_URL_ENV]
    else process.env[API_BASE_URL_ENV] = originalBaseUrl
    nock.cleanAll()
  })

  describe('testAuthentication', () => {
    it('resolves when the selected Ad Account is ACTIVE and the request uses a bearer token', async () => {
      nock(origin)
        .get('/v1/me/adaccounts')
        .query({ limit: '100', offset: '0' })
        .reply(function (this: ReplyThis) {
          assertBearer(this.req.headers)
          return [200, adAccountsPage([adAccount(AD_ACCOUNT_ID, 'ACTIVE')])]
        })

      await expect(testDestination.testAuthentication(authSettings)).resolves.not.toThrow()
      expect(nock.isDone()).toBe(true)
    })

    it('rejects when the Ad Account is not in the list', async () => {
      nock(origin)
        .get('/v1/me/adaccounts')
        .query({ limit: '100', offset: '0' })
        .reply(200, adAccountsPage([adAccount('00000000-0000-4000-8000-000000000000', 'ACTIVE')]))

      await expect(testDestination.testAuthentication(authSettings)).rejects.toThrow(/can't access Ad Account/)
    })

    it('rejects when the mocked status is not ACTIVE', async () => {
      nock(origin)
        .get('/v1/me/adaccounts')
        .query({ limit: '100', offset: '0' })
        .reply(200, adAccountsPage([adAccount(AD_ACCOUNT_ID, 'PENDING')]))

      await expect(testDestination.testAuthentication(authSettings)).rejects.toThrow(/PENDING, not ACTIVE/)
    })

    it('finds an account on the second page', async () => {
      const firstPage = Array.from({ length: 100 }, (_, index) => adAccount(`account-${index}`, 'ACTIVE'))
      nock(origin)
        .get('/v1/me/adaccounts')
        .query({ limit: '100', offset: '0' })
        .reply(200, adAccountsPage(firstPage, 101, 0))
      nock(origin)
        .get('/v1/me/adaccounts')
        .query({ limit: '100', offset: '100' })
        .reply(function (this: ReplyThis) {
          assertBearer(this.req.headers)
          return [200, adAccountsPage([adAccount(AD_ACCOUNT_ID, 'ACTIVE')], 101, 100)]
        })

      await expect(testDestination.testAuthentication(authSettings)).resolves.not.toThrow()
      expect(nock.isDone()).toBe(true)
    })
  })

  describe('Ad Account dynamic field', () => {
    it('is the choices function on the Ad Account setting', () => {
      expect(Destination.authentication?.fields.adAccountId.dynamic).toBe(getAdAccountChoices)
    })

    it('returns one choice per ACTIVE account, uses the id when the name is null, and follows pages', async () => {
      const namedId = '11111111-1111-4111-8111-111111111111'
      const unnamedId = '22222222-2222-4222-8222-222222222222'
      const pendingId = '33333333-3333-4333-8333-333333333333'
      const firstPage = [
        adAccount(pendingId, 'PENDING', 'Waiting'),
        ...Array.from({ length: 99 }, (_, index) => adAccount(`account-${index}`, 'ACTIVE', `Account ${index}`))
      ]
      nock(origin)
        .get('/v1/me/adaccounts')
        .query({ limit: '100', offset: '0' })
        .reply(200, adAccountsPage(firstPage, 102, 0))
      nock(origin)
        .get('/v1/me/adaccounts')
        .query({ limit: '100', offset: '100' })
        .reply(function (this: ReplyThis) {
          assertBearer(this.req.headers)
          return [
            200,
            adAccountsPage(
              [adAccount(namedId, 'ACTIVE', 'Named account'), adAccount(unnamedId, 'ACTIVE', null)],
              102,
              100
            )
          ]
        })

      const request = createRequestClient({
        headers: { authorization: `Bearer ${ACCESS_TOKEN}` }
      })
      const result = await getAdAccountChoices(request)

      expect(result.error).toBeUndefined()
      expect(result.choices).toHaveLength(101)
      expect(result.choices).toContainEqual({ label: 'Named account', value: namedId })
      expect(result.choices).toContainEqual({ label: unnamedId, value: unnamedId })
      expect(result.choices.map((choice) => choice.value)).not.toContain(pendingId)
      expect(nock.isDone()).toBe(true)
    })

    it('returns an error and no choices when no active accounts are listed', async () => {
      nock(origin).get('/v1/me/adaccounts').query({ limit: '100', offset: '0' }).reply(200, adAccountsPage([]))

      const result = await getAdAccountChoices(createRequestClient())

      expect(result.choices).toEqual([])
      expect(result.error).toEqual({
        code: 'NO_ACTIVE_AD_ACCOUNTS',
        message: expect.stringContaining('No active Universal Ads Ad Accounts')
      })
    })
  })

  describe('refreshAccessToken', () => {
    it('posts the form body without PKCE fields or scope and returns both tokens', async () => {
      let body = new URLSearchParams()
      let contentType = ''
      let authorization: string | undefined
      nock(origin)
        .post('/v1/oauth/token', (raw: string | Record<string, string>) => {
          body = new URLSearchParams(raw)
          return true
        })
        .reply(function (this: ReplyThis) {
          contentType = headerContentType(this.req.headers)
          authorization = headerValue(this.req.headers, 'authorization')
          return [200, tokenResponse]
        })

      const result = await testDestination.refreshAccessToken(settings, oauthCredentials)

      expect(body.get('grant_type')).toBe('refresh_token')
      expect(body.get('refresh_token')).toBe(oauthCredentials.refreshToken)
      expect(body.get('client_id')).toBe(oauthCredentials.clientId)
      expect(body.get('client_secret')).toBe(oauthCredentials.clientSecret)
      expect(body.get('scope')).toBeNull()
      expect(body.get('code_verifier')).toBeNull()
      expect(body.get('code_challenge')).toBeNull()
      expect(body.get('code_challenge_method')).toBeNull()
      expect(contentType).toContain('application/x-www-form-urlencoded')
      expect(authorization).toBeUndefined()
      expect(result).toEqual({ accessToken: 'new-access-token', refreshToken: 'new-refresh-token' })
      expect(nock.isDone()).toBe(true)
    })

    it('throws when the token JSON has no refresh_token', async () => {
      const { refresh_token: _refreshToken, ...withoutRefreshToken } = tokenResponse
      nock(origin).post('/v1/oauth/token').reply(200, withoutRefreshToken)

      const error = await testDestination.refreshAccessToken(settings, oauthCredentials).then(
        () => undefined,
        (caught: unknown) => caught
      )

      expect(error).toBeInstanceOf(IntegrationError)
      expect(error).toMatchObject({ code: 'OAUTH_REFRESH_FAILED' })
    })

    it('surfaces invalid_grant as an authentication failure', async () => {
      nock(origin).post('/v1/oauth/token').reply(400, { error: 'invalid_grant', error_description: 'revoked' })

      await expect(testDestination.refreshAccessToken(settings, oauthCredentials)).rejects.toBeInstanceOf(
        InvalidAuthenticationError
      )
    })

    it('uses the dev host when the base URL env var points at connective-backend-api', async () => {
      process.env[API_BASE_URL_ENV] = 'https://api.connective-backend-api.com/v1'
      const scope = nock('https://api.connective-backend-api.com').post('/v1/oauth/token').reply(200, tokenResponse)

      await testDestination.refreshAccessToken(settings, oauthCredentials)

      expect(scope.isDone()).toBe(true)
    })

    it('uses the staging host when the base URL env var points at stgapi', async () => {
      process.env[API_BASE_URL_ENV] = 'https://stgapi.connective-backend-api.com/v1'
      const scope = nock('https://stgapi.connective-backend-api.com').post('/v1/oauth/token').reply(200, tokenResponse)

      await testDestination.refreshAccessToken(settings, oauthCredentials)

      expect(scope.isDone()).toBe(true)
    })

    it('uses the production host when the base URL env var is unset', async () => {
      delete process.env[API_BASE_URL_ENV]
      const scope = nock('https://api.universalads.com').post('/v1/oauth/token').reply(200, tokenResponse)

      await testDestination.refreshAccessToken(settings, oauthCredentials)

      expect(scope.isDone()).toBe(true)
    })
  })
})

function headerContentType(headers: Headers): string {
  const value = headers['content-type']
  return Array.isArray(value) ? value[0] ?? '' : value ?? ''
}

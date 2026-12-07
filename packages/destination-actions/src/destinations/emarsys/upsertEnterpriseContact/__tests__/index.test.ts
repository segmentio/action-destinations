import nock from 'nock'
import {
  APIError,
  createTestIntegration,
  InvalidAuthenticationError,
  PayloadValidationError,
  RetryableError
} from '@segment/actions-core'
import type { JSONObject } from '@segment/actions-core'
import Destination from '../../index'
import { tokenCache } from '../../emarsys-helper'

const testDestination = createTestIntegration(Destination)
const AUTH_HOST = 'https://auth.example.com'
const API_HOST = 'https://enterprise.example.com'
const AUTH_PATH = '/oauth/token'
const API_PATH = '/api/contact/v1/contacts(primaryEmail=jane%40example.com)'
const SETTINGS = {
  auth_type: 'new',
  apiAuthEndpoint: AUTH_HOST + AUTH_PATH,
  apiBaseUrl: API_HOST + '/api/v3/',
  apiClientId: 'enterprise-client',
  apiClientSecret: 'enterprise-secret'
}
const MAPPING = {
  key_field: 'primaryEmail',
  key_value: 'jane@example.com',
  contact_data: {
    firstName: 'Jane',
    primaryEmail: 'jane@example.com',
    extensionFields: { loyaltyPoints: 42, subscribed: false, previousTier: null }
  }
}

function mockAuth() {
  return nock(AUTH_HOST)
    .post(AUTH_PATH, 'grant_type=client_credentials')
    .basicAuth({ user: SETTINGS.apiClientId, pass: SETTINGS.apiClientSecret })
    .reply(200, { token_type: 'Bearer', access_token: 'enterprise-token', expires_in: 3600 })
}

beforeEach(() => {
  nock.cleanAll()
  tokenCache.clear()
})

describe('Emarsys.upsertEnterpriseContact', () => {
  it.each([201, 204])(
    'accepts an empty HTTP %s response using named contact JSON on the tenant host',
    async (status: number) => {
      const auth = mockAuth()
      const api = nock(API_HOST, { badheaders: ['x-wsse'] })
        .put(API_PATH, MAPPING.contact_data)
        .matchHeader('Authorization', 'Bearer enterprise-token')
        .reply(status)
      const responses = await testDestination.testAction('upsertEnterpriseContact', {
        settings: SETTINGS,
        mapping: MAPPING
      })
      expect(responses).toHaveLength(1)
      expect(responses[0].status).toBe(status)
      expect(auth.isDone()).toBe(true)
      expect(api.isDone()).toBe(true)
    }
  )

  it('sends optional Business Area IDs on the contact, without adding OAuth or query parameters', async () => {
    const auth = mockAuth()
    const api = nock(API_HOST)
      .put(API_PATH, { ...MAPPING.contact_data, businessAreaIds: ['DE', 'UK'] })
      .reply(204)
    await testDestination.testAction('upsertEnterpriseContact', {
      settings: SETTINGS,
      mapping: { ...MAPPING, businessAreaIds: ['DE', 'UK'] }
    })
    expect(auth.isDone()).toBe(true)
    expect(api.isDone()).toBe(true)
  })

  it('preserves embedded Business Area IDs when the separate input is omitted', async () => {
    mockAuth()
    const mapping = { ...MAPPING, contact_data: { ...MAPPING.contact_data, businessAreaIds: ['DE'] } }
    const api = nock(API_HOST).put(API_PATH, mapping.contact_data).reply(201)
    await testDestination.testAction('upsertEnterpriseContact', { settings: SETTINGS, mapping })
    expect(api.isDone()).toBe(true)
  })

  it('accepts matching Business Area IDs supplied in both places', async () => {
    mockAuth()
    const mapping = {
      ...MAPPING,
      contact_data: { ...MAPPING.contact_data, businessAreaIds: ['DE'] },
      businessAreaIds: ['DE']
    }
    const api = nock(API_HOST).put(API_PATH, mapping.contact_data).reply(204)
    await testDestination.testAction('upsertEnterpriseContact', { settings: SETTINGS, mapping })
    expect(api.isDone()).toBe(true)
  })

  it.each(['/custom/suite/path', '/api/v3'])(
    'routes the Contact service from the host independently of Suite path %s',
    async (suitePath) => {
      mockAuth()
      const api = nock(API_HOST).put(API_PATH, MAPPING.contact_data).reply(204)
      await testDestination.testAction('upsertEnterpriseContact', {
        settings: { ...SETTINGS, apiBaseUrl: API_HOST + suitePath },
        mapping: MAPPING
      })
      expect(api.isDone()).toBe(true)
    }
  )

  it('encodes identifier delimiters so they cannot alter the service path', async () => {
    mockAuth()
    const identifier = "O'Brien+sales/a?b#c=(d)!@example.com"
    const expectedPath =
      '/api/contact/v1/contacts(primaryEmail=O%27Brien%2Bsales%2Fa%3Fb%23c%3D%28d%29%21%40example.com)'
    const contact_data = { firstName: 'Jane' }
    const api = nock(API_HOST).put(expectedPath, contact_data).reply(204)
    await testDestination.testAction('upsertEnterpriseContact', {
      settings: SETTINGS,
      mapping: { ...MAPPING, key_value: identifier, contact_data }
    })
    expect(api.isDone()).toBe(true)
  })

  it.each(['additionalSystemFields', 'extensionFields'])('supports an identifier in %s', async (container) => {
    mockAuth()
    const contact_data = { [container]: { crmId: 'customer-123', enabled: true } }
    const api = nock(API_HOST).put('/api/contact/v1/contacts(crmId=customer-123)', contact_data).reply(204)
    await testDestination.testAction('upsertEnterpriseContact', {
      settings: SETTINGS,
      mapping: { key_field: 'crmId', key_value: 'customer-123', contact_data }
    })
    expect(api.isDone()).toBe(true)
  })

  it('preserves contact identifier fields when they differ from the route identifier', async () => {
    mockAuth()
    const contact_data = {
      primaryEmail: 'updated@example.com',
      additionalSystemFields: { primaryEmail: 'system@example.com' },
      extensionFields: { primaryEmail: 'extension@example.com' }
    }
    const api = nock(API_HOST).put(API_PATH, contact_data).reply(204)
    await testDestination.testAction('upsertEnterpriseContact', {
      settings: SETTINGS,
      mapping: { ...MAPPING, contact_data }
    })
    expect(api.isDone()).toBe(true)
  })

  it('reuses a token across successive contact writes', async () => {
    const auth = mockAuth()
    const api = nock(API_HOST).put(API_PATH, MAPPING.contact_data).twice().reply(204)
    await testDestination.testAction('upsertEnterpriseContact', { settings: SETTINGS, mapping: MAPPING })
    await testDestination.testAction('upsertEnterpriseContact', { settings: SETTINGS, mapping: MAPPING })
    expect(auth.isDone()).toBe(true)
    expect(api.isDone()).toBe(true)
    expect(tokenCache.size).toBe(1)
  })

  it.each(['legacy', undefined])('rejects %s authentication before making requests', async (auth_type) => {
    await expect(
      testDestination.testAction('upsertEnterpriseContact', {
        settings: { ...SETTINGS, auth_type, api_user: 'legacy-user', api_password: 'legacy-password' },
        mapping: MAPPING
      })
    ).rejects.toThrowError(InvalidAuthenticationError)
    expect(tokenCache.size).toBe(0)
  })

  it.each([
    { key_field: '3' },
    { key_field: 'primaryEmail)=other(' },
    { key_field: '../contacts' },
    { key_value: '   ' },
    { businessAreaIds: [] },
    { businessAreaIds: ['   '] },
    { contact_data: { businessAreaIds: [] } },
    { contact_data: { businessAreaIds: ['   '] } },
    { contact_data: { businessAreaIds: 'DE' } },
    { contact_data: { businessAreaIds: [123] } },
    { businessAreaIds: ['DE'], contact_data: { businessAreaIds: ['UK'] } }
  ] as JSONObject[])('rejects invalid or ambiguous mappings before acquiring a token: %j', async (invalid) => {
    await expect(
      testDestination.testAction('upsertEnterpriseContact', {
        settings: SETTINGS,
        mapping: { ...MAPPING, ...invalid }
      })
    ).rejects.toThrowError(PayloadValidationError)
    expect(tokenCache.size).toBe(0)
    expect(nock.pendingMocks()).toEqual([])
  })

  it.each([
    [400, APIError],
    [403, APIError],
    [409, APIError],
    [401, InvalidAuthenticationError],
    [429, RetryableError],
    [500, RetryableError],
    [503, RetryableError]
  ] as const)('handles HTTP %s without exposing the upstream body', async (status, ErrorType) => {
    mockAuth()
    const api = nock(API_HOST)
      .put(API_PATH, MAPPING.contact_data)
      .reply(status, { error: { message: 'sensitive-upstream-debug-data' } })
    const result = testDestination.testAction('upsertEnterpriseContact', { settings: SETTINGS, mapping: MAPPING })
    await expect(result).rejects.toThrowError(ErrorType)
    await expect(result).rejects.not.toThrowError('sensitive-upstream-debug-data')
    expect(api.isDone()).toBe(true)
  })

  it('invalidates a rejected token and waits until the next write to refresh it', async () => {
    const auth = mockAuth()
    const rejected = nock(API_HOST).put(API_PATH, MAPPING.contact_data).reply(401)
    await expect(
      testDestination.testAction('upsertEnterpriseContact', { settings: SETTINGS, mapping: MAPPING })
    ).rejects.toThrowError(InvalidAuthenticationError)
    expect(auth.isDone()).toBe(true)
    expect(rejected.isDone()).toBe(true)
    expect(tokenCache.size).toBe(0)

    const refreshed = mockAuth()
    const accepted = nock(API_HOST).put(API_PATH, MAPPING.contact_data).reply(204)
    await testDestination.testAction('upsertEnterpriseContact', { settings: SETTINGS, mapping: MAPPING })
    expect(refreshed.isDone()).toBe(true)
    expect(accepted.isDone()).toBe(true)
  })
})

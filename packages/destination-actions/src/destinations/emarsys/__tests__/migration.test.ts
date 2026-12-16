import nock from 'nock'
import {
  createTestIntegration,
  createTestEvent,
  APIError,
  RetryableError,
  InvalidAuthenticationError
} from '@segment/actions-core'
import type { JSONObject } from '@segment/actions-core'
import destination from '../index'
import { tokenCache } from '../emarsys-helper'

const API_HOST = 'https://api.emarsys.net'
const TOKEN_URL = 'https://auth.example.com/oauth/token'
beforeEach(() => {
  tokenCache.clear()
  nock.cleanAll()
})
let sequence = 0
const cases: {
  action: string
  path: string
  method: 'put' | 'post'
  mapping: JSONObject
  single: nock.DataMatcherMap
  batch: nock.DataMatcherMap
}[] = [
  {
    action: 'upsertContact',
    path: 'contact/?create_if_not_exists=1',
    method: 'put' as const,
    mapping: { key_field: '3', key_value: 'customer@example.com', write_field: { '1': 'Ada' } },
    single: { key_id: '3', contacts: [{ '3': 'customer@example.com', '1': 'Ada' }] },
    batch: {
      key_id: '3',
      contacts: [
        { '3': 'customer@example.com', '1': 'Ada' },
        { '3': 'customer@example.com', '1': 'Ada' }
      ]
    }
  },
  ...['add', 'delete'].map((operation) => ({
    action: operation === 'add' ? 'addToContactList' : 'removeFromContactList',
    path: 'contactlist/123/' + operation,
    method: 'post' as const,
    mapping: { contactlistid: 123, key_field: '3', key_value: 'customer@example.com' },
    single: {
      ...(operation === 'delete' ? { contactlistid: 123 } : {}),
      key_id: '3',
      external_ids: ['customer@example.com']
    },
    batch: { key_id: '3', external_ids: ['customer@example.com', 'customer@example.com'] }
  })),
  {
    action: 'triggerEvent',
    path: 'event/456/trigger',
    method: 'post' as const,
    mapping: { eventid: 456, key_field: '3', key_value: 'customer@example.com', event_payload: { order: '123' } },
    single: { key_id: '3', external_id: 'customer@example.com', data: { order: '123' } },
    batch: {
      key_id: '3',
      contacts: [
        { external_id: 'customer@example.com', data: { order: '123' } },
        { external_id: 'customer@example.com', data: { order: '123' } }
      ]
    }
  }
]

const configure = (authType: string | undefined) => {
  const oauth = authType === 'new'
  const settings = oauth
    ? {
        auth_type: 'new',
        apiAuthEndpoint: TOKEN_URL,
        apiBaseUrl: API_HOST + '/api/v3/',
        apiClientId: 'migration-test-' + ++sequence,
        apiClientSecret: 'new-secret',
        api_user: 'old-user',
        api_password: 'old-password'
      }
    : { auth_type: authType, api_user: 'old-user', api_password: 'old-password' }
  const token = oauth
    ? nock(new URL(TOKEN_URL).origin, {
        reqheaders: {
          authorization:
            'Basic ' + Buffer.from(settings.apiClientId + ':' + settings.apiClientSecret).toString('base64')
        },
        badheaders: ['x-wsse']
      })
        .post(new URL(TOKEN_URL).pathname, 'grant_type=client_credentials')
        .reply(200, { access_token: 'migration-token', expires_in: 3600 })
    : undefined
  const api = nock(
    API_HOST,
    oauth
      ? { reqheaders: { authorization: 'Bearer migration-token' }, badheaders: ['x-wsse'] }
      : {
          reqheaders: { 'x-wsse': (value: string) => value.startsWith('UsernameToken Username="old-user"') },
          badheaders: ['authorization']
        }
  )
  return { settings, token, api, base: oauth ? '/api/v3/' : '/api/v2/' }
}

for (const authType of [undefined, 'legacy', 'new']) {
  describe(authType === 'new' ? 'V3 OAuth migration' : 'V2 WSSE compatibility (' + authType + ')', () => {
    for (const fixture of cases) {
      it('preserves the single payload for ' + fixture.action, async () => {
        const { settings, token, api, base } = configure(authType)
        api[fixture.method](base + fixture.path, fixture.single).reply(200, { replyCode: 0 })
        const responses = await createTestIntegration(destination).testAction(fixture.action, {
          settings,
          mapping: fixture.mapping
        })
        expect(responses).toHaveLength(1)
        expect(responses[0].request.url).toBe(API_HOST + base + fixture.path)
        expect(JSON.stringify(responses)).not.toContain('new-secret')
        expect(api.isDone()).toBe(true)
        if (token) expect(token.isDone()).toBe(true)
      })
      it('preserves batching for ' + fixture.action, async () => {
        const { settings, token, api, base } = configure(authType)
        api[fixture.method](base + fixture.path, fixture.batch).reply(200, { replyCode: 0 })
        await createTestIntegration(destination).testBatchAction(fixture.action, {
          settings,
          mapping: fixture.mapping,
          events: [createTestEvent(), createTestEvent()]
        })
        expect(api.isDone()).toBe(true)
        if (token) expect(token.isDone()).toBe(true)
      })
    }
    it.each([
      ['upsertContact', 'key_field', 'field/translate/en'],
      ['addToContactList', 'key_field', 'field/translate/en'],
      ['removeFromContactList', 'key_field', 'field/translate/en'],
      ['triggerEvent', 'key_field', 'field/translate/en'],
      ['addToContactList', 'contactlistid', 'contactlist'],
      ['removeFromContactList', 'contactlistid', 'contactlist'],
      ['triggerEvent', 'eventid', 'event']
    ])('loads %s.%s choices', async (action, field, path) => {
      const { settings, token, api, base } = configure(authType)
      api.get(base + path).reply(200, { replyCode: 0, data: [{ id: 123, name: 'Test choice' }] })
      const result = await createTestIntegration(destination).testDynamicField(action, field, { settings, payload: {} })
      expect(result).toMatchObject({ choices: [{ value: '123', label: 'Test choice' }] })
      expect(api.isDone()).toBe(true)
      if (token) expect(token.isDone()).toBe(true)
    })
    it('validates destination authentication', async () => {
      const { settings, token, api, base } = configure(authType)
      api.get(base + 'settings').reply(200, { replyCode: 0, data: { id: 123 } })
      await createTestIntegration(destination).testAuthentication(settings)
      expect(api.isDone()).toBe(true)
      if (token) expect(token.isDone()).toBe(true)
    })
  })
}

describe('Emarsys API failure handling', () => {
  for (const fixture of cases) {
    describe(fixture.action, () => {
      it.each([
        [400, APIError],
        [401, InvalidAuthenticationError],
        [403, APIError],
        [429, RetryableError],
        [503, RetryableError]
      ])(
        'rejects HTTP %s in both single and batch delivery',
        async (
          status: number,
          errorClass: typeof APIError | typeof InvalidAuthenticationError | typeof RetryableError
        ) => {
          for (const batch of [false, true]) {
            const { settings, token, api, base } = configure('new')
            api[fixture.method](base + fixture.path).reply(status, { replyCode: 1, replyText: 'API failure' })
            const integration = createTestIntegration(destination)
            const result = batch
              ? integration.testBatchAction(fixture.action, {
                  settings,
                  mapping: fixture.mapping,
                  events: [createTestEvent()]
                })
              : integration.testAction(fixture.action, { settings, mapping: fixture.mapping })
            await expect(result).rejects.toBeInstanceOf(errorClass)
            expect(api.isDone()).toBe(true)
            expect(token?.isDone()).toBe(true)
          }
        }
      )

      it.each([false, true])('preserves API business error details (batch: %s)', async (batch) => {
        const { settings, token, api, base } = configure('new')
        api[fixture.method](base + fixture.path).reply(200, { replyCode: 42, replyText: 'Specific business failure' })
        const integration = createTestIntegration(destination)
        const result = batch
          ? integration.testBatchAction(fixture.action, {
              settings,
              mapping: fixture.mapping,
              events: [createTestEvent()]
            })
          : integration.testAction(fixture.action, { settings, mapping: fixture.mapping })
        await expect(result).rejects.toThrow('Specific business failure')
        expect(api.isDone()).toBe(true)
        expect(token?.isDone()).toBe(true)
      })

      it.each([false, true])('rejects invalid JSON success responses (batch: %s)', async (batch) => {
        const { settings, token, api, base } = configure('new')
        api[fixture.method](base + fixture.path).reply(200, 'not JSON')
        const integration = createTestIntegration(destination)
        const result = batch
          ? integration.testBatchAction(fixture.action, {
              settings,
              mapping: fixture.mapping,
              events: [createTestEvent()]
            })
          : integration.testAction(fixture.action, { settings, mapping: fixture.mapping })
        await expect(result).rejects.toBeInstanceOf(APIError)
        expect(api.isDone()).toBe(true)
        expect(token?.isDone()).toBe(true)
      })
    })
  }
})

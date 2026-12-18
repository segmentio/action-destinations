import { createTestEvent } from '@segment/actions-core'
import type { SegmentEvent } from '@segment/actions-core'

export const AD_ACCOUNT_ID = '4f1c2a9e-0b3d-4e5f-8a7b-1c2d3e4f5a6b'
export const UA_AUDIENCE_ID = '9a8b7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d'
export const AUDIENCE_NAME = 'high_value_customers'
export const ENGAGE_AUDIENCE_ID = 'aud_2Kx9TestEngageAudience'
export const ACCESS_TOKEN = 'test-access-token'

export const settings = {
  adAccountId: AD_ACCOUNT_ID
}

export const auth = {
  accessToken: ACCESS_TOKEN,
  refreshToken: 'test-refresh-token'
}

/** Shape testAuthentication reads: oauth tokens live beside the destination settings. */
export const authSettings = {
  adAccountId: AD_ACCOUNT_ID,
  oauth: {
    access_token: ACCESS_TOKEN,
    refresh_token: 'test-refresh-token'
  }
}

export const oauthCredentials = {
  accessToken: 'old-access-token',
  refreshToken: 'old-refresh-token',
  clientId: 'segment-client-id',
  clientSecret: 'segment-client-secret'
}

const personas = {
  computation_class: 'audience',
  computation_id: ENGAGE_AUDIENCE_ID,
  computation_key: AUDIENCE_NAME,
  namespace: 'spa_test',
  space_id: 'spa_test'
}

/** An Engage audience-entered or audience-exited track event. */
export function engageTrack(email: string | undefined, member: boolean, audienceKey = AUDIENCE_NAME): SegmentEvent {
  return createTestEvent({
    type: 'track',
    event: member ? 'Audience Entered' : 'Audience Exited',
    userId: `user-${email ?? 'none'}`,
    properties: {
      audience_key: audienceKey,
      [audienceKey]: member,
      ...(email ? { email } : {})
    },
    context: {
      personas: {
        ...personas,
        computation_key: audienceKey
      }
    }
  })
}

/** An Engage identify event carrying audience membership as a trait. */
export function engageIdentify(email: string, member: boolean): SegmentEvent {
  return createTestEvent({
    type: 'identify',
    userId: `user-${email}`,
    properties: undefined,
    traits: { email, audience_key: AUDIENCE_NAME, [AUDIENCE_NAME]: member },
    context: { personas }
  })
}

export function headerValue(headers: Record<string, string | string[] | undefined>, name: string): string | undefined {
  const value = headers[name]
  return Array.isArray(value) ? value[0] : value
}

export function assertBearer(headers: Record<string, string | string[] | undefined>): void {
  expect(headerValue(headers, 'authorization')).toBe(`Bearer ${ACCESS_TOKEN}`)
  expect(headerValue(headers, 'x-api-key')).toBeUndefined()
  expect(headerValue(headers, 'x-timestamp')).toBeUndefined()
  expect(headerValue(headers, 'x-signature')).toBeUndefined()
}

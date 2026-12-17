import { IntegrationError, ModifiedResponse, OAuth2ClientCredentials, RequestClient } from '@segment/actions-core'
import type { Settings } from './generated-types'
import type {
  AccountHeaders,
  QueryAdvertiserAccountsJSON,
  QueryAdvertiserAccountsResponse,
  QueryManagerAccountsJSON,
  QueryManagerAccountsResponse
} from './types'
import { AMAZON_CONVERSIONS_API_ACCOUNTS_VERSION } from './versioning-info'

const GLOBAL_ADVERTISER_ID_PREFIX = 'amzn1.ads-account.g.'

/**
 * Utility function to get a refreshed auth token
 */
export async function getAuthToken(request: RequestClient, auth: OAuth2ClientCredentials): Promise<string> {
  const response = await request<{ access_token: string }>(
    'https://api.amazon.com/auth/o2/token',
    {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: auth?.refreshToken,
        client_id: process.env.ACTIONS_AMAZON_CONVERSIONS_API_CLIENT_ID || '',
        client_secret: process.env.ACTIONS_AMAZON_CONVERSIONS_API_CLIENT_SECRET || ''
      }),
      headers: {
        // Amazon ads refresh token API throws error with authorization header so explicity overriding Authorization header here.
        authorization: ''
      },
      timeout: 2500
    }
  )

  return response.data.access_token
}

export function getAccountHeaders(settings: Settings): AccountHeaders {
  const { advertiserId, managerAccountId } = settings
  if (managerAccountId) {
    return { 'Amazon-Ads-Manager-AccountId': managerAccountId }
  }
  if (advertiserId) {
    return { 'Amazon-Ads-AccountId': advertiserId }
  }
  throw new IntegrationError('Provide either Amazon Advertiser ID or Manager Account ID.', 'INVALID_SETTINGS', 400)
}

export function validateAccountSettings(settings: Settings): void {
  const { advertiserId, managerAccountId } = settings
  if (!!advertiserId === !!managerAccountId) {
    throw new IntegrationError(
      'Provide either Amazon Advertiser ID or Manager Account ID, but not both.',
      'INVALID_SETTINGS',
      400
    )
  }
  if (advertiserId && !/^\d+$/.test(advertiserId) && !advertiserId.startsWith(GLOBAL_ADVERTISER_ID_PREFIX)) {
    throw new IntegrationError(
      'Amazon Advertiser ID must be a numeric DSP Advertiser ID or a global advertiser account ID (amzn1.ads-account.g.*).',
      'INVALID_SETTINGS',
      400
    )
  }
}

async function queryAccounts<T>(
  request: RequestClient,
  region: string,
  resource: 'managerAccounts' | 'advertiserAccounts',
  json: QueryManagerAccountsJSON | QueryAdvertiserAccountsJSON
): Promise<ModifiedResponse<T>> {
  return await request<T>(`${region}/adsApi/${AMAZON_CONVERSIONS_API_ACCOUNTS_VERSION}/query/${resource}`, {
    method: 'POST',
    json,
    headers: {
      'Amazon-Ads-ClientId': process.env.ACTIONS_AMAZON_CONVERSIONS_API_CLIENT_ID || ''
    }
  })
}

async function hasManagerAccountAccess(request: RequestClient, region: string, managerAccountId: string) {
  const json: QueryManagerAccountsJSON = { managerAccountIdFilter: { include: [managerAccountId] } }
  const { data } = await queryAccounts<QueryManagerAccountsResponse>(request, region, 'managerAccounts', json)
  return (data?.managerAccounts ?? []).length > 0
}

async function hasGlobalAdvertiserAccess(request: RequestClient, region: string, advertiserId: string) {
  const json: QueryAdvertiserAccountsJSON = { advertiserAccountIdFilter: { include: [advertiserId] } }
  const { data } = await queryAccounts<QueryAdvertiserAccountsResponse>(request, region, 'advertiserAccounts', json)
  return (data?.advertiserAccounts ?? []).length > 0
}

async function hasDspAdvertiserAccess(request: RequestClient, region: string, advertiserId: string) {
  for (const isGlobal of [true, false]) {
    const seenTokens = new Set<string>()
    let nextToken: string | undefined
    do {
      const json: QueryAdvertiserAccountsJSON = {
        isGlobalAccountFilter: { include: [isGlobal] },
        maxResults: 100,
        ...(nextToken ? { nextToken } : {})
      }
      const { data } = await queryAccounts<QueryAdvertiserAccountsResponse>(request, region, 'advertiserAccounts', json)
      const match = (data?.advertiserAccounts ?? []).some((account) =>
        (account.alternateIds ?? []).some((alternateId) => alternateId.dspAdvertiserId === advertiserId)
      )
      if (match) {
        return true
      }
      nextToken = data?.nextToken && !seenTokens.has(data.nextToken) ? data.nextToken : undefined
      if (nextToken) {
        seenTokens.add(nextToken)
      }
    } while (nextToken)
  }
  return false
}

export async function verifyAccountAccess(request: RequestClient, settings: Settings): Promise<void> {
  const { advertiserId, managerAccountId, region } = settings

  if (managerAccountId) {
    if (!(await hasManagerAccountAccess(request, region, managerAccountId))) {
      throw new IntegrationError('Manager Account not accessible with this login.', 'INVALID_AUTHENTICATION', 403)
    }
    return
  }

  const advertiserAccessible = advertiserId?.startsWith(GLOBAL_ADVERTISER_ID_PREFIX)
    ? await hasGlobalAdvertiserAccess(request, region, advertiserId)
    : await hasDspAdvertiserAccess(request, region, advertiserId as string)

  if (!advertiserAccessible) {
    throw new IntegrationError('Advertiser ID not accessible with this login.', 'INVALID_AUTHENTICATION', 403)
  }
}

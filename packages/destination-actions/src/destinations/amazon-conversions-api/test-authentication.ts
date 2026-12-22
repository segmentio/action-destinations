import {
  HTTPError,
  IntegrationError,
  InvalidAuthenticationError,
  ModifiedResponse,
  RequestClient
} from '@segment/actions-core'
import type { Settings } from './generated-types'
import type {
  Error as AmazonError,
  QueryAdvertiserAccountsJSON,
  QueryAdvertiserAccountsResponse,
  QueryManagerAccountsJSON,
  QueryManagerAccountsResponse
} from './types'
import { AMAZON_CONVERSIONS_API_ACCOUNTS_VERSION } from './versioning-info'

export async function testAuthentication(
  request: RequestClient,
  { auth, settings }: { auth?: { accessToken?: string }; settings: Settings }
): Promise<void> {
  if (!auth?.accessToken) {
    throw new InvalidAuthenticationError('Please authenticate via Oauth before enabling the destination.')
  }

  const { dataSetName, advertiserId, managerAccountId, region } = settings

  if (dataSetName && !/^[A-Za-z][A-Za-z0-9_-]{4,99}$/.test(dataSetName ?? '')) {
    throw new InvalidAuthenticationError(
      'Dataset Name must start with a letter and can only contain letters, numbers, underscores, or hyphens. It must be between 5 and 100 characters long.'
    )
  }

  if (!!advertiserId === !!managerAccountId) {
    throw new IntegrationError(
      'Provide either Amazon Advertiser ID or Manager Account ID, but not both.',
      'INVALID_SETTINGS',
      400
    )
  }

  if (managerAccountId) {
    if (!(await hasManagerAccountAccess(request, region, managerAccountId))) {
      throw new IntegrationError('Manager Account not accessible with this login.', 'INVALID_AUTHENTICATION', 403)
    }
    return
  }

  const id = advertiserId as string
  const isGlobalAdvertiserId = id.startsWith('amzn1.ads-account.g.')

  if (!isGlobalAdvertiserId && !/^\d+$/.test(id)) {
    throw new IntegrationError(
      'Amazon Advertiser ID must be a numeric DSP Advertiser ID or a global advertiser account ID (amzn1.ads-account.g.*).',
      'INVALID_SETTINGS',
      400
    )
  }

  const advertiserAccessible = isGlobalAdvertiserId
    ? await hasGlobalAdvertiserAccess(request, region, id)
    : await hasDspAdvertiserAccess(request, region, id)

  if (!advertiserAccessible) {
    throw new IntegrationError('Advertiser ID not accessible with this login.', 'INVALID_AUTHENTICATION', 403)
  }
}

async function queryAccounts<T>(
  request: RequestClient,
  region: string,
  resource: 'managerAccounts' | 'advertiserAccounts',
  json: QueryManagerAccountsJSON | QueryAdvertiserAccountsJSON
): Promise<ModifiedResponse<T>> {
  try {
    return await request<T>(`${region}/adsApi/${AMAZON_CONVERSIONS_API_ACCOUNTS_VERSION}/query/${resource}`, {
      method: 'POST',
      json,
      headers: {
        'Amazon-Ads-ClientId': process.env.ACTIONS_AMAZON_CONVERSIONS_API_CLIENT_ID || ''
      }
    })
  } catch (error) {
    if (error instanceof HTTPError) {
      const { status } = error.response
      const data = (error.response as ModifiedResponse<Partial<AmazonError>>).data
      throw new IntegrationError(
        `${status} ${data?.message ?? error.message}`,
        data?.code ?? 'INVALID_AUTHENTICATION',
        status
      )
    }
    throw error
  }
}

async function hasManagerAccountAccess(request: RequestClient, region: string, managerAccountId: string) {
  const json: QueryManagerAccountsJSON = { managerAccountIdFilter: { include: [managerAccountId] } }
  const { data } = await queryAccounts<QueryManagerAccountsResponse>(request, region, 'managerAccounts', json)
  return (data?.managerAccounts ?? []).some((account) => account.managerAccountId === managerAccountId)
}

async function hasGlobalAdvertiserAccess(request: RequestClient, region: string, advertiserId: string) {
  const json: QueryAdvertiserAccountsJSON = { advertiserAccountIdFilter: { include: [advertiserId] } }
  const { data } = await queryAccounts<QueryAdvertiserAccountsResponse>(request, region, 'advertiserAccounts', json)
  return (data?.advertiserAccounts ?? []).length > 0
}

async function hasDspAdvertiserAccess(request: RequestClient, region: string, advertiserId: string) {
  for (const isGlobal of [true, false]) {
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
      nextToken = data?.nextToken
    } while (nextToken)
  }
  return false
}

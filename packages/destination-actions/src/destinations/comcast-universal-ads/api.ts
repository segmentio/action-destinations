import { IntegrationError, InvalidAuthenticationError, PayloadValidationError } from '@segment/actions-core'
import type { DynamicFieldResponse, RequestClient } from '@segment/actions-core'
import {
  AD_ACCOUNT_PAGE_SIZE,
  MAX_AUDIENCE_NAME_LENGTH,
  SEGMENT_TYPE_EMAIL,
  apiBaseUrl,
  engageAudienceTag
} from './constants'
import type { AdAccount, Audience, CreateAudienceRequest, Page, UpdateAudienceUsersRequest } from './types'

function endpoint(path: string): string {
  const base = apiBaseUrl().replace(/\/+$/, '')
  return `${base}/${path.replace(/^\/+/, '')}`
}

export class UniversalAdsClient {
  constructor(private readonly request: RequestClient) {}

  /** Pages GET /me/adaccounts. The OAuth route rejects an authorization_status filter that omits ACTIVE, so none is sent. */
  async listAdAccounts(): Promise<AdAccount[]> {
    const accounts: AdAccount[] = []
    await this.forEachPage<AdAccount>('me/adaccounts', {}, AD_ACCOUNT_PAGE_SIZE, (rows) => {
      accounts.push(...rows)
      return false
    })
    return accounts
  }

  /** Confirms the selected Ad Account is in the connection's list and authorization_status is ACTIVE. */
  async assertAdAccountAccess(adAccountId: string): Promise<void> {
    const accounts = await this.listAdAccounts()
    const match = accounts.find((account) => account.id === adAccountId)
    if (!match) {
      throw new InvalidAuthenticationError(
        `This connection can't access Ad Account ${adAccountId}. Choose an Ad Account this connection can access.`
      )
    }
    if (match.authorization_status !== 'ACTIVE') {
      throw new InvalidAuthenticationError(
        `Ad Account ${adAccountId} is ${match.authorization_status}, not ACTIVE. Choose an active Ad Account.`
      )
    }
  }

  /**
   * Finds the audience created for an Engage audience. The list filter is a substring match,
   * so only an exact description and a non-DELETED status are accepted. Pages until that row,
   * a short page, or offset >= count.
   */
  async findAudience(adAccountId: string, engageAudienceId: string): Promise<Audience | undefined> {
    const tag = engageAudienceTag(engageAudienceId)
    let match: Audience | undefined
    await this.forEachPage<Audience>(
      'audience',
      {
        adaccount_id: adAccountId,
        description: tag,
        segment_type: SEGMENT_TYPE_EMAIL
      },
      AD_ACCOUNT_PAGE_SIZE,
      (rows) => {
        match = rows.find((row) => row.description === tag && row.status !== 'DELETED')
        return match !== undefined
      }
    )
    return match
  }

  /** Creates an email audience. Universal Ads requires 1 to 1000 users on create. */
  async createAudience(
    adAccountId: string,
    engageAudienceId: string,
    audienceName: string,
    users: string[]
  ): Promise<Audience> {
    const name = audienceName.trim().slice(0, MAX_AUDIENCE_NAME_LENGTH)
    if (!name) {
      throw new PayloadValidationError(
        'The Engage audience key is empty after trimming, so Universal Ads cannot name the audience.'
      )
    }

    const body: CreateAudienceRequest = {
      adaccount_id: adAccountId,
      name,
      segment_type: SEGMENT_TYPE_EMAIL,
      description: engageAudienceTag(engageAudienceId),
      users
    }

    const response = await this.request<Audience>(endpoint('audience'), {
      method: 'POST',
      json: body
    })
    const created = response.data
    if (!created?.id) {
      throw new IntegrationError('Universal Ads did not return an ID for the new audience.', 'MISSING_AUDIENCE_ID', 502)
    }
    return created
  }

  /** Adds or removes users. The route returns 204 with an empty body. */
  async updateUsers(audienceId: string, users: string[], remove: boolean): Promise<void> {
    const body: UpdateAudienceUsersRequest = { users, remove }
    await this.request<void>(endpoint(`audience/${encodeURIComponent(audienceId)}/users`), {
      method: 'PUT',
      json: body
    })
  }

  private async forEachPage<T>(
    path: string,
    query: Record<string, string>,
    pageSize: number,
    visit: (rows: T[]) => boolean
  ): Promise<void> {
    let offset = 0
    let hasMore = true
    while (hasMore) {
      const response = await this.request<Page<T>>(endpoint(path), {
        method: 'GET',
        searchParams: {
          ...query,
          limit: String(pageSize),
          offset: String(offset)
        }
      })
      const page = response.data
      const rows = page?.data ?? []
      if (visit(rows)) return

      offset += rows.length
      const count = page?.count
      hasMore = rows.length >= pageSize && typeof count === 'number' && offset < count
    }
  }
}

/** Dynamic authentication field: one choice per ACTIVE Ad Account. An empty list is an error, not a silent success. */
export async function getAdAccountChoices(request: RequestClient): Promise<DynamicFieldResponse> {
  const accounts = await new UniversalAdsClient(request).listAdAccounts()
  const choices = accounts
    .filter((account) => account.authorization_status === 'ACTIVE')
    .map((account) => ({
      label: account.name ?? account.id,
      value: account.id
    }))

  if (choices.length === 0) {
    return {
      choices: [],
      error: {
        code: 'NO_ACTIVE_AD_ACCOUNTS',
        message:
          'No active Universal Ads Ad Accounts are available for this connection. Confirm the connection can access an Ad Account, then try again.'
      }
    }
  }

  return { choices }
}

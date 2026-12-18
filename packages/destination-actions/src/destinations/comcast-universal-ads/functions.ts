import { InvalidAuthenticationError } from '@segment/actions-core'
import type { DynamicFieldResponse, RequestClient } from '@segment/actions-core'
import { AD_ACCOUNT_PAGE_SIZE, API_BASE_URL, ENGAGE_AUDIENCE_TAG_PREFIX } from './constants'
import type { AdAccount, ListAdAccountsQuery, Page } from './types'

export function endpoint(path: string): string {
  return `${API_BASE_URL}/${path.replace(/^\/+/, '')}`
}

/**
 * Description tag that links a Universal Ads audience to an Engage audience.
 * The string is visible in the Audience Library. Changing it orphans audiences already created.
 * The prefix is 43 characters and description max length is 255, so the Engage id can be at most 212 characters.
 * Do not shorten the tag.
 */
export function engageAudienceTag(engageAudienceId: string): string {
  return `${ENGAGE_AUDIENCE_TAG_PREFIX}${engageAudienceId}`
}

/** Pages GET /me/adaccounts. The OAuth route rejects an authorization_status filter that omits ACTIVE, so none is sent. */
export async function listAdAccounts(request: RequestClient): Promise<AdAccount[]> {
  const accounts: AdAccount[] = []
  let offset = 0
  let hasMore = true
  while (hasMore) {
    const query: ListAdAccountsQuery = { limit: AD_ACCOUNT_PAGE_SIZE, offset }
    const response = await request<Page<AdAccount>>(endpoint('me/adaccounts'), {
      method: 'GET',
      searchParams: query
    })
    const { data: page } = response
    const rows = page?.data ?? []
    accounts.push(...rows)

    offset += rows.length
    const count = page?.count
    hasMore = rows.length >= AD_ACCOUNT_PAGE_SIZE && typeof count === 'number' && offset < count
  }
  return accounts
}

/** Confirms the selected Ad Account is in the connection's list and authorization_status is ACTIVE. */
export async function assertAdAccountAccess(request: RequestClient, adAccountId: string): Promise<void> {
  const accounts = await listAdAccounts(request)
  const match = accounts.find(({ id }) => id === adAccountId)
  if (!match) {
    throw new InvalidAuthenticationError(
      `This connection can't access Ad Account ${adAccountId}. Choose an Ad Account this connection can access.`
    )
  }
  const { authorization_status: status } = match
  if (status !== 'ACTIVE') {
    throw new InvalidAuthenticationError(
      `Ad Account ${adAccountId} is ${status}, not ACTIVE. Choose an active Ad Account.`
    )
  }
}

/** Dynamic authentication field: one choice per ACTIVE Ad Account. An empty list is an error, not a silent success. */
export async function getAdAccountChoices(request: RequestClient): Promise<DynamicFieldResponse> {
  const accounts = await listAdAccounts(request)
  const choices = accounts
    .filter(({ authorization_status }) => authorization_status === 'ACTIVE')
    .map(({ id, name }) => ({
      label: name ? `${name} (${id})` : id,
      value: id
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

import { createRequestClient, InvalidAuthenticationError, RetryableError } from '@segment/actions-core'
import { USER_AGENT_HEADER } from './constants'

interface AccessTokenResponse {
  token_type?: string
  access_token?: string
  expires_in?: number
}

export interface AccessTokenResult {
  accessToken: string
  expiresIn: number
}

// Keep token responses and Basic credentials out of action delivery traces.
const tokenRequest = createRequestClient()

export default async function getAccessToken(
  apiAuthEndpoint: string,
  apiClientId: string,
  apiClientSecret: string
): Promise<AccessTokenResult> {
  try {
    const response = await tokenRequest<AccessTokenResponse>(apiAuthEndpoint, {
      method: 'post',
      body: new URLSearchParams({ grant_type: 'client_credentials' }).toString(),
      headers: {
        Authorization: `Basic ${Buffer.from(`${apiClientId}:${apiClientSecret}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
        'User-Agent': USER_AGENT_HEADER
      },
      throwHttpErrors: false
    })
    if (response.status === 429 || response.status >= 500) {
      throw new RetryableError('Emarsys OAuth token service is temporarily unavailable.')
    }
    if (!response.ok) {
      throw new InvalidAuthenticationError('Emarsys rejected the OAuth client credentials.')
    }
    let body: AccessTokenResponse
    try {
      body = JSON.parse(response.content)
    } catch {
      throw new InvalidAuthenticationError('Emarsys returned an invalid OAuth token response.')
    }
    const { access_token, expires_in, token_type } = body ?? {}
    if (
      typeof access_token !== 'string' ||
      !access_token.trim() ||
      typeof expires_in !== 'number' ||
      !Number.isFinite(expires_in) ||
      expires_in <= 0 ||
      !Number.isFinite(Date.now() + expires_in * 1000) ||
      (token_type !== undefined && (typeof token_type !== 'string' || token_type.toLowerCase() !== 'bearer'))
    ) {
      throw new InvalidAuthenticationError('Emarsys returned an invalid OAuth token response.')
    }
    return { accessToken: access_token, expiresIn: expires_in }
  } catch (error) {
    if (error instanceof InvalidAuthenticationError || error instanceof RetryableError) throw error
    // Raw transport errors may contain credentials or tokens.
    throw new RetryableError('Unable to obtain an Emarsys OAuth access token.')
  }
}

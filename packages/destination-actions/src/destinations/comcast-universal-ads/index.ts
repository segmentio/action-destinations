import { ErrorCodes, HTTPError, IntegrationError, InvalidAuthenticationError } from '@segment/actions-core'
import type { DestinationDefinition, ModifiedResponse } from '@segment/actions-core'
import { API_BASE_URL } from './constants'
import { assertAdAccountAccess, getAdAccountChoices } from './functions'
import type { Settings } from './generated-types'
import syncAudience from './syncAudience'
import type { TokenErrorResponse, TokenResponse } from './types'

const destination: DestinationDefinition<Settings> = {
  name: 'Universal Ads Audiences',
  slug: 'actions-comcast-universal-ads',
  mode: 'cloud',
  description:
    'Sync Twilio Engage audiences to Universal Ads, the self-serve streaming TV (CTV) advertising platform from Comcast Advertising, for targeting and exclusion in your campaigns.',

  authentication: {
    scheme: 'oauth-managed',
    fields: {
      adAccountId: {
        label: 'Ad Account',
        description:
          'The Universal Ads Ad Account that receives Engage audiences, chosen from the accounts this connection can access.',
        type: 'string',
        required: true,
        dynamic: getAdAccountChoices
      }
    },
    testAuthentication: async (request, { settings: { adAccountId } }) => {
      await assertAdAccountAccess(request, adAccountId)
    },
    // Universal Ads rotates the refresh token. Returning only the access token makes the next refresh fail.
    // Managed OAuth does not send PKCE, and this client is exempt. Do not add code_challenge, code_challenge_method, or code_verifier.
    refreshAccessToken: async (request, { auth: { refreshToken, clientId, clientSecret } }) => {
      let res
      try {
        res = await request<TokenResponse>(`${API_BASE_URL}/oauth/token`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: new URLSearchParams({
            grant_type: 'refresh_token',
            refresh_token: refreshToken,
            client_id: clientId || process.env.ACTIONS_COMCAST_UNIVERSAL_ADS_CLIENT_ID || '',
            client_secret: clientSecret || process.env.ACTIONS_COMCAST_UNIVERSAL_ADS_CLIENT_SECRET || ''
          })
        })
      } catch (error) {
        // invalid_grant means the refresh token was revoked or expired. The advertiser must reconnect.
        // A 401 here is an authentication failure, not a retry of the token request.
        if (
          error instanceof HTTPError &&
          (error.response as ModifiedResponse<TokenErrorResponse>).data?.error === 'invalid_grant'
        ) {
          throw new InvalidAuthenticationError(
            'Universal Ads rejected the refresh token. Reconnect Universal Ads Audiences to continue syncing.',
            ErrorCodes.OAUTH_REFRESH_FAILED
          )
        }
        throw error
      }

      const { data: token } = res
      if (!token?.refresh_token) {
        throw new IntegrationError(
          'Universal Ads did not return a new refresh token. Reconnect Universal Ads Audiences to continue syncing.',
          ErrorCodes.OAUTH_REFRESH_FAILED,
          401
        )
      }
      if (!token.access_token) {
        throw new IntegrationError(
          'Universal Ads did not return a new access token. Reconnect Universal Ads Audiences to continue syncing.',
          ErrorCodes.OAUTH_REFRESH_FAILED,
          401
        )
      }

      return { accessToken: token.access_token, refreshToken: token.refresh_token }
    }
  },
  extendRequest({ auth }) {
    const headers: Record<string, string> = {}
    if (auth?.accessToken) {
      headers.authorization = `Bearer ${auth.accessToken}`
    }
    return { headers }
  },
  actions: {
    syncAudience
  }
}

export default destination

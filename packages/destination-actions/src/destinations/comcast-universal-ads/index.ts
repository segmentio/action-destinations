import {
  ErrorCodes,
  HTTPError,
  IntegrationError,
  InvalidAuthenticationError,
  defaultValues
} from '@segment/actions-core'
import type { DestinationDefinition, ModifiedResponse, RequestOptions } from '@segment/actions-core'
import { getAdAccountChoices, UniversalAdsClient } from './api'
import { apiBaseUrl } from './constants'
import type { Settings } from './generated-types'
import syncAudience from './syncAudience'
import type { TokenErrorResponse, TokenResponse } from './types'

function tokenErrorCode(error: unknown): string | undefined {
  if (!(error instanceof HTTPError)) return undefined
  const data = (error.response as ModifiedResponse<TokenErrorResponse | string>).data
  if (typeof data === 'string') {
    try {
      const parsed = JSON.parse(data) as TokenErrorResponse
      return typeof parsed.error === 'string' ? parsed.error : undefined
    } catch {
      return undefined
    }
  }
  return data && typeof data.error === 'string' ? data.error : undefined
}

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
    testAuthentication: async (request, { settings }) => {
      await new UniversalAdsClient(request).assertAdAccountAccess(settings.adAccountId)
    },
    // Universal Ads rotates the refresh token. Returning only the access token makes the next refresh fail.
    // Managed OAuth does not send PKCE, and this client is exempt. Do not add code_challenge, code_challenge_method, or code_verifier.
    refreshAccessToken: async (request, { auth }) => {
      let res
      try {
        res = await request<TokenResponse>(`${apiBaseUrl()}/oauth/token`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: new URLSearchParams({
            grant_type: 'refresh_token',
            refresh_token: auth.refreshToken,
            client_id: auth.clientId,
            client_secret: auth.clientSecret
          })
        })
      } catch (error) {
        // invalid_grant means the refresh token was revoked or expired. The advertiser must reconnect.
        // A 401 here is an authentication failure, not a retry of the token request.
        if (tokenErrorCode(error) === 'invalid_grant') {
          throw new InvalidAuthenticationError(
            'Universal Ads rejected the refresh token. Reconnect Universal Ads Audiences to continue syncing.',
            ErrorCodes.OAUTH_REFRESH_FAILED
          )
        }
        throw error
      }

      const token = res.data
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
    // prefixUrl is part of the documented request-client contract. Audience calls also pass an
    // absolute URL from apiBaseUrl() so the host is correct when prefixUrl is not applied.
    // Refresh builds this client after oauth is stripped, so there is no access token yet.
    // Sending "Bearer undefined" would make Universal Ads reject the rotated refresh token.
    const options: RequestOptions & { prefixUrl: string } = {
      prefixUrl: apiBaseUrl(),
      headers: auth?.accessToken ? { authorization: `Bearer ${auth.accessToken}` } : {}
    }
    return options
  },

  presets: [
    {
      name: 'Sync Engage Audience',
      subscribe: 'type = "identify" or type = "track"',
      partnerAction: 'syncAudience',
      mapping: defaultValues(syncAudience.fields),
      type: 'automatic'
    },
    {
      name: 'Engage Audience Membership Changed',
      partnerAction: 'syncAudience',
      mapping: defaultValues(syncAudience.fields),
      type: 'specificEvent',
      eventSlug: 'warehouse_audience_membership_changed_identify'
    }
  ],

  actions: {
    syncAudience
  }
}

export default destination

export type AdAccountAuthorizationStatus = 'PENDING' | 'ACTIVE' | 'REJECTED' | 'LOCKED' | 'INACTIVE' | 'DELETED'

export interface AdAccount {
  id: string
  name: string | null
  authorization_status: AdAccountAuthorizationStatus
}

export type AudienceStatus = 'PENDING' | 'PROCESSING' | 'ELIGIBLE' | 'ERROR' | 'DELETED' | 'NOT_ELIGIBLE' | 'EXPIRED'

export interface Audience {
  id: string
  status: AudienceStatus
  name: string | null
  description?: string | null
  segment_type: string
}

export interface Page<T> {
  data: T[]
  count: number
  limit: number
  offset: number
}

export interface CreateAudienceRequest {
  adaccount_id: string
  name: string
  segment_type: string
  description: string
  users: string[]
}

export interface UpdateAudienceUsersRequest {
  users: string[]
  remove: boolean
}

export interface TokenResponse {
  access_token: string
  refresh_token?: string
  expires_in: number
  token_type: string
  scope: string
}

export interface TokenErrorResponse {
  error?: string
  error_description?: string
}

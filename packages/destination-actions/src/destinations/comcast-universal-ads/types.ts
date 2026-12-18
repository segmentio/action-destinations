export type AdAccountAuthorizationStatus = 'PENDING' | 'ACTIVE' | 'REJECTED' | 'LOCKED' | 'INACTIVE' | 'DELETED'

export interface AdAccount {
  id: string
  name: string | null
  authorization_status: AdAccountAuthorizationStatus
}

export interface PageQuery {
  limit: number
  offset: number
}

export type ListAdAccountsQuery = PageQuery

export interface Page<T> {
  data: T[]
  count: number
  limit: number
  offset: number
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

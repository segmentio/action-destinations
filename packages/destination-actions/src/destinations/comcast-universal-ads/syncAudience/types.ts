import type { PageQuery } from '../types'

export type Membership = { index: number; email: string; add: boolean }

export type SegmentType = 'email'

export type AudienceStatus = 'PENDING' | 'PROCESSING' | 'ELIGIBLE' | 'ERROR' | 'DELETED' | 'NOT_ELIGIBLE' | 'EXPIRED'

export interface Audience {
  id: string
  status: AudienceStatus
  name: string | null
  description?: string | null
  segment_type: SegmentType
}

export interface ListAudiencesQuery extends PageQuery {
  adaccount_id: string
  description: string
  segment_type: SegmentType
}

export interface CreateAudienceRequest {
  adaccount_id: string
  name: string
  segment_type: SegmentType
  description: string
  users: string[]
}

export interface UpdateAudienceUsersRequest {
  users: string[]
  remove: boolean
}

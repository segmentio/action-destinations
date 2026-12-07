export interface Deal extends Record<string, unknown> {
  title: string

  value?: string
  currency?: string
  stage_id?: number
  status?: string
  expected_close_date?: string
  probability?: number
  lost_reason?: string
  visible_to?: string
  add_time?: string

  id?: number
  person_id?: number
  org_id?: number
}

export interface DealRelatedIds {
  dealId: number | null
  personId: number | null
  organizationId: number | null
}

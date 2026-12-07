export interface Lead extends Record<string, unknown> {
  title: string

  expected_close_date?: string
  visible_to?: string

  id?: string
  person_id?: number
  organization_id?: number
}

export type LeadValue = {
  amount?: number
  currency?: string
}

export interface LeadRelatedIds {
  personId: number | null
  organizationId: number | null
}

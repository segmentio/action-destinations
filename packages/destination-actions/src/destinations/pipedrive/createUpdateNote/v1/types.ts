export interface Note extends Record<string, unknown> {
  content: string
  add_time?: string
  deal_id?: number
  lead_id?: string
  person_id?: number
  org_id?: number
}

export interface NoteRelatedIds {
  personId: number | null
  organizationId: number | null
  dealId: number | null
}

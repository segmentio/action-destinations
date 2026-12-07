export interface PersonV2 {
  name?: string
  emails?: { value: string; primary: boolean }[]
  phones?: { value: string; primary: boolean }[]
  add_time?: string
  visible_to?: number
  first_name?: string
  last_name?: string
  job_title?: string
  marketing_status?: string
  org_id?: unknown
  label_ids?: unknown
  custom_fields?: Record<string, unknown>
}

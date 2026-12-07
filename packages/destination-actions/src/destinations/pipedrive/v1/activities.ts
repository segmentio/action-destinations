import { ModifiedResponse } from '@segment/actions-core'
import PipedriveClient from '../pipedriveApi/pipedrive-client'
import type { Payload } from '../createUpdateActivity/generated-types'

export interface Activity extends Record<string, unknown> {
  id?: number
  subject?: string
  type?: string
  public_description?: string
  note?: string
  due_date?: string
  due_time?: string
  duration?: string
  done?: boolean | number
  deal_id?: number
  person_id?: number
  org_id?: number
}

export interface ActivityRelatedIds {
  personId: number | null
  organizationId: number | null
  dealId: number | null
}

export function buildActivity(payload: Payload, { personId, organizationId, dealId }: ActivityRelatedIds): Activity {
  return {
    id: payload.activity_id,
    subject: payload.subject,
    type: payload.type,
    public_description: payload.description,
    note: payload.note,
    due_date: payload.due_date,
    due_time: payload.due_time,
    duration: payload.duration,
    done: payload.done,
    person_id: personId || undefined,
    org_id: organizationId || undefined,
    deal_id: dealId || undefined
  }
}

export async function createUpdateActivity(client: PipedriveClient, activity: Activity): Promise<ModifiedResponse> {
  if (typeof activity.done !== 'undefined') {
    activity.done = activity.done ? 1 : 0 // convert to integer, if it's boolean
  }
  return client.createUpdate('activities', activity)
}

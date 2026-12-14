import { ModifiedResponse } from '@segment/actions-core'
import PipedriveClient from '../../pipedriveApi/v1/pipedrive-client'
import type { Payload } from '../generated-types'
import type { Activity, ActivityRelatedIds } from './types'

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

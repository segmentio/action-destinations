import { ModifiedResponse } from '@segment/actions-core'
import PipedriveClient from '../../pipedriveApi/v1/pipedrive-client'
import type { Payload } from '../generated-types'
import type { Lead, LeadRelatedIds, LeadValue } from './types'

export function buildLead(payload: Payload, { personId, organizationId }: LeadRelatedIds): Lead {
  const leadValue: LeadValue = {
    amount: payload.amount,
    currency: payload.currency
  }

  return {
    id: payload.lead_id,
    title: payload.title,
    expected_close_date: payload.expected_close_date,
    visible_to: payload.visible_to,
    person_id: personId || undefined,
    organization_id: organizationId || undefined,
    value: payload.amount && payload.currency ? leadValue : undefined
  }
}

export async function createUpdateLead(client: PipedriveClient, lead: Lead): Promise<ModifiedResponse> {
  return client.createUpdate('leads', lead)
}

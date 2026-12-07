import { ModifiedResponse } from '@segment/actions-core'
import PipedriveClient from '../pipedriveApi/pipedrive-client'
import type { Payload } from '../createUpdateDeal/generated-types'
import { addCustomFieldsFromPayloadToEntity } from './utils'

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

export function buildDeal(payload: Payload, { dealId, personId, organizationId }: DealRelatedIds): Deal {
  const deal: Deal = {
    id: dealId || undefined,
    title: payload.title,
    value: payload.value,
    currency: payload.currency,
    stage_id: payload.stage_id,
    status: payload.status,
    expected_close_date: payload.expected_close_date,
    probability: payload.probability,
    lost_reason: payload.lost_reason,
    visible_to: payload.visible_to,
    add_time: payload.add_time ? `${payload.add_time}` : undefined,
    person_id: personId || undefined,
    org_id: organizationId || undefined
  }

  if (!deal.id)
    if (payload.deal_match_field && payload.deal_match_value)
      // if there's no deal.id then we're doing a create operation, so we should include the deal_match field info so it's recorded on the new entity
      Object.assign(deal, { [payload.deal_match_field]: payload.deal_match_value })

  addCustomFieldsFromPayloadToEntity(payload, deal)

  return deal
}

export async function createUpdateDeal(client: PipedriveClient, deal: Deal): Promise<ModifiedResponse> {
  return client.createUpdate('deals', deal)
}

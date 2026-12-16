import { ModifiedResponse } from '@segment/actions-core'
import PipedriveClient from '../../pipedriveApi/v1/pipedrive-client'
import type { Payload } from '../generated-types'
import type { Note, NoteRelatedIds } from './types'

export function buildNote(payload: Payload, { personId, organizationId, dealId }: NoteRelatedIds): Note {
  return {
    id: payload.note_id,
    content: payload.content,
    lead_id: payload.lead_id,
    person_id: personId || undefined,
    org_id: organizationId || undefined,
    deal_id: dealId || undefined
  }
}

export async function createUpdateNote(client: PipedriveClient, note: Note): Promise<ModifiedResponse> {
  return client.createUpdate('notes', note)
}

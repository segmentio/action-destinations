import type { RequestClient } from '@segment/actions-core'
import type { Settings } from '../../generated-types'
import { validateDomain } from '../../utils'
import type {
  Field,
  FieldEntity,
  FieldsParams,
  FieldsResponse,
  ItemSearchFieldParams,
  ItemSearchFieldResponse,
  ItemType
} from './types'

class PipedriveClientV2 {
  private settings: Settings
  private _request: RequestClient

  constructor(settings: Settings, request: RequestClient) {
    validateDomain(settings.domain)
    this.settings = settings
    this._request = request
  }

  async getId(item: ItemType, fieldName: string, term?: string): Promise<number | null> {
    if (!term) {
      return null
    }

    const searchParams: ItemSearchFieldParams = {
      term,
      field: fieldName,
      entity_type: item,
      match: 'exact'
    }

    const search = await this._request<ItemSearchFieldResponse>(
      `https://${this.settings.domain}.pipedrive.com/api/v2/itemSearch/field`,
      { searchParams }
    )

    return search.data.data?.[0]?.id ?? null
  }

  async getFields(entity: FieldEntity): Promise<Field[]> {
    const fields: Field[] = []
    let cursor: string | undefined
    do {
      const searchParams: FieldsParams = { limit: 500, ...(cursor ? { cursor } : undefined) }
      const response = await this._request<FieldsResponse>(
        `https://${this.settings.domain}.pipedrive.com/api/v2/${entity}Fields`,
        { searchParams }
      )
      fields.push(...(response.data.data ?? []))
      cursor = response.data.additional_data?.next_cursor ?? undefined
    } while (cursor)
    return fields
  }
}

export default PipedriveClientV2

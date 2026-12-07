import { HTTPError, IntegrationError } from '@segment/actions-core'
import type { RequestClient } from '@segment/actions-core'
import type { Settings } from '../../generated-types'
import { validateDomain } from '../../utils'
import type { ItemSearchFieldParams, ItemSearchFieldResponse, ItemType } from './types'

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
      match: 'exact',
      return_item_ids: true
    }

    try {
      const search = await this._request<ItemSearchFieldResponse>(
        `https://${this.settings.domain}.pipedrive.com/api/v2/itemSearch/field`,
        { searchParams }
      )

      return search.data.data?.[0]?.id ?? null
    } catch (e) {
      if (e instanceof HTTPError && e.response.status === 400) {
        throw new IntegrationError(
          `Pipedrive could not search ${item}s by field "${fieldName}". The field must be a searchable field (text, number, phone, address or monetary) and the value must be at most 100 characters.`,
          'INVALID_REQUEST_DATA',
          400
        )
      }
      throw e
    }
  }
}

export default PipedriveClientV2

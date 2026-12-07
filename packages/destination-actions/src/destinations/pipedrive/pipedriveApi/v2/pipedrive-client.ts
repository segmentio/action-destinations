import type { RequestClient } from '@segment/actions-core'
import get from 'lodash/get'
import type { Settings } from '../../generated-types'
import { validateDomain } from '../../utils'

type ItemType = 'deal' | 'person' | 'organization' | 'product'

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

    let result = null
    try {
      const search = await this._request(`https://${this.settings.domain}.pipedrive.com/api/v2/itemSearch/field`, {
        searchParams: {
          term,
          field: fieldName,
          entity_type: item,
          match: 'exact',
          return_item_ids: true
        }
      })
      result = get(search, 'data.data[0].id', null)
    } catch (e) {
      return result
    }

    return result
  }
}

export default PipedriveClientV2

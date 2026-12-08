export type ItemType = 'deal' | 'person' | 'organization' | 'product'

export type ItemSearchFieldParams = {
  term: string
  field: string
  entity_type: ItemType
  match: 'exact'
}

export type ItemSearchFieldItem = {
  id: number
  name?: string
}

export type ItemSearchFieldResponse = {
  success: boolean
  data: ItemSearchFieldItem[] | null
}

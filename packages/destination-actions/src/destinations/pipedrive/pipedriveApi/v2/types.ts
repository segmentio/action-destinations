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

export type FieldOption = {
  id: number
  label: string
}

export type FieldEntity = 'person' | 'organization' | 'deal' | 'activity' | 'product'

export type Field = {
  field_code: string
  field_type: string
  is_custom_field: boolean
  options?: FieldOption[] | null
}

export type FieldsParams = {
  limit: number
  cursor?: string
}

export type FieldsResponse = {
  success: boolean
  data: Field[] | null
  additional_data?: { next_cursor?: string | null }
}

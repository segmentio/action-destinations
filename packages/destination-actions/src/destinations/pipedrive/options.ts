import type { FieldDefinitions } from './v2/definitions'
import { toInteger } from './v2/convert'

export interface OptionSpec {
  definition: string
  multiple: boolean
}

// A number (or numeric string) is an option ID. Any other text is an option name that is
// looked up by exact match in the account's field definitions. Returns undefined to drop the field.
// If a name has to be looked up and the definitions are not available, the value is sent as it came.
export async function resolveOptionValue(
  value: unknown,
  option: OptionSpec,
  getDefinitions: () => Promise<FieldDefinitions | null>
): Promise<unknown> {
  const list = Array.isArray(value) ? value : [value]
  const ids: number[] = []
  let options: { id: number; label: string }[] | undefined
  let loaded = false
  for (const item of list) {
    const id = toInteger(item)
    if (id !== undefined) {
      ids.push(id)
      continue
    }
    if (typeof item !== 'string') continue
    if (!loaded) {
      const definitions = await getDefinitions()
      if (!definitions) return value
      options = definitions.get(option.definition)?.options
      loaded = true
    }
    const match = options?.find((candidate) => candidate.label === item)
    if (match) ids.push(match.id)
  }
  if (ids.length === 0) return undefined
  return option.multiple ? ids : ids[0]
}

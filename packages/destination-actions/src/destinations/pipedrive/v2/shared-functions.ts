/**
 * Pipedrive API v2 requires real integers for fields such as visible_to and org_id,
 * but Segment sends them as strings (e.g. '3').
 * Returns the value as an integer, or undefined if it is not a whole number
 * (decimals, text, empty strings, null), so callers can omit or pass the value through unchanged.
 */
export function toInteger(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isInteger(value) ? value : undefined
  // Whole-number string only: optional surrounding spaces, optional minus sign, digits.
  if (typeof value === 'string' && /^\s*-?\d+\s*$/.test(value)) return parseInt(value, 10)
  return undefined
}

/**
 * Pipedrive API v2 requires add_time as an RFC 3339 UTC timestamp with no milliseconds,
 * e.g. 2021-01-02T03:04:05Z. v1 used 'YYYY-MM-DD HH:MM:SS'.
 * Returns the value in that format, or undefined if it is not a valid date.
 * A number is read as epoch milliseconds.
 */
export function toRfc3339(value: unknown): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number' && !(value instanceof Date)) return undefined

  // '2021-01-02 03:04:05' (v1 format) becomes '2021-01-02T03:04:05Z'.
  // The Z makes it UTC. Without it, JavaScript would read it as local time.
  // Any other input, such as '2026-12-07T12:09:39.225Z', is used as it is.
  const input =
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value.trim())
      ? `${value.trim().replace(' ', 'T')}Z`
      : value

  const date = new Date(input)
  if (isNaN(date.getTime())) return undefined

  // toISOString() gives '2026-12-07T12:09:39.225Z'. Keep the first 19 characters,
  // '2026-12-07T12:09:39', which drops the milliseconds, then add the Z back.
  return `${date.toISOString().slice(0, 19)}Z`
}

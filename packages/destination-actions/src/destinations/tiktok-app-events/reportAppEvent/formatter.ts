import { processHashing } from '../../../lib/hashing-utils'
/**
 * Convert emails to lower case, and hash in SHA256.
 */
export const formatEmails = (email_addresses: string[] | undefined): string[] => {
  const result: string[] = []
  email_addresses?.forEach((email: string) => {
    const cleaned = email.trim().toLowerCase()
    if (cleaned) result.push(hashAndEncode(cleaned))
  })
  return result
}

export const formatAdvertisingId = (id: string | undefined): string | undefined => {
  const cleaned = id?.trim().toLocaleLowerCase()
  if (!cleaned || /^[0-]+$/.test(cleaned)) return undefined
  return hashAndEncode(cleaned)
}

/**
 * Normalize to E.164 (e.g. +14155550123) and hash. The country code must be included in the input.
 */
export const formatPhones = (phone_numbers: string[] | undefined): string[] => {
  const result: string[] = []
  phone_numbers?.forEach((phone: string) => {
    const digits = phone.replace(/[^0-9]/g, '').replace(/^0+/, '').substring(0, 15)
    if (digits) result.push(hashAndEncode(phone, () => `+${digits}`))
  })
  return result
}

export function formatString(str: string | undefined | null): string | undefined {
  if (!str) return ''
  return hashAndEncode(str.replace(/\s/g, '').toLowerCase())
}

export function formatAddress(address: string | undefined | null): string | undefined {
  if (!address) return ''
  return address.replace(/[^A-Za-z0-9]/g, '').toLowerCase()
}

function hashAndEncode(property: string, cleaningFunction?: (value: string) => string): string {
  return processHashing(property, 'sha256', 'hex', cleaningFunction)
}

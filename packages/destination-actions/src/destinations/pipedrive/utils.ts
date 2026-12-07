import { InvalidAuthenticationError } from '@segment/actions-core'

export function validateDomain(domain: string): void {
  if (typeof domain !== 'string' || !/^[a-zA-Z0-9-]+$/.test(domain)) {
    throw new InvalidAuthenticationError(
      'Invalid domain. Domain must contain only alphanumeric characters and hyphens.'
    )
  }
}

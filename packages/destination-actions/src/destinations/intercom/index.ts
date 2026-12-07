import { DestinationDefinition } from '@segment/actions-core'
import type { Settings } from './generated-types'
import identifyContact from './identifyContact'
import groupIdentifyContact from './groupIdentifyContact'
import trackEvent from './trackEvent'
import { getUniqueIntercomContact } from './util'

const destination: DestinationDefinition<Settings> = {
  name: 'Intercom Cloud Mode (Actions)',
  slug: 'actions-intercom-cloud',
  mode: 'cloud',

  authentication: {
    scheme: 'oauth2',
    fields: {},
    testAuthentication: async (request) => {
      // The me endpoint idenfies the logged in user.
      // https://developers.intercom.com/intercom-api-reference/reference/identifyadmin.
      try {
        return await request('https://api.intercom.io/me')
      } catch (error) {
        throw new Error('Test authentication failed')
      }
    }
  },
  extendRequest({ auth }) {
    return {
      headers: {
        authorization: `Bearer ${auth?.accessToken}`
      }
    }
  },

  /**
   * We search for a unique contact using the userId as the external_id and delete it by its Intercom contact id.
   * If no contact, or more than one, is found, nothing is deleted and no error is thrown.
   */
  onDelete: async (request, { payload }) => {
    const external_id = payload.userId as string
    const contact = await getUniqueIntercomContact(request, { external_id })
    if (contact) {
      // DELETE /contacts/{contact_id} needs Intercom's own contact id, not the external_id (Segment userId).
      return request(`https://api.intercom.io/contacts/${contact.id}`, {
        method: 'DELETE'
      })
    }
  },

  actions: {
    identifyContact,
    groupIdentifyContact,
    trackEvent
  }
}

export default destination

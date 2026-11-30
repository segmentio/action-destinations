import nock from 'nock'
import { createTestEvent, createTestIntegration, DecoratedResponse } from '@segment/actions-core'
import Definition from '../index'

const testDestination = createTestIntegration(Definition)
const endpoint = 'https://api.intercom.io'

describe('Intercom (actions)', () => {
  describe('testAuthentication', () => {
    it('should validate authentication inputs', async () => {
      nock(endpoint).get('/me').reply(200, {})
      const authData = {}

      await expect(testDestination.testAuthentication(authData)).resolves.not.toThrowError()
    })

    it('should fail on authentication failure', async () => {
      nock(endpoint).get('/me').reply(404, {})
      const authData = {}

      await expect(testDestination.testAuthentication(authData)).rejects.toThrowError(
        new Error('Credentials are invalid:  Test authentication failed')
      )
    })
  })

  describe('onDelete', () => {
    it('should search by external_id and delete the contact using its Intercom id', async () => {
      const userId = '9999'
      const intercomContactId = 'intercom-contact-1'
      const event = createTestEvent({ userId })
      nock(endpoint)
        .post(`/contacts/search`, (body) => body.query.field === 'external_id' && body.query.value === userId)
        .reply(200, { total_count: 1, data: [{ id: intercomContactId }] })
      const deleteScope = nock(endpoint).delete(`/contacts/${intercomContactId}`).reply(200, {})

      if (testDestination.onDelete) {
        const response = await testDestination.onDelete(event, {})
        const resp = response as DecoratedResponse
        expect(resp.status).toBe(200)
        expect(resp.data).toMatchObject({})
        expect(deleteScope.isDone()).toBe(true)
      }
    })

    it('should not call delete when no contact is found', async () => {
      const userId = '9999'
      const event = createTestEvent({ userId })
      const deleteScope = nock(endpoint)
        .delete(/\/contacts\/.*/)
        .reply(200, {})
      nock(endpoint).post(`/contacts/search`).reply(200, { total_count: 0, data: [] })

      if (testDestination.onDelete) {
        await expect(testDestination.onDelete(event, {})).resolves.not.toThrow()
        expect(deleteScope.isDone()).toBe(false)
      }
      nock.cleanAll()
    })
  })
})

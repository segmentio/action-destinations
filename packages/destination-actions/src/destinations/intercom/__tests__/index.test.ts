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
    const onDelete = (event: Parameters<NonNullable<typeof testDestination.onDelete>>[0]) => {
      if (!testDestination.onDelete) throw new Error('Intercom destination must define onDelete')
      return testDestination.onDelete(event, {})
    }

    afterEach(() => {
      nock.cleanAll()
    })

    it('should search by external_id and delete the contact by its Intercom contact id', async () => {
      const userId = 'user-123'
      const intercomContactId = '6762f1571bb69f9f2193bbbb'
      const event = createTestEvent({ userId })

      const search = nock(endpoint)
        .post('/contacts/search', { query: { field: 'external_id', operator: '=', value: userId } })
        .reply(200, { total_count: 1, data: [{ id: intercomContactId, external_id: userId }] })
      const deleteByContactId = nock(endpoint)
        .delete(`/contacts/${intercomContactId}`)
        .reply(200, { type: 'contact', id: intercomContactId, external_id: userId, deleted: true })

      const resp = (await onDelete(event)) as DecoratedResponse

      expect(search.isDone()).toBe(true)
      expect(deleteByContactId.isDone()).toBe(true)
      expect(resp.status).toBe(200)
      expect(resp.data).toMatchObject({ id: intercomContactId, deleted: true })
    })

    it('should not call DELETE with the Segment userId', async () => {
      const userId = 'user-123'
      const intercomContactId = '6762f1571bb69f9f2193bbbb'
      const event = createTestEvent({ userId })

      nock(endpoint)
        .post('/contacts/search')
        .reply(200, { total_count: 1, data: [{ id: intercomContactId, external_id: userId }] })
      nock(endpoint).delete(`/contacts/${intercomContactId}`).reply(200, { deleted: true })
      const deleteByUserId = nock(endpoint).delete(`/contacts/${userId}`).reply(404, {})

      await onDelete(event)

      expect(deleteByUserId.isDone()).toBe(false)
    })

    it('should surface a 404 from Intercom as an error', async () => {
      const userId = 'user-123'
      const intercomContactId = '6762f1571bb69f9f2193bbbb'
      const event = createTestEvent({ userId })

      nock(endpoint)
        .post('/contacts/search')
        .reply(200, { total_count: 1, data: [{ id: intercomContactId, external_id: userId }] })
      nock(endpoint)
        .delete(`/contacts/${intercomContactId}`)
        .reply(404, { type: 'error.list', errors: [{ code: 'not_found', message: 'User Not Found' }] })

      await expect(onDelete(event)).rejects.toThrow()
    })

    it('should not call DELETE when no contact is found', async () => {
      const event = createTestEvent({ userId: '9999' })
      nock(endpoint).post('/contacts/search').reply(200, { total_count: 0, data: [] })
      const anyDelete = nock(endpoint)
        .delete(/\/contacts\/.*/)
        .reply(200, {})

      await expect(onDelete(event)).resolves.not.toThrow()
      expect(anyDelete.isDone()).toBe(false)
    })

    it('should not call DELETE when multiple contacts match', async () => {
      const event = createTestEvent({ userId: '9999' })
      nock(endpoint)
        .post('/contacts/search')
        .reply(200, { total_count: 2, data: [{ id: 'a' }, { id: 'b' }] })
      const anyDelete = nock(endpoint)
        .delete(/\/contacts\/.*/)
        .reply(200, {})

      await expect(onDelete(event)).resolves.not.toThrow()
      expect(anyDelete.isDone()).toBe(false)
    })
  })
})

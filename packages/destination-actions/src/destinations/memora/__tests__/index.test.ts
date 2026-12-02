import nock from 'nock'
import { createTestIntegration } from '@segment/actions-core'
import Destination from '../index'
import { API_VERSION } from '../versioning-info'
import { getMemoryBaseUrl } from '../constants'

const BASE_URL = getMemoryBaseUrl(undefined)

const testDestination = createTestIntegration(Destination)

describe('Memora Destination', () => {
  beforeEach(() => {
    nock.cleanAll()
  })

  describe('Authentication', () => {
    it('should send basic auth credentials in testAuthentication', async () => {
      nock(BASE_URL)
        .get(`/${API_VERSION}/ControlPlane/Stores?pageSize=1`)
        .basicAuth({ user: 'test-api-key', pass: 'test-api-secret' })
        .reply(200, { services: [] })

      const settings = {
        username: 'test-api-key',
        password: 'test-api-secret',
        twilioAccount: 'AC1234567890'
      }

      await expect(testDestination.testAuthentication(settings)).resolves.not.toThrowError()
    })

    it('should reject authentication when twilioAccount is missing', async () => {
      const settings = {
        username: 'test-api-key',
        password: 'test-api-secret'
        // twilioAccount is missing
      } as any

      await expect(testDestination.testAuthentication(settings)).rejects.toThrow(
        "The root value is missing the required field 'twilioAccount'"
      )
    })

    it('should reject invalid credentials with 401', async () => {
      nock(BASE_URL).get(`/${API_VERSION}/ControlPlane/Stores?pageSize=1`).reply(401, { message: 'Unauthorized' })

      const settings = {
        username: 'invalid-key',
        password: 'invalid-secret',
        twilioAccount: 'AC1234567890'
      }

      await expect(testDestination.testAuthentication(settings)).rejects.toThrowError()
    })

    it('should reject invalid credentials with 403', async () => {
      nock(BASE_URL).get(`/${API_VERSION}/ControlPlane/Stores?pageSize=1`).reply(403, { message: 'Forbidden' })

      const settings = {
        username: 'test-api-key',
        password: 'wrong-secret',
        twilioAccount: 'AC1234567890'
      }

      await expect(testDestination.testAuthentication(settings)).rejects.toThrowError()
    })

    it('should handle network errors during authentication', async () => {
      nock(BASE_URL)
        .get(`/${API_VERSION}/ControlPlane/Stores?pageSize=1`)
        .replyWithError({ message: 'Network error', code: 'ECONNREFUSED' })

      const settings = {
        username: 'test-api-key',
        password: 'test-api-secret',
        twilioAccount: 'AC1234567890'
      }

      await expect(testDestination.testAuthentication(settings)).rejects.toThrowError()
    })

    it('should handle 500 errors during authentication', async () => {
      nock(BASE_URL)
        .get(`/${API_VERSION}/ControlPlane/Stores?pageSize=1`)
        .reply(500, { message: 'Internal server error' })

      const settings = {
        username: 'test-api-key',
        password: 'test-api-secret',
        twilioAccount: 'AC1234567890'
      }

      await expect(testDestination.testAuthentication(settings)).rejects.toThrowError()
    })

    it('should handle 404 errors during authentication', async () => {
      nock(BASE_URL).get(`/${API_VERSION}/ControlPlane/Stores?pageSize=1`).reply(404, { message: 'Not found' })

      const settings = {
        username: 'test-api-key',
        password: 'test-api-secret',
        twilioAccount: 'AC1234567890'
      }

      await expect(testDestination.testAuthentication(settings)).rejects.toThrowError()
    })
  })

  describe('extendRequest', () => {
    it('should not be defined (auth is manually added per request)', () => {
      expect(Destination.extendRequest).toBeUndefined()
    })
  })
})

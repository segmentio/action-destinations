import nock from 'nock'
import { createTestIntegration } from '@segment/actions-core'
import Definition from '../index'
import { algoliaApiPermissionsUrl } from '../algolia-insight-api'

const testDestination = createTestIntegration(Definition)

describe('Algolia Insights', () => {
  describe('testAuthentication', () => {
    it('should validate authentication inputs', async () => {
      const settings = {
        appId: 'ABCDE12345',
        apiKey: 'algolia-api-key'
      }
      const authenticateUrl = algoliaApiPermissionsUrl(settings)

      nock(authenticateUrl.slice(0, authenticateUrl.indexOf('/1/')))
        .get('/1/keys/algolia-api-key')
        .reply(200, { acl: ['search'] })

      // there is no testAuthentication function for this destination so this just validates the authData schema
      await expect(testDestination.testAuthentication(settings)).resolves.not.toThrowError()
    })

    it('should reject invalid credentials', async () => {
      const settings = {
        appId: 'ABCDE12345',
        apiKey: 'algolia-api-key'
      }
      const authenticateUrl = algoliaApiPermissionsUrl(settings)

      nock(authenticateUrl.slice(0, authenticateUrl.indexOf('/1/')))
        .get('/1/keys/algolia-api-key')
        .reply(403, {
          message: 'Invalid Application-ID or API key',
          status: 403
        })

      // there is no testAuthentication function for this destination so this just validates the authData schema
      await expect(testDestination.testAuthentication(settings)).rejects.toThrow()
    })

    it('should reject a malicious appId containing path injection characters', () => {
      const settings = {
        appId: 'evil.attacker.com/path?x=',
        apiKey: 'algolia-api-key'
      }
      expect(() => algoliaApiPermissionsUrl(settings)).toThrow('Provide Valid Alphanumeric Application ID.')
    })

    it('should accept a valid 10-character alphanumeric appId', () => {
      const settings = {
        appId: 'ABCDE12345',
        apiKey: 'algolia-api-key'
      }
      expect(() => algoliaApiPermissionsUrl(settings)).not.toThrow()
    })

    it('should accept a 17-character TESTING-prefixed sandbox appId', () => {
      const settings = {
        appId: 'TESTINGRAD4C8XR2C',
        apiKey: 'algolia-api-key'
      }
      expect(algoliaApiPermissionsUrl(settings)).toBe('https://TESTINGRAD4C8XR2C.algolia.net/1/keys/algolia-api-key')
    })

    it('should reject a 17-character appId without the TESTING prefix', () => {
      const settings = {
        appId: 'ABCDEFGRAD4C8XR2C',
        apiKey: 'algolia-api-key'
      }
      expect(() => algoliaApiPermissionsUrl(settings)).toThrow('Provide Valid Alphanumeric Application ID.')
    })

    it('should reject a TESTING-prefixed appId with an invalid suffix length or characters', () => {
      for (const appId of ['TESTING', 'TESTINGABCD', 'TESTINGRAD4C8XR2CX', 'TESTINGRAD4C8X.2C']) {
        expect(() => algoliaApiPermissionsUrl({ appId, apiKey: 'algolia-api-key' })).toThrow(
          'Provide Valid Alphanumeric Application ID.'
        )
      }
    })

    it('should reject an appId shorter than 10 characters', () => {
      const settings = {
        appId: 'ABCD1234',
        apiKey: 'algolia-api-key'
      }
      expect(() => algoliaApiPermissionsUrl(settings)).toThrow('Provide Valid Alphanumeric Application ID.')
    })

    it('should reject an appId longer than 10 characters', () => {
      const settings = {
        appId: 'ABCDE123456',
        apiKey: 'algolia-api-key'
      }
      expect(() => algoliaApiPermissionsUrl(settings)).toThrow('Provide Valid Alphanumeric Application ID.')
    })

    it('should reject an appId with special characters', () => {
      const settings = {
        appId: 'ABCD!@#$%^',
        apiKey: 'algolia-api-key'
      }
      expect(() => algoliaApiPermissionsUrl(settings)).toThrow('Provide Valid Alphanumeric Application ID.')
    })

    it('should reject invalid acl', async () => {
      const settings = {
        appId: 'ABCDE12345',
        apiKey: 'algolia-api-key'
      }
      const authenticateUrl = algoliaApiPermissionsUrl(settings)

      nock(authenticateUrl.slice(0, authenticateUrl.indexOf('/1/')))
        .get('/1/keys/algolia-api-key')
        .reply(200, { acl: ['listIndexes'] })

      // there is no testAuthentication function for this destination so this just validates the authData schema
      await expect(testDestination.testAuthentication(settings)).rejects.toThrow()
    })
  })
})

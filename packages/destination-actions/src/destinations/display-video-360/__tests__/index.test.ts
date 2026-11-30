import nock from 'nock'
import { createTestIntegration, IntegrationError } from '@segment/actions-core'
import Destination from '../index'
import { enable_batching } from '../properties'
import { DATA_MANAGER_BASE_URL, OAUTH_URL } from '../constants'

const advertiserId = '424242'
const audienceName = 'The Super Mario Brothers Fans'
const testDestination = createTestIntegration(Destination)
const accountType = 'DISPLAY_VIDEO_ADVERTISER'
const listId = '8457147615'
// Audiences created before the Data Manager migration keep their Audience Partner resource name as externalId
const expectedExternalID = `products/DISPLAY_VIDEO_ADVERTISER/customers/${advertiserId}/userLists/${listId}`
// createAudience and getAudience always use the Data Manager API (FLAGON_NAME_DATA_MANAGER is on)
const userListsPath = `/accountTypes/${accountType}/accounts/${advertiserId}/userLists`
const partnerLinksPath = `/accountTypes/${accountType}/accounts/${advertiserId}/partnerLinks`
const createdListName = `accountTypes/${accountType}/accounts/${advertiserId}/userLists/8460733279`

const createAudienceInput = {
  settings: {},
  audienceName: '',
  audienceSettings: {
    advertiserId: advertiserId,
    accountType: accountType
  }
}

const getAudienceInput = {
  settings: {},
  audienceSettings: {
    advertiserId: advertiserId,
    accountType: accountType
  },
  audienceName: audienceName,
  externalId: expectedExternalID
}

const getAudienceResponse = {
  name: `accountTypes/${accountType}/accounts/${advertiserId}/userLists/${listId}`,
  id: listId
}

describe('Display Video 360', () => {
  describe('field definitions', () => {
    it('enable_batching description should reference Display & Video 360', () => {
      expect(enable_batching.description).toContain('Display & Video 360')
    })
  })

  beforeEach(() => {
    process.env.ACTIONS_DISPLAY_VIDEO_360_CLIENT_ID = 'Clientz'
    process.env.ACTIONS_DISPLAY_VIDEO_360_CLIENT_SECRET = 'Scretz'
    process.env.ACTIONS_DISPLAY_VIDEO_360_REFRESH_TOKEN = 'Freshy'
  })

  describe('createAudience', () => {
    it('should fail if no audience name is set', async () => {
      await expect(testDestination.createAudience(createAudienceInput)).rejects.toThrowError(IntegrationError)
    })

    it('should fail if no advertiser ID is set', async () => {
      createAudienceInput.audienceName = 'The Void'
      createAudienceInput.audienceSettings.advertiserId = ''
      await expect(testDestination.createAudience(createAudienceInput)).rejects.toThrowError(IntegrationError)
    })

    it('creates an audience', async () => {
      nock(OAUTH_URL).post(/.*/).reply(200, { access_token: 'tok3n' })
      nock(DATA_MANAGER_BASE_URL).post(partnerLinksPath).reply(200, {})
      nock(DATA_MANAGER_BASE_URL).post(userListsPath).reply(200, { name: createdListName, id: '8460733279' })

      createAudienceInput.audienceName = audienceName
      createAudienceInput.audienceSettings.advertiserId = advertiserId

      const r = await testDestination.createAudience(createAudienceInput)
      expect(r).toEqual({ externalId: createdListName })
    })

    it('should work when advertiserId starts or ends with a space', async () => {
      createAudienceInput.audienceName = audienceName
      createAudienceInput.audienceSettings.advertiserId = '                424242'

      nock(OAUTH_URL).post(/.*/).reply(200, { access_token: 'tok3n' })
      nock(DATA_MANAGER_BASE_URL).post(partnerLinksPath).reply(200, {})
      nock(DATA_MANAGER_BASE_URL).post(userListsPath).reply(200, { name: createdListName, id: '8460733279' })
      const r = await testDestination.createAudience(createAudienceInput)
      expect(r).toEqual({ externalId: createdListName })
    })

    it('errors out when audience with same name already exists', async () => {
      nock(OAUTH_URL).post(/.*/).reply(200, { access_token: 'tok3n' })
      nock(DATA_MANAGER_BASE_URL).post(partnerLinksPath).reply(200, {})
      nock(DATA_MANAGER_BASE_URL)
        .post(userListsPath)
        .reply(400, {
          error: {
            code: 400,
            message: 'Name is already being used for another user list for the account.',
            status: 'INVALID_ARGUMENT'
          }
        })

      createAudienceInput.audienceName = audienceName
      createAudienceInput.audienceSettings.advertiserId = advertiserId

      await expect(testDestination.createAudience(createAudienceInput)).rejects.toThrowError(IntegrationError)
    })
  })

  describe('getAudience', () => {
    it("should fail if Segment Audience ID doesn't match Google Audience ID", async () => {
      const bogusGetAudienceInput = {
        ...getAudienceInput,
        externalId: 'bogus'
      }

      nock(OAUTH_URL).post(/.*/).reply(200, { access_token: 'tok3n' })
      nock(DATA_MANAGER_BASE_URL).get(`${userListsPath}/bogus`).reply(200, getAudienceResponse)
      await expect(testDestination.getAudience(bogusGetAudienceInput)).rejects.toThrowError(IntegrationError)
    })

    it('should succeed when Segment Audience ID matches Google audience ID', async () => {
      nock(OAUTH_URL).post(/.*/).reply(200, { access_token: 'tok3n' })
      nock(DATA_MANAGER_BASE_URL).get(`${userListsPath}/${listId}`).reply(200, getAudienceResponse)

      const r = await testDestination.getAudience(getAudienceInput)
      expect(r).toEqual({
        externalId: expectedExternalID
      })
    })

    it('should work when advertiserId starts or ends with a space', async () => {
      nock(OAUTH_URL).post(/.*/).reply(200, { access_token: 'tok3n' })
      nock(DATA_MANAGER_BASE_URL).get(`${userListsPath}/${listId}`).reply(200, getAudienceResponse)

      getAudienceInput.audienceSettings.advertiserId = '                424242  '
      const r = await testDestination.getAudience(getAudienceInput)
      expect(r).toEqual({
        externalId: expectedExternalID
      })
    })

    it('should succeed when the destination instance is flagged as a migration instance', async () => {
      // Migrations are now using the OAUTH flow since the credentials belong to Segment and are kept in chamber.
      // This test is pretty much the same as the previous one, but I'm leaving it here for clarity.

      const migrationGetAudienceInput = {
        ...getAudienceInput,
        externalId: expectedExternalID
      }

      nock(OAUTH_URL).post(/.*/).reply(200, { access_token: 'tok3n' })
      nock(DATA_MANAGER_BASE_URL).get(`${userListsPath}/${listId}`).reply(200, getAudienceResponse)

      const r = await testDestination.getAudience(migrationGetAudienceInput)
      expect(r).toEqual({
        externalId: expectedExternalID
      })
    })
  })
})

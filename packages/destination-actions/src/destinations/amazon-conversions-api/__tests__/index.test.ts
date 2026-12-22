// Basic test to confirm destination structure
import Destination from '../index'
import type { DestinationDefinition, RequestClient } from '@segment/actions-core'
import { createTestIntegration } from '@segment/actions-core'
import nock from 'nock'
import { Region } from '../types'

describe('Amazon Conversions API Destination', () => {
  it('should be properly configured', () => {
    // Test destination structure
    expect(Destination).toHaveProperty('name', 'Amazon Conversions Api')
    expect(Destination).toHaveProperty('slug', 'actions-amazon-conversions-api')
    expect(Destination).toHaveProperty('mode', 'cloud')

    // Test authentication exists
    expect(Destination).toHaveProperty('authentication')
    expect(Destination.authentication).toHaveProperty('scheme', 'oauth2')

    // Test actions exist
    expect(Destination).toHaveProperty('actions')
    expect(Destination.actions).toHaveProperty('trackConversion')
  })

  it('should have trackConversion action', () => {
    expect(typeof Destination.actions.trackConversion).toBe('object')
    expect(Destination.actions.trackConversion).toHaveProperty('title', 'Track Conversion')
    expect(Destination.actions.trackConversion).toHaveProperty('perform')
    expect(typeof Destination.actions.trackConversion.perform).toBe('function')
  })

  describe('Presets', () => {
    it('should have presets defined', () => {
      expect(Destination).toHaveProperty('presets')
      const presets = (Destination as DestinationDefinition<any>).presets
      expect(Array.isArray(presets)).toBe(true)
      expect(presets?.length).toBeGreaterThan(0)
    })

    it('should have properly configured presets', () => {
      // Get presets from destination
      const presets = (Destination as DestinationDefinition<any>).presets || []

      // Check some key presets exist
      const addToCartPreset = presets.find(p => p.name === 'Add to Shopping Cart')
      const pageViewPreset = presets.find(p => p.name === 'Page View')
      const signUpPreset = presets.find(p => p.name === 'Sign Up')

      expect(addToCartPreset).toBeDefined()
      expect(pageViewPreset).toBeDefined()
      expect(signUpPreset).toBeDefined()

      // Check preset configurations
      expect(addToCartPreset?.partnerAction).toBe('trackConversion')
      expect(addToCartPreset?.mapping?.eventType).toBe('ADD_TO_SHOPPING_CART')
      expect((addToCartPreset as any)?.subscribe).toBe('type = "track" and event = "Product Added"')

      expect(pageViewPreset?.partnerAction).toBe('trackConversion')
      expect(pageViewPreset?.mapping?.eventType).toBe('PAGE_VIEW')
      expect((pageViewPreset as any)?.subscribe).toBe('type = "page"')

      expect(signUpPreset?.partnerAction).toBe('trackConversion')
      expect(signUpPreset?.mapping?.eventType).toBe('SIGN_UP')
      expect((signUpPreset as any)?.subscribe).toBe('type = "track" and event = "Signed Up"')
    })

    it('should have presets for all supported event types', () => {
      const presets = (Destination as DestinationDefinition<any>).presets || []

      // Get all event types from the presets
      const presetEventTypes = presets.map(p => p.mapping?.eventType)

      // Check that all expected Amazon event types are covered
      expect(presetEventTypes).toContain('ADD_TO_SHOPPING_CART')
      expect(presetEventTypes).toContain('APPLICATION')
      expect(presetEventTypes).toContain('CHECKOUT')
      expect(presetEventTypes).toContain('CONTACT')
      expect(presetEventTypes).toContain('LEAD')
      expect(presetEventTypes).toContain('OFF_AMAZON_PURCHASES')
      expect(presetEventTypes).toContain('MOBILE_APP_FIRST_START')
      expect(presetEventTypes).toContain('PAGE_VIEW')
      expect(presetEventTypes).toContain('SEARCH')
      expect(presetEventTypes).toContain('SIGN_UP')
      expect(presetEventTypes).toContain('SUBSCRIBE')
    })

    it('should map Segment events to the correct Amazon event types', () => {
      const presets = (Destination as DestinationDefinition<any>).presets || []

      const eventMapping = {
        'Product Added': 'ADD_TO_SHOPPING_CART',
        'Application Submitted': 'APPLICATION',
        'Checkout Started': 'CHECKOUT',
        'Callback Started': 'CONTACT',
        'Lead Generated': 'LEAD',
        'Order Completed': 'OFF_AMAZON_PURCHASES',
        'Application Opened': 'MOBILE_APP_FIRST_START',
        'page': 'PAGE_VIEW',  // For type="page"
        'Products Searched': 'SEARCH',
        'Signed Up': 'SIGN_UP',
        'Subscription Created': 'SUBSCRIBE'
      }

      // Check each mapping has a preset
      for (const [segmentEvent, amazonEvent] of Object.entries(eventMapping)) {
        let preset

        if (segmentEvent === 'page') {
          // Special case for page type
          preset = presets.find(p => (p as any)?.subscribe === 'type = "page"')
        } else {
          preset = presets.find(p => (p as any)?.subscribe?.includes(`event = "${segmentEvent}"`))
        }

        expect(preset).toBeDefined()
        expect(preset?.mapping?.eventType).toBe(amazonEvent)
      }
    })
  })

  describe('testAuthentication', () => {
    const testAuth = Destination.authentication.testAuthentication as NonNullable<
      typeof Destination.authentication.testAuthentication
    >
    const auth = { accessToken: 'valid-token', refreshToken: '' }
    const managerAccountsUrl = `${Region.NA}/adsApi/v1/query/managerAccounts`
    const advertiserAccountsUrl = `${Region.NA}/adsApi/v1/query/advertiserAccounts`
    const globalAdvertiserId = 'amzn1.ads-account.g.8ovwcfieebg6unpui86i4e4n6'
    const managerAccountId = 'amzn1.ads1.ma1.7f2c0a7e2d3d4f8c0c6f2b9d7'
    let mockRequest: jest.Mock

    const advertiserPage = (dspAdvertiserIds: string[], nextToken?: string) => ({
      status: 200,
      data: {
        advertiserAccounts: dspAdvertiserIds.map((dspAdvertiserId, i) => ({
          advertiserAccountId: `amzn1.ads-account.g.${i}`,
          alternateIds: [{ dspAdvertiserId }]
        })),
        ...(nextToken ? { nextToken } : {})
      }
    })

    const run = (settings: Record<string, unknown>) =>
      testAuth(mockRequest as unknown as RequestClient, { auth, settings: { region: Region.NA, ...settings } } as unknown as Parameters<typeof testAuth>[1])

    beforeEach(() => {
      mockRequest = jest.fn().mockResolvedValue(advertiserPage(['12345', '9876543210']))
    })

    it('should throw for advertiserId that is neither numeric nor a global advertiser ID', async () => {
      await expect(run({ advertiserId: 'abc123' })).rejects.toThrow(
        'Amazon Advertiser ID must be a numeric DSP Advertiser ID or a global advertiser account ID (amzn1.ads-account.g.*).'
      )
      expect(mockRequest).not.toHaveBeenCalled()
    })

    it('should throw for advertiserId not numeric', async () => {
      await expect(run({ advertiserId: '1234ac' })).rejects.toThrow('Amazon Advertiser ID must be a numeric')
    })

    it('should throw when both advertiserId and managerAccountId are set', async () => {
      await expect(run({ advertiserId: '12345', managerAccountId })).rejects.toThrow(
        'Provide either Amazon Advertiser ID or Manager Account ID, but not both.'
      )
      expect(mockRequest).not.toHaveBeenCalled()
    })

    it('should throw when neither advertiserId nor managerAccountId is set', async () => {
      await expect(run({})).rejects.toThrow('Provide either Amazon Advertiser ID or Manager Account ID, but not both.')
      await expect(run({ advertiserId: '', managerAccountId: '' })).rejects.toThrow(
        'Provide either Amazon Advertiser ID or Manager Account ID, but not both.'
      )
      expect(mockRequest).not.toHaveBeenCalled()
    })

    it('should throw for dataSetName that is too short (under 5 chars)', async () => {
      await expect(run({ advertiserId: '12345', dataSetName: 'abcd' })).rejects.toThrow(
        'Dataset Name must start with a letter and can only contain letters, numbers, underscores, or hyphens.'
      )
    })

    it('should throw for dataSetName that starts with a digit', async () => {
      await expect(run({ advertiserId: '12345', dataSetName: '1invalid' })).rejects.toThrow(
        'Dataset Name must start with a letter and can only contain letters, numbers, underscores, or hyphens.'
      )
    })

    it('should throw for dataSetName with invalid characters', async () => {
      await expect(run({ advertiserId: '12345', dataSetName: 'my dataset!' })).rejects.toThrow(
        'Dataset Name must start with a letter and can only contain letters, numbers, underscores, or hyphens.'
      )
    })

    it('should pass with a valid dataSetName', async () => {
      await expect(run({ advertiserId: '12345', dataSetName: 'ValidDataset1' })).resolves.toBeUndefined()
      expect(mockRequest).toHaveBeenCalled()
    })

    it('should pass with a dataSetName using underscores and hyphens', async () => {
      await expect(run({ advertiserId: '12345', dataSetName: 'Default_Events-2' })).resolves.toBeUndefined()
    })

    it('should pass without dataSetName (field is optional)', async () => {
      await expect(run({ advertiserId: '12345' })).resolves.toBeUndefined()
      expect(mockRequest).toHaveBeenCalled()
    })

    describe('Manager Account ID', () => {
      it('should pass when the manager account is returned', async () => {
        mockRequest.mockResolvedValueOnce({
          status: 200,
          data: { managerAccounts: [{ displayName: 'Manager', managerAccountId }] }
        })

        await expect(run({ managerAccountId })).resolves.toBeUndefined()
        expect(mockRequest).toHaveBeenCalledTimes(1)
        expect(mockRequest).toHaveBeenCalledWith(
          managerAccountsUrl,
          expect.objectContaining({
            method: 'POST',
            json: { managerAccountIdFilter: { include: [managerAccountId] } },
            headers: expect.objectContaining({ 'Amazon-Ads-ClientId': expect.any(String) })
          })
        )
      })

      it('should throw when the manager account is not returned', async () => {
        mockRequest.mockResolvedValueOnce({ status: 200, data: { managerAccounts: [] } })

        await expect(run({ managerAccountId })).rejects.toThrow('Manager Account not accessible with this login.')
      })

      it('should throw when the returned manager account ID does not match', async () => {
        mockRequest.mockResolvedValueOnce({
          status: 200,
          data: { managerAccounts: [{ displayName: 'Other', managerAccountId: 'amzn1.ads1.ma1.other' }] }
        })

        await expect(run({ managerAccountId })).rejects.toThrow('Manager Account not accessible with this login.')
      })

      it('should throw when the response has no managerAccounts', async () => {
        mockRequest.mockResolvedValueOnce({ status: 200, data: {} })

        await expect(run({ managerAccountId })).rejects.toThrow('Manager Account not accessible with this login.')
      })
    })

    describe('global advertiser ID', () => {
      it('should pass when the advertiser account is returned', async () => {
        mockRequest.mockResolvedValueOnce({
          status: 200,
          data: { advertiserAccounts: [{ advertiserAccountId: globalAdvertiserId }] }
        })

        await expect(run({ advertiserId: globalAdvertiserId })).resolves.toBeUndefined()
        expect(mockRequest).toHaveBeenCalledTimes(1)
        expect(mockRequest).toHaveBeenCalledWith(
          advertiserAccountsUrl,
          expect.objectContaining({
            method: 'POST',
            json: { advertiserAccountIdFilter: { include: [globalAdvertiserId] } }
          })
        )
      })

      it('should throw when the advertiser account is not returned', async () => {
        mockRequest.mockResolvedValueOnce({ status: 200, data: { advertiserAccounts: [] } })

        await expect(run({ advertiserId: globalAdvertiserId })).rejects.toThrow(
          'Advertiser ID not accessible with this login.'
        )
      })
    })

    describe('numeric DSP advertiser ID', () => {
      it('should pass when found on the first page of the global pass', async () => {
        await expect(run({ advertiserId: '9876543210' })).resolves.toBeUndefined()
        expect(mockRequest).toHaveBeenCalledTimes(1)
        expect(mockRequest).toHaveBeenCalledWith(
          advertiserAccountsUrl,
          expect.objectContaining({
            method: 'POST',
            json: { isGlobalAccountFilter: { include: [true] }, maxResults: 100 }
          })
        )
      })

      it('should follow nextToken across empty pages and into the non-global pass', async () => {
        mockRequest
          .mockResolvedValueOnce(advertiserPage(['111'], 'token-1'))
          .mockResolvedValueOnce(advertiserPage([], 'token-2'))
          .mockResolvedValueOnce(advertiserPage(['222']))
          .mockResolvedValueOnce(advertiserPage(['333'], 'token-3'))
          .mockResolvedValueOnce(advertiserPage(['444', '555']))

        await expect(run({ advertiserId: '555' })).resolves.toBeUndefined()

        expect(mockRequest.mock.calls.map(([, options]) => options.json)).toEqual([
          { isGlobalAccountFilter: { include: [true] }, maxResults: 100 },
          { isGlobalAccountFilter: { include: [true] }, maxResults: 100, nextToken: 'token-1' },
          { isGlobalAccountFilter: { include: [true] }, maxResults: 100, nextToken: 'token-2' },
          { isGlobalAccountFilter: { include: [false] }, maxResults: 100 },
          { isGlobalAccountFilter: { include: [false] }, maxResults: 100, nextToken: 'token-3' }
        ])
      })

      it('should throw when not found in either pass', async () => {
        mockRequest.mockResolvedValue(advertiserPage(['111']))

        await expect(run({ advertiserId: '999' })).rejects.toThrow('Advertiser ID not accessible with this login.')
        expect(mockRequest).toHaveBeenCalledTimes(2)
      })
    })

    describe('through the destination (nock)', () => {
      const testDestination = createTestIntegration(Destination)
      const oauth = { access_token: 'valid-token', refresh_token: 'refresh' }

      beforeEach(() => {
        nock.cleanAll()
      })

      it('should send the bearer token and client id header to the manager account query', async () => {
        nock(Region.NA)
          .post('/adsApi/v1/query/managerAccounts', { managerAccountIdFilter: { include: [managerAccountId] } })
          .matchHeader('authorization', 'Bearer valid-token')
          .matchHeader('amazon-ads-clientid', /.*/)
          .reply(200, { managerAccounts: [{ displayName: 'Manager', managerAccountId }] })

        await expect(
          testDestination.testAuthentication({ region: Region.NA, managerAccountId, oauth })
        ).resolves.not.toThrow()
        expect(nock.isDone()).toBe(true)
      })

      it('should fail when the account query returns 401', async () => {
        nock(Region.NA)
          .post('/adsApi/v1/query/advertiserAccounts')
          .reply(401, { code: 'UNAUTHORIZED', message: 'Invalid token' })

        await expect(
          testDestination.testAuthentication({ region: Region.NA, advertiserId: globalAdvertiserId, oauth })
        ).rejects.toThrow('Credentials are invalid')
      })

      it('should show the Amazon error message when the manager account is not accessible', async () => {
        nock(Region.NA)
          .post('/adsApi/v1/query/managerAccounts')
          .reply(403, { code: 'FORBIDDEN', message: `Manager account(s) not accessible: ${managerAccountId}` })

        await expect(
          testDestination.testAuthentication({ region: Region.NA, managerAccountId, oauth })
        ).rejects.toThrow(`403 Manager account(s) not accessible: ${managerAccountId}`)
      })

      it('should fall back to the status text when the error body has no message', async () => {
        nock(Region.NA).post('/adsApi/v1/query/advertiserAccounts').reply(400, 'not json')

        await expect(
          testDestination.testAuthentication({ region: Region.NA, advertiserId: globalAdvertiserId, oauth })
        ).rejects.toThrow('400 Bad Request')
      })
    })

    it('should propagate HTTP errors from the account query APIs', async () => {
      mockRequest.mockRejectedValueOnce(new Error('Unauthorized'))

      await expect(run({ advertiserId: '12345' })).rejects.toThrow('Unauthorized')
    })
  })
})

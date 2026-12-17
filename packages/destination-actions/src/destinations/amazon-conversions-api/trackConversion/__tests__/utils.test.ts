import nock from 'nock'
import * as crypto from 'crypto'
import {
  hasStringValue,
  validateConsent,
  normalize,
  normalizeEmail,
  normalizePhone,
  normalizeStandard,
  normalizePostal,
  smartHash,
  sendEventsRequest,
  validateCountryCode,
  handleBatchResponse,
  handleResponse,
  prepareEventData
} from '../utils'
import { RequestClient, MultiStatusResponse, ModifiedResponse } from '@segment/actions-core'
import { Region, EventData, ConversionTypeV2, EventMultiStatusResponse } from '../../types'
import { Payload } from '../generated-types'

describe('trackConversion utils', () => {
  describe('hasStringValue', () => {
    it('should return true for non-empty strings', () => {
      expect(hasStringValue('test')).toBe(true)
      expect(hasStringValue('  test  ')).toBe(true)
      expect(hasStringValue('0')).toBe(true)
    })

    it('should return false for empty strings', () => {
      expect(hasStringValue('')).toBe(false)
      expect(hasStringValue('   ')).toBe(false)
    })

    it('should return false for null or undefined', () => {
      expect(hasStringValue(null)).toBe(false)
      expect(hasStringValue(undefined)).toBe(false)
    })
  })

  describe('validateConsent', () => {
    it('should return undefined when no consent is provided', () => {
      expect(validateConsent({}, Region.NA)).toBeUndefined()
    })

    it('should throw an error when no consent is provided for EU region', () => {
      expect(() => validateConsent({}, Region.EU)).toThrow('At least one type of consent')
    })

    it('should include geographic consent when ipAddress is provided', () => {
      const consent = validateConsent({ ipAddress: '1.2.3.4' }, Region.NA)
      expect(consent).toBeDefined()
      expect(consent?.geo?.ipAddress).toBe('1.2.3.4')
    })

    it('should include Amazon consent when both parameters are provided', () => {
      const consent = validateConsent(
        {
          amznAdStorage: 'GRANTED',
          amznUserData: 'DENIED'
        },
        Region.NA
      )

      expect(consent).toBeDefined()
      expect(consent?.amazonConsent).toEqual({
        amznAdStorage: 'GRANTED',
        amznUserData: 'DENIED'
      })
    })

    it('should include TCF consent when tcf string is provided', () => {
      const tcfString = 'TCF-CONSENT-STRING'
      const consent = validateConsent({ tcf: tcfString }, Region.NA)
      expect(consent).toBeDefined()
      expect(consent?.tcf).toBe(tcfString)
    })

    it('should include GPP consent when gpp string is provided', () => {
      const gppString = 'GPP-CONSENT-STRING'
      const consent = validateConsent({ gpp: gppString }, Region.NA)
      expect(consent).toBeDefined()
      expect(consent?.gpp).toBe(gppString)
    })

    it('should include multiple consent types when provided', () => {
      const consent = validateConsent(
        {
          ipAddress: '1.2.3.4',
          amznAdStorage: 'GRANTED',
          amznUserData: 'GRANTED',
          tcf: 'TCF-STRING',
          gpp: 'GPP-STRING'
        },
        Region.NA
      )

      expect(consent).toBeDefined()
      expect(consent?.geo?.ipAddress).toBe('1.2.3.4')
      expect(consent?.amazonConsent).toEqual({
        amznAdStorage: 'GRANTED',
        amznUserData: 'GRANTED'
      })
      expect(consent?.tcf).toBe('TCF-STRING')
      expect(consent?.gpp).toBe('GPP-STRING')
    })
  })

  describe('normalize functions', () => {
    describe('normalize', () => {
      it('should normalize with provided regex and trim by default', () => {
        const result = normalize('  Test123!@#  ', /[^a-z0-9]/g)
        expect(result).toBe('test123')
      })

      it('should respect trim option when set to false', () => {
        // When we use /[^a-z0-9]/g regex, spaces are already removed by the regex itself
        // Create a regex that doesn't remove spaces for this test
        const result = normalize('  Test123!@#  ', /[^a-z0-9\s]/g, false)
        expect(result).toBe('  test123  ')
      })
    })

    describe('normalizeEmail', () => {
      it('should normalize email addresses according to Amazon requirements', () => {
        expect(normalizeEmail('Test.User@Example.COM')).toBe('test.user@example.com')
        expect(normalizeEmail(' user+tag@domain.co.uk ')).toBe('user+tag@domain.co.uk')
        expect(normalizeEmail('user!#$%^&*@domain.com')).toBe('user@domain.com')
      })
    })

    describe('normalizePhone', () => {
      it('should remove all non-digit characters from phone numbers', () => {
        expect(normalizePhone('+1 (555) 123-4567')).toBe('15551234567')
        expect(normalizePhone('555.123.4567')).toBe('5551234567')
        expect(normalizePhone(' 555-123-4567 ext. 123')).toBe('5551234567123')
      })
    })

    describe('normalizeStandard', () => {
      it('should remove all non-alphanumeric characters and lowercase', () => {
        expect(normalizeStandard('John Doe')).toBe('johndoe')
        expect(normalizeStandard('123 Main St, Apt #4')).toBe('123mainstapt4')
        expect(normalizeStandard('San Francisco, CA')).toBe('sanfranciscoca')
      })
    })

    describe('normalizePostal', () => {
      it('should remove whitespace from postal codes', () => {
        expect(normalizePostal('90210')).toBe('90210')
        expect(normalizePostal('H0H 0H0')).toBe('h0h0h0')
        expect(normalizePostal(' 123 45 ')).toBe('12345')
      })
    })
  })

  describe('smartHash', () => {
    it('should hash values with SHA-256', () => {
      // The hash of 'test@example.com' with SHA-256 is known
      const expectedHash = '973dfe463ec85785f5f95af5ba3906eedb2d931c24e69824a89ea65dba4e813b'
      expect(smartHash('test@example.com')).toBe(expectedHash)
    })

    it('should normalize values before hashing if normalization function is provided', () => {
      const email = 'Test@Example.com'
      const normalizedEmail = normalizeEmail(email)

      const hashWithoutNormalization = smartHash(email)
      const hashWithNormalization = smartHash(email, normalizeEmail)
      const hashOfNormalized = smartHash(normalizedEmail)

      // Hash with normalization should be different from hash without normalization
      expect(hashWithNormalization).not.toBe(hashWithoutNormalization)

      // Hash with normalization should match hash of pre-normalized value
      expect(hashWithNormalization).toBe(hashOfNormalized)
    })
  })

  describe('sendEventsRequest', () => {
    const settings = { region: Region.NA, advertiserId: '123456789' }
    const eventData: EventData = {
      eventDescription: {
        name: 'event1',
        conversionType: ConversionTypeV2.PAGE_VIEW,
        eventSource: 'website',
        eventIngestionMethod: 'SERVER_TO_SERVER'
      },
      countryCode: 'US',
      eventTime: '2023-01-01T12:00:00Z'
    }

    beforeEach(() => {
      nock.cleanAll()
    })

    it('should send a single event correctly', async () => {
      nock(settings.region).post('/adsApi/v1/create/events').reply(200, { success: true })

      const mockRequest = jest.fn().mockResolvedValue({
        status: 200,
        data: { success: true }
      })

      const response = await sendEventsRequest<EventMultiStatusResponse>(
        mockRequest as unknown as RequestClient,
        settings,
        eventData
      )

      expect(response.status).toBe(200)
      expect(response.data).toEqual({ success: true })
      expect(mockRequest).toHaveBeenCalledWith(
        `${settings.region}/adsApi/v1/create/events`,
        expect.objectContaining({
          method: 'POST',
          json: {
            events: [eventData]
          },
          headers: expect.objectContaining({
            'Amazon-Ads-AccountId': settings.advertiserId
          })
        })
      )
      expect(mockRequest.mock.calls[0][1].headers).not.toHaveProperty('Amazon-Ads-Manager-AccountId')
    })

    it('should send only the Manager Account header when managerAccountId is set', async () => {
      const managerSettings = { region: Region.NA, managerAccountId: 'amzn1.ads1.ma1.abc' }
      const mockRequest = jest.fn().mockResolvedValue({ status: 207, data: {} })

      await sendEventsRequest<EventMultiStatusResponse>(
        mockRequest as unknown as RequestClient,
        managerSettings,
        eventData
      )

      const headers = mockRequest.mock.calls[0][1].headers
      expect(headers).toEqual(
        expect.objectContaining({
          'Amazon-Ads-Manager-AccountId': 'amzn1.ads1.ma1.abc',
          'Amazon-Ads-ClientId': expect.any(String)
        })
      )
      expect(headers).not.toHaveProperty('Amazon-Ads-AccountId')
    })

    it('should send only the Manager Account header when both IDs are set', async () => {
      const bothSettings = { region: Region.NA, advertiserId: '123456789', managerAccountId: 'amzn1.ads1.ma1.abc' }
      const mockRequest = jest.fn().mockResolvedValue({ status: 207, data: {} })

      await sendEventsRequest<EventMultiStatusResponse>(
        mockRequest as unknown as RequestClient,
        bothSettings,
        eventData
      )

      const headers = mockRequest.mock.calls[0][1].headers
      expect(headers).toHaveProperty('Amazon-Ads-Manager-AccountId', 'amzn1.ads1.ma1.abc')
      expect(headers).not.toHaveProperty('Amazon-Ads-AccountId')
    })

    it('should send a global advertiser ID in the Amazon-Ads-AccountId header', async () => {
      const globalSettings = { region: Region.NA, advertiserId: 'amzn1.ads-account.g.abc' }
      const mockRequest = jest.fn().mockResolvedValue({ status: 207, data: {} })

      await sendEventsRequest<EventMultiStatusResponse>(
        mockRequest as unknown as RequestClient,
        globalSettings,
        eventData
      )

      expect(mockRequest.mock.calls[0][1].headers).toHaveProperty('Amazon-Ads-AccountId', 'amzn1.ads-account.g.abc')
    })

    it('should throw INVALID_SETTINGS when neither ID is set', async () => {
      const mockRequest = jest.fn()

      await expect(
        sendEventsRequest<EventMultiStatusResponse>(
          mockRequest as unknown as RequestClient,
          { region: Region.NA },
          eventData
        )
      ).rejects.toMatchObject({ code: 'INVALID_SETTINGS', status: 400 })
      expect(mockRequest).not.toHaveBeenCalled()
    })

    it('should send multiple events as an array', async () => {
      nock(settings.region).post('/adsApi/v1/create/events').reply(200, { success: true })

      const mockRequest = jest.fn().mockResolvedValue({
        status: 200,
        data: { success: true }
      })

      const multipleEvents = [
        eventData,
        { ...eventData, eventDescription: { ...eventData.eventDescription, name: 'second_event' } }
      ]

      const response = await sendEventsRequest<EventMultiStatusResponse>(
        mockRequest as unknown as RequestClient,
        settings,
        multipleEvents
      )

      expect(response.status).toBe(200)
      expect(mockRequest).toHaveBeenCalledWith(
        `${settings.region}/adsApi/v1/create/events`,
        expect.objectContaining({
          json: {
            events: multipleEvents
          }
        })
      )
    })

    it('should default throwHttpErrors to false when not specified', async () => {
      nock(settings.region).post('/adsApi/v1/create/events').reply(400, { error: 'Bad Request' })

      const mockRequest = jest.fn().mockResolvedValue({
        status: 400,
        data: { error: 'Bad Request' }
      })

      await sendEventsRequest(mockRequest as unknown as RequestClient, settings, eventData)

      expect(mockRequest).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          throwHttpErrors: false
        })
      )

      mockRequest.mockClear()
    })

    it('should pass throwHttpErrors: true through when explicitly requested', async () => {
      const mockRequest = jest.fn().mockResolvedValue({
        status: 200,
        data: { success: true }
      })

      await sendEventsRequest(mockRequest as unknown as RequestClient, settings, eventData, true)

      expect(mockRequest).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          throwHttpErrors: true
        })
      )

      mockRequest.mockClear()
    })
  })

  describe('validateCountryCode', () => {
    it('should accept valid ISO 3166-1 alpha-2 country codes', () => {
      expect(validateCountryCode('US')).toBe('US')
      expect(validateCountryCode('GB')).toBe('GB')
      expect(validateCountryCode('CA')).toBe('CA')
    })

    it('should extract country code from locale format', () => {
      expect(validateCountryCode('en-US')).toBe('US')
      expect(validateCountryCode('fr-CA')).toBe('CA')
      expect(validateCountryCode('en-GB')).toBe('GB')
    })

    it('should throw an error for invalid country codes', () => {
      expect(() => validateCountryCode('')).toThrow('Country code must be')
      expect(() => validateCountryCode('USA')).toThrow('Country code must be')
      expect(() => validateCountryCode('en_US')).toThrow('Country code must be')
    })
  })

  describe('handleResponse', () => {
    let setSuccessSpy: jest.SpyInstance
    let setErrorSpy: jest.SpyInstance

    beforeEach(() => {
      // Setup spies on MultiStatusResponse
      setSuccessSpy = jest.spyOn(MultiStatusResponse.prototype, 'setSuccessResponseAtIndex')
      setErrorSpy = jest.spyOn(MultiStatusResponse.prototype, 'setErrorResponseAtIndex')
    })

    afterEach(() => {
      setSuccessSpy.mockRestore()
      setErrorSpy.mockRestore()
    })

    it('perform() should process 207 multistatus and return an error if necessary', () => {
      const response = {
        status: 207,
        data: {
          success: [],
          error: [{ index: 0, errors: [{ code: 'BAD_REQUEST', message: 'Invalid data' }] }]
        }
      } as unknown as ModifiedResponse<EventMultiStatusResponse>

      const result = handleResponse(response)

      expect(result).toMatchObject({
        status: 400,
        data: {
          success: [],
          error: [{ index: 0, errors: [{ code: 'BAD_REQUEST', message: 'Invalid data' }] }]
        }
      })
    })

    it('perform() should process 207 multistatus and return sucess if necessary', () => {
      const response = {
        status: 207,
        data: {
          success: [{ index: 0, event: null }],
          error: []
        }
      } as unknown as ModifiedResponse<EventMultiStatusResponse>

      const result = handleResponse(response)

      expect(result).toMatchObject({
        status: 207,
        data: {
          success: [{ index: 0, event: null }],
          error: []
        }
      })
    })
  })

  describe('handleBatchResponse', () => {
    let setSuccessSpy: jest.SpyInstance
    let setErrorSpy: jest.SpyInstance

    beforeEach(() => {
      // Setup spies on MultiStatusResponse
      setSuccessSpy = jest.spyOn(MultiStatusResponse.prototype, 'setSuccessResponseAtIndex')
      setErrorSpy = jest.spyOn(MultiStatusResponse.prototype, 'setErrorResponseAtIndex')
    })

    afterEach(() => {
      setSuccessSpy.mockRestore()
      setErrorSpy.mockRestore()
    })

    it('should process 207 multistatus responses from a performBatch() correctly', () => {
      const validPayloads = [
        {
          eventDescription: {
            name: 'event1',
            conversionType: ConversionTypeV2.PAGE_VIEW,
            eventSource: 'website',
            eventIngestionMethod: 'SERVER_TO_SERVER'
          },
          countryCode: 'US',
          eventTime: '2023-01-01T12:00:00Z'
        },
        {
          eventDescription: {
            name: 'event2',
            conversionType: ConversionTypeV2.PAGE_VIEW,
            eventSource: 'website',
            eventIngestionMethod: 'SERVER_TO_SERVER'
          },
          countryCode: 'US',
          eventTime: '2023-01-01T12:00:00Z'
        }
      ]

      const response = {
        status: 207,
        data: {
          success: [{ index: 0, event: validPayloads[0] }],
          error: [{ index: 1, errors: [{ code: 'BAD_REQUEST', message: 'Invalid data' }] }]
        }
      } as unknown as ModifiedResponse<EventMultiStatusResponse>

      const validPayloadIndicesBitmap = [0, 1]
      const multiStatusResponse = new MultiStatusResponse()

      const result = handleBatchResponse(response, validPayloads, validPayloadIndicesBitmap, multiStatusResponse)

      expect(result).toBe(multiStatusResponse)

      // Instead of testing private properties directly, test that the function returns
      // the same MultiStatusResponse instance that was passed in
      expect(multiStatusResponse).toBeDefined()

      // Verify the MultiStatusResponse was correctly updated
      // We'll use the setSuccessResponseAtIndex and setErrorResponseAtIndex method spies to verify
      expect(multiStatusResponse.setSuccessResponseAtIndex).toHaveBeenCalledWith(
        0,
        expect.objectContaining({
          status: 200
        })
      )

      expect(multiStatusResponse.setErrorResponseAtIndex).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          status: 400
        })
      )
    })

    it('should handle empty success/error arrays', () => {
      const response = {
        status: 207,
        data: {
          success: [],
          error: []
        }
      } as unknown as ModifiedResponse<EventMultiStatusResponse>

      const validPayloads = [
        {
          eventDescription: {
            name: 'event1',
            conversionType: ConversionTypeV2.PAGE_VIEW,
            eventSource: 'website',
            eventIngestionMethod: 'SERVER_TO_SERVER'
          },
          countryCode: 'US',
          eventTime: '2023-01-01T12:00:00Z'
        }
      ]

      const validPayloadIndicesBitmap = [0]
      const multiStatusResponse = new MultiStatusResponse()

      expect(() =>
        handleBatchResponse(response, validPayloads, validPayloadIndicesBitmap, multiStatusResponse)
      ).toThrow('Unable to match event in request payload to response from Amazon API')
    })
  })

  describe('prepareEventData', () => {
    const settings = { region: Region.NA, advertiserId: '123456789' }

    it('should prepare basic event data correctly', () => {
      const payload = {
        name: 'test_event',
        eventType: ConversionTypeV2.PAGE_VIEW,
        eventActionSource: 'WEBSITE',
        countryCode: 'US',
        timestamp: '2023-01-01T12:00:00Z',
        matchKeys: {
          email: 'test@example.com'
        },
        enable_batching: true
      }

      const result = prepareEventData(payload, settings)

      expect(result).toMatchObject({
        eventDescription: {
          name: payload.name,
          conversionType: payload.eventType,
          eventSource: payload.eventActionSource,
          eventIngestionMethod: 'SERVER_TO_SERVER'
        },
        countryCode: payload.countryCode,
        eventTime: payload.timestamp
      })

      // Check that matchKeys is prepared correctly
      expect(result.matchKeys).toBeDefined()
      expect(result.matchKeys?.length).toBe(1)
      expect(result.matchKeys?.[0].type).toBe('EMAIL')
      // The value should be hashed
      expect(result.matchKeys?.[0].values[0]).not.toBe('test@example.com')
    })

    it('should hash and normalize match keys', () => {
      const payload = {
        name: 'test_event',
        eventType: ConversionTypeV2.PAGE_VIEW,
        eventActionSource: 'WEBSITE',
        countryCode: 'US',
        timestamp: '2023-01-01T12:00:00Z',
        matchKeys: {
          email: 'Test@Example.com',
          phone: '+1 (555) 123-4567',
          firstName: 'John',
          lastName: 'Doe',
          address: '123 Main St.',
          city: 'San Francisco',
          state: 'CA',
          postalCode: '94105',
          maid: 'ad-id-123',
          rampId: 'ramp-123',
          matchId: 'match-123'
        },
        enable_batching: true
      }

      const result = prepareEventData(payload, settings)

      expect(result.matchKeys).toBeDefined()
      expect(result.matchKeys?.length).toBe(11) // All match keys provided

      // Check that certain match keys are included but don't check actual hash values
      const matchKeyTypes = result.matchKeys?.map((mk) => mk.type)
      expect(matchKeyTypes).toContain('EMAIL')
      expect(matchKeyTypes).toContain('PHONE')
      expect(matchKeyTypes).toContain('FIRST_NAME')
      expect(matchKeyTypes).toContain('MAID')

      // MAID, RAMP_ID, and MATCH_ID should not be hashed
      const maidKey = result.matchKeys?.find((mk) => mk.type === 'MAID')
      expect(maidKey?.values[0]).toBe('ad-id-123')
    })

    it('should enforce the maximum limit of 11 match keys', () => {
      // Create payload with more than 11 match keys (impossible with current schema but testing the logic)
      const payload = {
        name: 'test_event',
        eventType: ConversionTypeV2.PAGE_VIEW,
        eventActionSource: 'WEBSITE',
        countryCode: 'US',
        timestamp: '2023-01-01T12:00:00Z',
        matchKeys: {
          email: 'test1@example.com',
          phone: '+1 (555) 123-4567',
          firstName: 'John',
          lastName: 'Doe',
          address: '123 Main St.',
          city: 'San Francisco',
          state: 'CA',
          postalCode: '94105',
          maid: 'ad-id-123',
          rampId: 'ramp-123',
          matchId: 'match-123',
          extraKey: 'extra' // This one should be ignored
        }
      }

      // Modify payload to add an extra key (for testing purposes)
      const modifiedPayload = {
        ...payload,
        matchKeys: {
          ...payload.matchKeys,
          extraKey: 'extra'
        }
      }

      const result = prepareEventData(modifiedPayload as unknown as Payload, settings)

      // Only 11 match keys should be included
      expect(result.matchKeys?.length).toBe(11)
    })

    it('should throw an error if no match keys are provided', () => {
      const payload = {
        name: 'test_event',
        eventType: ConversionTypeV2.PAGE_VIEW,
        eventActionSource: 'WEBSITE',
        countryCode: 'US',
        timestamp: '2023-01-01T12:00:00Z',
        matchKeys: {},
        enable_batching: true
      }

      expect(() => prepareEventData(payload, settings)).toThrow('At least one valid match key must be provided')
    })

    it('should skip match key fields that normalize down to an empty string instead of throwing', () => {
      const payload = {
        name: 'test_event',
        eventType: ConversionTypeV2.PAGE_VIEW,
        eventActionSource: 'WEBSITE',
        countryCode: 'US',
        timestamp: '2023-01-01T12:00:00Z',
        matchKeys: {
          email: 'test@example.com',
          // Non-empty, but strips down to '' once non-digit characters are removed
          phone: '+++'
        },
        enable_batching: true
      }

      expect(() => prepareEventData(payload, settings)).not.toThrow()

      const result = prepareEventData(payload, settings)
      expect(result.matchKeys?.length).toBe(1)
      expect(result.matchKeys?.map((mk) => mk.type)).toEqual(['EMAIL'])
    })

    it('should skip normalizeStandard fields (e.g. firstName) that normalize down to an empty string', () => {
      const payload = {
        name: 'test_event',
        eventType: ConversionTypeV2.PAGE_VIEW,
        eventActionSource: 'WEBSITE',
        countryCode: 'US',
        timestamp: '2023-01-01T12:00:00Z',
        matchKeys: {
          email: 'test@example.com',
          // Non-empty, but strips down to '' once non-alphanumeric characters are removed
          firstName: '!!!'
        },
        enable_batching: true
      }

      const result = prepareEventData(payload, settings)
      expect(result.matchKeys?.length).toBe(1)
      expect(result.matchKeys?.map((mk) => mk.type)).toEqual(['EMAIL'])
    })

    it('should skip postalCode when it normalizes down to an empty string', () => {
      const payload = {
        name: 'test_event',
        eventType: ConversionTypeV2.PAGE_VIEW,
        eventActionSource: 'WEBSITE',
        countryCode: 'US',
        timestamp: '2023-01-01T12:00:00Z',
        matchKeys: {
          email: 'test@example.com',
          // Whitespace-only, strips down to '' once whitespace is removed
          postalCode: '   '
        },
        enable_batching: true
      }

      const result = prepareEventData(payload, settings)
      expect(result.matchKeys?.length).toBe(1)
      expect(result.matchKeys?.map((mk) => mk.type)).toEqual(['EMAIL'])
    })

    it('should skip email when it is whitespace-only', () => {
      const payload = {
        name: 'test_event',
        eventType: ConversionTypeV2.PAGE_VIEW,
        eventActionSource: 'WEBSITE',
        countryCode: 'US',
        timestamp: '2023-01-01T12:00:00Z',
        matchKeys: {
          email: '   ',
          firstName: 'John'
        },
        enable_batching: true
      }

      const result = prepareEventData(payload, settings)
      expect(result.matchKeys?.length).toBe(1)
      expect(result.matchKeys?.map((mk) => mk.type)).toEqual(['FIRST_NAME'])
    })

    it('should pass an already-hashed phone value through unchanged instead of normalizing it', () => {
      // A real hash (hex digest) contains a-f letters. If it were run through normalizePhone
      // (which strips all non-digit characters) before the already-hashed check, it would be
      // mangled instead of passed through as-is.
      const alreadyHashedPhone = crypto.createHash('sha256').update('15551234567').digest('hex')
      const payload = {
        name: 'test_event',
        eventType: ConversionTypeV2.PAGE_VIEW,
        eventActionSource: 'WEBSITE',
        countryCode: 'US',
        timestamp: '2023-01-01T12:00:00Z',
        matchKeys: {
          phone: alreadyHashedPhone
        },
        enable_batching: true
      }

      const result = prepareEventData(payload, settings)
      const phoneKey = result.matchKeys?.find((mk) => mk.type === 'PHONE')
      expect(phoneKey?.values[0]).toBe(alreadyHashedPhone)
    })

    it('should throw "At least one valid match key must be provided" when every hashable field normalizes to empty', () => {
      const payload = {
        name: 'test_event',
        eventType: ConversionTypeV2.PAGE_VIEW,
        eventActionSource: 'WEBSITE',
        countryCode: 'US',
        timestamp: '2023-01-01T12:00:00Z',
        matchKeys: {
          email: '!!!',
          phone: '+++',
          firstName: '!!!',
          lastName: '!!!',
          address: '!!!',
          city: '!!!',
          state: '!!!',
          postalCode: '   '
        },
        enable_batching: true
      }

      expect(() => prepareEventData(payload, settings)).toThrow('At least one valid match key must be provided')
    })

    it('should include currencyCode and unitsSold when conversionType is OFF_AMAZON_PURCHASES', () => {
      const payload: Payload = {
        name: 'purchase_event',
        eventType: ConversionTypeV2.OFF_AMAZON_PURCHASES,
        eventActionSource: 'WEBSITE',
        countryCode: 'US',
        timestamp: '2023-01-01T12:00:00Z',
        currencyCode: 'USD',
        unitsSold: 2,
        matchKeys: {
          email: 'test@example.com'
        },
        enable_batching: true
      }

      const result = prepareEventData(payload, settings)

      // Check that OFF_AMAZON_PURCHASES fields are included
      expect(result.currencyCode).toBe('USD')
      expect(result.unitsSold).toBe(2)
    })

    it('should exclude currencyCode and unitsSold when conversionType is not OFF_AMAZON_PURCHASES', () => {
      const payload: Payload = {
        name: 'view_event',
        eventType: ConversionTypeV2.PAGE_VIEW,
        eventActionSource: 'WEBSITE',
        countryCode: 'US',
        timestamp: '2023-01-01T12:00:00Z',
        currencyCode: 'USD',
        unitsSold: 2,
        matchKeys: {
          email: 'test@example.com'
        },
        enable_batching: true
      }

      const result = prepareEventData(payload, settings)

      // Check that OFF_AMAZON_PURCHASES fields are excluded
      expect(result.currencyCode).toBeUndefined()
      expect(result.unitsSold).toBeUndefined()
    })

    it('should include dataSetName in eventDescription when provided in settings', () => {
      const settingsWithDataSet = { ...settings, dataSetName: 'MyDataset1' }
      const payload: Payload = {
        name: 'test_event',
        eventType: ConversionTypeV2.PAGE_VIEW,
        eventActionSource: 'WEBSITE',
        countryCode: 'US',
        timestamp: '2023-01-01T12:00:00Z',
        matchKeys: { email: 'test@example.com' },
        enable_batching: true
      }

      const result = prepareEventData(payload, settingsWithDataSet)

      expect(result.eventDescription.dataSetName).toBe('MyDataset1')
    })

    it('should not include dataSetName in eventDescription when absent from settings', () => {
      const payload: Payload = {
        name: 'test_event',
        eventType: ConversionTypeV2.PAGE_VIEW,
        eventActionSource: 'WEBSITE',
        countryCode: 'US',
        timestamp: '2023-01-01T12:00:00Z',
        matchKeys: { email: 'test@example.com' },
        enable_batching: true
      }

      const result = prepareEventData(payload, settings)

      expect(result.eventDescription.dataSetName).toBeUndefined()
    })

    it('should not include dataSetName in eventDescription when settings.dataSetName is empty string', () => {
      const settingsWithEmptyDataSet = { ...settings, dataSetName: '' }
      const payload: Payload = {
        name: 'test_event',
        eventType: ConversionTypeV2.PAGE_VIEW,
        eventActionSource: 'WEBSITE',
        countryCode: 'US',
        timestamp: '2023-01-01T12:00:00Z',
        matchKeys: { email: 'test@example.com' },
        enable_batching: true
      }

      const result = prepareEventData(payload, settingsWithEmptyDataSet)

      expect(result.eventDescription.dataSetName).toBeUndefined()
    })

    it('should include optional fields when provided', () => {
      const payload: Payload = {
        name: 'purchase_event',
        eventType: ConversionTypeV2.OFF_AMAZON_PURCHASES,
        eventActionSource: 'WEBSITE',
        countryCode: 'US',
        timestamp: '2023-01-01T12:00:00Z',
        value: 99.99,
        currencyCode: 'USD',
        unitsSold: 2,
        clientDedupeId: 'dedup-123',
        dataProcessingOptions: ['LIMITED_DATA_USE'],
        matchKeys: {
          email: 'test@example.com'
        },
        consent: {
          ipAddress: '1.2.3.4',
          amznAdStorage: 'GRANTED',
          amznUserData: 'GRANTED'
        },
        customAttributes: {
          brand: 'brand1',
          category: 'category1',
          productId: 'productId1',
          attr1: 'attr1value',
          attr2: 'attr2value',
          attr3: undefined,
          attr4: 'undefined',
          attr5: '999.99',
          attr6: 'true',
          attr7: 'false',
          attr8: 'true',
          attr9: '{"newsletter":true,"notifications":false}',
          attr10: '["premium","loyalty",9099]'
        },
        enable_batching: true
      }

      const result = prepareEventData(payload, settings)

      const customAttributes = [
        {
          name: 'brand',
          value: 'brand1'
        },
        {
          name: 'category',
          value: 'category1'
        },
        {
          name: 'productId',
          value: 'productId1'
        },
        {
          name: 'attr1',
          value: 'attr1value'
        },
        {
          name: 'attr2',
          value: 'attr2value'
        },
        {
          name: 'attr4',
          value: 'undefined'
        },
        {
          name: 'attr5',
          value: '999.99'
        },
        {
          name: 'attr6',
          value: 'true'
        },
        {
          name: 'attr7',
          value: 'false'
        },
        {
          name: 'attr8',
          value: 'true'
        },
        {
          name: 'attr9',
          value: '{"newsletter":true,"notifications":false}'
        },
        {
          name: 'attr10',
          value: '["premium","loyalty",9099]'
        }
      ]

      // Check all optional fields are included
      expect(result.value).toBe(99.99)
      expect(result.currencyCode).toBe('USD')
      expect(result.unitsSold).toBe(2)
      expect(result.eventId).toBe('dedup-123')
      expect(result.dataProcessingOptions?.options).toEqual('LIMITED_DATA_USE')
      expect(result.consent).toBeDefined()
      expect(result.customData).toEqual(customAttributes)
    })
  })
})

import nock from 'nock'
import { createTestEvent, createTestIntegration } from '@segment/actions-core'
import Definition from '../index'
import { Settings } from '../generated-types'
import { productProperties } from '../index'

let testDestination = createTestIntegration(Definition)
const timestamp = '2024-01-08T13:52:50.212Z'
const settings: Settings = {
  accessToken: 'test',
  appID: 'appIdTest'
}

const appMapping = {
  android_package_name: { '@path': '$.context.app.namespace' },
  ios_app_store_id: '343200656',
  app_name: { '@path': '$.context.app.name' },
  app_version: { '@path': '$.context.app.version' }
}

describe('Tiktok App Events', () => {
  describe('reportAppEvent', () => {
    beforeEach(() => {
      jest.clearAllMocks()
      nock.cleanAll()
      testDestination = createTestIntegration(Definition)
    })

    it('should send a successful multi product event to reportAppEvent', async () => {
      const event = createTestEvent({
        timestamp: timestamp,
        event: 'Checkout Started',
        messageId: 'corey123',
        type: 'track',
        properties: {
          currency:"USD",
          products: [
            {
              product_id: "prod id 1",
              price: 100,
              quantity: 2,
              category: "trains",
              name: "Choo-choo toy",
              brand: "TrainCo"
            },
            {
              product_id: "prod id 2",
              price: 99,
              quantity: 1,
              category: "cars",
              name: "vroom toy",
              brand: "CarCo"
            }
          ],
          value: 100,
          email:"test@test.com",
          phone: ["+353987687687", "+2132435345"],
          campaign: {
            name: "camp name",
            ad_group: "camp ad group",
            ad_creative: "ad creative"
          },
          provider: "provider 1"
        },
        context: {
          device: {
            id: "B5372DB0-C21E-11E4-8DFC-AA07A5B093DB",
            advertisingId: "7A3CBEA0-BDF5-11E4-8DFC-AA07A5B093DB",
            adTrackingEnabled: true,
            type: "ios"
          },
          app: {
            name: "InitechGlobal",
            version: "545",
            namespace: "com.production.segment"
          },
          os: {
            name: "iPhone OS",
            version: "18.1.3"
          },
          locale: "en-US",
          userAgent:
            'Mozilla/5.0 (iPhone; CPU iPhone OS 12_1_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/16D57',
          ip: '0.0.0.0'
        },
        userId: 'testId123'
      })

      nock('https://business-api.tiktok.com/open_api/v1.3/event/track/').post('/').reply(200, {})
      const responses = await testDestination.testAction('reportAppEvent', {
        event,
        settings,
        useDefaultMappings: true,
        mapping: {
          app: appMapping,
          event: 'Checkout',
          contents: {
            '@arrayPath': [
              '$.properties.products',
              {
                ...productProperties
              }
            ]
          }
        }
      })

      expect(responses.length).toBe(1)
      expect(responses[0].status).toBe(200)
      expect(responses[0].options.json).toMatchObject({
        data: [
          {
            event: 'Checkout',
            event_id: 'corey123',
            event_time: 1704721970,
            limited_data_use: false,
            properties: {
              content_type: 'product',
              contents: [
                { 
                  content_id: "prod id 1",
                  price: 100,
                  quantity: 2,
                  content_category: "trains",
                  content_name: "Choo-choo toy",
                  brand: "TrainCo"
                },
                { 
                  content_id: "prod id 2",
                  price: 99,
                  quantity: 1,
                  content_category: "cars",
                  content_name: "vroom toy",
                  brand: "CarCo"
                }
              ],
              currency: 'USD',
              value: 100
            },
            user: {
              email: ['f660ab912ec121d1b1e928a0bb4bc61b15f5ad44d5efdc4e1c92a25e99b8e44a'],
              ip: '0.0.0.0',
              phone: ['2dcdfdf2e17a1da67c29c18e7ad8e7d0db33f7bd060ca0b57283f7de039bc478', '0806656035ae6c32c59071bfeb47c81c1a2eb370e3fca994869e90af24f26073'],
              user_agent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 12_1_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/16D57',
              idfa: "08f1f8e9e433f685c514154e1a5b0dfe1885c6f140a7e3eff08a037bda13dcc1",
              idfv: "B5372DB0-C21E-11E4-8DFC-AA07A5B093DB"
            }
          }
        ],
        event_source: 'app',
        event_source_id: 'appIdTest',
        partner_name: 'Segment'
      })
    })

    it('should send a successful single product event to reportAppEvent', async () => {
      const event = createTestEvent({
        timestamp: timestamp,
        event: 'Product Added',
        messageId: 'corey123',
        type: 'track',
        properties: {
          currency:"USD",
          product_id: "prod id 1",
          price: 100,
          quantity: 2,
          category: "trains",
          name: "Choo-choo toy",
          brand: "TrainCo",
          value: 100,
          email:"test@test.com",
          phone: ["+353987687687", "+2132435345"],
          campaign: {
            name: "camp name",
            ad_group: "camp ad group",
            ad_creative: "ad creative"
          },
          provider: "provider 1"
        },
        context: {
          device: {
            id: "B5372DB0-C21E-11E4-8DFC-AA07A5B093DB",
            advertisingId: "7A3CBEA0-BDF5-11E4-8DFC-AA07A5B093DB",
            adTrackingEnabled: true,
            type: "ios"
          },
          app: {
            name: "InitechGlobal",
            version: "545",
            namespace: "com.production.segment"
          },
          os: {
            name: "iPhone OS",
            version: "18.1.3"
          },
          locale: "en-US",
          userAgent:
            'Mozilla/5.0 (iPhone; CPU iPhone OS 12_1_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/16D57',
          ip: '0.0.0.0'
        },
        userId: 'testId123'
      })

      nock('https://business-api.tiktok.com/open_api/v1.3/event/track/').post('/').reply(200, {})
      const responses = await testDestination.testAction('reportAppEvent', {
        event,
        settings,
        useDefaultMappings: true,
        mapping: {
          app: appMapping,
          event: 'AddToCart',
          contents: {
            '@arrayPath': [
              '$.properties',
              {
                ...productProperties
              }
            ]
          }
        }
      })

      expect(responses.length).toBe(1)
      expect(responses[0].status).toBe(200)
      expect(responses[0].options.json).toMatchObject({
        data: [
          {
            event: 'AddToCart',
            event_id: 'corey123',
            event_time: 1704721970,
            limited_data_use: false,
            properties: {
              content_type: 'product',
              contents: [
                { 
                  content_id: "prod id 1",
                  price: 100,
                  quantity: 2,
                  content_category: "trains",
                  content_name: "Choo-choo toy",
                  brand: "TrainCo"
                }
              ],
              currency: 'USD',
              value: 100
            },
            user: {
              email: ['f660ab912ec121d1b1e928a0bb4bc61b15f5ad44d5efdc4e1c92a25e99b8e44a'],
              ip: '0.0.0.0',
              phone: ['2dcdfdf2e17a1da67c29c18e7ad8e7d0db33f7bd060ca0b57283f7de039bc478', '0806656035ae6c32c59071bfeb47c81c1a2eb370e3fca994869e90af24f26073'],
              user_agent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 12_1_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/16D57',
              idfa: "08f1f8e9e433f685c514154e1a5b0dfe1885c6f140a7e3eff08a037bda13dcc1",
              idfv: "B5372DB0-C21E-11E4-8DFC-AA07A5B093DB"
            }
          }
        ],
        event_source: 'app',
        event_source_id: 'appIdTest',
        partner_name: 'Segment'
      })
    })

    it('advertising ID should not be rehashed if already hashed', async () => {
      const event = createTestEvent({
        timestamp: timestamp,
        event: 'Product Added',
        messageId: 'corey123',
        type: 'track',
        properties: {
          currency:"USD",
          product_id: "prod id 1",
          price: 100,
          quantity: 2,
          category: "trains",
          name: "Choo-choo toy",
          brand: "TrainCo",
          value: 100,
          email:"test@test.com",
          phone: ["+353987687687", "+2132435345"],
          campaign: {
            name: "camp name",
            ad_group: "camp ad group",
            ad_creative: "ad creative"
          },
          provider: "provider 1"
        },
        context: {
          device: {
            id: "B5372DB0-C21E-11E4-8DFC-AA07A5B093DB",
            advertisingId: "08f1f8e9e433f685c514154e1a5b0dfe1885c6f140a7e3eff08a037bda13dcc1", // already hashed
            adTrackingEnabled: true,
            type: "ios"
          },
          app: {
            name: "InitechGlobal",
            version: "545",
            namespace: "com.production.segment"
          },
          os: {
            name: "iPhone OS",
            version: "18.1.3"
          },
          locale: "en-US",
          userAgent:
            'Mozilla/5.0 (iPhone; CPU iPhone OS 12_1_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/16D57',
          ip: '0.0.0.0'
        },
        userId: 'testId123'
      })

      nock('https://business-api.tiktok.com/open_api/v1.3/event/track/').post('/').reply(200, {})
      const responses = await testDestination.testAction('reportAppEvent', {
        event,
        settings,
        useDefaultMappings: true,
        mapping: {
          app: appMapping,
          event: 'AddToCart',
          contents: {
            '@arrayPath': [
              '$.properties',
              {
                ...productProperties
              }
            ]
          }
        }
      })

      expect(responses.length).toBe(1)
      expect(responses[0].status).toBe(200)
      expect(responses[0].options.json).toMatchObject({
        data: [
          {
            event: 'AddToCart',
            event_id: 'corey123',
            event_time: 1704721970,
            limited_data_use: false,
            properties: {
              content_type: 'product',
              contents: [
                { 
                  content_id: "prod id 1",
                  price: 100,
                  quantity: 2,
                  content_category: "trains",
                  content_name: "Choo-choo toy",
                  brand: "TrainCo"
                }
              ],
              currency: 'USD',
              value: 100
            },
            user: {
              email: ['f660ab912ec121d1b1e928a0bb4bc61b15f5ad44d5efdc4e1c92a25e99b8e44a'],
              ip: '0.0.0.0',
              phone: ['2dcdfdf2e17a1da67c29c18e7ad8e7d0db33f7bd060ca0b57283f7de039bc478', '0806656035ae6c32c59071bfeb47c81c1a2eb370e3fca994869e90af24f26073'],
              user_agent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 12_1_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/16D57',
              idfa: "08f1f8e9e433f685c514154e1a5b0dfe1885c6f140a7e3eff08a037bda13dcc1",
              idfv: "B5372DB0-C21E-11E4-8DFC-AA07A5B093DB"
            }
          }
        ],
        event_source: 'app',
        event_source_id: 'appIdTest',
        partner_name: 'Segment'
      })
    })

    it('should send event when a product is missing content_id', async () => {
      const event = createTestEvent({
        timestamp: timestamp,
        event: 'Checkout Started',
        messageId: 'corey123',
        type: 'track',
        properties: {
          currency:"USD",
          products: [
            {
              product_id: "prod id 1",
              price: 100,
              quantity: 2,
              category: "trains",
              name: "Choo-choo toy",
              brand: "TrainCo"
            },
            {
              // product_id: "prod id 2", // oops no product id
              price: 99,
              quantity: 1,
              category: "cars",
              name: "vroom toy",
              brand: "CarCo"
            }
          ],
          value: 100,
          email:"test@test.com",
          phone: ["+353987687687", "+2132435345"],
          campaign: {
            name: "camp name",
            ad_group: "camp ad group",
            ad_creative: "ad creative"
          },
          provider: "provider 1"
        },
        context: {
          device: {
            id: "B5372DB0-C21E-11E4-8DFC-AA07A5B093DB",
            advertisingId: "7A3CBEA0-BDF5-11E4-8DFC-AA07A5B093DB",
            adTrackingEnabled: true,
            type: "ios"
          },
          app: {
            name: "InitechGlobal",
            version: "545",
            namespace: "com.production.segment"
          },
          os: {
            name: "iPhone OS",
            version: "18.1.3"
          },
          locale: "en-US",
          userAgent:
            'Mozilla/5.0 (iPhone; CPU iPhone OS 12_1_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/16D57',
          ip: '0.0.0.0'
        },
        userId: 'testId123'
      })

      nock('https://business-api.tiktok.com/open_api/v1.3/event/track/').post('/').reply(200, { code: 0 })

      const responses = await testDestination.testAction('reportAppEvent', {
        event,
        settings,
        useDefaultMappings: true,
        mapping: {
          app: appMapping,
          event: 'Checkout',
          contents: {
            '@arrayPath': [
              '$.properties.products',
              {
                ...productProperties
              }
            ]
          }
        }
      })

      expect(responses[0].status).toBe(200)
      const contents = (responses[0].options.json as { data: { properties: { contents: Record<string, unknown>[] } }[] })
        .data[0].properties.contents
      expect(contents[0].content_id).toBe('prod id 1')
      expect(contents[1].content_id).toBeUndefined()
      expect(contents[1]).toMatchObject({ price: 99, quantity: 1, content_name: 'vroom toy' })
    })

  })

  describe('Recommended fields are not required', () => {
    beforeEach(() => {
      nock.cleanAll()
      testDestination = createTestIntegration(Definition)
    })

    it('should send ViewContent without value or currency', async () => {
      const event = createTestEvent({
        timestamp: timestamp,
        event: 'Product Viewed',
        messageId: 'corey123',
        type: 'track',
        properties: {
          product_id: 'prod id 1',
          price: 100,
          name: 'Choo-choo toy'
        },
        context: {
          device: { type: 'android' },
          app: { name: 'InitechGlobal', version: '545', namespace: 'com.production.segment' }
        },
        userId: 'testId123'
      })

      nock('https://business-api.tiktok.com/open_api/v1.3/event/track/').post('/').reply(200, { code: 0 })

      const responses = await testDestination.testAction('reportAppEvent', {
        event,
        settings,
        useDefaultMappings: true,
        mapping: {
          app: appMapping,
          event: 'ViewContent',
          contents: {
            '@arrayPath': ['$.properties', { ...productProperties }]
          }
        }
      })

      expect(responses[0].status).toBe(200)
      const properties = (responses[0].options.json as { data: { properties: Record<string, unknown> }[] }).data[0]
        .properties
      expect(properties.value).toBeUndefined()
      expect(properties.currency).toBeUndefined()
      expect(properties.contents).toEqual([{ content_id: 'prod id 1', price: 100, content_name: 'Choo-choo toy' }])
    })

    it('should send Purchase without contents quantity', async () => {
      const event = createTestEvent({
        timestamp: timestamp,
        event: 'Order Completed',
        messageId: 'corey123',
        type: 'track',
        properties: {
          currency: 'USD',
          value: 100,
          products: [{ product_id: 'prod id 1', price: 100 }]
        },
        context: {
          device: { type: 'android' },
          app: { name: 'InitechGlobal', version: '545', namespace: 'com.production.segment' }
        },
        userId: 'testId123'
      })

      nock('https://business-api.tiktok.com/open_api/v1.3/event/track/').post('/').reply(200, { code: 0 })

      const responses = await testDestination.testAction('reportAppEvent', {
        event,
        settings,
        useDefaultMappings: true,
        mapping: {
          app: appMapping,
          event: 'Purchase',
          contents: {
            '@arrayPath': ['$.properties.products', { ...productProperties }]
          }
        }
      })

      expect(responses[0].status).toBe(200)
      expect(responses[0].options.json).toMatchObject({
        data: [
          {
            event: 'Purchase',
            properties: {
              currency: 'USD',
              value: 100,
              contents: [{ content_id: 'prod id 1', price: 100 }]
            }
          }
        ]
      })
    })
  })

  describe('Contents handling', () => {
    beforeEach(() => {
      nock.cleanAll()
      testDestination = createTestIntegration(Definition)
    })

    const sendWithProperties = async (properties: Record<string, unknown>, mapping: Record<string, unknown>) => {
      const event = createTestEvent({
        timestamp: timestamp,
        event: 'Test Event',
        messageId: 'corey123',
        type: 'track',
        properties,
        context: {
          device: { type: 'android' },
          app: { name: 'InitechGlobal', version: '545', namespace: 'com.production.segment' }
        },
        userId: 'testId123'
      })

      nock('https://business-api.tiktok.com/open_api/v1.3/event/track/').post('/').reply(200, { code: 0 })

      const responses = await testDestination.testAction('reportAppEvent', {
        event,
        settings,
        useDefaultMappings: true,
        mapping
      })

      return (responses[0].options.json as { data: { properties: Record<string, unknown> }[] }).data[0].properties
    }

    it('should not send contents when the event has no products', async () => {
      const properties = await sendWithProperties({}, { event: 'Login' })
      expect(properties).not.toHaveProperty('contents')
    })

    it('should not send contents when the products array is empty', async () => {
      const properties = await sendWithProperties(
        { products: [] },
        { event: 'Purchase', contents: { '@arrayPath': ['$.properties.products', { ...productProperties }] } }
      )
      expect(properties).not.toHaveProperty('contents')
    })

    it('should send a price of 0', async () => {
      const properties = await sendWithProperties(
        { products: [{ product_id: 'free id 1', price: 0 }] },
        { event: 'Purchase', contents: { '@arrayPath': ['$.properties.products', { ...productProperties }] } }
      )
      expect(properties.contents).toEqual([{ content_id: 'free id 1', price: 0 }])
    })
  })

  describe('Advertising ID handling', () => {
    beforeEach(() => {
      nock.cleanAll()
      testDestination = createTestIntegration(Definition)
    })

    const sendWithDevice = async (device: Record<string, unknown>) => {
      const event = createTestEvent({
        timestamp: timestamp,
        event: 'Application Opened',
        messageId: 'corey123',
        type: 'track',
        properties: {},
        context: {
          device,
          app: { name: 'InitechGlobal', version: '545', namespace: 'com.production.segment' }
        },
        userId: 'testId123'
      })

      nock('https://business-api.tiktok.com/open_api/v1.3/event/track/').post('/').reply(200, { code: 0 })

      const responses = await testDestination.testAction('reportAppEvent', {
        event,
        settings,
        useDefaultMappings: true,
        mapping: { event: 'LaunchAPP', app: appMapping }
      })

      expect(responses[0].status).toBe(200)
      return (responses[0].options.json as { data: { user: Record<string, unknown> }[] }).data[0].user
    }

    it('should not send an all-zero IDFA', async () => {
      const user = await sendWithDevice({
        advertisingId: '00000000-0000-0000-0000-000000000000',
        adTrackingEnabled: false,
        type: 'ios'
      })
      expect(user.idfa).toBeUndefined()
    })

    it('should not send an all-zero GAID', async () => {
      const user = await sendWithDevice({
        advertisingId: '00000000-0000-0000-0000-000000000000',
        type: 'android'
      })
      expect(user.gaid).toBeUndefined()
    })

    it('should lowercase GAID before hashing', async () => {
      const user = await sendWithDevice({
        advertisingId: '7A3CBEA0-BDF5-11E4-8DFC-AA07A5B093DB',
        type: 'android'
      })
      expect(user.gaid).toBe('08f1f8e9e433f685c514154e1a5b0dfe1885c6f140a7e3eff08a037bda13dcc1')
    })

    it('should not send external_id', async () => {
      const user = await sendWithDevice({ type: 'android' })
      expect(user.external_id).toBeUndefined()
    })
  })

  describe('TikTok response code handling', () => {
    const event = createTestEvent({
      timestamp: timestamp,
      event: 'Application Opened',
      messageId: 'corey123',
      type: 'track',
      context: {
        device: { type: 'android' },
        app: { name: 'InitechGlobal', version: '545', namespace: 'com.production.segment' }
      },
      userId: 'testId123'
    })

    const mapping = { event: 'LaunchAPP' }

    beforeEach(() => {
      nock.cleanAll()
      testDestination = createTestIntegration(Definition)
    })

    it.each([0, 20001, 40050])('should succeed when TikTok returns success code %i', async (code) => {
      nock('https://business-api.tiktok.com/open_api/v1.3/event/track/')
        .post('/')
        .reply(200, { code, message: 'OK', request_id: 'req1', data: {} })

      const responses = await testDestination.testAction('reportAppEvent', {
        event,
        settings,
        useDefaultMappings: true,
        mapping
      })

      expect(responses[0].status).toBe(200)
    })

    it.each([
      [40001, 'No permission', 'InvalidAuthenticationError', 401],
      [40102, 'Access token expired', 'InvalidAuthenticationError', 401],
      [40104, 'Access token empty', 'InvalidAuthenticationError', 401],
      [40105, 'Invalid access token', 'InvalidAuthenticationError', 401],
      [40106, 'Core user invalid', 'InvalidAuthenticationError', 401],
      [40119, 'Different company', 'InvalidAuthenticationError', 401],
      [40016, 'Requests made too frequently', 'RetryableError', 429],
      [40100, 'Requests made too frequently', 'RetryableError', 429],
      [40132, 'Requests made too frequently', 'RetryableError', 429],
      [40133, 'Requests made too frequently', 'RetryableError', 429],
      [50000, 'System error', 'RetryableError', 500],
      [50002, 'Error processing request', 'RetryableError', 500],
      [51305, 'Satellite service error', 'RetryableError', 500],
      [60001, 'System in maintenance', 'RetryableError', 500],
      [40002, 'Invalid param', 'IntegrationError', 400],
      [41002, 'Fields not in use', 'IntegrationError', 400]
    ])(
      'should throw when TikTok returns HTTP 200 with code %i',
      async (code, message, errorName, status) => {
        nock('https://business-api.tiktok.com/open_api/v1.3/event/track/')
          .post('/')
          .reply(200, { code, message, request_id: 'req1', data: {} })

        const error = await testDestination
          .testAction('reportAppEvent', { event, settings, useDefaultMappings: true, mapping })
          .catch((e) => e)

        expect(error.constructor.name).toBe(errorName)
        expect(error.message).toBe(`TikTok error ${code}: ${message}`)
        expect(error.status).toBe(status)
      }
    )

    it('should throw an allowlist error when TikTok returns code 40118', async () => {
      nock('https://business-api.tiktok.com/open_api/v1.3/event/track/')
        .post('/')
        .reply(200, { code: 40118, message: 'Not on the allowlist', request_id: 'req1', data: {} })

      const error = await testDestination
        .testAction('reportAppEvent', { event, settings, useDefaultMappings: true, mapping })
        .catch((e) => e)

      expect(error.constructor.name).toBe('IntegrationError')
      expect(error.message).toBe(
        'TikTok App Events is allowlist-only. Contact your TikTok representative to enable it.'
      )
      expect(error.code).toBe('TIKTOK_40118')
      expect(error.status).toBe(400)
    })
  })

  describe('Event name', () => {
    beforeEach(() => {
      nock.cleanAll()
      testDestination = createTestIntegration(Definition)
    })

    it('should send a custom event name', async () => {
      const event = createTestEvent({
        timestamp: timestamp,
        event: 'Level Completed',
        messageId: 'corey123',
        type: 'track',
        properties: {},
        context: {
          device: { type: 'android' },
          app: { name: 'InitechGlobal', version: '545', namespace: 'com.production.segment' }
        },
        userId: 'testId123'
      })

      nock('https://business-api.tiktok.com/open_api/v1.3/event/track/').post('/').reply(200, { code: 0 })

      const responses = await testDestination.testAction('reportAppEvent', {
        event,
        settings,
        useDefaultMappings: true,
        mapping: { event: { '@path': '$.event' } }
      })

      expect(responses[0].status).toBe(200)
      expect((responses[0].options.json as { data: { event: string }[] }).data[0].event).toBe('Level Completed')
    })

    it('should list the TikTok App Standard Events as event name choices', async () => {
      const response = await testDestination.testDynamicField('reportAppEvent', 'event', {
        settings,
        payload: {}
      })

      expect(response?.choices).toHaveLength(27)
      expect(response?.choices).toContainEqual({ label: 'Purchase', value: 'Purchase' })
      expect(response?.choices).toContainEqual({ label: 'LaunchAPP', value: 'LaunchAPP' })
    })
  })

  describe('Order, shop and customer type', () => {
    beforeEach(() => {
      nock.cleanAll()
      testDestination = createTestIntegration(Definition)
    })

    const sendWithProps = async (properties: Record<string, unknown>, customerType?: string) => {
      const event = createTestEvent({
        timestamp: timestamp,
        event: 'Order Completed',
        messageId: 'corey123',
        type: 'track',
        properties,
        context: {
          device: { type: 'android' },
          app: { name: 'InitechGlobal', version: '545', namespace: 'com.production.segment' }
        },
        userId: 'testId123'
      })

      nock('https://business-api.tiktok.com/open_api/v1.3/event/track/').post('/').reply(200, { code: 0 })

      const responses = await testDestination.testAction('reportAppEvent', {
        event,
        settings,
        useDefaultMappings: true,
        mapping: { event: 'Purchase', ...(customerType !== undefined ? { customer_type: customerType } : {}) }
      })

      return (responses[0].options.json as { data: { properties: Record<string, unknown> }[] }).data[0].properties
    }

    it('should send order_id, shop_id and customer_type', async () => {
      const props = await sendWithProps({ order_id: 'ord_123', shop_id: 'shop_1' }, ' New ')
      expect(props.order_id).toBe('ord_123')
      expect(props.shop_id).toBe('shop_1')
      expect(props.customer_type).toBe('new')
    })

    it('should trim and uppercase currency', async () => {
      const props = await sendWithProps({ currency: ' usd ' })
      expect(props.currency).toBe('USD')
    })

    it('should not send an invalid customer_type', async () => {
      const props = await sendWithProps({}, 'loyal')
      expect(props.customer_type).toBeUndefined()
      expect(props.order_id).toBeUndefined()
      expect(props.shop_id).toBeUndefined()
    })
  })

  describe('Mobile App ID', () => {
    beforeEach(() => {
      nock.cleanAll()
      testDestination = createTestIntegration(Definition)
    })

    const sendWithApp = async (deviceType: string | undefined, app: Record<string, unknown>) => {
      const event = createTestEvent({
        timestamp: timestamp,
        event: 'Purchase',
        messageId: 'corey123',
        type: 'track',
        properties: {},
        context: {
          device: deviceType ? { type: deviceType } : {},
          app: { name: 'InitechGlobal', version: '545', namespace: 'com.production.segment' }
        },
        userId: 'testId123'
      })

      nock('https://business-api.tiktok.com/open_api/v1.3/event/track/').post('/').reply(200, { code: 0 })

      const responses = await testDestination.testAction('reportAppEvent', {
        event,
        settings,
        useDefaultMappings: true,
        mapping: { event: 'Purchase', app }
      })

      return (responses[0].options.json as { data: { app: { app_id: string } }[] }).data[0].app.app_id
    }

    const bothIds = {
      android_package_name: { '@path': '$.context.app.namespace' },
      ios_app_store_id: ' 343200656 '
    }

    it('should send the iOS App Store ID for iOS events', async () => {
      expect(await sendWithApp('ios', bothIds)).toBe('343200656')
    })

    it('should send the Android Package Name for Android events', async () => {
      expect(await sendWithApp('android', bothIds)).toBe('com.production.segment')
    })

    it('should throw for iOS events without an iOS App Store ID', async () => {
      await expect(
        sendWithApp('ios', { android_package_name: { '@path': '$.context.app.namespace' } })
      ).rejects.toThrowError('iOS App Store ID is required for iOS events.')
    })

    it('should throw for Android events without an Android Package Name', async () => {
      await expect(sendWithApp('android', { ios_app_store_id: '343200656' })).rejects.toThrowError(
        'Android Package Name is required for Android events.'
      )
    })

    it('should send the only provided ID when the device type is unknown', async () => {
      expect(await sendWithApp(undefined, { ios_app_store_id: '343200656' })).toBe('343200656')
      expect(await sendWithApp(undefined, { android_package_name: 'com.example.app' })).toBe('com.example.app')
    })

    it('should throw when the device type is unknown and both IDs are provided', async () => {
      await expect(sendWithApp(undefined, bothIds)).rejects.toThrowError(
        'Device Type is required when both iOS App Store ID and Android Package Name are provided.'
      )
    })

    it('should throw when both IDs are missing', async () => {
      await expect(sendWithApp('ios', { app_name: 'InitechGlobal' })).rejects.toThrowError(
        'iOS App Store ID is required for iOS events.'
      )
      await expect(sendWithApp(undefined, { app_name: 'InitechGlobal' })).rejects.toThrowError(
        'Either iOS App Store ID or Android Package Name is required.'
      )
    })
  })
})

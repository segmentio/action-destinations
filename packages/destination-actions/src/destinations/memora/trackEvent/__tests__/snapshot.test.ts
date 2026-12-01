import nock from 'nock'
import { createTestEvent, createTestIntegration } from '@segment/actions-core'
import destination from '../../index'

const testDestination = createTestIntegration(destination)

const settings = {
  username: 'test-api-key',
  password: 'test-api-secret',
  twilioAccount: 'AC1234567890',
  producerId: 'events_producer_01k88r4bjje2186b9wkbhh20p5',
  producerWriteKey: 'test-write-key'
}

const onMappingSave = {
  inputs: {},
  outputs: {
    schemaId: 'events_evsch_01k88r4bjje2186b9wkbhh20p5',
    schemaName: 'Product Viewed',
    schemaVersion: 1,
    propertyKeys: JSON.stringify(['productId', 'price']),
    identifierKeys: JSON.stringify(['email', 'userId'])
  }
}

describe('Testing snapshot for actions-memora trackEvent:', () => {
  afterEach(() => nock.cleanAll())

  it('trackEvent action - default mappings', async () => {
    nock(/.*/).persist().post(/.*/).reply(202, {})

    const event = createTestEvent({
      type: 'track',
      event: 'Product Viewed',
      messageId: 'snapshot-message-id',
      anonymousId: 'snapshot-anonymous-id',
      userId: 'snapshot-user-id',
      timestamp: '2026-11-25T10:30:00.123Z',
      context: { traits: { email: 'user@example.com' } },
      properties: { product_id: 'bed-ortho-lg', price: 89.99 }
    })

    const responses = await testDestination.testAction('trackEvent', {
      event,
      settings,
      useDefaultMappings: true,
      mapping: {
        properties: {
          productId: { '@path': '$.properties.product_id' },
          price: { '@path': '$.properties.price' }
        },
        onMappingSave
      }
    })

    const request = responses[responses.length - 1].request
    expect(JSON.parse(await request.text())).toMatchSnapshot()
    expect(request.headers.get('twilio-write-key')).toBe(settings.producerWriteKey)
  })
})

import nock from 'nock'
import { createTestEvent, createTestIntegration } from '@segment/actions-core'
import Destination from '../index'
import { FERNDESK_URL } from '../constants'

const testDestination = createTestIntegration(Destination)
const settings = { apiKey: 'fd_seg_test' }
const timestamp = '2026-12-16T10:00:00.000Z'
const host = new URL(FERNDESK_URL).origin
const path = new URL(FERNDESK_URL).pathname

describe('Ferndesk (Actions)', () => {
  afterEach(() => nock.cleanAll())

  it('checks the key against Ferndesk', async () => {
    nock(host).get(`${path}/me`).matchHeader('authorization', 'Bearer fd_seg_test').reply(200, {})
    await expect(testDestination.testAuthentication(settings)).resolves.not.toThrow()
  })

  it('refuses a key Ferndesk does not know', async () => {
    nock(host).get(`${path}/me`).reply(401, {})
    await expect(testDestination.testAuthentication(settings)).rejects.toThrow()
  })

  it('sends identify with the email among the traits', async () => {
    nock(host).post(path).reply(200, { received: 1, applied: 1, skipped: 0 })
    const responses = await testDestination.testAction('identifyContact', {
      settings,
      event: createTestEvent({
        type: 'identify',
        userId: 'u1',
        messageId: 'm1',
        timestamp,
        traits: { email: 'chloe@atelier.example', plan: 'Growth' }
      }),
      useDefaultMappings: true
    })
    expect((responses[0].options.headers as unknown as Headers).get('authorization')).toBe('Bearer fd_seg_test')
    expect(responses[0].options.json).toEqual({
      type: 'identify',
      userId: 'u1',
      messageId: 'm1',
      timestamp,
      traits: { email: 'chloe@atelier.example', plan: 'Growth' }
    })
  })

  it('sends track with its properties', async () => {
    nock(host).post(path).reply(200, {})
    const responses = await testDestination.testAction('trackEvent', {
      settings,
      event: createTestEvent({
        type: 'track',
        userId: 'u1',
        messageId: 'm2',
        timestamp,
        event: 'CSV Export Failed',
        properties: { rows: 184000 }
      }),
      useDefaultMappings: true
    })
    expect(responses[0].options.json).toEqual({
      type: 'track',
      userId: 'u1',
      messageId: 'm2',
      timestamp,
      event: 'CSV Export Failed',
      properties: { rows: 184000 }
    })
  })

  it('sends group with the company name', async () => {
    nock(host).post(path).reply(200, {})
    const responses = await testDestination.testAction('identifyCompany', {
      settings,
      event: createTestEvent({
        type: 'group',
        userId: 'u1',
        groupId: 'org_atelier',
        messageId: 'm3',
        timestamp,
        traits: { name: 'Atelier Studio', employees: 40 }
      }),
      useDefaultMappings: true
    })
    expect(responses[0].options.json).toEqual({
      type: 'group',
      userId: 'u1',
      messageId: 'm3',
      timestamp,
      groupId: 'org_atelier',
      traits: { name: 'Atelier Studio', employees: 40 }
    })
  })

  it('sends a batch of track calls as one array', async () => {
    nock(host).post(path).reply(200, {})
    const events = ['A', 'B'].map((name, i) =>
      createTestEvent({ type: 'track', userId: 'u1', messageId: `b${i}`, timestamp, event: name, properties: {} })
    )
    const responses = await testDestination.testBatchAction('trackEvent', {
      settings,
      events,
      useDefaultMappings: true
    })
    expect(responses[0].options.json).toHaveLength(2)
  })

  it('surfaces a refused key on a call', async () => {
    nock(host).post(path).reply(401, {})
    await expect(
      testDestination.testAction('trackEvent', {
        settings,
        event: createTestEvent({ type: 'track', userId: 'u1', messageId: 'm4', timestamp, event: 'X' }),
        useDefaultMappings: true
      })
    ).rejects.toThrow()
  })
})

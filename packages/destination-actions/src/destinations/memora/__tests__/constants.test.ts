import { getEventsBaseUrl, getMemoryBaseUrl } from '../constants'

describe('Twilio environment', () => {
  const original = process.env.ACTIONS_MEMORA_ENV
  afterEach(() => {
    if (original === undefined) delete process.env.ACTIONS_MEMORA_ENV
    else process.env.ACTIONS_MEMORA_ENV = original
  })

  it('defaults to stage and lets the setting pick dev', () => {
    process.env.ACTIONS_MEMORA_ENV = 'stage'
    expect(getMemoryBaseUrl({})).toBe('https://memory.stage.twilio.com')
    expect(getMemoryBaseUrl({ twilioEnvironment: 'dev' })).toBe('https://memory.dev.twilio.com')
    expect(getEventsBaseUrl({ twilioEnvironment: 'dev' })).toBe('https://instrumentation.dev.twilio.com')
  })

  it('ignores the setting in production', () => {
    process.env.ACTIONS_MEMORA_ENV = 'production'
    expect(getMemoryBaseUrl({ twilioEnvironment: 'dev' })).toBe('https://memory.twilio.com')
    expect(getEventsBaseUrl({ twilioEnvironment: 'dev' })).toBe('https://instrumentation.twilio.com')
  })
})

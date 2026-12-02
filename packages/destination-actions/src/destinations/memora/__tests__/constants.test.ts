const ENV_VARS = ['ACTIONS_MEMORA_ENV', 'ACTIONS_BEHAVIORAL_EVENTS_ENV'] as const
type EnvVar = typeof ENV_VARS[number]

describe('Memora base URLs', () => {
  const original = Object.fromEntries(ENV_VARS.map((name) => [name, process.env[name]]))

  afterEach(() => {
    for (const name of ENV_VARS) {
      if (original[name] === undefined) delete process.env[name]
      else process.env[name] = original[name]
    }
    jest.resetModules()
  })

  function load(vars: Partial<Record<EnvVar, string>>) {
    for (const name of ENV_VARS) {
      const value = vars[name]
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
    jest.resetModules()
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('../constants')
  }

  it.each<[string | undefined, string]>([
    [undefined, 'https://memory.stage.twilio.com'],
    ['stage', 'https://memory.stage.twilio.com'],
    ['unknown', 'https://memory.stage.twilio.com'],
    ['dev', 'https://memory.dev.twilio.com'],
    ['production', 'https://memory.twilio.com']
  ])('ACTIONS_MEMORA_ENV=%s', (env: string | undefined, memoryUrl: string) => {
    expect(load({ ACTIONS_MEMORA_ENV: env }).BASE_URL).toBe(memoryUrl)
  })

  it.each<[string | undefined, string]>([
    [undefined, 'https://instrumentation.dev.twilio.com'],
    ['development', 'https://instrumentation.dev.twilio.com'],
    ['unknown', 'https://instrumentation.dev.twilio.com'],
    ['staging', 'https://instrumentation.stage.twilio.com'],
    ['production', 'https://instrumentation.twilio.com']
  ])('ACTIONS_BEHAVIORAL_EVENTS_ENV=%s', (env: string | undefined, eventsUrl: string) => {
    expect(load({ ACTIONS_BEHAVIORAL_EVENTS_ENV: env }).EVENTS_BASE_URL).toBe(eventsUrl)
  })

  it('keeps the two variables independent', () => {
    const constants = load({ ACTIONS_MEMORA_ENV: 'production', ACTIONS_BEHAVIORAL_EVENTS_ENV: 'dev' })
    expect(constants.BASE_URL).toBe('https://memory.twilio.com')
    expect(constants.EVENTS_BASE_URL).toBe('https://instrumentation.dev.twilio.com')
  })
})

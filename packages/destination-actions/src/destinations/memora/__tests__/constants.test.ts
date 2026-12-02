describe('Memora Events base URL', () => {
  const original = process.env.ACTIONS_BEHAVIORAL_EVENTS_ENV

  afterEach(() => {
    if (original === undefined) delete process.env.ACTIONS_BEHAVIORAL_EVENTS_ENV
    else process.env.ACTIONS_BEHAVIORAL_EVENTS_ENV = original
    jest.resetModules()
  })

  function load(env: string | undefined) {
    if (env === undefined) delete process.env.ACTIONS_BEHAVIORAL_EVENTS_ENV
    else process.env.ACTIONS_BEHAVIORAL_EVENTS_ENV = env
    jest.resetModules()
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('../constants')
  }

  it.each<[string | undefined, string]>([
    [undefined, 'https://instrumentation.dev.twilio.com'],
    ['development', 'https://instrumentation.dev.twilio.com'],
    ['unknown', 'https://instrumentation.dev.twilio.com'],
    ['staging', 'https://instrumentation.stage.twilio.com'],
    ['production', 'https://instrumentation.twilio.com']
  ])('ACTIONS_BEHAVIORAL_EVENTS_ENV=%s', (env: string | undefined, eventsUrl: string) => {
    expect(load(env).EVENTS_BASE_URL).toBe(eventsUrl)
  })

  it('does not change the Memory base URL', () => {
    const before = load(undefined).BASE_URL
    expect(load('production').BASE_URL).toBe(before)
  })
})

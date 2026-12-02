import type { Settings } from './generated-types'

type TwilioEnvironment = 'dev' | 'stage' | 'production'

const HOSTS: Record<TwilioEnvironment, { memory: string; events: string }> = {
  dev: { memory: 'https://memory.dev.twilio.com', events: 'https://instrumentation.dev.twilio.com' },
  stage: { memory: 'https://memory.stage.twilio.com', events: 'https://instrumentation.stage.twilio.com' },
  production: { memory: 'https://memory.twilio.com', events: 'https://instrumentation.twilio.com' }
}

/**
 * Production deployments always use production. Elsewhere the Twilio Environment setting wins,
 * falling back to ACTIONS_MEMORA_ENV ('dev', otherwise stage).
 */
export function getTwilioEnvironment(settings?: Pick<Settings, 'twilioEnvironment'>): TwilioEnvironment {
  const deployment = process.env.ACTIONS_MEMORA_ENV
  if (deployment === 'production') return 'production'
  const chosen = settings?.twilioEnvironment
  if (chosen && chosen in HOSTS) return chosen as TwilioEnvironment
  return deployment === 'dev' ? 'dev' : 'stage'
}

export const getMemoryBaseUrl = (settings?: Pick<Settings, 'twilioEnvironment'>) =>
  HOSTS[getTwilioEnvironment(settings)].memory

export const getEventsBaseUrl = (settings?: Pick<Settings, 'twilioEnvironment'>) =>
  HOSTS[getTwilioEnvironment(settings)].events

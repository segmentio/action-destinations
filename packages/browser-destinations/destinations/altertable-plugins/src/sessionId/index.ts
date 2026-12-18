import type { BrowserActionDefinition } from '@segment/browser-destination-runtime/types'
import type { Settings } from '../generated-types'
import type { Payload } from './generated-types'
import { UniversalStorage } from '@segment/analytics-next'
import { integrationName, sessionIdIntegrationFieldName, storageFallback } from '../constants'
import { resolveSessionId } from './functions'

const action: BrowserActionDefinition<Settings, unknown, Payload> = {
  title: 'Session Plugin',
  description:
    'Generates a session ID and attaches it to every Altertable browser event. A new session starts after 30 minutes without events.',
  platform: 'web',
  defaultSubscription: 'type = "track" or type = "identify" or type = "page" or type = "group" or type = "alias"',
  fields: {},
  lifecycleHook: 'enrichment',
  perform: (_, { context, analytics }) => {
    const storage = (analytics.storage as UniversalStorage<Record<string, string>>) ?? storageFallback
    const sessionId = resolveSessionId(storage, new Date())

    const existing = context.event.integrations?.[integrationName]
    if (existing !== false && (context.event.integrations?.All !== false || existing)) {
      context.updateEvent(`integrations.${integrationName}`, {
        ...(existing && typeof existing === 'object' ? existing : {}),
        [sessionIdIntegrationFieldName]: sessionId
      })
    }

    return
  }
}

export default action

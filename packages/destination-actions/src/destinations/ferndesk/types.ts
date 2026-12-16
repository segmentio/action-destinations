export type FerndeskCall =
  | { type: 'identify'; userId: string; messageId: string; timestamp: string; traits: Record<string, unknown> }
  | {
      type: 'track'
      userId: string
      messageId: string
      timestamp: string
      event: string
      properties: Record<string, unknown>
    }
  | {
      type: 'group'
      userId: string
      messageId: string
      timestamp: string
      groupId: string
      traits: Record<string, unknown>
    }

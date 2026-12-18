import type { SegmentType } from './types'

export const MAX_USERS_PER_REQUEST = 1000

/** Universal Ads validate_email, without the server's control-character strip. A 64-hex hash fails this and is not sent. */
export const EMAIL_PATTERN = /^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$/

export const MAX_AUDIENCE_NAME_LENGTH = 255

export const SEGMENT_TYPE_EMAIL: SegmentType = 'email'

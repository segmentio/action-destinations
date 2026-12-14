export const PIPEDRIVE_API_V2_PERSON_FLAG = 'actions-pipedrive-api-v2-person'

export function usePersonApiV2(features?: Record<string, boolean>): boolean {
  return features?.[PIPEDRIVE_API_V2_PERSON_FLAG] === true
}

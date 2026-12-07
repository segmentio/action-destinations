export const PIPEDRIVE_API_V2_FLAG = 'actions-pipedrive-api-v2'

export function useApiV2(features?: Record<string, boolean>): boolean {
  return features?.[PIPEDRIVE_API_V2_FLAG] === true
}

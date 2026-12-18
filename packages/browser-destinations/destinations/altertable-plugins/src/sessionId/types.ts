export interface SessionStorage {
  get: (key: string) => unknown
  set: (key: string, value: string) => unknown
}

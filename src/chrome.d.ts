interface TabInfo {
  id?: number
  url?: string
}
declare const chrome: {
  tabs: {
    query(o: { active: true; currentWindow: true }): Promise<TabInfo[]>
    create(o: { url: string }): Promise<unknown>
  }
  runtime: { getURL(s: string): string }
  scripting: {
    executeScript<T>(o: { target: { tabId: number }; func: () => T }): Promise<{ result?: T }[]>
  }
  storage: {
    session: {
      set(o: Record<string, unknown>): Promise<void>
      get(keys: string[]): Promise<import('./common.ts').Shelf>
      remove(keys: string[]): Promise<void>
    }
  }
}
declare const SAMPLE_GZ: string
declare const WORKER: string

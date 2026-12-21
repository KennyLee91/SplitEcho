import { compare, type Row } from './engine.ts'

self.onmessage = ({ data }: MessageEvent<{ train: Row[]; test: Row[] }>) => {
  try {
    const result = compare(data.train, data.test)
    self.postMessage({ result })
  } catch (e) {
    self.postMessage({ error: e instanceof Error ? e.message : 'WORKER' })
  }
}

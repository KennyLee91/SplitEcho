import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rawFile } from '../src/capture.ts'

test('optional public file read uses a fixed origin, never the tab query or fragment', () => {
  const expected = {
    name: 'train v2.csv',
    url: 'https://raw.githubusercontent.com/org/repo/main/data/train%20v2.csv',
  }
  assert.deepEqual(
    rawFile('https://github.com/org/repo/blob/main/data/train%20v2.csv?plain=1#L2'),
    expected
  )
  for (const url of [
    'https://github.com/org/repo/issues/3',
    'https://github.com.example.com/org/repo/blob/main/data.csv',
    'https://github.com/org/repo/blob/main/private.pdf',
    'https://github.com/org/repo/blob/main/bad%xy.csv',
    'about:blank',
    'http://github.com/org/repo/blob/main/file.txt',
    'https://a:b@github.com/org/repo/blob/main/data.tsv',
    'https://github.com/org/repo/tree/main/list.csv',
    'https://github.com/org/repo/blob/main/page.xml',
  ]) {
    assert.equal(rawFile(url), undefined)
  }
})

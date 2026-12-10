import assert from 'node:assert/strict'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { buffer } from 'node:stream/consumers'
import { test } from 'node:test'
import { crc32 } from 'node:zlib'
import { zipFiles } from '../src/zip.js'

test('zips files with the announced length and readable central directory', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'zip-'))
  const files = [
    { name: 'Artiste - Album/01 - Été.mp3', data: Buffer.from('a'.repeat(100_000)) },
    { name: 'Artiste - Album/02 - Vide.flac', data: Buffer.alloc(0) },
  ]
  const entries = await Promise.all(
    files.map(async (f, i) => {
      const file = path.join(dir, `${i}`)
      await writeFile(file, f.data)
      return { name: f.name, file, size: f.data.length }
    }),
  )

  const zip = zipFiles(entries)
  const out = await buffer(zip.stream)
  assert.equal(out.length, zip.length)

  const end = out.subarray(out.length - 22)
  assert.equal(end.readUInt32LE(0), 0x06054b50)
  assert.equal(end.readUInt16LE(10), files.length)
  let at = end.readUInt32LE(16)
  for (const f of files) {
    assert.equal(out.readUInt32LE(at), 0x02014b50)
    assert.equal(out.readUInt32LE(at + 16), crc32(f.data))
    const nameLength = out.readUInt16LE(at + 28)
    assert.equal(out.subarray(at + 46, at + 46 + nameLength).toString('utf8'), f.name)
    at += 46 + nameLength
  }
})

test('fails when a file shrank after its size was taken', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'zip-'))
  const file = path.join(dir, 'f')
  await writeFile(file, 'short')
  const zip = zipFiles([{ name: 'f', file, size: 50 }])
  await assert.rejects(buffer(zip.stream), /changed while zipping/)
})

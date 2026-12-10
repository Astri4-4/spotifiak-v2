import { createReadStream } from 'node:fs'
import { Readable } from 'node:stream'
import { crc32 } from 'node:zlib'

export type ZipEntry = { name: string; file: string; size: number }

const LOCAL_HEADER = 30
const DESCRIPTOR = 16
const CENTRAL_HEADER = 46
const END_RECORD = 22
// Bit 3: sizes and CRC follow the data (one pass over each file). Bit 11: UTF-8 names.
const FLAGS = 0x0808
const MAX = 0xffffffff

function dosDateTime(d: Date) {
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
  return { time, date }
}

/**
 * A zip of files stored as they are (audio is already compressed), streamed with its exact
 * length known up front so browsers show download progress.
 * shortcut: no Zip64, so archives over 4 GB are refused; add Zip64 records if albums get that big.
 */
export function zipFiles(entries: ZipEntry[], now = new Date()) {
  const names = entries.map((e) => Buffer.from(e.name, 'utf8'))
  const dataLength = entries.reduce((sum, e, i) => sum + LOCAL_HEADER + names[i].length + e.size + DESCRIPTOR, 0)
  const centralLength = names.reduce((sum, n) => sum + CENTRAL_HEADER + n.length, 0)
  const length = dataLength + centralLength + END_RECORD
  if (length > MAX || entries.length > 0xffff) throw new Error('Archive too large')
  const { time, date } = dosDateTime(now)

  async function* generate() {
    const central: Buffer[] = []
    let offset = 0
    for (const [i, entry] of entries.entries()) {
      const name = names[i]
      const local = Buffer.alloc(LOCAL_HEADER)
      local.writeUInt32LE(0x04034b50, 0)
      local.writeUInt16LE(20, 4)
      local.writeUInt16LE(FLAGS, 6)
      local.writeUInt16LE(0, 8) // stored
      local.writeUInt16LE(time, 10)
      local.writeUInt16LE(date, 12)
      local.writeUInt16LE(name.length, 26)
      yield local
      yield name

      let crc = 0
      let read = 0
      const chunks = entry.size > 0 ? (createReadStream(entry.file, { end: entry.size - 1 }) as AsyncIterable<Buffer>) : []
      for await (const chunk of chunks) {
        crc = crc32(chunk, crc)
        read += chunk.length
        yield chunk
      }
      // The length was announced: a file that shrank since would corrupt the archive.
      if (read !== entry.size) throw new Error(`${entry.file} changed while zipping`)

      const descriptor = Buffer.alloc(DESCRIPTOR)
      descriptor.writeUInt32LE(0x08074b50, 0)
      descriptor.writeUInt32LE(crc, 4)
      descriptor.writeUInt32LE(entry.size, 8)
      descriptor.writeUInt32LE(entry.size, 12)
      yield descriptor

      const header = Buffer.alloc(CENTRAL_HEADER)
      header.writeUInt32LE(0x02014b50, 0)
      header.writeUInt16LE(20, 4)
      header.writeUInt16LE(20, 6)
      header.writeUInt16LE(FLAGS, 8)
      header.writeUInt16LE(0, 10)
      header.writeUInt16LE(time, 12)
      header.writeUInt16LE(date, 14)
      header.writeUInt32LE(crc, 16)
      header.writeUInt32LE(entry.size, 20)
      header.writeUInt32LE(entry.size, 24)
      header.writeUInt16LE(name.length, 28)
      header.writeUInt32LE(offset, 42)
      central.push(header, name)
      offset += LOCAL_HEADER + name.length + entry.size + DESCRIPTOR
    }

    yield* central
    const end = Buffer.alloc(END_RECORD)
    end.writeUInt32LE(0x06054b50, 0)
    end.writeUInt16LE(entries.length, 8)
    end.writeUInt16LE(entries.length, 10)
    end.writeUInt32LE(centralLength, 12)
    end.writeUInt32LE(offset, 16)
    yield end
  }

  return { length, stream: Readable.from(generate()) }
}

import { readFileSync } from 'node:fs'
import { brotliDecompressSync } from 'node:zlib'
import { installNetwork } from '../../src/railmap/core/catalog.ts'
import { installRails } from '../../src/railmap/core/geometry.ts'
import { expand } from '../../src/railmap/core/transfer.ts'

const dir = new URL('../../../backend/app/data/railmap/', import.meta.url)
export const read = (name) => JSON.parse(brotliDecompressSync(readFileSync(new URL(name + '.json.br', dir))))
export const services = () => expand(read('services'))
export function load() {
  installNetwork(services())
  installRails(read('tracks'))
}

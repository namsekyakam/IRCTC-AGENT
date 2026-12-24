// Makes the live map's own pictures in public/map-art from Safarnama's 3D models:
// a still from each scenic ride (day and night) and one picture for each type of train.
// Needs Playwright with Chromium. Run: node scripts/map-art.mjs [rides|trains]
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { createRequire } from 'node:module'
import { createServer } from 'vite'

const { chromium } = createRequire(import.meta.url)('playwright')
const root = path.join(import.meta.dirname, '..')
const out = path.join(root, 'public/map-art')
const data = path.join(root, '../backend/app/data/railmap')
fs.mkdirSync(out, { recursive: true })
const only = process.argv[2]
const save = (name, url) => {
  const file = Buffer.from(url.split(',')[1], 'base64')
  fs.writeFileSync(path.join(out, name + '.webp'), file)
  console.log(name, Math.round(file.length / 1024) + ' kB')
}

const server = await createServer({ root, logLevel: 'error', server: { port: only === 'trains' ? 5288 : 5287 } })
await server.listen()
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
async function open(url) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 640 } })
  await page.route('**/api/railmap/**', (r) => {
    const name = r.request().url().match(/([a-z0-9-]+)\.json/)[1]
    const body = zlib.brotliDecompressSync(fs.readFileSync(path.join(data, name + '.json.br')))
    return r.fulfill({ contentType: 'application/json', body })
  })
  await page.route(/lokox\.devh\.in/, (r) => r.abort())
  await page.goto(server.resolvedUrls.local[0].slice(0, -1) + url)
  return page
}

if (only !== 'rides') {
  const page = await open('/robots.txt')
  await page.setContent('<canvas></canvas>')
  const pictures = await page.evaluate(async () => {
    const T = await import('/@id/three')
    const { consist } = await import('/src/railmap/render/rollingStock.ts')
    const { loadRailmap } = await import('/src/railmap/data.ts')
    const { numbered, unitArt, groups } = await import('/src/railmap/core/catalog.ts')
    await loadRailmap()
    const all = [...numbered.values()]
    // One well known train for each colour on the map.
    const liked = ['22436', '12951', '12002', '12627', '', '90007', '', '']
    const made = []
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
    renderer.setSize(792, 468, false)
    for (let g = 0; g < groups.length; g++) {
      const train = numbered.get(liked[g]) ??
        all.find((t) => g === 4 && t.motionClass === 'MEMU') ?? all.find((t) => unitArt(t) === g)
      const scene = new T.Scene()
      const { group, offsets } = consist(train, false)
      group.children.forEach((car, i) => (car.position.y = -offsets[i]))
      while (group.children.length > 3) group.remove(group.children.at(-1))
      scene.add(group)
      const camera = new T.PerspectiveCamera(17, 792 / 468, 1, 400)
      camera.up.set(0, 0, 1)
      camera.position.set(-22, 38, 7.5)
      camera.lookAt(0.2, 5.2, 2.1)
      renderer.render(scene, camera)
      const small = document.createElement('canvas')
      small.width = 396
      small.height = 234
      small.getContext('2d').drawImage(renderer.domElement, 166, 20, 626, 370, 0, 0, 396, 234)
      made.push(small.toDataURL('image/webp', 0.86))
    }
    return made
  })
  pictures.forEach((url, i) => save('train-' + i, url))
}

if (only !== 'trains') {
  const views = { chenab: 'front', pamban: 'orbit', mandovi: 'orbit', vasai: 'front', kaveri: 'orbit' }
  for (const [slug, camera] of Object.entries(views))
    for (const light of ['day', 'night']) {
      const page = await open(`/?page=map&ride=${slug}&light=${light}&camera=${camera}`)
      await page.addStyleTag({ content: '.radar > :not(canvas) { visibility: hidden !important }' })
      await page.waitForSelector('canvas.journey-world', { state: 'attached', timeout: 60000 })
      await page.waitForFunction(() => !document.querySelector('.journey-intro'), null, { timeout: 90000 })
      // Let the scenery, satellite ground and clouds arrive, and the train reach the middle.
      await page.waitForTimeout(9000)
      const shot = await page.screenshot({ type: 'png' })
      const url = await page.evaluate(async (src) => {
        const img = new Image()
        img.src = src
        await img.decode()
        const c = document.createElement('canvas')
        c.width = 1080
        c.height = 480
        c.getContext('2d').drawImage(img, 0, 0, 1080, 480)
        return c.toDataURL('image/webp', 0.78)
      }, 'data:image/png;base64,' + shot.toString('base64'))
      save(slug + (light === 'night' ? '-night' : ''), url)
      await page.close()
    }
}
await browser.close()
await server.close()

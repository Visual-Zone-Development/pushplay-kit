// Phones as cameras, end to end: a TV page with a party on the camera layout and party-camera.js,
// and two phones (two headless Chromiums, each with a fake webcam showing a person) joining through
// the local relay and its real join page. Each phone asks first, tracks the body on the phone with
// the pose files the local relay serves, and the TV gets each player's body points.
//
// Needs the pose files (fetched once into the local relay's cache) and MediaPipe's sample photo of
// a person; offline, the test is skipped with a note.
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { chromium } from 'playwright'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { brand } from './config.mjs'

const dir = join(import.meta.dirname, '../dist/phone-camera-test')
mkdirSync(dir, { recursive: true })
const fill = (from) => readFileSync(join(import.meta.dirname, 'templates', from), 'utf8').replaceAll('{{SLUG}}', brand.slug)
writeFileSync(join(dir, 'net.js'), fill('online/net.js'))
for (const f of ['party.js', 'controller.js', 'controller-layouts.js']) writeFileSync(join(dir, f), fill(`party/${f}`))
writeFileSync(join(dir, 'party-camera.js'), fill('party-camera/party-camera.js'))
// The smallest phone-camera party game.
writeFileSync(
  join(dir, 'index.html'),
  `<!doctype html><script type="module">
    import { createParty } from './party.js'
    import { createPartyCamera } from './party-camera.js'
    const party = createParty({ minPlayers: 1, controls: { layout: 'camera', game: 'Pose Party', prompt: 'Strike a pose!' } })
    const cams = createPartyCamera(party, { staleAfter: 5 }) // a build box tracks a few times a second, not 30
    window.__cams = cams
    party.open()
    let last = performance.now()
    const tick = () => {
      const now = performance.now()
      party.update()
      cams.update((now - last) / 1000)
      last = now
      requestAnimationFrame(tick)
    }
    tick()
  </script>`
)

const PHOTO = { url: 'https://storage.googleapis.com/mediapipe-assets/pose.jpg', sha256: 'c8a830ed683c0276d713dd5aeda28f415f10cd6291972084a40d0d8b934ed62b' }

let relay
let server
let url
let skip = ''
const browsers = []
const videos = {}

/** A Y4M video (what Chromium's fake webcam plays) of the photo, 640×480, optionally mirrored. */
async function photoVideo(browser, jpg, mirror) {
  const page = await browser.newPage()
  const rgba = await page.evaluate(
    async ([b64, flip]) => {
      const img = new Image()
      img.src = `data:image/jpeg;base64,${b64}`
      await img.decode()
      const c = document.createElement('canvas')
      c.width = 640
      c.height = 480
      const ctx = c.getContext('2d')
      // Cover the frame, as a camera picture would.
      const s = Math.max(640 / img.width, 480 / img.height)
      if (flip) ctx.setTransform(-1, 0, 0, 1, 640, 0)
      ctx.drawImage(img, (640 - img.width * s) / 2, (480 - img.height * s) / 2, img.width * s, img.height * s)
      return Array.from(ctx.getImageData(0, 0, 640, 480).data)
    },
    [jpg.toString('base64'), mirror]
  )
  await page.close()
  const w = 640
  const h = 480
  const y = Buffer.alloc(w * h)
  const u = Buffer.alloc((w / 2) * (h / 2))
  const v = Buffer.alloc((w / 2) * (h / 2))
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const k = (j * w + i) * 4
      const [r, g, b] = [rgba[k], rgba[k + 1], rgba[k + 2]]
      y[j * w + i] = Math.round(0.257 * r + 0.504 * g + 0.098 * b + 16)
      if (j % 2 === 0 && i % 2 === 0) {
        const c = (j / 2) * (w / 2) + i / 2
        u[c] = Math.round(-0.148 * r - 0.291 * g + 0.439 * b + 128)
        v[c] = Math.round(0.439 * r - 0.368 * g - 0.071 * b + 128)
      }
    }
  const frame = Buffer.concat([Buffer.from('FRAME\n'), y, u, v])
  return Buffer.concat([Buffer.from(`YUV4MPEG2 W${w} H${h} F30:1 Ip A1:1 C420jpeg\n`), ...Array(30).fill(frame)])
}

beforeAll(async () => {
  const { startLocalRelay, POSE_DIR } = await import('./local-relay.mjs')
  const { poseFiles } = await import('./relay-pose.mjs')
  try {
    await poseFiles(POSE_DIR, { log: {} }).ready()
    const photoFile = join(POSE_DIR, 'test-person.jpg')
    if (!existsSync(photoFile)) {
      const res = await fetch(PHOTO.url)
      const jpg = Buffer.from(await res.arrayBuffer())
      if (createHash('sha256').update(jpg).digest('hex') !== PHOTO.sha256) throw new Error('the sample photo changed')
      writeFileSync(photoFile, jpg)
    }
    const maker = await chromium.launch({ executablePath: process.env.KIT_BROWSER || undefined })
    const jpg = readFileSync(photoFile)
    for (const [name, mirror] of [['ana', false], ['ben', true]]) {
      videos[name] = join(dir, `${name}.y4m`)
      writeFileSync(videos[name], await photoVideo(maker, jpg, mirror))
    }
    await maker.close()
  } catch (err) {
    skip = `body tracking files or the sample photo couldn't be fetched (${err.message ?? err})`
    return
  }
  relay = await startLocalRelay()
  server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname
    if (path === '/__net.json') return res.end(JSON.stringify({ url: relay.url }))
    const file = join(dir, path === '/' ? 'index.html' : path)
    if (!existsSync(file)) return res.writeHead(404).end()
    res.writeHead(200, { 'content-type': extname(file) === '.js' ? 'text/javascript' : 'text/html' }).end(readFileSync(file))
  }).listen(0)
  await new Promise((r) => server.on('listening', r))
  url = `http://127.0.0.1:${server.address().port}/`
}, 180_000)
afterAll(async () => {
  for (const b of browsers) await b.close()
  server?.close()
  await relay?.close()
})

/** A phone with its own browser and fake webcam, joined to the party as `name`. */
async function phone(code, name, video) {
  const browser = await chromium.launch({
    executablePath: process.env.KIT_BROWSER || undefined,
    // A fake webcam playing the photo, the camera prompt answered yes, and no graphics chip (body
    // tracking falls back to the processor, as on a phone without WebGL 2).
    args: ['--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${video}`, '--use-fake-ui-for-media-stream', '--disable-gpu']
  })
  browsers.push(browser)
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage()
  const hosts = new Set()
  page.on('request', (r) => hosts.add(new URL(r.url()).origin))
  await page.goto(`${relay.joinBase}/j/${code}`)
  await page.fill('#name', name)
  await page.click('#go')
  const frame = () => page.frames().find((f) => f.url().endsWith('/frame.html'))
  await expect.poll(async () => frame()?.evaluate(() => document.querySelector('#pp')?.dataset.layout), { timeout: 15_000 }).toBe('camera')
  return { page, frame, hosts }
}

describe('phones as cameras', () => {
  it('tracks two players, each on their own phone, on the TV: body points only, from the relay alone', async (ctx) => {
    if (skip) return ctx.skip(skip)
    const tvBrowser = await chromium.launch({ executablePath: process.env.KIT_BROWSER || undefined })
    browsers.push(tvBrowser)
    const tv = await tvBrowser.newPage()
    await tv.goto(url)
    await expect.poll(() => tv.evaluate(() => window.__kitParty?.code), { timeout: 10_000 }).toBeTruthy()
    const code = await tv.evaluate(() => window.__kitParty.code)

    const ana = await phone(code, 'Ana', videos.ana)
    const ben = await phone(code, 'Ben', videos.ben)
    const ids = await tv.evaluate(() => Object.fromEntries(window.__kitParty.players.map((p) => [p.name, p.id])))

    for (const p of [ana, ben]) {
      // The join page asks first, in plain words, naming the game; nothing starts before Turn on camera.
      await p.page.locator('#cam-ask').waitFor({ state: 'visible', timeout: 10_000 })
      expect(await p.page.locator('#cam-ask').textContent()).toContain('The video stays on this phone')
      expect(await p.page.locator('#cam-ask-lede').textContent()).toBe("Pose Party watches you move with this phone's camera.")
      expect(await p.frame().evaluate(() => window.controller.camera.state)).toBe('ask')
      await p.page.click('#cam-yes')
    }
    const cam = (id, expr) => tv.evaluate(([i, e]) => new Function('c', `return ${e}`)(window.__cams.of(i)), [id, expr])
    // Loading the model on the processor takes a few seconds here.
    for (const id of [ids.Ana, ids.Ben]) await expect.poll(() => cam(id, 'c && c.person.seen'), { timeout: 60_000, intervals: [500] }).toBe(true)
    /** What the TV has from one phone, read at once. */
    const read = (id) => cam(id, '({ status: c.status, seen: c.person.seen, points: c.person.landmarks?.length, hands: c.hands.every((h) => h.seen), aspect: c.aspect, nose: c.person.landmarks?.[0].x, clock: c.clockOff !== null })')
    // A slow build box sometimes misses the body for a moment, and the TV rightly drops it after
    // 0.3 s without one: wait for a reading that has the body, rather than reading once.
    const seen = async (id) => {
      let got
      await expect.poll(async () => (got = await read(id)).seen && got.points === 33, { timeout: 30_000, intervals: [250] }).toBe(true)
      return got
    }

    for (const [p, id] of [[ana, ids.Ana], [ben, ids.Ben]]) {
      const got = await seen(id)
      expect(got).toMatchObject({ status: 'ready', seen: true, points: 33, hands: true, clock: true })
      expect(got.aspect).toBeCloseTo(4 / 3, 2)
      // The phone screen hears how it's going, and shows the preview's skeleton.
      await expect.poll(() => p.frame().evaluate(() => [window.controller.camera.state, window.controller.camera.seen]), { timeout: 5000 }).toEqual(['on', true])
      expect(await p.page.locator('#cam').isVisible()).toBe(true)
      // The phone screen fills the space under the preview (an iframe keeps 150px unless sized outright).
      const fit = await p.page.evaluate(() => {
        const stage = document.getElementById('stage').getBoundingClientRect()
        const cam = document.getElementById('cam').getBoundingClientRect()
        const frame = document.querySelector('#stage iframe').getBoundingClientRect()
        return { gap: Math.round(stage.bottom - frame.bottom), top: Math.round(frame.top - cam.bottom), height: Math.round(frame.height) }
      })
      expect(fit.gap).toBe(0)
      expect(Math.abs(fit.top)).toBeLessThanOrEqual(1)
      expect(fit.height).toBeGreaterThan(300)
      // Everything the phone fetched came from the relay: no model or WebAssembly from another host.
      expect([...p.hosts].filter((h) => h !== relay.joinBase && !h.startsWith('data:') && !h.startsWith('blob:') && h !== 'null')).toEqual([])
      expect([...p.hosts]).toContain(relay.joinBase)
    }
    // Two players, tracked separately: Ben's phone sees the mirror image of Ana's picture, so his
    // nose is on the other side of the middle.
    const noseA = (await seen(ids.Ana)).nose
    const noseB = (await seen(ids.Ben)).nose
    expect(Math.abs(noseA - (1 - noseB))).toBeLessThan(0.05)
    expect(Math.abs(noseA - noseB)).toBeGreaterThan(0.05)
    // Readings keep coming (slowly on a build box: three browsers share its processor).
    await expect.poll(() => cam(ids.Ana, 'c.stats.rate'), { timeout: 10_000 }).toBeGreaterThan(0)

    // Turning the camera off from the phone screen stops it, and the TV hears.
    await ana.frame().evaluate(() => window.controller.camera.off())
    await expect.poll(() => cam(ids.Ana, 'c.status'), { timeout: 5000 }).toBe('off')
    expect(await cam(ids.Ana, 'c.person.seen')).toBe(false)
    expect(await cam(ids.Ben, 'c.status')).toBe('ready')
  }, 240_000)
})

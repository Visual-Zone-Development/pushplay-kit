// A relay running next to the game, for `npm run dev` and the build check, so online games
// work with no internet. Same room logic as the hosted relay (relay-rooms.mjs is copied from it),
// and the same party join page (relay-shell.mjs, relay-public/), so phones on the same Wi-Fi can
// join a party game in development.
import { existsSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { homedir, networkInterfaces } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { WebSocketServer } from 'ws'

// The hosted relay's room logic and join page, copied here (see the README).
const here = (file) => join(import.meta.dirname, file)
const { Relay } = await import(pathToFileURL(here('relay-rooms.mjs')).href)
const { shellHandler } = await import(pathToFileURL(here('relay-shell.mjs')).href)
const { poseFiles } = await import(pathToFileURL(here('relay-pose.mjs')).href)
const SHELL_DIR = here('relay-public')
const BRAND = JSON.parse(readFileSync(here('brand.json', 'brand.json'), 'utf8'))

/**
 * Which local relay `dev` starts for a game, or null for none. Online games get one on localhost
 * (two browser windows play each other). Party games and games that take phones as controllers
 * (phone-pads.js) get one that also listens on the Wi-Fi, so a real phone can scan the game's QR
 * code and join. `message(joinBase)` is the line `dev` prints once it's up.
 */
export function devRelay(manifest, { phonePads = false } = {}, port = 5174) {
  if (manifest.party || phonePads)
    return {
      lan: true,
      message: (joinBase) =>
        manifest.party
          ? `Local party relay: phones on this Wi-Fi join at ${joinBase} (or scan the QR code in the game's lobby)`
          : `Local phone relay: phones on this Wi-Fi join at ${joinBase} (or scan the QR code on the game's Connect a phone screen)`
    }
  if (manifest.online) return { lan: false, message: () => `Local online relay on ws://localhost:${port} (open the game in two windows to test online play)` }
  return null
}

/**
 * Where the join page's body-tracking files (phone cameras) are kept on this machine: fetched there
 * the first time a phone asks, about 21 MB, then reused by every game (relay-pose.mjs).
 */
export const POSE_DIR = process.env.PUSHPLAY_POSE_DIR || join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'pushplay', 'pose')

/** This machine's address on the local network, for phones on the same Wi-Fi. */
export function lanAddress() {
  for (const list of Object.values(networkInterfaces())) for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) return a.address
  return null
}

/**
 * Start a relay (port 0 = any free port). Tracks the bytes it forwards.
 * `lan: true` also listens on the local network, and party join links point there.
 */
export async function startLocalRelay(port = 0, { lan = false } = {}) {
  const stats = { bytes: 0 }
  const lanIp = lan ? lanAddress() : null
  let base = ''
  const relay = new Relay({ onTraffic: (n) => (stats.bytes += n), joinUrl: (code) => `${base}/j/${code}` })
  const shell = shellHandler(SHELL_DIR, BRAND)
  const pose = poseFiles(POSE_DIR, { log: { info: (m) => console.log(m), warn: (m) => console.warn(m) } })
  const server = createServer(async (req, res) => {
    if (!(await shell(req, res)) && !(await pose.handle(req, res))) res.writeHead(404).end()
  })
  const wss = new WebSocketServer({ server })
  wss.on('connection', (ws, req) => {
    const phone = new URL(req.url, 'http://relay').searchParams.has('party')
    const ip = req.socket.remoteAddress ?? ''
    const client = relay.connect({ send: (t) => ws.send(t), close: (code, reason) => ws.close(code, reason) }, phone ? { phone, ip } : { game: 'local' })
    ws.on('message', (data) => client.receive(data.toString('utf8')))
    ws.on('close', () => client.disconnect())
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, lanIp ? '0.0.0.0' : '127.0.0.1', resolve)
  })
  const actual = server.address().port
  base = `http://${lanIp ?? '127.0.0.1'}:${actual}`
  return {
    url: `ws://127.0.0.1:${actual}/`,
    /** Where phones open the join page. */
    joinBase: base,
    relay,
    stats,
    close: () =>
      new Promise((resolve) => {
        for (const ws of wss.clients) ws.terminate()
        server.close(resolve)
      })
  }
}

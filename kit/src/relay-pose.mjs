// Body tracking for the join page: the pose model and its WebAssembly, served by this relay at
// /pose/<version>/… so a phone that uses its camera for a game never fetches anything from
// another host. They're big (about 21 MB, 9 MB gzipped), so they're loaded only when a game asks
// for a phone's camera, gzipped when the phone accepts it, and cached by the phone for a year
// (the version is in the path; new files get a new version).
//
// The files aren't kept in git. The first time they're needed (at the relay's start, and on any
// request while they're missing), they're downloaded from where they are published: the
// @mediapipe/tasks-vision package from the npm registry, and the lite pose model from MediaPipe's
// model storage, each checked against the SHA-256 below before it's used.
//
// Dependency-free so the build kit's local relay can serve them too (copied as relay-pose.mjs). Copied from the launcher repo's apps/relay/src/pose-files.mjs: change it there first.
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'

export const POSE_VERSION = 'v1'
const NPM_TARBALL = 'https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-1.2.3.tgz'
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task'
const JS = 'text/javascript; charset=utf-8'

/** What the join page loads, by its path under /pose/<version>/. */
export const POSE_FILES = {
  'vision_bundle.mjs': { tar: 'package/vision_bundle.mjs', sha256: 'fb0c02c296f44ce0cc324ba16bd646d8773eb4a7847db4019cc4d0430db7a9b5', type: JS },
  'wasm/vision_wasm_internal.js': { tar: 'package/wasm/vision_wasm_internal.js', sha256: '2aa5fd3fdd3d8208cd7587df0bb19fb6925c4ea16a76dd025aedc1f64d6a6309', type: JS },
  'wasm/vision_wasm_internal.wasm': { tar: 'package/wasm/vision_wasm_internal.wasm', sha256: '225bc06c0f51a9cf31fea0e9e0b0243e9e01fb5ef332cc1a7fa6656dbdfdaabf', type: 'application/wasm' },
  'pose_landmarker_lite.task': { url: MODEL_URL, sha256: '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a', type: 'application/octet-stream' }
}

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex')

/** The files of a .tgz (ustar), by name. Only what's asked for is kept. */
export function untar(tgz, wanted) {
  const tar = gunzipSync(tgz)
  const out = {}
  for (let at = 0; at + 512 <= tar.length; ) {
    const header = tar.subarray(at, at + 512)
    if (header.every((b) => b === 0)) break
    const field = (from, len) => header.subarray(from, from + len).toString('latin1').replace(/\0.*$/s, '')
    const prefix = field(345, 155)
    const name = (prefix ? `${prefix}/` : '') + field(0, 100)
    const size = parseInt(field(124, 12).trim() || '0', 8)
    if (wanted.includes(name)) out[name] = Buffer.from(tar.subarray(at + 512, at + 512 + size))
    at += 512 + Math.ceil(size / 512) * 512
  }
  return out
}

/**
 * The pose files in `dir`, fetched when missing. `handle(req, res)` serves GET /pose/<version>/…
 * and returns false for anything else. `ready()` fetches what's missing (once at a time; a failed
 * fetch is tried again on the next call).
 */
export function poseFiles(dir, { fetch = globalThis.fetch, log = console, files = POSE_FILES, tarball = NPM_TARBALL } = {}) {
  const base = join(dir, POSE_VERSION)
  const memory = new Map() // name → { body, gz }
  let pending = null

  async function have(name) {
    if (memory.has(name)) return true
    try {
      const body = await readFile(join(base, name))
      if (sha256(body) !== files[name].sha256) return false
      memory.set(name, { body, gz: await readFile(join(base, `${name}.gz`)).catch(() => gzipSync(body)) })
      return true
    } catch {
      return false
    }
  }

  async function save(name, body) {
    if (sha256(body) !== files[name].sha256) throw new Error(`${name} didn't match its checksum`)
    const gz = gzipSync(body, { level: 9 })
    const path = join(base, name)
    await mkdir(dirname(path), { recursive: true })
    for (const [file, data] of [[path, body], [`${path}.gz`, gz]]) {
      await writeFile(`${file}.part`, data)
      await rename(`${file}.part`, file)
    }
    memory.set(name, { body, gz })
  }

  async function download(url) {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
    return Buffer.from(await res.arrayBuffer())
  }

  async function fill() {
    const missing = []
    for (const name of Object.keys(files)) if (!(await have(name))) missing.push(name)
    if (!missing.length) return
    log.info?.(`body tracking files: fetching ${missing.join(', ')}`)
    const fromTar = missing.filter((n) => files[n].tar)
    if (fromTar.length) {
      const got = untar(await download(tarball), fromTar.map((n) => files[n].tar))
      for (const n of fromTar) await save(n, got[files[n].tar] ?? Buffer.alloc(0))
    }
    for (const n of missing.filter((n) => files[n].url)) await save(n, await download(files[n].url))
  }

  function ready() {
    pending ??= fill().finally(() => (pending = null))
    return pending
  }

  async function handle(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return false
    const path = new URL(req.url, 'http://pose').pathname
    const prefix = `/pose/${POSE_VERSION}/`
    if (!path.startsWith(prefix)) return false
    const name = path.slice(prefix.length)
    const file = files[name]
    if (!Object.hasOwn(files, name)) {
      res.writeHead(404).end()
      return true
    }
    try {
      if (!(await have(name))) await ready()
    } catch (err) {
      log.warn?.(`body tracking files: ${err.message ?? err}`)
    }
    const got = memory.get(name)
    if (!got) {
      res.writeHead(503, { 'retry-after': '30', 'cache-control': 'no-store' }).end()
      return true
    }
    const gzip = /\bgzip\b/.test(req.headers['accept-encoding'] ?? '')
    const body = gzip ? got.gz : got.body
    res
      .writeHead(200, {
        'content-type': file.type,
        'content-length': String(body.length),
        'cache-control': 'public, max-age=31536000, immutable',
        'x-content-type-options': 'nosniff',
        'cross-origin-resource-policy': 'same-origin',
        vary: 'accept-encoding',
        ...(gzip ? { 'content-encoding': 'gzip' } : {})
      })
      .end(req.method === 'HEAD' ? undefined : body)
    return true
  }

  return { handle, ready, dir: base }
}

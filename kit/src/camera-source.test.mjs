import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { RUNTIME_HEADER } from './config.mjs'
import { validateManifest } from './repo.mjs'

// A game that lists "camera" and "phones" without "camera" plays with the phones' cameras, and the
// launcher never lets it have the device's. One whose own code asks for the device's camera is told.
const WEBCAM = `export async function start() { return navigator.mediaDevices.getUserMedia({ video: true }) }\n`

function game(files, fields = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'kit-cam-'))
  const manifest = { id: 'cam-game', name: 'Cam Game', entry: { web: 'index.html' }, party: true, inputs: ['gamepad', 'phones', 'camera'], ...fields }
  const all = { 'index.html': '<script type="module" src="src/game.js"></script>', 'party-camera.js': `${RUNTIME_HEADER}\n`, 'src/game.js': '', ...files }
  for (const [rel, text] of Object.entries(all)) {
    mkdirSync(join(dir, rel, '..'), { recursive: true })
    writeFileSync(join(dir, rel), text)
  }
  writeFileSync(join(dir, 'pushplay.json'), JSON.stringify(manifest))
  return validateManifest({ id: 'cam-game', dir, manifestPath: join(dir, 'pushplay.json') }, manifest).warnings.join('\n')
}

describe('a phone-camera game that asks for the device’s camera', () => {
  it('is told to say "camera": "both" when its own code calls getUserMedia', () => {
    expect(game({ 'src/webcam.js': WEBCAM })).toMatch(/src\/webcam\.js asks for this device's camera \(getUserMedia\), but .*the launcher never lets the game have it.*"camera": "both"/)
  })

  it('is told as well when it says "camera": "phones"', () => {
    expect(game({ 'src/webcam.js': WEBCAM }, { camera: 'phones' })).toMatch(/"camera": "phones" says the camera is on the players' phones/)
  })

  it('finds the call in a page of its own as well', () => {
    expect(game({ 'index.html': `<script>${WEBCAM}</script>` })).toMatch(/index\.html asks for this device's camera/)
  })

  it('is not told when it says where the camera is', () => {
    expect(game({ 'src/webcam.js': WEBCAM }, { camera: 'both' })).not.toMatch(/getUserMedia/)
    expect(game({ 'src/webcam.js': WEBCAM }, { camera: 'device' })).not.toMatch(/getUserMedia/)
  })

  it('is not told when only the phones film the players', () => {
    expect(game({})).not.toMatch(/getUserMedia/)
  })

  it('ignores built output, bundled libraries and the kit’s own files', () => {
    expect(
      game({
        'dist/assets/index.js': WEBCAM,
        'node_modules/some-lib/index.js': WEBCAM,
        'public/mediapipe/wasm/vision_wasm_internal.js': WEBCAM,
        'src/party-camera.js': `${RUNTIME_HEADER}\n${WEBCAM}`
      })
    ).not.toMatch(/getUserMedia/)
  })
})

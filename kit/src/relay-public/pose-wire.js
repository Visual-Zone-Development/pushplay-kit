// Body points on the wire: how the join page packs the 33 landmarks of one camera reading into a
// short string for the TV, and how the TV unpacks them (the kit's party-camera.js has a copy of
// unpack; a kit test packs with this file and unpacks with that one).
//
// Each landmark is { x, y, v }: x and y in the picture, 0–1, mirrored (the player's left hand on
// the left, as in a mirror); v how sure the model is that the point is in the picture, 0–1.
// Four bytes a point: x and y in 12 bits each over -0.5…1.5 (points just outside the picture are
// kept; steps of 1/2048, about a millimetre at arm's length), v in 8 bits. 33 points are 132
// bytes, 176 characters of base64: at 30 readings a second, about 6 KB/s a phone.

export const POINTS = 33
const LO = -0.5
const SPAN = 2
const MAX = 4095

const q12 = (n) => Math.max(0, Math.min(MAX, Math.round(((Number.isFinite(n) ? n : 0) - LO) / SPAN * MAX)))
const q8 = (n) => Math.max(0, Math.min(255, Math.round((Number.isFinite(n) ? n : 0) * 255)))

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const INDEX = new Map([...B64].map((c, i) => [c, i]))

/** 33 landmarks → a 176-character string ('' for no person). */
export function packPose(landmarks) {
  if (!Array.isArray(landmarks) || landmarks.length < POINTS) return ''
  const bytes = new Uint8Array(POINTS * 4)
  for (let i = 0; i < POINTS; i++) {
    const p = landmarks[i] ?? {}
    const x = q12(p.x)
    const y = q12(p.y)
    bytes[i * 4] = x >> 4
    bytes[i * 4 + 1] = ((x & 15) << 4) | (y >> 8)
    bytes[i * 4 + 2] = y & 255
    bytes[i * 4 + 3] = q8(p.v ?? 1)
  }
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2]
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63]
  }
  return out
}

/** The string back into 33 landmarks, or null if it isn't one (anything a phone sends is checked). */
export function unpackPose(s) {
  if (typeof s !== 'string' || s.length !== (POINTS * 4 * 4) / 3) return null
  const bytes = new Uint8Array(POINTS * 4)
  for (let i = 0, o = 0; i < s.length; i += 4) {
    let n = 0
    for (let k = 0; k < 4; k++) {
      const v = INDEX.get(s[i + k])
      if (v === undefined) return null
      n = (n << 6) | v
    }
    bytes[o++] = (n >> 16) & 255
    bytes[o++] = (n >> 8) & 255
    bytes[o++] = n & 255
  }
  const out = new Array(POINTS)
  for (let i = 0; i < POINTS; i++) {
    const x = (bytes[i * 4] << 4) | (bytes[i * 4 + 1] >> 4)
    const y = ((bytes[i * 4 + 1] & 15) << 8) | bytes[i * 4 + 2]
    out[i] = { x: LO + (x / MAX) * SPAN, y: LO + (y / MAX) * SPAN, v: bytes[i * 4 + 3] / 255 }
  }
  return out
}

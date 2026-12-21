import { describe, expect, it } from 'vitest'
import { buildZipName, KEEP_OLD_BUILDS_DAYS, oldBuilds } from './old-builds.mjs'

const NOW = Date.parse('2026-12-17T17:00:00Z')
const daysAgo = (days) => new Date(NOW - days * 24 * 60 * 60 * 1000).toISOString()
const asset = (name, days, id = 1) => ({ id, name, updated_at: daysAgo(days) })
const index = (games) => ({ version: 1, games })

describe('old builds in the rolling release', () => {
  it('names a build zip by its checksum', () => {
    expect(buildZipName('livefire', 'web', 'abcdef0123456789'.repeat(4))).toBe('livefire-web-abcdef012345.zip')
    expect(buildZipName('orbit', 'windows-x64', '0'.repeat(64))).toBe('orbit-windows-x64-000000000000.zip')
  })

  it(`deletes build zips the index no longer lists once they are ${KEEP_OLD_BUILDS_DAYS} days old, the old-style names too`, () => {
    const current = buildZipName('orbit', 'web', 'a'.repeat(64))
    const assets = [
      asset(current, 90),
      asset(buildZipName('orbit', 'web', 'b'.repeat(64)), KEEP_OLD_BUILDS_DAYS + 1, 2),
      asset(buildZipName('orbit', 'web', 'c'.repeat(64)), KEEP_OLD_BUILDS_DAYS - 1, 3),
      asset('orbit-web.zip', 40, 4),
      asset('orbit-linux-x64.zip', 2, 5)
    ]
    const old = oldBuilds(assets, index({ orbit: { id: 'orbit', assets: { web: { name: current } } } }), NOW)
    expect(old.map((a) => a.id)).toEqual([2, 4])
  })

  it('keeps the build a failed build left listed, and everything that is not a build zip', () => {
    const kept = buildZipName('orbit', 'web', 'd'.repeat(64))
    const assets = [asset(kept, 200), asset('orbit-cover.png', 200, 2), asset('pushplay-index.json', 200, 3), asset('orbit-clip.webm', 200, 4), asset('notes.zip', 200, 5)]
    expect(oldBuilds(assets, index({ orbit: { id: 'orbit', assets: { web: { name: kept } }, error: { message: 'broke' } } }), NOW)).toEqual([])
  })
})

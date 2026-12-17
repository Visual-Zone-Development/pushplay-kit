// A build's zip has its own name in the rolling release: <id>-<platform>-<first 12 characters of
// its sha256>.zip. The link Studio and the launchers hold for a build then keeps serving that
// build, when a later push publishes a bigger or different one (until kit 56 every build was
// <id>-<platform>.zip, overwritten in place, so a launcher that hadn't heard of the new build yet
// downloaded it against the old one's size and checksum and refused it). A promoted beta keeps
// pointing at its beta's file the same way.
//
// So zips pile up: each publish deletes the build zips its index no longer lists once they are
// KEEP_OLD_BUILDS_DAYS old, the old-style names included.
import { PLATFORMS } from './release-files.mjs'

export const KEEP_OLD_BUILDS_DAYS = 30

/** The release name of a build's zip. */
export const buildZipName = (id, platform, sha256) => `${id}-${platform}-${sha256.slice(0, 12)}.zip`

/** Whether a local file is an earlier build's zip of this game and platform (so a new one replaces it). */
export const isBuildZipOf = (name, id, platform) => name.startsWith(`${id}-${platform}-`) && /^[0-9a-f]{12}\.zip$/.test(name.slice(`${id}-${platform}-`.length))

const BUILD_ZIP = new RegExp(`-(?:${PLATFORMS.join('|')})(?:-[0-9a-f]{12})?\\.zip$`)

/**
 * The build zips among a release's assets (as GitHub lists them: name, id, updated_at) that the
 * index no longer lists and that were last uploaded more than KEEP_OLD_BUILDS_DAYS ago.
 */
export function oldBuilds(assets, index, now = Date.now()) {
  const listed = new Set(Object.values(index.games ?? {}).flatMap((g) => Object.values(g?.assets ?? {}).map((a) => a?.name)))
  const cutoff = now - KEEP_OLD_BUILDS_DAYS * 24 * 60 * 60 * 1000
  return assets.filter((a) => BUILD_ZIP.test(a.name) && !listed.has(a.name) && Date.parse(a.updated_at ?? a.created_at) < cutoff)
}

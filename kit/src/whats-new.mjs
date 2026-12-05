// What's new on the game's page: one line per version, written in pushplay.json (ADR 0028):
//   "version": "1.4.0",
//   "whatsNew": { "1.4.0": "A shooting range to warm up in", "1.3.0": "A second map: Dockside" }
// The build publishes the line for the manifest's version as the index entry's `notes`. Git isn't
// read: commit messages are written for developers, and every push would add one.

/** The line the build publishes for this version, or '' when the manifest has none. */
export function whatsNewLine(manifest) {
  const version = manifest?.version
  const line = typeof version === 'string' && manifest?.whatsNew && typeof manifest.whatsNew === 'object' ? manifest.whatsNew[version] : null
  return typeof line === 'string' ? line.trim() : ''
}

// What gives a line away as a note for developers rather than players, and how to say so.
const DEVELOPER_SIGNS = [
  [/\b[\w-]+\.(m?js|cjs|tsx?|jsx|json|html?|css|py|glb|gltf|fbx|blend|png|jpe?g|webp|wav|ogg|mp3|md|ya?ml)\b/i, (m) => `names a file (${m[0]})`],
  [/\b(WIP|TODO|FIXME)\b/i, (m) => `says ${m[1].toUpperCase()}`],
  [/(^|[\s(])#\d+\b/, () => 'names an issue or pull request'],
  [/^merge\b/i, () => 'is a merge message'],
  [/^v?\d+(\.\d+)+([-+][\w.]+)?$/i, () => 'is only a version number']
]
const SHORTEST = 12

/**
 * What the check says about What's new, for a manifest with a version: `missing` when there is no
 * line for it, or `developer`, why the line reads like a note for developers. Null when it's fine
 * or the manifest has no version to write a line for.
 */
export function whatsNewAdvice(manifest) {
  const version = manifest?.version
  if (typeof version !== 'string' || !version.trim()) return null
  const line = whatsNewLine(manifest)
  if (!line) return { version, missing: true }
  for (const [pattern, why] of DEVELOPER_SIGNS) {
    const match = line.match(pattern)
    if (match) return { version, developer: why(match) }
  }
  if (line.length < SHORTEST) return { version, developer: 'is very short' }
  return null
}

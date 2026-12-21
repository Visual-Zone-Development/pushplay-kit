// Runs in GitHub Actions in two stages, so game code never runs with a token in reach:
//   STAGE=build    builds and checks the games a push changed; writes zips, art and
//                  build-results.json to the work folder (uploaded as a workflow artifact).
//   STAGE=publish  (default branch, `beta`, and branches a channel in pushplay.json names) uploads
//                  those to the rolling release the launcher watches, using the `gh` CLI with the
//                  workflow's token, and updates the index. The default branch publishes to
//                  RELEASE_TAG (stable), `beta` to BETA_RELEASE_TAG, any other channel branch to
//                  its own release (branchReleaseTag), each with its own index. Then it asks
//                  PushPlay's API to read the release now (brand.json apiUrl).
// With no STAGE both run in one go (local runs and tests).
//
// The release holds one index (INDEX_ASSET) plus, per game: <id>-web-<hash>.zip (and a zip per
// native platform; each build's zip has its own name, and old ones go after a while:
// old-builds.mjs), the art as <id>-cover.png, <id>-hero.png, <id>-banner.png and <id>-landscape.png,
// and <id>-screenshot.png (the controller pass's). A game with screenshots of its own adds
// <id>-shot-1.jpg … <id>-shot-8.jpg (index keys shot-1 … shot-8, in order) and with a clip
// <id>-clip.webm (key clip). A failed build keeps the game's last good build
// and records the error, so the launcher can show "build failed" instead of losing the game.
//
// Each game's entry also carries `notes` (What's new: the line pushplay.json's `whatsNew` gives the
// game's `version`, whats-new.mjs) and `howToPlay` (the manifest's lines) when there are any.
//
// A game's entry in the index also carries what its labels are worked out from at ingest:
// `passes.tv` ('pass' | 'fail' | 'skipped': the TV pass, which never fails a build), `phonePads`
// (it takes phones through phone-pads.js) and `motion` (it has the kit's motion.js). An index from
// a kit before v27 has none of them: no `passes.tv` reads as skipped (tv-pass.mjs tvPassOf).
//
// DRY_RUN=1 skips GitHub entirely and writes the index to the work folder (used by tests).
import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { brand, INDEX_ASSET, INDEX_INPUTS, KIT_VERSION, RELAY_URL, RELEASE_TAG, releaseTagFor, WORKFLOW_FILE } from './config.mjs'
import { KEEP_OLD_BUILDS_DAYS, oldBuilds } from './old-builds.mjs'
import { categoryAdvice, channelBranches, distDir, layout, listGames, log, readManifest, ROOT, usesPhonePads, validateIndex, WORK_DIR } from './repo.mjs'
import { whatsNewLine } from './whats-new.mjs'
import { tvLines } from './tv-pass.mjs'

const env = process.env
const dryRun = Boolean(env.DRY_RUN)
const stage = env.STAGE || 'all'
const repo = env.GITHUB_REPOSITORY ?? 'local/dry-run'
const defaultBranch = env.DEFAULT_BRANCH || 'main'
const resultsPath = join(distDir, 'build-results.json')
// A published release: only the games that play from the repo's releases are packaged, from its files.
const fromRelease = env.EVENT_NAME === 'release'

const gh = (...args) => execFileSync('gh', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
const ghOk = (...args) => spawnSync('gh', args, { cwd: ROOT }).status === 0
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()

let results
if (stage === 'build' || stage === 'all') results = await build()
else results = JSON.parse(readFileSync(resultsPath, 'utf8'))
if (stage === 'publish' || stage === 'all') await publish(results)
summary(results)
process.exit(results.games.some((r) => !r.ok) ? 1 : 0)

// --- Stage 1: build the games a push changed ---
async function build() {
  const { buildGame, launchBrowser } = await import('./pipeline.mjs')
  const sha = env.GITHUB_SHA ?? spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim()
  const branch = env.GITHUB_REF_NAME ?? 'local'
  const runUrl = env.GITHUB_RUN_ID ? `${env.GITHUB_SERVER_URL}/${repo}/actions/runs/${env.GITHUB_RUN_ID}` : null
  const buildNumber = Number(env.GITHUB_RUN_NUMBER ?? 0)
  const games = listGames()

  function changedFiles() {
    const before = env.BEFORE_SHA
    try {
      if (before && !/^0+$/.test(before)) return git('diff', '--name-only', before, sha).split('\n').filter(Boolean)
      // New branch: compare with where it left the default branch. The first push of a brand-new
      // repo has nothing to compare with (the branch is the default branch), so build everything.
      const base = git('merge-base', `origin/${defaultBranch}`, sha)
      if (base === sha) return null
      return git('diff', '--name-only', base, sha).split('\n').filter(Boolean)
    } catch {
      return null // unknown history → build everything
    }
  }
  const changed = changedFiles()
  const relevant = (file) => !file.endsWith('.md')
  // A change to how the repo builds (its workflows, its packages) can affect every game.
  const setupChanged = changed?.some((f) => f.startsWith('.github/workflows/') || f === 'package.json' || f === 'package-lock.json')
  const buildAll = env.BUILD_ALL === 'true' || changed === null || setupChanged
  const playsFromReleases = (game) => {
    try {
      return Boolean(readManifest(game).release)
    } catch {
      return false
    }
  }
  const targets = fromRelease
    ? games.filter(playsFromReleases)
    : games.filter((game) => buildAll || changed.some((f) => relevant(f) && (game.rel ? f.startsWith(`${game.rel}/`) : !f.startsWith('.github/'))))
  log(`${repo} · ${layout()} repo · branch ${branch} @ ${sha.slice(0, 7)} · build #${buildNumber}`)
  log(targets.length ? `Building: ${targets.map((g) => g.id).join(', ')}` : 'No game changes to build.')

  // Where publish will put this push, decided here where the branch's manifests are checked out.
  const releaseTag = fromRelease ? RELEASE_TAG : releaseTagFor(branch, defaultBranch, channelBranches())
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `release-tag=${releaseTag ?? ''}\n`)
  const out = { sha, branch, buildNumber, runUrl, releaseTag, games: [] }
  if (targets.length) {
    const browser = await launchBrowser()
    for (const game of targets) {
      const { id } = game
      log(`\n▶ ${id}`)
      try {
        const built = await buildGame(game, browser, { beforePack: onlinePass })
        for (const w of built.warnings) log(`  ⚠ ${w}`)
        if (built.fromRelease) {
          // No release files here (a push, not a release): the manifest was checked, and the
          // build from the last release stays as it is.
          out.games.push({ id, ok: true, warnings: built.warnings, unchanged: true })
          log('  ✓ checked')
          continue
        }
        const m = built.manifest
        // The TV pass as it is kept in build-results.json: its result, its frame times (with
        // `judged`: false for a 3D game, whose frame rate is reported only) and the lines printed.
        const tv = { result: built.tv.result, frames: built.tv.frames, lines: built.platforms.includes('web') ? tvLines(built.tv) : [] }
        for (const line of tv.lines) log(`  ${line}`)
        out.games.push({
          id,
          ok: true,
          warnings: built.warnings,
          tv,
          entry: {
            id,
            name: m.name,
            description: m.description,
            version: m.version ?? (fromRelease ? branch : null),
            ...(m.bestOn?.length ? { bestOn: [...new Set(m.bestOn)] } : {}),
            players: m.players ?? null,
            controls: m.controls ?? null,
            tags: m.tags ?? [],
            // The genres a launcher would find in the words (categories.json), so it sorts the game before it's installed.
            genres: categoryAdvice(m).genres,
            modes: m.modes ?? [],
            // Only the classic four: launchers before "phones" and "motion" read any other value as a
            // broken index. Phones and motion reach the index as party, phonePads and motion.
            inputs: m.inputs ? m.inputs.filter((input) => INDEX_INPUTS.includes(input)) : null,
            online: m.online ?? false,
            party: m.party ?? false,
            phone: m.phone ?? null,
            // What the labels are worked out from. Studio reads exactly these names.
            passes: { tv: built.tv.result },
            phonePads: built.phonePads,
            motion: built.motion,
            // `platform` is what launchers before kit v14 read; `platforms` lists every build.
            ...(built.platforms.includes('web') ? { platform: 'web' } : {}),
            platforms: built.platforms,
            build: buildNumber,
            commit: sha,
            branch,
            builtAt: new Date().toISOString(),
            // Promoted out of a workshop: the launcher moves players' copies here, saves and all.
            ...(m.movedFrom ? { movedFrom: m.movedFrom } : {}),
            // The game page: What's new (pushplay.json's line for this version) and the How to play card.
            ...(whatsNewLine(m) ? { notes: whatsNewLine(m) } : {}),
            ...(m.howToPlay?.length ? { howToPlay: m.howToPlay } : {}),
            assets: Object.fromEntries(Object.entries(built.files).map(([k, f]) => [k, { name: f.name, size: f.size, sha256: f.sha256 }])),
            error: null
          },
          files: Object.values(built.files).map((f) => f.name)
        })
        log(`  ✓ built`)
      } catch (err) {
        const message = String(err.message)
        log(`  ✗ ${message.replaceAll('\n', '\n  ✗ ')}`)
        out.games.push({ id, ok: false, message, error: { message, commit: sha, branch, at: new Date().toISOString(), logUrl: runUrl } })
      }
    }
    await browser.close()
  }
  mkdirSync(distDir, { recursive: true })
  writeFileSync(resultsPath, JSON.stringify(out, null, 2) + '\n')
  return out
}

/**
 * Online games get the relay's address and a pass (a game token) in __net.json, which net.js
 * reads. The pass comes from the relay in exchange for this workflow's GitHub OIDC token, which
 * proves which repo built the game. No secrets needed. If it fails the game still ships, it just
 * can't go online until the next build. Runs in the build stage, before the game is zipped.
 */
async function onlinePass(out, manifest, game) {
  if (!(manifest.online || manifest.party || (game && usesPhonePads(game.dir))) || dryRun) return []
  if (!RELAY_URL) return ['no online relay is configured for this kit (brand.json relayUrl), so online play is off in this build']
  const base = RELAY_URL.replace(/^ws/, 'http').replace(/\/+$/, '')
  let token = ''
  const warnings = []
  try {
    if (!env.ACTIONS_ID_TOKEN_REQUEST_URL) throw new Error(`the workflow needs "id-token: write" under permissions (see the job in ${WORKFLOW_FILE})`)
    const oidc = await fetch(`${env.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=${encodeURIComponent(base)}`, {
      headers: { authorization: `bearer ${env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` }
    }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`GitHub OIDC token request failed (${r.status})`))))
    const res = await fetch(`${base}/token`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ oidc: oidc.value, game: manifest.id, version: String(manifest.version ?? '0') })
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(`the relay refused (${res.status}${body.error ? `: ${body.error}` : ''})`)
    token = body.token
  } catch (err) {
    warnings.push(`couldn't get an online pass, so this build can't go online: ${err.message}`)
  }
  writeFileSync(join(out, '__net.json'), JSON.stringify({ url: RELAY_URL, token }) + '\n')
  return warnings
}

// --- Stage 2: merge into the release index and upload ---
async function publish(results) {
  // The build stage decided where this push goes (results from older kits didn't say). Local runs
  // and tests (no STAGE) publish like the default branch, whatever the branch is called.
  const decided = 'releaseTag' in results ? results.releaseTag : releaseTagFor(results.branch, defaultBranch, channelBranches())
  const releaseTag = decided ?? (stage === 'all' || fromRelease ? RELEASE_TAG : null)
  const channel = releaseTag !== RELEASE_TAG
  if (!releaseTag) {
    log(`Branch ${results.branch} only builds and checks; nothing published.`)
    return
  }
  // Only games that play from the repo's releases, and no release files this time: leave things
  // as they are (the launcher keeps playing the normal release until one is packaged).
  if (results.games.length && results.games.every((r) => r.unchanged)) {
    log('Nothing to publish: the games here are packaged when a release is published.')
    return
  }
  log(`Publishing to ${releaseTag}`)
  const scratch = join(WORK_DIR, 'release')
  mkdirSync(scratch, { recursive: true })
  const indexPath = join(scratch, INDEX_ASSET)
  let index = { version: 1, games: {} }
  if (dryRun) {
    if (existsSync(indexPath)) index = JSON.parse(readFileSync(indexPath, 'utf8'))
  } else if (!ghOk('release', 'view', releaseTag)) {
    gh('release', 'create', releaseTag, '--prerelease', '--target', results.sha, '--title', channel ? `Game builds from ${results.branch}` : 'Game builds', '--notes',
      `Rolling game builds, updated automatically on every push${channel ? ` to the ${results.branch} branch` : ''}. Not a versioned release.`)
    log(`Created release ${releaseTag}`)
  } else if (ghOk('release', 'download', releaseTag, '--pattern', INDEX_ASSET, '--dir', scratch, '--clobber')) {
    index = JSON.parse(readFileSync(indexPath, 'utf8'))
  }

  for (const r of results.games) {
    if (r.unchanged) continue
    if (r.ok) {
      if (!dryRun) gh('release', 'upload', releaseTag, '--clobber', ...r.files.map((f) => join(distDir, f)))
      index.games[r.id] = r.entry
      log(`✓ ${r.id} ${dryRun ? 'built (dry run)' : 'published'}`)
    } else {
      // Keep the last good build playable; just flag the failure.
      index.games[r.id] = { ...(index.games[r.id] ?? { id: r.id, name: r.id, assets: null }), error: r.error }
      log(`✗ ${r.id} failed`)
    }
  }

  // Games deleted on the published branch disappear from that channel.
  const games = listGames()
  if (results.branch === defaultBranch || stage === 'publish') {
    for (const id of Object.keys(index.games)) if (!games.some((g) => g.id === id)) delete index.games[id]
  }

  index.repo = repo // stays correct if the repo is renamed or transferred
  index.layout = layout()
  index.kit = KIT_VERSION
  index.updatedAt = new Date().toISOString()
  const problems = validateIndex(index)
  if (problems.length) throw new Error(`the index the kit produced is invalid (a kit bug, please report it):\n${problems.join('\n')}`)
  writeFileSync(indexPath, JSON.stringify(index, null, 2) + '\n')
  if (dryRun) return
  gh('release', 'upload', releaseTag, '--clobber', indexPath)
  deleteOldBuilds(releaseTag, index)
  await askForSync()
}

/** Build zips the index stopped listing a while ago (old-builds.mjs). A failure here only costs space. */
function deleteOldBuilds(releaseTag, index) {
  try {
    const release = JSON.parse(gh('api', `repos/${repo}/releases/tags/${releaseTag}`))
    // Every page of its files, one JSON object a line.
    const lines = gh('api', '--paginate', `repos/${repo}/releases/${release.id}/assets?per_page=100`, '--jq', '.[] | {id, name, created_at, updated_at}')
    const assets = lines.split('\n').filter(Boolean).map((line) => JSON.parse(line))
    for (const asset of oldBuilds(assets, index)) {
      gh('api', '-X', 'DELETE', `repos/${repo}/releases/assets/${asset.id}`)
      log(`Deleted ${asset.name}, a build from over ${KEEP_OLD_BUILDS_DAYS} days ago`)
    }
  } catch (err) {
    log(`Couldn't tidy old builds out of ${releaseTag} (${String(err.message).split('\n')[0]}); they stay for now`)
  }
}

/**
 * Ask PushPlay to read the release now instead of at its next check (every 10 minutes), so players
 * get the build at once. It only reads what the workflow uploaded, so the call needs no secret.
 */
async function askForSync() {
  if (!brand.apiUrl) return
  const later = `${brand.name} picks the build up within 10 minutes`
  try {
    const res = await fetch(`${brand.apiUrl}/v1/repos/${repo}/sync`, { method: 'POST', headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15_000) })
    log(res.ok ? `Asked ${brand.name} to pick up the build now` : `${brand.name} answered ${res.status}; ${later}`)
  } catch (err) {
    log(`Couldn't reach ${brand.name} (${err.message}); ${later}`)
  }
}

// --- Summary on the workflow run page ---
function summary(results) {
  if (!env.GITHUB_STEP_SUMMARY || !existsSync(env.GITHUB_STEP_SUMMARY)) return
  const verb = stage === 'build' ? 'built' : 'published'
  const rows = results.games.map((r) =>
    r.ok ? `| ${r.id} | ✅ ${r.unchanged ? 'checked' : verb} | ${[...r.warnings, ...(r.tv?.lines ?? [])].join('<br>')} |` : `| ${r.id} | ❌ failed | ${r.message.replaceAll('\n', '<br>')} |`
  )
  appendFileSync(
    env.GITHUB_STEP_SUMMARY,
    `## Game builds (#${results.buildNumber}, ${results.branch})\n\n` +
      (rows.length ? `| Game | Result | Notes |\n|---|---|---|\n${rows.join('\n')}\n` : 'No game changes in this push.\n')
  )
}

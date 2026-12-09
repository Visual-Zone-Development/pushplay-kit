// A level's symmetry (pure; core.js and tiles.js use it): where the copy of a piece or marker sits
// on the other side. mode 'x' or 'y' mirrors about the middle of the bounds on that axis; 'turn' is
// a half turn about the centre of the bounds, for a map where one side is the other turned round.
// eslint-disable-next-line no-unused-vars
function levelSymmetry(mode, bounds, mirrorKinds) {
  const axes = mode === 'turn' ? ['x', 'y'] : mode === 'x' || mode === 'y' ? [mode] : []
  const mid = { x: (bounds.x0 + bounds.x1) / 2, y: (bounds.y0 + bounds.y1) / 2 }
  const r3 = (v) => Math.round(v * 1000) / 1000
  const swapKind = (k) => mirrorKinds?.[k] ?? Object.entries(mirrorKinds ?? {}).find(([, v]) => v === k)?.[0] ?? k
  const flipRise = (r) => (axes.includes(r[1]) ? (r[0] === '+' ? '-' : '+') + r[1] : r)
  /** The kind and place of `it`'s copy on the other side (heights and labels stay as they are). */
  function twin(it) {
    const g = { kind: swapKind(it.kind) }
    if ('x0' in it) {
      Object.assign(g, { x0: it.x0, x1: it.x1, y0: it.y0, y1: it.y1 })
      for (const a of axes) { g[a + '0'] = r3(2 * mid[a] - it[a + '1']); g[a + '1'] = r3(2 * mid[a] - it[a + '0']) }
      if (it.rise) g.rise = flipRise(it.rise)
    } else {
      g.x = it.x; g.y = it.y
      for (const a of axes) g[a] = r3(2 * mid[a] - it[a])
    }
    return g
  }
  /** The cell a painted cell is copied to, in a grid of cols × rows. */
  const cell = (c, r, cols, rows) => [axes.includes('x') ? cols - 1 - c : c, axes.includes('y') ? rows - 1 - r : r]
  return { axes, mid, twin, cell, swapKind }
}

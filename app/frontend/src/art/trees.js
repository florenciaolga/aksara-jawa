// Generator pohon prosedural (deterministik): hasilnya path SVG, bukan gambar.

export function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const f = (n) => Math.round(n * 10) / 10

// daun berbentuk tetesan, mulai dari (x,y) menghadap sudut a
function leaf(x, y, a, s) {
  const tx = x + Math.sin(a) * s
  const ty = y - Math.cos(a) * s
  const px = Math.cos(a) * s * 0.36
  const py = Math.sin(a) * s * 0.36
  const mx = x + Math.sin(a) * s * 0.5
  const my = y - Math.cos(a) * s * 0.5
  return `M${f(x)} ${f(y)}Q${f(mx - px)} ${f(my - py)} ${f(tx)} ${f(ty)}Q${f(mx + px)} ${f(my + py)} ${f(x)} ${f(y)}Z`
}

export function growTree(seed, { depth = 6, len = 56, shrink = 0.77, spread = 0.55, lean = 0 } = {}) {
  const r = rng(seed)
  const byDepth = Array.from({ length: depth + 1 }, () => [])
  const leaves = []
  const blooms = []

  const grow = (x, y, a, l, d) => {
    const x2 = x + Math.sin(a) * l
    const y2 = y - Math.cos(a) * l
    const bend = (r() - 0.5) * l * 0.6
    const cx = (x + x2) / 2 + Math.cos(a) * bend
    const cy = (y + y2) / 2 + Math.sin(a) * bend
    byDepth[d].push(`M${f(x)} ${f(y)}Q${f(cx)} ${f(cy)} ${f(x2)} ${f(y2)}`)

    if (d >= depth - 2) {
      const k = 2 + Math.floor(r() * 2)
      for (let i = 0; i < k; i++) {
        const t = 0.45 + r() * 0.55
        const side = r() < 0.5 ? -1 : 1
        leaves.push(leaf(x + (x2 - x) * t, y + (y2 - y) * t, a + side * (0.6 + r() * 0.7), 9 + r() * 8))
      }
    }
    if (d === depth) {
      leaves.push(leaf(x2, y2, a, 12 + r() * 6))
      if (r() < 0.3) blooms.push([f(x2), f(y2), f(2.2 + r() * 2.4)])
      return
    }
    const kids = d === 0 ? 1 : d === 1 ? 2 : r() < 0.25 ? 3 : 2
    for (let i = 0; i < kids; i++) {
      const off = kids === 1 ? 0 : kids === 2 ? (i ? 1 : -1) : i - 1
      const na = a + off * spread * (0.6 + r() * 0.6) + lean * 0.06
      grow(x2, y2, na, l * (shrink + (r() - 0.5) * 0.1), d + 1)
    }
  }
  grow(0, 0, lean * 0.1, len * 1.35, 0)

  return {
    branches: byDepth.map((p) => p.join('')),
    leaves: leaves.join(''),
    blooms,
  }
}
import { memo, useMemo } from 'react'
import { growTree } from './trees.js'

// Pohon whimsical: batang diam, mahkota (daun + bunga emas) bergoyang sendiri.
// Warna diatur lewat CSS variable: --trunk, --leaf, --bloom.
function Tree({ seed, depth = 6, lean = 0, sway = 7, delay = 0, className = '', style, ...rest }) {
  const g = useMemo(() => growTree(seed, { depth, lean }), [seed, depth, lean])
  const trunkLevels = 3
  const widths = g.branches.map((_, i) => Math.max(0.9, 9 * Math.pow(0.66, i)))

  return (
    <svg
      className={'tree ' + className}
      viewBox="-140 -285 280 295"
      style={{ '--sway': `${sway}s`, '--delay': `${delay}s`, ...style }}
      aria-hidden="true"
      {...rest}
    >
      <g className="tree-trunk">
        {g.branches.slice(0, trunkLevels).map((d, i) => (
          <path key={i} d={d} className="tr" strokeWidth={widths[i]} />
        ))}
      </g>
      <g className="tree-crown">
        {g.branches.slice(trunkLevels).map((d, i) => (
          <path key={i} d={d} className="tr" strokeWidth={widths[i + trunkLevels]} />
        ))}
        <path d={g.leaves} className="lf" />
        {g.blooms.map(([x, y, r], i) => (
          <circle key={i} cx={x} cy={y} r={r} className="bl" style={{ '--i': i }} />
        ))}
      </g>
    </svg>
  )
}

export default memo(Tree)
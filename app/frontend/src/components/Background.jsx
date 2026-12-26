import { useEffect, useMemo } from 'react'
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react'
import Tree from '../art/Tree.jsx'
import KawungDefs from '../art/Kawung.jsx'
import { rng } from '../art/trees.js'
import Particles from './Particles.jsx'

const HILLS = [
  'M0 62C180 14 340 96 560 52C760 12 960 92 1160 48C1300 20 1390 46 1440 36L1440 120L0 120Z',
  'M0 48C220 96 380 18 620 58C820 92 1000 20 1210 56C1330 76 1400 40 1440 52L1440 120L0 120Z',
  'M0 56C160 22 360 88 600 50C840 14 1020 78 1220 44C1320 28 1400 58 1440 44L1440 120L0 120Z',
]

// tiga lapis hutan: jauh (pucat) → dekat (gelap)
const LAYERS = [
  { id: 'far', n: 12, h: [22, 32], hill: 12, seed: 100, depth: 5, sway: 9 },
  { id: 'mid', n: 9, h: [28, 40], hill: 10, seed: 200, depth: 6, sway: 7.5 },
  { id: 'near', n: 6, h: [32, 46], hill: 8, seed: 300, depth: 6, sway: 6 },
]

function ForestLayer({ cfg, hillIdx, style }) {
  const trees = useMemo(() => {
    const r = rng(cfg.seed)
    return Array.from({ length: cfg.n }, (_, i) => ({
      key: i,
      left: ((i + 0.5) / cfg.n) * 100 + (r() - 0.5) * (60 / cfg.n),
      h: cfg.h[0] + r() * (cfg.h[1] - cfg.h[0]),
      lean: (r() - 0.5) * 1.6,
      delay: -r() * 8,
      sway: cfg.sway * (0.8 + r() * 0.5),
    }))
  }, [cfg])

  return (
    <motion.div className={`layer forest forest-${cfg.id}`} style={style}>
      <svg className="hill" viewBox="0 0 1440 120" preserveAspectRatio="none" style={{ height: `${cfg.hill}vh` }}>
        <path d={HILLS[hillIdx]} className="hill-fill" />
        <path d={HILLS[hillIdx]} fill="url(#kawung)" opacity="0.45" />
      </svg>
      {trees.map((t, i) => (
        <div
          key={t.key}
          className="tree-slot"
          style={{ left: `${t.left}%`, bottom: `${cfg.hill * 0.5}vh`, height: `${t.h}vh`, width: `${t.h * 0.95}vh` }}
        >
          <Tree seed={cfg.seed + i * 7} depth={cfg.depth} lean={t.lean} sway={t.sway} delay={t.delay} />
        </div>
      ))}
    </motion.div>
  )
}


function useParallax(sx, sy, k) {
  return {
    x: useTransform(sx, [-0.5, 0.5], [k, -k]),
    y: useTransform(sy, [-0.5, 0.5], [k / 3, -k / 3]),
  }
}

export default function Background() {
  const mx = useMotionValue(0)
  const my = useMotionValue(0)
  const sx = useSpring(mx, { stiffness: 30, damping: 18 })
  const sy = useSpring(my, { stiffness: 30, damping: 18 })

  useEffect(() => {
    const onMove = (e) => {
      mx.set(e.clientX / window.innerWidth - 0.5)
      my.set(e.clientY / window.innerHeight - 0.5)
    }
    window.addEventListener('pointermove', onMove)
    return () => window.removeEventListener('pointermove', onMove)
  }, [mx, my])

  const far = useParallax(sx, sy, 8)
  const mid = useParallax(sx, sy, 18)
  const near = useParallax(sx, sy, 34)
  const sideP = useParallax(sx, sy, 44)

  return (
    <div className="bg" aria-hidden="true">
      <KawungDefs />
      <div className="sky" />

      

      <ForestLayer cfg={LAYERS[0]} hillIdx={0} style={far} />
      <motion.div className="layer side side-left" style={sideP}>
        <Tree seed={11} depth={7} sway={10} lean={0.6} className="side-tree" />
      </motion.div>
      <motion.div className="layer side side-right" style={sideP}>
        <Tree seed={29} depth={7} sway={11} delay={-3} lean={-0.6} className="side-tree" />
      </motion.div>
      <ForestLayer cfg={LAYERS[1]} hillIdx={1} style={mid} />
      <ForestLayer cfg={LAYERS[2]} hillIdx={2} style={near} />

      <Particles />
    </div>
  )
}
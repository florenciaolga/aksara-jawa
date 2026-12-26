import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import Tree from '../art/Tree.jsx'

const OUTLINE =
  'M100 6C112 40 150 70 168 130C182 180 190 240 190 294L10 294C10 240 18 180 32 130C50 70 88 40 100 6Z'

// Gunungan / kayon: simbol pembuka pertunjukan wayang
function Gunungan() {
  return (
    <svg viewBox="0 0 200 300" className="gunungan" aria-hidden="true">
      <defs>
        <linearGradient id="gun-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c8652f" />
          <stop offset="1" stopColor="#6d2f14" />
        </linearGradient>
        <clipPath id="gun-clip">
          <path d={OUTLINE} />
        </clipPath>
      </defs>
      <path d={OUTLINE} fill="url(#gun-fill)" />
      <g clipPath="url(#gun-clip)">
        <rect width="200" height="300" fill="url(#kawung)" />
        <ellipse cx="100" cy="176" rx="62" ry="86" fill="#3b1a0a" fillOpacity="0.45" />
        <Tree seed={7} depth={5} sway={0} className="tree-static" x={30} y={86} width={140} height={150}
          style={{ '--trunk': '#f3d98b', '--leaf': '#e8c25a', '--bloom': '#fff3c4' }} />
        <path d="M60 294V246C60 222 140 222 140 246V294Z" fill="#2b1206" fillOpacity="0.55" stroke="#f3d98b" strokeWidth="1.5" />
      </g>
      <path d={OUTLINE} fill="none" stroke="#f3d98b" strokeWidth="3" />
      <path d="M100 18C108 44 138 68 154 112" fill="none" stroke="#f3d98b" strokeOpacity="0.6" strokeWidth="1" />
    </svg>
  )
}

export default function Intro({ enabled }) {
  const [phase, setPhase] = useState(enabled ? 'show' : 'gone')

  useEffect(() => {
    if (!enabled) return
    const t1 = setTimeout(() => setPhase('open'), 2300)
    const t2 = setTimeout(() => setPhase('gone'), 3900)
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
    }
  }, [enabled])

  const open = phase === 'open'
  return (
    <AnimatePresence>
      {phase !== 'gone' && (
        <motion.div
          className="intro"
          initial={{ opacity: 1 }}
          animate={{ opacity: open ? 0 : 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.1, delay: open ? 0.5 : 0 }}
          onClick={() => setPhase('open')}
          role="presentation"
        >
        
          <div className="intro-stage">
            <motion.div
              className="gun-half left"
              initial={{ scale: 0.6, opacity: 0, y: 40 }}
              animate={{ scale: 1, opacity: 1, y: 0, x: open ? '-70vw' : 0 }}
              transition={open ? { duration: 1.4, ease: [0.7, 0, 0.2, 1] } : { duration: 1.1, ease: 'easeOut' }}
            >
              <Gunungan />
            </motion.div>
            <motion.div
              className="gun-half right"
              initial={{ scale: 0.6, opacity: 0, y: 40 }}
              animate={{ scale: 1, opacity: 1, y: 0, x: open ? '70vw' : 0 }}
              transition={open ? { duration: 1.4, ease: [0.7, 0, 0.2, 1] } : { duration: 1.1, ease: 'easeOut' }}
            >
              <Gunungan />
            </motion.div>
          </div>
          <motion.div
            className="intro-text"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: open ? 0 : 1, y: 0 }}
            transition={{ delay: open ? 0 : 0.9, duration: 0.8 }}
          >
            <span lang="jv" className="intro-glyphs">ꦱꦸꦒꦼꦁꦫꦮꦸꦃ</span>
            <span className="intro-sub">Sugeng Rawuh</span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
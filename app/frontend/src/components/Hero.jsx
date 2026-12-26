import { motion } from 'motion/react'

const GLYPHS = ['ꦲ', 'ꦤ', 'ꦕ', 'ꦫ', 'ꦏ']
const WORDS = ['Aksara', 'Jawa']

function Divider({ delay }) {
  return (
    <motion.svg
      className="divider"
      viewBox="0 0 400 24"
      initial={{ opacity: 0, scaleX: 0 }}
      animate={{ opacity: 1, scaleX: 1 }}
      transition={{ delay, duration: 1.1, ease: 'easeOut' }}
      aria-hidden="true"
    >
      <g fill="none" stroke="currentColor" strokeWidth="1.2">
        <path d="M0 12H168M232 12H400" />
        <path d="M168 12L184 4L200 12L216 4L232 12L216 20L200 12L184 20Z" />
        <circle cx="200" cy="12" r="3" fill="currentColor" />
      </g>
    </motion.svg>
  )
}

export default function Hero({ delay = 0 }) {
  let n = 0
  return (
    <header className="hero">
      <motion.p
        className="eyebrow"
        initial={{ opacity: 0, letterSpacing: '0.6em' }}
        animate={{ opacity: 1, letterSpacing: '0.32em' }}
        transition={{ delay, duration: 1.4, ease: 'easeOut' }}
      >
        Hanacaraka · Pengenal Tulisan Tangan
      </motion.p>

      <h1 className="title" aria-label="Aksara Jawa">
        {WORDS.map((word) => (
          <span key={word} className="title-word" aria-hidden="true">
            {word.split('').map((c) => {
              const i = n++
              return (
                <motion.span
                  key={i}
                  className="title-letter"
                  style={{ '--i': i }}
                  initial={{ y: 60, opacity: 0, rotateX: -80, filter: 'blur(8px)' }}
                  animate={{ y: 0, opacity: 1, rotateX: 0, filter: 'blur(0px)' }}
                  transition={{ delay: delay + 0.25 + i * 0.07, duration: 0.9, type: 'spring', damping: 14, stiffness: 90 }}
                >
                  {c}
                </motion.span>
              )
            })}
          </span>
        ))}
      </h1>

      <div className="glyph-row" lang="jv" aria-hidden="true">
        {GLYPHS.map((g, i) => (
          <motion.div
            key={g}
            className="glyph-medal"
            initial={{ opacity: 0, scale: 0.3, rotate: -40 }}
            animate={{ opacity: 1, scale: 1, rotate: 0 }}
            transition={{ delay: delay + 0.9 + i * 0.12, type: 'spring', damping: 11, stiffness: 120 }}
          >
    
            <motion.span
              animate={{ y: [0, -6, 0] }}
              transition={{ repeat: Infinity, duration: 3.6 + i * 0.35, ease: 'easeInOut', delay: i * 0.3 }}
            >
              {g}
            </motion.span>
          </motion.div>
        ))}
      </div>

      <Divider delay={delay + 1.4} />

      <motion.p
        className="subtitle"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: delay + 1.5, duration: 0.9 }}
      >
        Tulis atau foto satu huruf dasar (<em>nglegena</em>) aksara Jawa, lalu biarkan model menebak hurufnya.
      </motion.p>
    </header>
  )
}
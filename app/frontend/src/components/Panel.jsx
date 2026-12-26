import { motion } from 'motion/react'

// Bingkai kartu berornamen: awan batik emas menyembul dari sudut (terpotong tepi),
// plus kilau mengikuti kursor.
export default function Panel({ children, className = '', delay = 0 }) {
  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`)
    e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`)
  }
  return (
    <motion.section
      className={'panel ' + className}
      onPointerMove={onMove}
      initial={{ opacity: 0, y: 50, scale: 0.97 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.9, delay, ease: [0.2, 0.7, 0.2, 1] }}
    >
      <div className="panel-inner">{children}</div>
    </motion.section>
  )
}
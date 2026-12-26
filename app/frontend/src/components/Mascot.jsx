import { motion } from 'motion/react'

// Maskot (public/maskot.png): naik-turun pelan, dengan bayangan yang ikut mengecil/membesar.
export default function Mascot() {
  return (
    <div className="mascot">
      <motion.div
        className="bubble"
        initial={{ opacity: 0, scale: 0.6, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', damping: 12, stiffness: 120, delay: 0.25 }}
      >
        <p className="bubble-jv">Mengko asilé bakal ana ing kéné, yo!</p>
        <p className="bubble-id">Nanti hasilnya akan ada di sini, ya!</p>
      </motion.div>

      <div className="mascot-stage">
        <motion.img
          src="/maskot.png"
          alt="Maskot berblangkon"
          className="mascot-img"
          draggable="false"
          animate={{ y: [0, -16, 0] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.div
          className="mascot-shadow"
          animate={{ scaleX: [1, 0.78, 1], opacity: [0.28, 0.14, 0.28] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        />
      </div>
    </div>
  )
}
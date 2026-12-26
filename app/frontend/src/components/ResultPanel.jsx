import { useEffect, useMemo, useState } from 'react'
import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { sendFeedback } from '../api.js'
import Mandala from '../art/Mandala.jsx'
import { rng } from '../art/trees.js'

const pct = (p) => `${(p * 100).toFixed(1)}%`
const BURST_COLORS = ['#c8952b', '#b4532a', '#e8c25a', '#8a4a22']
const R = 54
const C = 2 * Math.PI * R

// semburan daun emas saat model yakin
function Burst() {
  const items = useMemo(() => {
    const r = rng(5)
    return Array.from({ length: 22 }, (_, i) => ({
      a: (i / 22) * Math.PI * 2 + r() * 0.3,
      d: 110 + r() * 90,
      s: 6 + r() * 8,
      c: BURST_COLORS[i % 4],
    }))
  }, [])
  return (
    <div className="burst" aria-hidden="true">
      {items.map((it, i) => (
        <motion.span
          key={i}
          className="burst-leaf"
          style={{ background: it.c, width: it.s, height: it.s * 1.7 }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 0.2, rotate: 0 }}
          animate={{ x: Math.cos(it.a) * it.d, y: Math.sin(it.a) * it.d, opacity: 0, scale: 1, rotate: it.a * 90 }}
          transition={{ duration: 1.6, ease: 'easeOut', delay: 0.5 }}
        />
      ))}
    </div>
  )
}

function Medallion({ glyph, confidence }) {
  return (
    <div className="medallion">
      <Mandala className="medal-spin" />
      <motion.div
        className="medal-rays"
        initial={{ scale: 0.2, opacity: 0.9 }}
        animate={{ scale: 2.4, opacity: 0 }}
        transition={{ duration: 1.4, ease: 'easeOut', delay: 0.3 }}
      />
      <svg viewBox="0 0 128 128" className="ring" aria-hidden="true">
        <circle cx="64" cy="64" r={R} className="ring-bg" />
        <motion.circle
          cx="64"
          cy="64"
          r={R}
          className="ring-fg"
          strokeDasharray={C}
          initial={{ strokeDashoffset: C }}
          animate={{ strokeDashoffset: C * (1 - confidence) }}
          transition={{ duration: 1.5, ease: 'easeOut', delay: 0.5 }}
          transform="rotate(-90 64 64)"
        />
      </svg>
      <motion.div
        className="glyph-big"
        lang="jv"
        initial={{ scale: 0, rotate: -35, filter: 'blur(14px)', opacity: 0 }}
        animate={{ scale: 1, rotate: 0, filter: 'blur(0px)', opacity: 1 }}
        transition={{ type: 'spring', damping: 9, stiffness: 90, delay: 0.25 }}
      >
        {glyph}
      </motion.div>
    </div>
  )
}

function Percent({ value }) {
  const v = useMotionValue(0)
  const text = useTransform(v, (x) => `${(x * 100).toFixed(1)}%`)
  useEffect(() => {
    const controls = animate(v, value, { duration: 1.5, delay: 0.5, ease: 'easeOut' })
    return () => controls.stop()
  }, [v, value])
  return <motion.span>{text}</motion.span>
}

export default function ResultPanel({ result, labels }) {
  const [state, setState] = useState('ask')
  const [chosen, setChosen] = useState(null)

  const send = async (isCorrect, correctLabel = null) => {
    setState('sending')
    try {
      await sendFeedback({
        source: result.source,
        prediction: result.prediction,
        confidence: result.confidence,
        is_correct: isCorrect,
        correct_label: correctLabel,
        top: result.top.map((t) => t.label),
      })
      setChosen(correctLabel)
      setState('done')
    } catch {
      setState('error')
    }
  }

  return (
    <div className="result">
      <div className="result-main">
        {result.confidence >= 0.8 && <Burst />}
        <Medallion glyph={result.glyph} confidence={result.confidence} />
        <motion.div initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.6, duration: 0.7 }}>
          <div className="muted small">Hasil pengenalan</div>
          <div className="label-big">{result.prediction}</div>
          <div className="confidence">
            Keyakinan <Percent value={result.confidence} />
          </div>
        </motion.div>
      </div>

      {result.low_confidence && (
        <motion.div className="warning" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1 }}>
          Model kurang yakin (di bawah {pct(result.threshold)}). Coba tulis ulang dengan lebih jelas, atau lihat pilihan
          lain di bawah.
        </motion.div>
      )}

      <h3>3 kemungkinan teratas</h3>
      <ul className="top-list">
        {result.top.map((t, i) => (
          <motion.li
            key={t.label}
            className={i === 0 ? 'first' : ''}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.8 + i * 0.12 }}
          >
            <span className="top-glyph" lang="jv">
              {t.glyph}
            </span>
            <span className="top-label">{t.label}</span>
            <span className="bar">
              <motion.span
                className="bar-fill"
                initial={{ width: 0 }}
                animate={{ width: pct(t.prob) }}
                transition={{ duration: 1.1, delay: 0.9 + i * 0.12, ease: 'easeOut' }}
              />
            </span>
            <span className="top-prob">{pct(t.prob)}</span>
          </motion.li>
        ))}
      </ul>

      <details className="model-view">
        <summary>Gambar yang dilihat model</summary>
        <div className="model-view-body">
          <img src={result.processed_image} alt="Gambar setelah preprocessing" />
          <p className="muted small">
            Setelah preprocessing: hitam-putih (Otsu), bintik kecil dihapus, dipotong ke tulisan, dibuat persegi, lalu
            di-resize. Waktu: preprocessing {result.timing_ms.preprocess} ms, model {result.timing_ms.model} ms.
          </p>
        </div>
      </details>

      <div className="feedback">
        {state === 'ask' && (
          <>
            <span>Apakah hasilnya benar?</span>
            <div className="feedback-buttons">
              <button type="button" className="btn ok" onClick={() => send(true)}>
                ✓ Benar
              </button>
              <button type="button" className="btn bad" onClick={() => setState('choose')}>
                ✗ Salah
              </button>
            </div>
          </>
        )}
        {state === 'choose' && (
          <>
            <span>Huruf yang benar:</span>
            <div className="label-grid">
              {labels
                .filter((l) => l.label !== result.prediction)
                .map((l, i) => (
                  <motion.button
                    type="button"
                    key={l.label}
                    className="label-chip"
                    onClick={() => send(false, l.label)}
                    initial={{ opacity: 0, scale: 0.7 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: i * 0.02 }}
                    whileHover={{ y: -3 }}
                  >
                    <span lang="jv">{l.glyph}</span> {l.label}
                  </motion.button>
                ))}
            </div>
            <button type="button" className="btn ghost small-btn" onClick={() => setState('ask')}>
              Batal
            </button>
          </>
        )}
        {state === 'sending' && <span className="muted">Menyimpan…</span>}
        {state === 'done' && (
          <motion.span className="thanks" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}>
            Matur nuwun! Feedback tersimpan{chosen ? ` (huruf yang benar: ${chosen})` : ''}.
          </motion.span>
        )}
        {state === 'error' && (
          <span className="error">
            Feedback gagal disimpan.{' '}
            <button type="button" className="link" onClick={() => setState('ask')}>
              Coba lagi
            </button>
          </span>
        )}
      </div>
    </div>
  )
}
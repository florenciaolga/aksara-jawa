import { useState } from 'react'
import { sendFeedback } from '../api.js'

const pct = (p) => `${(p * 100).toFixed(1)}%`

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
        <div className="glyph-big" lang="jv">
          {result.glyph}
        </div>
        <div>
          <div className="muted small">Hasil pengenalan</div>
          <div className="label-big">{result.prediction}</div>
          <div className="confidence">Keyakinan {pct(result.confidence)}</div>
        </div>
      </div>

      {result.low_confidence && (
        <div className="warning">
          Model kurang yakin (di bawah {pct(result.threshold)}). Coba tulis ulang dengan lebih jelas,
          atau lihat pilihan lain di bawah.
        </div>
      )}

      <h3>3 kemungkinan teratas</h3>
      <ul className="top-list">
        {result.top.map((t, i) => (
          <li key={t.label} className={i === 0 ? 'first' : ''}>
            <span className="top-glyph" lang="jv">
              {t.glyph}
            </span>
            <span className="top-label">{t.label}</span>
            <span className="bar">
              <span className="bar-fill" style={{ width: pct(t.prob) }} />
            </span>
            <span className="top-prob">{pct(t.prob)}</span>
          </li>
        ))}
      </ul>

      <details className="model-view">
        <summary>Gambar yang dilihat model</summary>
        <div className="model-view-body">
          <img src={result.processed_image} alt="Gambar setelah preprocessing" />
          <p className="muted small">
            Setelah preprocessing: hitam-putih (Otsu), bintik kecil dihapus, dipotong ke tulisan, dibuat
            persegi, lalu di-resize. Waktu: preprocessing {result.timing_ms.preprocess} ms, model{' '}
            {result.timing_ms.model} ms.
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
                .map((l) => (
                  <button
                    type="button"
                    key={l.label}
                    className="label-chip"
                    onClick={() => send(false, l.label)}
                  >
                    <span lang="jv">{l.glyph}</span> {l.label}
                  </button>
                ))}
            </div>
            <button type="button" className="btn ghost small-btn" onClick={() => setState('ask')}>
              Batal
            </button>
          </>
        )}
        {state === 'sending' && <span className="muted">Menyimpan…</span>}
        {state === 'done' && (
          <span className="thanks">
            Terima kasih! Feedback tersimpan{chosen ? ` (huruf yang benar: ${chosen})` : ''}.
          </span>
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

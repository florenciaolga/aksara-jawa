import { useEffect, useState } from 'react'
import { getHealth, predict } from './api.js'
import DrawCanvas from './components/DrawCanvas.jsx'
import UploadPanel from './components/UploadPanel.jsx'
import ResultPanel from './components/ResultPanel.jsx'

const TABS = [
  { id: 'canvas', label: 'Tulis di layar' },
  { id: 'upload', label: 'Unggah foto kertas' },
]

export default function App() {
  const [tab, setTab] = useState('canvas')
  const [info, setInfo] = useState(null)
  const [serverError, setServerError] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    getHealth()
      .then(setInfo)
      .catch((e) => setServerError(e.message))
  }, [])

  const recognise = async (blob, source, filename) => {
    setBusy(true)
    setError('')
    setResult(null)
    try {
      setResult(await predict(blob, source, filename))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const switchTab = (id) => {
    setTab(id)
    setResult(null)
    setError('')
  }

  return (
    <div className="page">
      <header className="header">
        <div className="header-glyphs" lang="jv" aria-hidden="true">
          ꦲꦤꦕꦫꦏ
        </div>
        <h1>Pengenal Aksara Jawa</h1>
        <p className="subtitle">
          Tulis atau foto satu huruf dasar (nglegena) aksara Jawa, lalu model akan menebak hurufnya.
        </p>
      </header>

      {serverError && <div className="banner error-banner">{serverError}</div>}

      <main className="layout">
        <section className="card">
          <div className="tabs" role="tablist">
            {TABS.map((t) => (
              <button
                type="button"
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                className={'tab' + (tab === t.id ? ' active' : '')}
                onClick={() => switchTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          {tab === 'canvas' ? (
            <DrawCanvas onSubmit={recognise} busy={busy} />
          ) : (
            <UploadPanel onSubmit={recognise} busy={busy} />
          )}
        </section>

        <section className="card">
          {result ? (
            <ResultPanel key={result.processed_image} result={result} labels={info?.labels || []} />
          ) : (
            <div className="placeholder">
              {busy ? (
                <div className="spinner" aria-label="Memproses" />
              ) : error ? (
                <p className="error">{error}</p>
              ) : (
                <p className="muted">Hasil pengenalan akan muncul di sini.</p>
              )}
            </div>
          )}
        </section>
      </main>

      {info && (
        <section className="card reference">
          <h2>20 huruf yang dikenali</h2>
          <div className="reference-grid">
            {info.labels.map((l) => (
              <div key={l.label} className="reference-item">
                <span className="reference-glyph" lang="jv">
                  {l.glyph}
                </span>
                <span>{l.label}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <footer className="footer muted small">
        Model: {info ? info.model : '…'} · Proyek Deep Learning COMP6826001 · BINUS University
      </footer>
    </div>
  )
}

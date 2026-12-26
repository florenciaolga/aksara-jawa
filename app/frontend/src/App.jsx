import { useEffect, useState } from 'react'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { getHealth, predict } from './api.js'
import { shouldShowIntro } from './lib/intro.js'
import Background from './components/Background.jsx'
import Intro from './components/Intro.jsx'
import Hero from './components/Hero.jsx'
import Panel from './components/Panel.jsx'
import DrawCanvas from './components/DrawCanvas.jsx'
import UploadPanel from './components/UploadPanel.jsx'
import ResultPanel from './components/ResultPanel.jsx'
import Mandala from './art/Mandala.jsx'
import Mascot from './components/Mascot.jsx'

const TABS = [
  { id: 'canvas', label: 'Tulis di layar' },
  { id: 'upload', label: 'Unggah foto kertas' },
]

export default function App() {
  const [intro] = useState(shouldShowIntro)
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

  const t0 = intro ? 3.0 : 0.1

  return (
    <>
      <Background />
      <Intro enabled={intro} />
      <div className="grain" aria-hidden="true" />

      <div className="page">
        <Hero delay={t0} />

        {serverError && <div className="banner error-banner">{serverError}</div>}

        <main className="layout">
          <Panel delay={t0 + 0.2}>
            <LayoutGroup>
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
                    {tab === t.id && (
                      <motion.span layoutId="tab-pill" className="tab-pill" transition={{ type: 'spring', stiffness: 380, damping: 30 }} />
                    )}
                    <span className="tab-label">{t.label}</span>
                  </button>
                ))}
              </div>
            </LayoutGroup>
            <AnimatePresence mode="wait">
              <motion.div
                key={tab}
                initial={{ opacity: 0, x: tab === 'canvas' ? -24 : 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: tab === 'canvas' ? 24 : -24 }}
                transition={{ duration: 0.25 }}
              >
                {tab === 'canvas' ? <DrawCanvas onSubmit={recognise} busy={busy} /> : <UploadPanel onSubmit={recognise} busy={busy} />}
              </motion.div>
            </AnimatePresence>
          </Panel>

          <Panel delay={t0 + 0.35}>
            <AnimatePresence mode="wait">
              {result ? (
                <motion.div key={result.processed_image} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <ResultPanel result={result} labels={info?.labels || []} />
                </motion.div>
              ) : (
                <motion.div
                  key={busy ? 'busy' : error ? 'error' : 'idle'}
                  className="placeholder"
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                >
                  {busy ? (
                    <>
                      <Mandala className="spinner" />
                      <p className="muted pulse">Mengeja aksara…</p>
                    </>
                  ) : error ? (
                    <p className="error">{error}</p>
                  ) : (
                    <Mascot />
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </Panel>
        </main>

        {info && (
          <Panel className="reference" delay={0.1}>
            <h2>20 huruf yang dikenali</h2>
            <div className="reference-grid">
              {info.labels.map((l, i) => (
                <motion.div
                  key={l.label}
                  className="reference-item"
                  initial={{ opacity: 0, y: 24, scale: 0.8 }}
                  whileInView={{ opacity: 1, y: 0, scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.035, type: 'spring', damping: 14 }}
                  whileHover={{ y: -6, rotate: -2 }}
                >
                  <span className="reference-glyph" lang="jv">
                    {l.glyph}
                  </span>
                  <span>{l.label}</span>
                </motion.div>
              ))}
            </div>
          </Panel>
        )}

        <footer className="footer muted small">
          Model: {info ? info.model : '…'} · Proyek Deep Learning COMP6826001 · BINUS University
        </footer>
      </div>
    </>
  )
}
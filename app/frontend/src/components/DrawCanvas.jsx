import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'

const SIZE = 400

export default function DrawCanvas({ onSubmit, busy }) {
  const canvasRef = useRef(null)
  const drawing = useRef(false)
  const last = useRef(null)
  const [strokes, setStrokes] = useState([])
  const [brush, setBrush] = useState(14)
  const [empty, setEmpty] = useState(true)

  const ctx = () => canvasRef.current.getContext('2d')

  const paintWhite = useCallback(() => {
    const c = canvasRef.current.getContext('2d')
    c.fillStyle = '#ffffff'
    c.fillRect(0, 0, SIZE, SIZE)
  }, [])

  useEffect(() => {
    paintWhite()
  }, [paintWhite])

  const clear = () => {
    paintWhite()
    setStrokes([])
    setEmpty(true)
  }

  const point = (e) => {
    const rect = canvasRef.current.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) / rect.width) * SIZE,
      y: ((e.clientY - rect.top) / rect.height) * SIZE,
    }
  }

  const dot = (p) => {
    const c = ctx()
    c.fillStyle = '#111111'
    c.beginPath()
    c.arc(p.x, p.y, brush / 2, 0, Math.PI * 2)
    c.fill()
  }

  const start = (e) => {
    e.preventDefault()
    canvasRef.current.setPointerCapture(e.pointerId)
    setStrokes((s) => [...s.slice(-19), ctx().getImageData(0, 0, SIZE, SIZE)])
    drawing.current = true
    last.current = point(e)
    dot(last.current)
    setEmpty(false)
  }

  const move = (e) => {
    if (!drawing.current) return
    e.preventDefault()
    const p = point(e)
    const c = ctx()
    c.strokeStyle = '#111111'
    c.lineWidth = brush
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.beginPath()
    c.moveTo(last.current.x, last.current.y)
    c.lineTo(p.x, p.y)
    c.stroke()
    last.current = p
  }

  const end = () => {
    drawing.current = false
  }

  const undo = () => {
    if (!strokes.length) return
    ctx().putImageData(strokes[strokes.length - 1], 0, 0)
    setStrokes(strokes.slice(0, -1))
    if (strokes.length === 1) setEmpty(true)
  }

  const submit = () => {
    canvasRef.current.toBlob((blob) => onSubmit(blob, 'canvas', 'canvas.png'), 'image/png')
  }

  return (
    <div className="input-panel">
      <p className="hint">
        Tulis <strong>satu huruf</strong> aksara Jawa di dalam bingkai ini.
      </p>

      <div className="canvas-frame">
        <canvas
          ref={canvasRef}
          width={SIZE}
          height={SIZE}
          className="draw-canvas"
          aria-label="Kanvas untuk menulis huruf"
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          onPointerLeave={end}
        />
        <div className="canvas-guide" aria-hidden="true" />
        <AnimatePresence>
          {empty && (
            <motion.div
              className="canvas-ghost"
              lang="jv"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, scale: 1.4, filter: 'blur(6px)' }}
              transition={{ duration: 0.5 }}
              aria-hidden="true"
            >
              <motion.span animate={{ y: [0, -10, 0], opacity: [0.18, 0.32, 0.18] }} transition={{ repeat: Infinity, duration: 4.5, ease: 'easeInOut' }}>
                ꦲ
              </motion.span>
              <small>mulai menulis…</small>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="toolbar">
        <label className="brush">
          Tebal
          <input type="range" min="6" max="28" value={brush} onChange={(e) => setBrush(Number(e.target.value))} />
        </label>
        <button type="button" className="btn ghost" onClick={undo} disabled={!strokes.length || busy}>
          Undo
        </button>
        <button type="button" className="btn ghost" onClick={clear} disabled={empty || busy}>
          Hapus
        </button>
      </div>

      <motion.button
        type="button"
        className="btn primary wide"
        onClick={submit}
        disabled={empty || busy}
        whileHover={{ scale: empty || busy ? 1 : 1.025 }}
        whileTap={{ scale: 0.97 }}
      >
        {busy ? 'Mengenali…' : 'Kenali huruf'}
      </motion.button>
    </div>
  )
}
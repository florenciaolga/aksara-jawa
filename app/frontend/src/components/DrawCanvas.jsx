import { useCallback, useEffect, useRef, useState } from 'react'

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
    const prev = strokes[strokes.length - 1]
    ctx().putImageData(prev, 0, 0)
    setStrokes(strokes.slice(0, -1))
    if (strokes.length === 1) setEmpty(true)
  }

  const submit = () => {
    canvasRef.current.toBlob((blob) => onSubmit(blob, 'canvas', 'canvas.png'), 'image/png')
  }

  return (
    <div className="input-panel">
      <p className="hint">Tulis <strong>satu huruf</strong> aksara Jawa di kotak putih ini.</p>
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
      <div className="toolbar">
        <label className="brush">
          Tebal
          <input
            type="range"
            min="6"
            max="28"
            value={brush}
            onChange={(e) => setBrush(Number(e.target.value))}
          />
        </label>
        <button type="button" className="btn ghost" onClick={undo} disabled={!strokes.length || busy}>
          Undo
        </button>
        <button type="button" className="btn ghost" onClick={clear} disabled={empty || busy}>
          Hapus
        </button>
      </div>
      <button type="button" className="btn primary wide" onClick={submit} disabled={empty || busy}>
        {busy ? 'Mengenali…' : 'Kenali huruf'}
      </button>
    </div>
  )
}

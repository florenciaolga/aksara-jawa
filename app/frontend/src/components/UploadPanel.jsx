import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'

function CameraIcon() {
  return (
    <svg viewBox="0 0 64 64" width="64" height="64" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 22h10l4-7h20l4 7h10v28H8z" />
      <circle cx="32" cy="35" r="9" />
      <circle cx="32" cy="35" r="3.5" fill="currentColor" fillOpacity="0.3" />
      <path d="M46 28h4" />
    </svg>
  )
}

export default function UploadPanel({ onSubmit, busy }) {
  const inputRef = useRef(null)
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview])

  const pick = (f) => {
    if (!f) return
    if (!f.type.startsWith('image/')) {
      setError('Pilih file gambar (JPG atau PNG).')
      return
    }
    setError('')
    setFile(f)
    setPreview(URL.createObjectURL(f))
  }

  const reset = () => {
    setFile(null)
    setPreview(null)
  }

  const onDrop = (e) => {
    e.preventDefault()
    setDragging(false)
    pick(e.dataTransfer.files[0])
  }

  return (
    <div className="input-panel">
      <p className="hint">
        Unggah foto <strong>satu huruf</strong> yang ditulis di kertas. Usahakan latar polos dan huruf terlihat jelas.
      </p>
      <div
        className={'dropzone' + (dragging ? ' dragging' : '')}
        onClick={() => inputRef.current.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && inputRef.current.click()}
      >
        {file && preview ? (
          <motion.img
            src={preview}
            alt="Gambar yang dipilih"
            className="upload-preview"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
          />
        ) : (
          <div className="dropzone-text">
            <motion.span
              className="dropzone-icon"
              animate={{ y: [0, -8, 0], rotate: [-3, 3, -3] }}
              transition={{ repeat: Infinity, duration: 4, ease: 'easeInOut' }}
            >
              <CameraIcon />
            </motion.span>
            <span>Klik untuk memilih atau mengambil foto</span>
            <span className="muted">atau seret gambar ke sini</span>
          </div>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          pick(e.target.files[0])
          e.target.value = ''
        }}
      />
      {error && <p className="error">{error}</p>}
      <div className="toolbar">
        {file && <span className="filename">{file.name}</span>}
        {file && (
          <button type="button" className="btn ghost" onClick={reset} disabled={busy}>
            Ganti
          </button>
        )}
      </div>
      <motion.button
        type="button"
        className="btn primary wide"
        onClick={() => onSubmit(file, 'upload', file.name)}
        disabled={!file || busy}
        whileHover={{ scale: !file || busy ? 1 : 1.025 }}
        whileTap={{ scale: 0.97 }}
      >
        {busy ? 'Mengenali…' : 'Kenali huruf'}
      </motion.button>
    </div>
  )
}
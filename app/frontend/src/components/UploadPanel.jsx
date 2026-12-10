import { useEffect, useRef, useState } from 'react'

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
        Unggah foto <strong>satu huruf</strong> yang ditulis di kertas. Usahakan latar polos dan
        huruf terlihat jelas.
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
          <img src={preview} alt="Gambar yang dipilih" className="upload-preview" />
        ) : (
          <div className="dropzone-text">
            <span className="dropzone-icon">📷</span>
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
      <button
        type="button"
        className="btn primary wide"
        onClick={() => onSubmit(file, 'upload', file.name)}
        disabled={!file || busy}
      >
        {busy ? 'Mengenali…' : 'Kenali huruf'}
      </button>
    </div>
  )
}

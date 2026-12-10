const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

async function request(path, options) {
  let res
  try {
    res = await fetch(BASE + path, options)
  } catch {
    throw new Error('Tidak bisa terhubung ke server. Pastikan backend sedang berjalan.')
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    const detail = typeof body.detail === 'string' ? body.detail : `Server error (${res.status})`
    throw new Error(translate(detail))
  }
  return body
}

const MESSAGES = {
  'No writing found in the image.': 'Tidak ada tulisan yang terdeteksi di gambar.',
  'File is not a readable image.': 'File bukan gambar yang bisa dibaca.',
  'Image is larger than 10 MB.': 'Ukuran gambar lebih dari 10 MB.',
  'Empty file.': 'File kosong.',
}
const translate = (msg) => MESSAGES[msg] || msg

export function getHealth() {
  return request('/api/health')
}

export function predict(blob, source, filename = 'image.png') {
  const form = new FormData()
  form.append('image', blob, filename)
  form.append('source', source)
  return request('/api/predict', { method: 'POST', body: form })
}

export function sendFeedback(feedback) {
  return request('/api/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(feedback),
  })
}

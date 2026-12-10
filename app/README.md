# Web app: Pengenal Aksara Jawa

Web app untuk mengenali 20 huruf dasar aksara Jawa memakai model final
(`models/final_resnet18.pt`, ResNet-18, test accuracy 97,9%).

- **Backend:** FastAPI (`app/backend/main.py`). Memakai `src/preprocess.py` dan `src/models.py`
  yang sama dengan training, jadi preprocessing di app identik dengan eksperimen.
- **Frontend:** React + Vite (`app/frontend/`). Input lewat **canvas** (tulis di layar) atau
  **unggah/foto kertas**. Menampilkan top-3, confidence, gambar setelah preprocessing,
  dan tombol feedback benar/salah untuk user testing.

```
app/
├── backend/
│   ├── main.py            API + menyajikan hasil build frontend
│   ├── requirements.txt   library untuk menjalankan app
│   └── feedback/          (dibuat otomatis) feedback.csv dari user testing
└── frontend/
    ├── src/
    │   ├── App.jsx                 halaman utama
    │   ├── api.js                  panggilan ke backend
    │   ├── index.css               tampilan
    │   └── components/
    │       ├── DrawCanvas.jsx      canvas untuk menulis
    │       ├── UploadPanel.jsx     unggah / ambil foto
    │       └── ResultPanel.jsx     hasil + feedback
    ├── package.json, vite.config.js, eslint.config.js, index.html
    └── dist/              (hasil npm run build)
```

## Menjalankan di laptop

Butuh `.venv` proyek (Python 3.11) dan Node.js 20+.

**Sekali saja:** install library.

```powershell
.venv\Scripts\python -m pip install -r app\backend\requirements.txt
```

```powershell
cd app\frontend; npm install
```

### Cara A: satu server (paling mudah)

```powershell
cd app\frontend; npm run build
```

```powershell
.venv\Scripts\python -m uvicorn app.backend.main:app --port 8000
```

Buka http://localhost:8000. Jalankan perintah uvicorn dari folder proyek (bukan dari `app/`).

### Cara B: mode development (frontend auto-reload saat kode diubah)

Terminal 1 (folder proyek):

```powershell
.venv\Scripts\python -m uvicorn app.backend.main:app --reload --port 8000
```

Terminal 2:

```powershell
cd app\frontend; npm run dev
```

Buka http://localhost:5173. Vite meneruskan `/api/...` ke backend di port 8000.

### Cek kode frontend

```powershell
cd app\frontend; npm run lint
```

## API

| Method | Path | Isi |
|---|---|---|
| GET | `/api/health` | nama model, 20 label + aksara, ukuran input |
| POST | `/api/predict` | form-data `image` (file), `source` (`canvas`/`upload`) → `prediction`, `confidence`, `top` (3), `low_confidence`, `processed_image`, `timing_ms` |
| POST | `/api/feedback` | JSON `{source, prediction, confidence, is_correct, correct_label, top}` → disimpan ke `feedback.csv` |
| GET | `/api/feedback` | ringkasan akurasi feedback per sumber (canvas / upload) |

Dokumentasi interaktif otomatis: http://localhost:8000/docs.

Jika confidence < 0,5, app menampilkan peringatan "kurang yakin" (di test set, semua prediksi
salah punya confidence 0,33–0,44). Batas ini bisa diubah lewat environment variable
`LOW_CONFIDENCE`.

## User testing

Setiap kali penguji menekan **Benar** / **Salah**, satu baris ditambahkan ke
`app/backend/feedback/feedback.csv`:

```
time, source, prediction, confidence, is_correct, correct_label, top3, model
```

Untuk laporan: baca file ini dengan pandas, lalu hitung akurasi per `source`
(canvas vs foto kertas) dan huruf yang paling sering salah. Ringkasan cepat:
http://localhost:8000/api/feedback.

> Di hosting gratis (mis. Hugging Face Spaces) file ini **hilang saat server restart**.
> Untuk user testing, paling aman jalankan app di laptop sendiri, atau unduh CSV-nya
> sebelum server restart.

## Deploy

Model memakai PyTorch, jadi butuh server Python (tidak bisa hanya hosting statis).
Semua sudah dibungkus dalam satu `Dockerfile` di folder proyek:

```powershell
docker build -t aksara-jawa .
```

```powershell
docker run -p 8000:8000 aksara-jawa
```

Pilihan hosting gratis yang cocok:

1. **Hugging Face Spaces (disarankan)**: buat Space baru → SDK **Docker** → upload
   `Dockerfile`, `.dockerignore`, `src/preprocess.py`, `src/models.py`, `app/`
   (tanpa `node_modules` dan `dist`), dan `models/final_resnet18.pt` (43 MB, pakai Git LFS).
   Tambahkan `app_port: 8000` di header README Space. RAM gratis 16 GB, cukup untuk ResNet-18 di CPU.
2. **Render / Railway**: hubungkan repo GitHub, pilih deploy dari Dockerfile.
   Paket gratis Render punya RAM 512 MB; ResNet-18 + PyTorch bisa mepet, jadi pilih
   Hugging Face kalau server gagal start karena memori.

Kalau frontend mau di-host terpisah (mis. Vercel): build dengan
`VITE_API_URL=https://alamat-backend` dan jalankan backend dengan
`CORS_ORIGINS=https://alamat-frontend`.

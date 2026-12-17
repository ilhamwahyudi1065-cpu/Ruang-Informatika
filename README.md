# Ruang Informatika (LMS SMA MQ)

LMS untuk guru dan siswa: materi, tugas, CBT, absensi, dan halaman admin sekolah.
Berjalan di **Cloudflare Pages** (situs + server) dengan database **Cloudflare D1**, dan login memakai **akun Google** yang didaftarkan admin sekolah.

```
public/      ← halaman situs (HTML, CSS, JS)
functions/   ← alamat API server (dijalankan otomatis oleh Cloudflare Pages)
server/      ← logika server: database, aturan akses, login
```

Setiap kali Anda **push** ke GitHub dari VS Code, Cloudflare otomatis memasang versi terbaru (1–2 menit).

---

## Pemasangan pertama (sekali saja, ±20 menit)

### 1. Hubungkan repository ke Cloudflare Pages
1. Daftar / masuk di <https://dash.cloudflare.com>.
2. Menu **Workers & Pages** → **Create** → pilih tab **Pages** → **Connect to Git** (Import an existing Git repository).
   Bila yang muncul halaman *Workers*, cari tulisan kecil **"Looking to deploy Pages? Get started"**.
3. Pilih repository **lms-smamq-cloudflare** → **Begin setup**.
4. Isi pengaturan build:
   - **Project name**: `lms-smamq` (menentukan alamat situs: `https://lms-smamq.pages.dev`)
   - **Framework preset**: `None`
   - **Build command**: *(kosongkan)*
   - **Build output directory**: `public`
5. Klik **Save and Deploy**. Tunggu sampai selesai, lalu catat alamat situs Anda.

### 2. Buat database D1 dan sambungkan
1. Menu **Storage & Databases** → **D1 SQL Database** → **Create** → nama `lms-smamq` → **Create**.
   Tabel **dibuat otomatis** oleh server saat pertama dipakai — tidak perlu menjalankan SQL apa pun.
2. Buka proyek Pages Anda → **Settings** → **Bindings** → **Add** → **D1 database**:
   - **Variable name**: `DB` (huruf besar, persis)
   - **D1 database**: `lms-smamq`
   - **Save**

### 3. Isi variabel rahasia
Proyek Pages → **Settings** → **Variables and Secrets** → **Add** (untuk lingkungan **Production**):

| Nama | Isi | Jenis |
|---|---|---|
| `GOOGLE_CLIENT_ID` | Client ID dari Google Cloud (`....apps.googleusercontent.com`) | Text |
| `GOOGLE_CLIENT_SECRET` | Client secret dari Google Cloud (`GOCSPX-...`) | **Secret** |
| `ADMIN_EMAIL` | Email Google Anda sebagai admin pertama | Text |

Saat `ADMIN_EMAIL` login pertama kali, akunnya otomatis dibuat sebagai **admin**.

### 4. Perbarui Google Cloud
Di <https://console.cloud.google.com> → **Google Auth Platform**:
1. **Clients** → klik client Anda → **Authorized redirect URIs** → **Add URI**:
   ```
   https://lms-smamq.pages.dev/api/auth/callback
   ```
   (ganti `lms-smamq` dengan nama proyek Anda) → **Save**.
2. **Branding** → **Authorized domains** → tambahkan `lms-smamq.pages.dev`.
   Perbarui juga tautan halaman: `https://lms-smamq.pages.dev/index.html`, `/privasi.html`, `/syarat.html`.
3. **Audience**: selama status **Testing**, hanya **Test users** yang bisa login. Klik **Publish app** sebelum dipakai guru dan siswa.

### 5. Pasang ulang agar pengaturan berlaku
Proyek Pages → **Deployments** → pada deployment teratas klik **⋯** → **Retry deployment**.
(Binding dan variabel hanya berlaku untuk deployment **baru**.)

### 6. Coba login
Buka `https://lms-smamq.pages.dev/masuk.html?peran=admin` → **Masuk dengan Google** → halaman **Admin** terbuka.
Lalu: buat **Kelas** → daftarkan **Akun** (atau **Impor CSV**) → centang **Pengampu**.

---

## Menambah fitur / mengubah tampilan
1. Ubah file di VS Code.
2. **Commit** lalu **Push** ke GitHub.
3. Cloudflare memasang otomatis. Pantau di proyek Pages → **Deployments**.

Ingin mencoba tampilan tanpa internet? Buka `public/index.html` langsung (klik dua kali). Situs berjalan dalam **mode demo** dengan data contoh.

### Uji di komputer sendiri (opsional, untuk pengembang)
```bash
npm install -g wrangler
# buat file .dev.vars berisi:  DEV_LOGIN=1  dan  ADMIN_EMAIL=email-anda
wrangler pages dev public --d1=DB
```
`DEV_LOGIN` hanya bekerja di `localhost`, tidak pernah aktif di internet. File `.dev.vars` tidak ikut ter-upload (ada di `.gitignore`).

---

## Keamanan yang dijaga server
- Hanya email yang didaftarkan admin yang bisa masuk. Akun nonaktif langsung keluar dari semua perangkat.
- Siswa hanya melihat materi, tugas, dan ujian yang **diterbitkan** untuk kelasnya. Guru hanya mengelola miliknya di kelas yang ia ampu.
- **Kunci jawaban CBT tidak pernah dikirim ke siswa**; nilai dihitung server.
- **Waktu ujian dijaga server**: jawaban yang dikirim setelah batas waktu (+1 menit) diabaikan.
- Siswa tidak bisa mengisi nilai sendiri atau mengumpulkan ulang tugas yang sudah dinilai.
- Akun atau kelas yang sudah punya data tidak bisa dihapus (nonaktifkan saja).
- Sesi login disimpan sebagai cookie aman (HttpOnly, Secure) dan berlaku 7 hari.

## Masalah umum
| Gejala | Solusi |
|---|---|
| "Database belum dihubungkan" | Langkah 2.2: binding harus bernama `DB`, lalu Retry deployment. |
| "Login Google belum diatur di server" | Langkah 3: isi `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET`, lalu Retry deployment. |
| Google: `redirect_uri_mismatch` | Langkah 4.1: alamat harus persis `https://<proyek>.pages.dev/api/auth/callback`. |
| Google: "access blocked / app not verified" | Tambahkan email di **Test users**, atau **Publish app**. |
| "Email Google ini belum didaftarkan" | Email belum ada di menu **Akun** admin (lihat email yang tertera di pesan). Admin pertama: cek `ADMIN_EMAIL`. |
| Guru: "belum ditugaskan ke kelas" | Admin mencentang kelas guru itu di menu **Pengampu**. |

## Yang belum
Catatan absensi dan pengumuman masih disimpan di browser; Beranda guru masih data contoh; belum ada unggah file langsung dan soal esai.

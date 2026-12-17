# Ruang Informatika (LMS SMA MQ)

LMS untuk guru dan siswa: materi, tugas, CBT, absensi, dan halaman admin sekolah.
Berjalan di **Cloudflare Workers** (situs + server) dengan database **Cloudflare D1**, dan login memakai **akun Google** yang didaftarkan admin sekolah.

```
public/         ← halaman situs (HTML, CSS, JS)
src/index.js    ← pintu masuk Worker (mengarahkan /api/... ke server)
functions/      ← alamat API server (juga dipakai bila dipasang sebagai Cloudflare Pages)
server/         ← logika server: database, aturan akses, login
wrangler.jsonc  ← pengatur## Pemasangan pertama (sekali saja)

### 1. Worker tersambung ke GitHub
Di <https://dash.cloudflare.com> → **Workers & Pages** → **Create** → **Import a repository** → pilih **Ruang-Informatika**.
Nama Worker harus **`ruang-informatika`** (sama dengan `"name"` di `wrangler.jsonc`). Build command bawaan (`npx wrangler deploy`) biarkan saja.

### 2. Database D1
1. **Storage & databases** → **D1 SQLite Database** → **Create** → nama `lms-smamq`.
2. Salin **Database ID** di halaman database itu, lalu tempel di `wrangler.jsonc` pada `"database_id"`, commit, dan push.
   Tabel **dibuat otomatis** saat server pertama dipakai — tidak perlu menjalankan SQL.

### 3. Variabel rahasia
Worker **ruang-informatika** → **Settings** → **Variables and Secrets** → **Add**:

| Nama | Isi | Jenis |
|---|---|---|
| `GOOGLE_CLIENT_ID` | Client ID dari Google Cloud (`....apps.googleusercontent.com`) | Text |
| `GOOGLE_CLIENT_SECRET` | Client secret dari Google Cloud (`GOCSPX-...`) | **Secret** |
| `ADMIN_EMAIL` | Email Google Anda sebagai admin pertama | Text |

Saat `ADMIN_EMAIL` login pertama kali, akunnya otomatis dibuat sebagai **admin**. (`keep_vars` di `wrangler.jsonc` menjaga variabel ini tidak terhapus saat deploy.)

### 4. Alamat situs
Setelah deploy berhasil, alamat situs tampil di Worker → **Settings → Domains & Routes** (bentuk: `https://ruang-informatika.<nama-akun>.workers.dev`).

### 5. Google Cloud
Di <https://console.cloud.google.com> → **Google Auth Platform**:
1. **Clients** → client Anda → **Authorized redirect URIs** → tambahkan `https://<alamat-situs>/api/auth/callback`.
2. **Audience**: selama status **Testing**, hanya **Test users** yang bisa login. Klik **Publish app** sebelum dipakai guru dan siswa.

### 6. Coba login
Buka `https://<alamat-situs>/masuk.html?peran=admin` → **Masuk dengan Google** → halaman **Admin** terbuka.
Lalu: buat **Kelas** → daftarkan **Akun** (atau **Impor CSV**) → centang **Pengampu**.

---

asuk.html?peran=admin` → **Masuk dengan Google** → halaman **Admin** terbuka.
Lalu: buat **Kelas** → daftarkan **Akun** (atau **Impor CSV**) → centang **Pengampu**.

---

## Menambah fitur / mengubah tampilan
1. Ubah file di VS Code.
2. **Commit** lalu **Push** ke GitHub.
3. Cloudflare memasang otomatis. Pantau di Worker → **Deployments**.

Ingin mencoba tampilan tanpa internet? Buka `public/index.html` langsung (klik dua kali). Situs berjalan dalam **mode demo** dengan data contoh.

### Uji di komputer sendiri (opsional, untuk pengembang)
```bash
npm install -g wrangler
# buat file .dev.vars berisi:  DEV_LOGIN=1  dan  ADMIN_EMAIL=email-anda
wrangler dev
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
| Deploy gagal: database_id | Langkah 2.2: isi `database_id` yang benar di `wrangler.jsonc`. |
| "Database belum dihubungkan" | Periksa `d1_databases` di `wrangler.jsonc` (binding harus `DB`). |
| "Login Google belum diatur di server" | Langkah 3: isi `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET`. |
| Google: `redirect_uri_mismatch` | Langkah 5.1: alamat harus persis `https://<alamat-situs>/api/auth/callback`. |
| Google: "access blocked / app not verified" | Tambahkan email di **Test users**, atau **Publish app**. |
| "Email Google ini belum didaftarkan" | Email belum ada di menu **Akun** admin (lihat email yang tertera di pesan). Admin pertama: cek `ADMIN_EMAIL`. |
| Guru: "belum ditugaskan ke kelas" | Admin mencentang kelas guru itu di menu **Pengampu**. |

## Yang belum
Catatan absensi dan pengumuman masih disimpan di browser; Beranda guru masih data contoh; belum ada unggah file langsung dan soal esai.

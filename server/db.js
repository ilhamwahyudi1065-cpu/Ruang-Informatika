// ============================================================
//  RUANG INFORMATIKA : FONDASI SERVER (Cloudflare D1)
//  - Skema tabel dibuat otomatis saat server pertama kali dipakai
//  - Fungsi bantu query, sesi login, dan galat yang ramah
// ============================================================

// ---------- Galat yang aman ditampilkan ke pengguna ----------
export class Galat extends Error {
  constructor(pesan, status = 400) { super(pesan); this.status = status; }
}
export const tolak = (pesan = 'Kamu tidak punya izin untuk tindakan ini.') => { throw new Galat(pesan, 403); };

// ---------- Skema (dibuat otomatis, aman diulang) ----------
const SKEMA = [
  `CREATE TABLE IF NOT EXISTS kelas (
     id TEXT PRIMARY KEY, nama TEXT NOT NULL, tahun_ajaran TEXT, dibuat TEXT NOT NULL)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS kelas_nama_uq ON kelas (lower(trim(nama)))`,
  `CREATE TABLE IF NOT EXISTS akun (
     id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, nama TEXT NOT NULL,
     peran TEXT NOT NULL CHECK (peran IN ('admin','guru','siswa')),
     nomor_induk TEXT, kelas_id TEXT, aktif INTEGER NOT NULL DEFAULT 1,
     dibuat TEXT NOT NULL, diubah TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS akun_kelas_idx ON akun (kelas_id)`,
  `CREATE TABLE IF NOT EXISTS guru_kelas (guru_id TEXT NOT NULL, kelas_id TEXT NOT NULL, PRIMARY KEY (guru_id, kelas_id))`,
  `CREATE TABLE IF NOT EXISTS sesi (
     token_hash TEXT PRIMARY KEY, akun_id TEXT NOT NULL, dibuat TEXT NOT NULL, kedaluwarsa INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS sesi_akun_idx ON sesi (akun_id)`,
  `CREATE TABLE IF NOT EXISTS materi (
     id TEXT PRIMARY KEY, guru_id TEXT NOT NULL, kelas_id TEXT, bab INTEGER NOT NULL DEFAULT 1,
     judul TEXT NOT NULL, deskripsi TEXT, isi TEXT, jenis TEXT NOT NULL DEFAULT 'PDF', url TEXT,
     terbit INTEGER NOT NULL DEFAULT 0, dibuat TEXT NOT NULL, diubah TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS materi_guru_idx ON materi (guru_id)`,
  `CREATE TABLE IF NOT EXISTS progres (
     siswa_id TEXT NOT NULL, materi_id TEXT NOT NULL, persen INTEGER NOT NULL, diubah TEXT NOT NULL,
     PRIMARY KEY (siswa_id, materi_id))`,
  `CREATE TABLE IF NOT EXISTS tugas (
     id TEXT PRIMARY KEY, guru_id TEXT NOT NULL, kelas_id TEXT NOT NULL, judul TEXT NOT NULL, instruksi TEXT,
     tenggat TEXT, nilai_maks INTEGER NOT NULL DEFAULT 100, terbit INTEGER NOT NULL DEFAULT 1, dibuat TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS tugas_kelas_idx ON tugas (kelas_id)`,
  `CREATE TABLE IF NOT EXISTS pengumpulan (
     tugas_id TEXT NOT NULL, siswa_id TEXT NOT NULL, terkumpul INTEGER NOT NULL DEFAULT 0, jawaban TEXT,
     dikumpul_pada TEXT, skor REAL, catatan TEXT, dinilai_pada TEXT, PRIMARY KEY (tugas_id, siswa_id))`,
  `CREATE INDEX IF NOT EXISTS pengumpulan_siswa_idx ON pengumpulan (siswa_id)`,
  `CREATE TABLE IF NOT EXISTS ujian (
     id TEXT PRIMARY KEY, guru_id TEXT NOT NULL, kelas_id TEXT, judul TEXT NOT NULL,
     buka_mulai TEXT, tutup TEXT, durasi_menit INTEGER NOT NULL DEFAULT 40,
     acak INTEGER NOT NULL DEFAULT 1, boleh_ulang INTEGER NOT NULL DEFAULT 0, tampil_pembahasan INTEGER NOT NULL DEFAULT 1,
     terbit INTEGER NOT NULL DEFAULT 0, jumlah_soal INTEGER NOT NULL DEFAULT 0, dibuat TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS ujian_guru_idx ON ujian (guru_id)`,
  `CREATE TABLE IF NOT EXISTS soal (
     id TEXT PRIMARY KEY, ujian_id TEXT NOT NULL, urutan INTEGER NOT NULL, pertanyaan TEXT NOT NULL,
     opsi TEXT NOT NULL, kunci INTEGER NOT NULL, pembahasan TEXT)`,
  `CREATE INDEX IF NOT EXISTS soal_ujian_idx ON soal (ujian_id, urutan)`,
  `CREATE TABLE IF NOT EXISTS percobaan (
     id TEXT PRIMARY KEY, ujian_id TEXT NOT NULL, siswa_id TEXT NOT NULL, mulai TEXT NOT NULL, batas TEXT NOT NULL,
     selesai TEXT, urutan TEXT NOT NULL, jawaban TEXT NOT NULL DEFAULT '{}', langgar INTEGER NOT NULL DEFAULT 0,
     benar INTEGER, total INTEGER, skor REAL)`,
  `CREATE INDEX IF NOT EXISTS percobaan_ujian_idx ON percobaan (ujian_id)`,
  `CREATE INDEX IF NOT EXISTS percobaan_siswa_idx ON percobaan (siswa_id)`,
  // Satu siswa hanya boleh punya satu percobaan berjalan per ujian
  `CREATE UNIQUE INDEX IF NOT EXISTS percobaan_satu_aktif ON percobaan (ujian_id, siswa_id) WHERE selesai IS NULL`
];

let skemaSiap = false;
export async function siapkanDb(env) {
  if (!env.DB) throw new Galat('Database belum dihubungkan. Tambahkan binding D1 bernama DB di pengaturan Cloudflare Pages.', 500);
  if (skemaSiap) return env.DB;
  await env.DB.batch(SKEMA.map((s) => env.DB.prepare(s)));
  skemaSiap = true;
  return env.DB;
}

// ---------- Bantuan query ----------
export function dbBantu(db) {
  const p = (sql, args) => db.prepare(sql).bind(...(args || []));
  return {
    semua: async (sql, ...args) => (await p(sql, args).all()).results || [],
    satu: async (sql, ...args) => (await p(sql, args).first()) || null,
    jalan: async (sql, ...args) => p(sql, args).run(),
    siapkan: (sql, ...args) => p(sql, args),
    batch: (daftar) => db.batch(daftar)
  };
}

export const sekarang = () => new Date().toISOString();
export const idBaru = () => crypto.randomUUID();
export const bool = (v) => !!v && v !== '0';
export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// ---------- Sesi login ----------
export const HARI_SESI = 7;
export async function sha256(teks) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(teks));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export function acakToken(n = 32) {
  const b = new Uint8Array(n); crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function bacaCookie(req, nama) {
  const c = req.headers.get('Cookie') || '';
  for (const bagian of c.split(';')) {
    const i = bagian.indexOf('='); if (i < 0) continue;
    if (bagian.slice(0, i).trim() === nama) return decodeURIComponent(bagian.slice(i + 1).trim());
  }
  return null;
}
export function cookie(nama, nilai, { maxAge, path = '/' } = {}) {
  return `${nama}=${encodeURIComponent(nilai)}; Path=${path}; HttpOnly; Secure; SameSite=Lax` + (maxAge != null ? `; Max-Age=${maxAge}` : '');
}

// Akun yang sedang masuk (aktif) dari cookie sesi, atau null
export async function akunDariSesi(req, db) {
  const token = bacaCookie(req, 'ri_sesi'); if (!token) return null;
  const q = dbBantu(db);
  const row = await q.satu(
    `SELECT a.* FROM sesi s JOIN akun a ON a.id = s.akun_id
     WHERE s.token_hash = ? AND s.kedaluwarsa > ? AND a.aktif = 1`, await sha256(token), Date.now());
  return row ? keAkun(row) : null;
}
export async function buatSesi(db, akunId) {
  const token = acakToken();
  const q = dbBantu(db);
  await q.jalan('DELETE FROM sesi WHERE kedaluwarsa < ?', Date.now());
  await q.jalan('INSERT INTO sesi (token_hash, akun_id, dibuat, kedaluwarsa) VALUES (?, ?, ?, ?)',
    await sha256(token), akunId, sekarang(), Date.now() + HARI_SESI * 86400000);
  return token;
}
export async function hapusSesi(req, db) {
  const token = bacaCookie(req, 'ri_sesi'); if (!token) return;
  await dbBantu(db).jalan('DELETE FROM sesi WHERE token_hash = ?', await sha256(token));
}

export function keAkun(r) {
  return { id: r.id, email: r.email, nama: r.nama, peran: r.peran, nomor_induk: r.nomor_induk, kelas_id: r.kelas_id, aktif: bool(r.aktif) };
}

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });
}

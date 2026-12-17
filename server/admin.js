// ============================================================
//  FUNGSI ADMIN: akun, kelas, guru pengampu (hanya peran admin)
// ============================================================
import { Galat, tolak, dbBantu, sekarang, idBaru, bool, EMAIL_RE, keAkun } from './db.js';

function wajibAdmin(saya) { if (!saya || saya.peran !== 'admin') tolak(); }

function rapikanAkun(a, kelasAda) {
  const nama = String(a.nama || '').trim();
  const email = String(a.email || '').trim().toLowerCase();
  const peran = a.peran;
  if (!nama) throw new Galat('Isi nama lengkap dulu.');
  if (nama.length > 120) throw new Galat('Nama terlalu panjang.');
  if (!EMAIL_RE.test(email) || email.length > 200) throw new Galat('Email belum benar.');
  if (!['admin', 'guru', 'siswa'].includes(peran)) throw new Galat('Peran harus siswa, guru, atau admin.');
  const kelas_id = peran === 'siswa' ? (a.kelas_id || null) : null;
  if (kelas_id && !kelasAda(kelas_id)) throw new Galat('Kelas tidak ditemukan.');
  const nomor_induk = a.nomor_induk ? String(a.nomor_induk).trim().slice(0, 40) : null;
  return { nama, email, peran, kelas_id, nomor_induk, aktif: a.aktif !== false };
}

async function cekAdminTerakhir(q, lama, baru) {
  if (lama.peran === 'admin' && bool(lama.aktif) && (!baru || baru.peran !== 'admin' || !baru.aktif)) {
    const lain = await q.satu("SELECT 1 AS x FROM akun WHERE peran = 'admin' AND aktif = 1 AND id <> ?", lama.id);
    if (!lain) throw new Galat('Minimal harus ada satu admin aktif.');
  }
}

export const admin = {
  async akun({ q, saya }) {
    wajibAdmin(saya);
    return (await q.semua('SELECT * FROM akun ORDER BY nama COLLATE NOCASE')).map(keAkun);
  },

  async simpanAkun({ q, saya }, a) {
    wajibAdmin(saya);
    const kelas = new Set((await q.semua('SELECT id FROM kelas')).map((k) => k.id));
    const r = rapikanAkun(a, (id) => kelas.has(id));
    const dobel = await q.satu('SELECT id FROM akun WHERE email = ? AND id <> ?', r.email, a.id || '');
    if (dobel) throw new Galat('Email ini sudah terdaftar.');
    if (a.id) {
      const lama = await q.satu('SELECT * FROM akun WHERE id = ?', a.id);
      if (!lama) throw new Galat('Akun tidak ditemukan.');
      await cekAdminTerakhir(q, lama, r);
      await q.jalan('UPDATE akun SET nama=?, email=?, peran=?, kelas_id=?, nomor_induk=?, aktif=?, diubah=? WHERE id=?',
        r.nama, r.email, r.peran, r.kelas_id, r.nomor_induk, r.aktif ? 1 : 0, sekarang(), a.id);
      if (r.peran !== 'guru') await q.jalan('DELETE FROM guru_kelas WHERE guru_id = ?', a.id);
      if (!r.aktif || r.email !== lama.email || r.peran !== lama.peran) await q.jalan('DELETE FROM sesi WHERE akun_id = ?', a.id);
    } else {
      const t = sekarang();
      await q.jalan('INSERT INTO akun (id, email, nama, peran, nomor_induk, kelas_id, aktif, dibuat, diubah) VALUES (?,?,?,?,?,?,?,?,?)',
        idBaru(), r.email, r.nama, r.peran, r.nomor_induk, r.kelas_id, r.aktif ? 1 : 0, t, t);
    }
  },

  // Impor banyak akun sekaligus. Email yang sudah ada diperbarui.
  async impor({ q, saya }, daftar) {
    wajibAdmin(saya);
    if (!Array.isArray(daftar) || daftar.length > 2000) throw new Galat('Maksimal 2000 baris per impor.');
    const kelas = new Set((await q.semua('SELECT id FROM kelas')).map((k) => k.id));
    const ada = new Map((await q.semua('SELECT * FROM akun')).map((a) => [a.email, a]));
    const t = sekarang(), perintah = [];
    for (const x of daftar) {
      const r = rapikanAkun(x, (id) => kelas.has(id)), lama = ada.get(r.email);
      if (lama) {
        await cekAdminTerakhir(q, lama, r);
        perintah.push(q.siapkan('UPDATE akun SET nama=?, peran=?, kelas_id=?, nomor_induk=?, aktif=?, diubah=? WHERE id=?',
          r.nama, r.peran, r.kelas_id, r.nomor_induk, r.aktif ? 1 : 0, t, lama.id));
        if (r.peran !== 'guru') perintah.push(q.siapkan('DELETE FROM guru_kelas WHERE guru_id = ?', lama.id));
      } else {
        perintah.push(q.siapkan('INSERT INTO akun (id, email, nama, peran, nomor_induk, kelas_id, aktif, dibuat, diubah) VALUES (?,?,?,?,?,?,?,?,?)',
          idBaru(), r.email, r.nama, r.peran, r.nomor_induk, r.kelas_id, r.aktif ? 1 : 0, t, t));
        ada.set(r.email, { id: '', peran: r.peran, aktif: 1 });
      }
    }
    for (let i = 0; i < perintah.length; i += 90) await q.batch(perintah.slice(i, i + 90));
  },

  async setAktif({ q, saya }, id, v) {
    wajibAdmin(saya);
    const lama = await q.satu('SELECT * FROM akun WHERE id = ?', id);
    if (!lama) throw new Galat('Akun tidak ditemukan.');
    await cekAdminTerakhir(q, lama, { peran: lama.peran, aktif: !!v });
    await q.jalan('UPDATE akun SET aktif = ?, diubah = ? WHERE id = ?', v ? 1 : 0, sekarang(), id);
    if (!v) await q.jalan('DELETE FROM sesi WHERE akun_id = ?', id);   // langsung keluar dari semua perangkat
  },

  async hapusAkun({ q, saya }, id) {
    wajibAdmin(saya);
    const lama = await q.satu('SELECT * FROM akun WHERE id = ?', id);
    if (!lama) return;
    await cekAdminTerakhir(q, lama, null);
    const punya = await q.satu(
      `SELECT (SELECT COUNT(*) FROM materi WHERE guru_id = ?1) + (SELECT COUNT(*) FROM tugas WHERE guru_id = ?1)
            + (SELECT COUNT(*) FROM ujian WHERE guru_id = ?1) + (SELECT COUNT(*) FROM pengumpulan WHERE siswa_id = ?1)
            + (SELECT COUNT(*) FROM percobaan WHERE siswa_id = ?1) AS n`, id);
    if (punya.n > 0) throw new Galat('Akun ini sudah punya data (materi, tugas, ujian, atau nilai), jadi tidak bisa dihapus. Nonaktifkan saja akunnya.');
    await q.batch([
      q.siapkan('DELETE FROM guru_kelas WHERE guru_id = ?', id), q.siapkan('DELETE FROM progres WHERE siswa_id = ?', id),
      q.siapkan('DELETE FROM sesi WHERE akun_id = ?', id), q.siapkan('DELETE FROM akun WHERE id = ?', id)
    ]);
  },

  async kelas({ q, saya }) {
    wajibAdmin(saya);
    return (await q.semua('SELECT id, nama, tahun_ajaran FROM kelas ORDER BY nama COLLATE NOCASE'));
  },

  async simpanKelas({ q, saya }, k) {
    wajibAdmin(saya);
    const nama = String(k.nama || '').trim(), tahun = k.tahun_ajaran ? String(k.tahun_ajaran).trim().slice(0, 20) : null;
    if (!nama || nama.length > 40) throw new Galat('Nama kelas 1–40 karakter.');
    const dobel = await q.satu('SELECT id FROM kelas WHERE lower(trim(nama)) = lower(?) AND id <> ?', nama, k.id || '');
    if (dobel) throw new Galat('Nama kelas sudah ada.');
    if (k.id) await q.jalan('UPDATE kelas SET nama = ?, tahun_ajaran = ? WHERE id = ?', nama, tahun, k.id);
    else await q.jalan('INSERT INTO kelas (id, nama, tahun_ajaran, dibuat) VALUES (?,?,?,?)', idBaru(), nama, tahun, sekarang());
  },

  async hapusKelas({ q, saya }, id) {
    wajibAdmin(saya);
    const dipakai = await q.satu(
      `SELECT (SELECT COUNT(*) FROM materi WHERE kelas_id = ?1) + (SELECT COUNT(*) FROM tugas WHERE kelas_id = ?1)
            + (SELECT COUNT(*) FROM ujian WHERE kelas_id = ?1) AS n`, id);
    if (dipakai.n > 0) throw new Galat('Kelas ini masih dipakai oleh materi, tugas, atau ujian guru, jadi tidak bisa dihapus.');
    await q.batch([
      q.siapkan('UPDATE akun SET kelas_id = NULL WHERE kelas_id = ?', id),
      q.siapkan('DELETE FROM guru_kelas WHERE kelas_id = ?', id), q.siapkan('DELETE FROM kelas WHERE id = ?', id)
    ]);
  },

  async pengampu({ q, saya }) {
    wajibAdmin(saya);
    return q.semua('SELECT guru_id, kelas_id FROM guru_kelas');
  },

  async setPengampu({ q, saya }, guruId, kelasId, on) {
    wajibAdmin(saya);
    if (on) {
      const g = await q.satu("SELECT 1 AS x FROM akun WHERE id = ? AND peran = 'guru'", guruId);
      if (!g) throw new Galat('Hanya akun guru yang dapat ditugaskan ke kelas.');
      const k = await q.satu('SELECT 1 AS x FROM kelas WHERE id = ?', kelasId);
      if (!k) throw new Galat('Kelas tidak ditemukan.');
      await q.jalan('INSERT OR IGNORE INTO guru_kelas (guru_id, kelas_id) VALUES (?, ?)', guruId, kelasId);
    } else {
      await q.jalan('DELETE FROM guru_kelas WHERE guru_id = ? AND kelas_id = ?', guruId, kelasId);
    }
  }
};

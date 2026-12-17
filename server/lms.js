// ============================================================
//  FUNGSI PEMBELAJARAN: materi, tugas, CBT (guru & siswa)
//  Semua aturan akses dijaga di sini (server), bukan di browser:
//  - Siswa hanya melihat konten TERBIT untuk kelasnya
//  - Guru hanya mengelola miliknya, di kelas yang ia ampu
//  - Kunci jawaban CBT tidak pernah dikirim ke siswa
//  - Waktu ujian dan nilai dihitung server
// ============================================================
import { Galat, tolak, sekarang, idBaru, bool } from './db.js';

const TOLERANSI = 60000;   // 1 menit toleransi jaringan setelah waktu ujian habis
const ms = (t) => (t ? new Date(t).getTime() : null);
const teks = (v, maks, label) => {
  const s = v == null ? '' : String(v).trim();
  if (s.length > maks) throw new Galat(label + ' terlalu panjang (maksimal ' + maks + ' karakter).');
  return s;
};
const iso = (v, label) => {
  if (!v) return null;
  const d = new Date(v); if (isNaN(d)) throw new Galat(label + ' tidak valid.');
  return d.toISOString();
};

// ---------- Peran & keanggotaan ----------
function wajibGuru(saya) { if (!saya || saya.peran !== 'guru') tolak(); }
function wajibSiswa(saya) { if (!saya || saya.peran !== 'siswa') tolak(); }
async function kelasGuru(q, guruId) { return (await q.semua('SELECT kelas_id FROM guru_kelas WHERE guru_id = ?', guruId)).map((r) => r.kelas_id); }
async function mengampu(q, guruId, kelasId) { return !!(await q.satu('SELECT 1 AS x FROM guru_kelas WHERE guru_id = ? AND kelas_id = ?', guruId, kelasId)); }
async function cekKelasGuru(q, saya, kelasId, wajib) {
  if (wajib && !kelasId) throw new Galat('Pilih kelas dulu.');
  if (kelasId && !(await mengampu(q, saya.id, kelasId))) throw new Galat('Anda tidak mengampu kelas itu.');
}
// Konten guru g untuk kelas k (null = semua kelas yang diampu g) terlihat oleh siswa?
async function untukSiswa(q, saya, g, k) {
  if (!saya.kelas_id) return false;
  if (k) return k === saya.kelas_id;
  return mengampu(q, g, saya.kelas_id);
}
// Potongan SQL: konten terbit untuk kelas siswa (alias tabel = x)
const SQL_UNTUK_SISWA = `x.terbit = 1 AND (x.kelas_id = ?1 OR (x.kelas_id IS NULL AND EXISTS (
  SELECT 1 FROM guru_kelas gk WHERE gk.guru_id = x.guru_id AND gk.kelas_id = ?1)))`;
async function milik(q, tabel, id, saya) {
  const r = await q.satu(`SELECT * FROM ${tabel} WHERE id = ?`, id);
  if (!r || r.guru_id !== saya.id) throw new Galat('Data tidak ditemukan atau bukan milik Anda.');
  return r;
}

// ---------- Bentuk data untuk browser ----------
const keMateri = (m) => ({ id: m.id, guru_id: m.guru_id, kelas_id: m.kelas_id, bab: m.bab, judul: m.judul, deskripsi: m.deskripsi, isi: m.isi, jenis: m.jenis, url: m.url, terbit: bool(m.terbit), dibuat: m.dibuat, diubah: m.diubah });
const keTugas = (t) => ({ id: t.id, guru_id: t.guru_id, kelas_id: t.kelas_id, judul: t.judul, instruksi: t.instruksi, tenggat: t.tenggat, nilai_maks: t.nilai_maks, terbit: bool(t.terbit), dibuat: t.dibuat });
const keKumpul = (k) => ({ tugas_id: k.tugas_id, siswa_id: k.siswa_id, terkumpul: bool(k.terkumpul), jawaban: k.jawaban, dikumpul_pada: k.dikumpul_pada, skor: k.skor, catatan: k.catatan, dinilai_pada: k.dinilai_pada });
const keUjian = (u) => ({ id: u.id, guru_id: u.guru_id, kelas_id: u.kelas_id, judul: u.judul, buka_mulai: u.buka_mulai, tutup: u.tutup, durasi_menit: u.durasi_menit, acak: bool(u.acak), boleh_ulang: bool(u.boleh_ulang), tampil_pembahasan: bool(u.tampil_pembahasan), terbit: bool(u.terbit), jumlah_soal: u.jumlah_soal, dibuat: u.dibuat });

// ---------- Penilaian CBT ----------
async function hitung(q, p) {
  if (p.selesai) return;
  const urutan = JSON.parse(p.urutan), jawaban = JSON.parse(p.jawaban || '{}');
  const soal = await q.semua('SELECT id, kunci FROM soal WHERE ujian_id = ?', p.ujian_id);
  const kunci = new Map(soal.map((s) => [s.id, s.kunci]));
  let benar = 0;
  for (const sid of urutan) if (typeof jawaban[sid] === 'number' && kunci.has(sid) && jawaban[sid] === kunci.get(sid)) benar++;
  const total = urutan.length, skor = total ? Math.round(benar * 100 / total) : 0;
  const selesai = new Date(Math.min(Date.now(), ms(p.batas) + TOLERANSI)).toISOString();
  await q.jalan('UPDATE percobaan SET selesai = ?, benar = ?, total = ?, skor = ? WHERE id = ? AND selesai IS NULL', selesai, benar, total, skor, p.id);
}
function cekJawaban(j) {
  if (!j || typeof j !== 'object' || Array.isArray(j) || JSON.stringify(j).length > 100000) throw new Galat('Format jawaban tidak valid.');
  const bersih = {};
  for (const [k, v] of Object.entries(j)) if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < 5) bersih[k] = v;
  return bersih;
}

export const lms = {
  // ================= GURU =================
  async kelasSaya({ q, saya }) {
    wajibGuru(saya);
    return q.semua('SELECT k.id, k.nama FROM kelas k JOIN guru_kelas gk ON gk.kelas_id = k.id WHERE gk.guru_id = ? ORDER BY k.nama COLLATE NOCASE', saya.id);
  },
  async siswaKelas({ q, saya }) {
    wajibGuru(saya);
    return q.semua(`SELECT a.id, a.nama, a.kelas_id, a.nomor_induk FROM akun a JOIN guru_kelas gk ON gk.kelas_id = a.kelas_id
                    WHERE gk.guru_id = ? AND a.peran = 'siswa' AND a.aktif = 1 ORDER BY a.nama COLLATE NOCASE`, saya.id);
  },

  // ----- materi -----
  async materiGuru({ q, saya }) {
    wajibGuru(saya);
    return (await q.semua('SELECT * FROM materi WHERE guru_id = ? ORDER BY bab, dibuat', saya.id)).map(keMateri);
  },
  async simpanMateri({ q, saya }, m) {
    wajibGuru(saya);
    const judul = teks(m.judul, 200, 'Judul');
    if (!judul) throw new Galat('Isi judul materi dulu.');
    const url = teks(m.url, 2000, 'Tautan') || null;
    if (url && !/^https?:\/\//i.test(url)) throw new Galat('Tautan harus diawali http:// atau https://');
    const jenis = ['PDF', 'Slide', 'Video', 'Tautan'].includes(m.jenis) ? m.jenis : 'PDF';
    const bab = Math.max(0, Math.min(999, parseInt(m.bab, 10) || 0));
    const kelasId = m.kelas_id || null;
    await cekKelasGuru(q, saya, kelasId, false);
    const r = [kelasId, bab, judul, teks(m.deskripsi, 1000, 'Deskripsi') || null, teks(m.isi, 50000, 'Isi bacaan') || null, jenis, url, m.terbit ? 1 : 0, sekarang()];
    if (m.id) { await milik(q, 'materi', m.id, saya); await q.jalan('UPDATE materi SET kelas_id=?, bab=?, judul=?, deskripsi=?, isi=?, jenis=?, url=?, terbit=?, diubah=? WHERE id=?', ...r, m.id); }
    else await q.jalan('INSERT INTO materi (id, guru_id, kelas_id, bab, judul, deskripsi, isi, jenis, url, terbit, diubah, dibuat) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', idBaru(), saya.id, ...r, r[8]);
  },
  async setTerbitMateri({ q, saya }, id, v) { wajibGuru(saya); await milik(q, 'materi', id, saya); await q.jalan('UPDATE materi SET terbit = ?, diubah = ? WHERE id = ?', v ? 1 : 0, sekarang(), id); },
  async hapusMateri({ q, saya }, id) {
    wajibGuru(saya); await milik(q, 'materi', id, saya);
    await q.batch([q.siapkan('DELETE FROM progres WHERE materi_id = ?', id), q.siapkan('DELETE FROM materi WHERE id = ?', id)]);
  },

  // ----- tugas -----
  async tugasGuru({ q, saya }) {
    wajibGuru(saya);
    const tugas = (await q.semua('SELECT * FROM tugas WHERE guru_id = ? ORDER BY dibuat DESC', saya.id)).map(keTugas);
    const kp = await q.semua('SELECT p.* FROM pengumpulan p JOIN tugas t ON t.id = p.tugas_id WHERE t.guru_id = ?', saya.id);
    return tugas.map((t) => ({ ...t, pengumpulan: kp.filter((k) => k.tugas_id === t.id).map(keKumpul) }));
  },
  async simpanTugas({ q, saya }, t) {
    wajibGuru(saya);
    const judul = teks(t.judul, 200, 'Judul');
    if (!judul) throw new Galat('Isi judul tugas dulu.');
    await cekKelasGuru(q, saya, t.kelas_id, true);
    const maks = parseInt(t.nilai_maks, 10) || 100;
    if (maks < 1 || maks > 1000) throw new Galat('Nilai maksimal antara 1 dan 1000.');
    const tenggat = t.tenggat && /^\d{4}-\d{2}-\d{2}$/.test(t.tenggat) ? t.tenggat : null;
    const r = [t.kelas_id, judul, teks(t.instruksi, 10000, 'Instruksi') || null, tenggat, maks, t.terbit === false ? 0 : 1];
    if (t.id) { await milik(q, 'tugas', t.id, saya); await q.jalan('UPDATE tugas SET kelas_id=?, judul=?, instruksi=?, tenggat=?, nilai_maks=?, terbit=? WHERE id=?', ...r, t.id); }
    else await q.jalan('INSERT INTO tugas (id, guru_id, kelas_id, judul, instruksi, tenggat, nilai_maks, terbit, dibuat) VALUES (?,?,?,?,?,?,?,?,?)', idBaru(), saya.id, ...r, sekarang());
  },
  async hapusTugas({ q, saya }, id) {
    wajibGuru(saya); await milik(q, 'tugas', id, saya);
    await q.batch([q.siapkan('DELETE FROM pengumpulan WHERE tugas_id = ?', id), q.siapkan('DELETE FROM tugas WHERE id = ?', id)]);
  },
  async simpanNilai({ q, saya }, tugasId, rows) {
    wajibGuru(saya);
    const t = await milik(q, 'tugas', tugasId, saya);
    if (!Array.isArray(rows) || rows.length > 500) throw new Galat('Data nilai tidak valid.');
    const anggota = new Set((await q.semua("SELECT id FROM akun WHERE peran = 'siswa' AND kelas_id = ?", t.kelas_id)).map((a) => a.id));
    const lama = new Map((await q.semua('SELECT * FROM pengumpulan WHERE tugas_id = ?', tugasId)).map((k) => [k.siswa_id, k]));
    const perintah = [], now = sekarang();
    for (const r of rows) {
      const skor = r.skor === '' || r.skor == null ? null : Number(r.skor);
      if (skor != null && (isNaN(skor) || skor < 0 || skor > t.nilai_maks)) throw new Galat('Nilai melebihi nilai maksimal tugas (' + t.nilai_maks + ').');
      if (!anggota.has(r.siswa_id)) throw new Galat('Siswa ini bukan anggota kelas tugas tersebut.');
      const k = lama.get(r.siswa_id), catatan = teks(r.catatan, 2000, 'Catatan') || null;
      const dinilai = skor == null ? null : (k && k.skor === skor ? k.dinilai_pada : now);
      perintah.push(q.siapkan(
        `INSERT INTO pengumpulan (tugas_id, siswa_id, terkumpul, skor, catatan, dinilai_pada) VALUES (?,?,?,?,?,?)
         ON CONFLICT (tugas_id, siswa_id) DO UPDATE SET terkumpul = excluded.terkumpul, skor = excluded.skor, catatan = excluded.catatan, dinilai_pada = excluded.dinilai_pada`,
        tugasId, r.siswa_id, (r.terkumpul || skor != null) ? 1 : 0, skor, catatan, dinilai));
    }
    if (perintah.length) await q.batch(perintah);
  },

  // ----- CBT -----
  async ujianGuru({ q, saya }) {
    wajibGuru(saya);
    return (await q.semua(`SELECT u.*, (SELECT COUNT(*) FROM percobaan p WHERE p.ujian_id = u.id) AS jp FROM ujian u WHERE u.guru_id = ? ORDER BY u.dibuat DESC`, saya.id))
      .map((u) => ({ ...keUjian(u), jumlah_percobaan: u.jp }));
  },
  async soalUjian({ q, saya }, id) {
    wajibGuru(saya); await milik(q, 'ujian', id, saya);
    return (await q.semua('SELECT * FROM soal WHERE ujian_id = ? ORDER BY urutan', id)).map((s) => ({ q: s.pertanyaan, o: JSON.parse(s.opsi), k: s.kunci, p: s.pembahasan || '' }));
  },
  async simpanUjian({ q, saya }, u, soal) {
    wajibGuru(saya);
    const judul = teks(u.judul, 200, 'Judul');
    if (!judul) throw new Galat('Isi judul ujian dulu.');
    const kelasId = u.kelas_id || null;
    await cekKelasGuru(q, saya, kelasId, false);
    const durasi = parseInt(u.durasi_menit, 10) || 40;
    if (durasi < 1 || durasi > 600) throw new Galat('Durasi antara 1 dan 600 menit.');
    const buka = iso(u.buka_mulai, 'Waktu dibuka'), tutup = iso(u.tutup, 'Waktu ditutup');
    if (buka && tutup && ms(tutup) <= ms(buka)) throw new Galat('Waktu ditutup harus setelah waktu dibuka.');
    const lama = u.id ? await milik(q, 'ujian', u.id, saya) : null;
    const id = lama ? lama.id : idBaru();
    let bersih = null;
    if (Array.isArray(soal)) {
      if (lama && (await q.satu('SELECT 1 AS x FROM percobaan WHERE ujian_id = ? LIMIT 1', id))) {
        throw new Galat('Soal tidak bisa diubah karena ujian sudah dikerjakan siswa. Hapus hasilnya dulu atau buat ujian baru.');
      }
      if (soal.length > 200) throw new Galat('Maksimal 200 soal per ujian.');
      bersih = soal.map((s, i) => {
        const pert = teks(s.q, 5000, 'Pertanyaan soal ' + (i + 1));
        const opsi = Array.isArray(s.o) ? s.o.map((o) => teks(o, 1000, 'Pilihan soal ' + (i + 1))) : [];
        const k = parseInt(s.k, 10);
        if (!pert || opsi.length < 2 || opsi.length > 5 || opsi.some((o) => !o)) throw new Galat('Soal ' + (i + 1) + ' belum lengkap (pertanyaan dan 2–5 pilihan).');
        if (!(k >= 0 && k < opsi.length)) throw new Galat('Kunci soal ' + (i + 1) + ' tidak valid.');
        return { pert, opsi, k, p: teks(s.p, 5000, 'Pembahasan') || null };
      });
    }
    const n = bersih ? bersih.length : (await q.satu('SELECT COUNT(*) AS n FROM soal WHERE ujian_id = ?', id)).n;
    if (u.terbit && !n) throw new Galat('Tambahkan minimal 1 soal sebelum menerbitkan.');
    if (u.terbit && !buka) throw new Galat('Atur waktu dibuka sebelum menerbitkan.');
    const r = [kelasId, judul, buka, tutup, durasi, u.acak === false ? 0 : 1, u.boleh_ulang ? 1 : 0, u.tampil_pembahasan === false ? 0 : 1, u.terbit ? 1 : 0, n];
    const perintah = [lama
      ? q.siapkan('UPDATE ujian SET kelas_id=?, judul=?, buka_mulai=?, tutup=?, durasi_menit=?, acak=?, boleh_ulang=?, tampil_pembahasan=?, terbit=?, jumlah_soal=? WHERE id=?', ...r, id)
      : q.siapkan('INSERT INTO ujian (kelas_id, judul, buka_mulai, tutup, durasi_menit, acak, boleh_ulang, tampil_pembahasan, terbit, jumlah_soal, id, guru_id, dibuat) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)', ...r, id, saya.id, sekarang())];
    if (bersih) {
      perintah.push(q.siapkan('DELETE FROM soal WHERE ujian_id = ?', id));
      bersih.forEach((s, i) => perintah.push(q.siapkan('INSERT INTO soal (id, ujian_id, urutan, pertanyaan, opsi, kunci, pembahasan) VALUES (?,?,?,?,?,?,?)', idBaru(), id, i + 1, s.pert, JSON.stringify(s.opsi), s.k, s.p)));
    }
    for (let i = 0; i < perintah.length; i += 90) await q.batch(perintah.slice(i, i + 90));
    return id;
  },
  async setTerbitUjian({ q, saya }, id, v) {
    wajibGuru(saya); const u = await milik(q, 'ujian', id, saya);
    if (v && !u.jumlah_soal) throw new Galat('Tambahkan minimal 1 soal sebelum menerbitkan.');
    if (v && !u.buka_mulai) throw new Galat('Atur waktu dibuka sebelum menerbitkan.');
    await q.jalan('UPDATE ujian SET terbit = ? WHERE id = ?', v ? 1 : 0, id);
  },
  async hapusUjian({ q, saya }, id) {
    wajibGuru(saya); await milik(q, 'ujian', id, saya);
    await q.batch([q.siapkan('DELETE FROM percobaan WHERE ujian_id = ?', id), q.siapkan('DELETE FROM soal WHERE ujian_id = ?', id), q.siapkan('DELETE FROM ujian WHERE id = ?', id)]);
  },
  async hasilUjian({ q, saya }, id) {
    wajibGuru(saya); await milik(q, 'ujian', id, saya);
    return q.semua('SELECT id, siswa_id, mulai, batas, selesai, skor, benar, total, langgar FROM percobaan WHERE ujian_id = ? ORDER BY mulai', id);
  },
  async hapusPercobaan({ q, saya }, pid) {
    wajibGuru(saya);
    const p = await q.satu('SELECT ujian_id FROM percobaan WHERE id = ?', pid); if (!p) return;
    await milik(q, 'ujian', p.ujian_id, saya);
    await q.jalan('DELETE FROM percobaan WHERE id = ?', pid);
  },

  // ================= SISWA =================
  async materiSiswa({ q, saya }) {
    wajibSiswa(saya); if (!saya.kelas_id) return [];
    const m = await q.semua(`SELECT x.*, p.persen, p.diubah AS p_diubah FROM materi x LEFT JOIN progres p ON p.materi_id = x.id AND p.siswa_id = ?2
                             WHERE ${SQL_UNTUK_SISWA} ORDER BY x.bab, x.dibuat`, saya.kelas_id, saya.id);
    return m.map((x) => ({ ...keMateri(x), progres: x.persen || 0, progres_diubah: x.p_diubah || null }));
  },
  async simpanProgres({ q, saya }, materiId, persen) {
    wajibSiswa(saya);
    const m = await q.satu('SELECT * FROM materi WHERE id = ?', materiId);
    if (!m || !bool(m.terbit) || !(await untukSiswa(q, saya, m.guru_id, m.kelas_id))) throw new Galat('Materi tidak ditemukan.');
    const v = Math.max(0, Math.min(100, parseInt(persen, 10) || 0));
    await q.jalan('INSERT INTO progres (siswa_id, materi_id, persen, diubah) VALUES (?,?,?,?) ON CONFLICT (siswa_id, materi_id) DO UPDATE SET persen = excluded.persen, diubah = excluded.diubah', saya.id, materiId, v, sekarang());
  },
  async tugasSiswa({ q, saya }) {
    wajibSiswa(saya); if (!saya.kelas_id) return [];
    const t = await q.semua(`SELECT t.*, p.terkumpul, p.jawaban, p.dikumpul_pada, p.skor, p.catatan, p.tugas_id AS ada FROM tugas t
                             LEFT JOIN pengumpulan p ON p.tugas_id = t.id AND p.siswa_id = ? WHERE t.terbit = 1 AND t.kelas_id = ? ORDER BY t.dibuat DESC`, saya.id, saya.kelas_id);
    return t.map((x) => ({ id: x.id, judul: x.judul, instruksi: x.instruksi, tenggat: x.tenggat, nilai_maks: x.nilai_maks, dibuat: x.dibuat,
      kumpul: x.ada ? { terkumpul: bool(x.terkumpul), jawaban: x.jawaban, dikumpul_pada: x.dikumpul_pada, skor: x.skor, catatan: x.catatan } : null }));
  },
  async kumpulkanTugas({ q, saya }, id, jawaban) {
    wajibSiswa(saya);
    const j = teks(jawaban, 5000, 'Jawaban');
    if (!j) throw new Galat('Isi jawaban atau tautan tugas dulu.');
    const t = await q.satu('SELECT * FROM tugas WHERE id = ?', id);
    if (!t || !bool(t.terbit) || t.kelas_id !== saya.kelas_id) throw new Galat('Tugas tidak ditemukan.');
    const k = await q.satu('SELECT skor FROM pengumpulan WHERE tugas_id = ? AND siswa_id = ?', id, saya.id);
    if (k && k.skor != null) throw new Galat('Tugas ini sudah dinilai, jadi tidak bisa dikumpulkan ulang.');
    await q.jalan(`INSERT INTO pengumpulan (tugas_id, siswa_id, terkumpul, jawaban, dikumpul_pada) VALUES (?,?,1,?,?)
                   ON CONFLICT (tugas_id, siswa_id) DO UPDATE SET terkumpul = 1, jawaban = excluded.jawaban, dikumpul_pada = excluded.dikumpul_pada`, id, saya.id, j, sekarang());
  },
  async ujianSiswa({ q, saya }) {
    wajibSiswa(saya); if (!saya.kelas_id) return [];
    const u = await q.semua(`SELECT x.* FROM ujian x WHERE ${SQL_UNTUK_SISWA} ORDER BY x.buka_mulai`, saya.kelas_id);
    const p = await q.semua('SELECT id, ujian_id, mulai, batas, selesai, skor FROM percobaan WHERE siswa_id = ?', saya.id);
    return u.map((x) => ({ id: x.id, judul: x.judul, buka_mulai: x.buka_mulai, tutup: x.tutup, durasi_menit: x.durasi_menit, boleh_ulang: bool(x.boleh_ulang), jumlah_soal: x.jumlah_soal, dibuat: x.dibuat,
      percobaan: p.filter((r) => r.ujian_id === x.id).map((r) => ({ id: r.id, mulai: r.mulai, batas: r.batas, selesai: r.selesai, skor: r.skor })) }));
  },
  async mulaiUjian({ q, saya }, id) {
    wajibSiswa(saya);
    const u = await q.satu('SELECT * FROM ujian WHERE id = ?', id), now = Date.now();
    if (!u || !bool(u.terbit) || !(await untukSiswa(q, saya, u.guru_id, u.kelas_id))) throw new Galat('Ujian tidak ditemukan.');
    for (const lama of await q.semua('SELECT * FROM percobaan WHERE ujian_id = ? AND siswa_id = ? AND selesai IS NULL', id, saya.id)) {
      if (now > ms(lama.batas) + TOLERANSI) await hitung(q, lama);   // tutup percobaan yang waktunya habis
    }
    let p = await q.satu('SELECT * FROM percobaan WHERE ujian_id = ? AND siswa_id = ? AND selesai IS NULL', id, saya.id);
    if (!p) {
      if (!u.buka_mulai || now < ms(u.buka_mulai)) throw new Galat('Ujian belum dibuka.');
      if (u.tutup && now >= ms(u.tutup)) throw new Galat('Ujian sudah ditutup.');
      if (!bool(u.boleh_ulang) && (await q.satu('SELECT 1 AS x FROM percobaan WHERE ujian_id = ? AND siswa_id = ?', id, saya.id))) throw new Galat('Kamu sudah mengerjakan ujian ini.');
      const ids = (await q.semua('SELECT id FROM soal WHERE ujian_id = ? ORDER BY urutan', id)).map((s) => s.id);
      if (!ids.length) throw new Galat('Ujian ini belum punya soal.');
      if (bool(u.acak)) for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
      let batas = now + u.durasi_menit * 60000; if (u.tutup) batas = Math.min(batas, ms(u.tutup));
      const pid = idBaru();
      try {
        await q.jalan('INSERT INTO percobaan (id, ujian_id, siswa_id, mulai, batas, urutan, jawaban, langgar) VALUES (?,?,?,?,?,?,?,0)',
          pid, id, saya.id, new Date(now).toISOString(), new Date(batas).toISOString(), JSON.stringify(ids), '{}');
      } catch (e) { /* dua tab menekan Mulai bersamaan: pakai percobaan yang sudah ada */ }
      p = await q.satu('SELECT * FROM percobaan WHERE ujian_id = ? AND siswa_id = ? AND selesai IS NULL', id, saya.id);
      if (!p) throw new Galat('Ujian gagal dimulai. Coba lagi.');
    }
    const urutan = JSON.parse(p.urutan);
    const soal = new Map((await q.semua('SELECT id, pertanyaan, opsi FROM soal WHERE ujian_id = ?', id)).map((s) => [s.id, s]));
    return { id: p.id, ujian_id: u.id, judul: u.judul, mulai: p.mulai, batas: p.batas, sekarang: new Date(now).toISOString(), jawaban: JSON.parse(p.jawaban || '{}'), langgar: p.langgar,
      soal: urutan.map((sid) => soal.get(sid)).filter(Boolean).map((s) => ({ id: s.id, t: s.pertanyaan, o: JSON.parse(s.opsi) })) };   // TANPA kunci
  },
  async simpanJawaban({ q, saya }, pid, j, langgar) {
    wajibSiswa(saya);
    const bersih = cekJawaban(j);
    const p = await q.satu('SELECT * FROM percobaan WHERE id = ? AND siswa_id = ?', pid, saya.id);
    if (!p || p.selesai || Date.now() > ms(p.batas) + TOLERANSI) throw new Galat('Waktu ujian sudah habis.');
    await q.jalan('UPDATE percobaan SET jawaban = ?, langgar = MAX(langgar, ?) WHERE id = ? AND selesai IS NULL', JSON.stringify(bersih), Math.max(0, parseInt(langgar, 10) || 0), pid);
  },
  // Jika terlambat, jawaban kiriman diabaikan; yang dinilai adalah jawaban terakhir yang tersimpan tepat waktu.
  async kumpulkanUjian({ q, saya }, pid, j, langgar) {
    wajibSiswa(saya);
    let p = await q.satu('SELECT * FROM percobaan WHERE id = ? AND siswa_id = ?', pid, saya.id);
    if (!p) throw new Galat('Percobaan tidak ditemukan.');
    if (!p.selesai) {
      if (j && Date.now() <= ms(p.batas) + TOLERANSI) { p.jawaban = JSON.stringify(cekJawaban(j)); await q.jalan('UPDATE percobaan SET jawaban = ? WHERE id = ?', p.jawaban, pid); }
      await q.jalan('UPDATE percobaan SET langgar = MAX(langgar, ?) WHERE id = ?', Math.max(0, parseInt(langgar, 10) || 0), pid);
      await hitung(q, p);
      p = await q.satu('SELECT * FROM percobaan WHERE id = ?', pid);
    }
    return { id: p.id, skor: p.skor, benar: p.benar, total: p.total };
  },
  async hasilPercobaan({ q, saya }, pid) {
    if (!saya) tolak();
    const p = await q.satu('SELECT * FROM percobaan WHERE id = ?', pid);
    if (!p) throw new Galat('Hasil tidak ditemukan.');
    const u = await q.satu('SELECT * FROM ujian WHERE id = ?', p.ujian_id);
    if (!u || !(p.siswa_id === saya.id || u.guru_id === saya.id || saya.peran === 'admin')) throw new Galat('Hasil tidak ditemukan.');
    if (!p.selesai) throw new Galat('Ujian belum dikumpulkan.');
    const kunci = bool(u.tampil_pembahasan) || p.siswa_id !== saya.id;
    const jw = JSON.parse(p.jawaban || '{}'), soal = new Map((await q.semua('SELECT * FROM soal WHERE ujian_id = ?', u.id)).map((s) => [s.id, s]));
    return { id: p.id, ujian_id: u.id, judul: u.judul, skor: p.skor, benar: p.benar, total: p.total, detik: Math.round((ms(p.selesai) - ms(p.mulai)) / 1000),
      langgar: p.langgar, selesai: p.selesai, pembahasan: kunci,
      soal: JSON.parse(p.urutan).map((sid) => soal.get(sid)).filter(Boolean).map((s) => ({ id: s.id, t: s.pertanyaan, o: JSON.parse(s.opsi),
        b: kunci ? s.kunci : null, p: kunci ? s.pembahasan : null, j: typeof jw[s.id] === 'number' ? jw[s.id] : null })) };
  }
};

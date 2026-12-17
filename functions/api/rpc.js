// ============================================================
//  POST /api/rpc   { "fn": "lms.materiSiswa", "args": [...] }
//  Satu pintu untuk semua data. Setiap fungsi memeriksa sendiri
//  peran dan hak akses akun yang sedang masuk.
// ============================================================
import { siapkanDb, dbBantu, akunDariSesi, json, Galat } from '../../server/db.js';
import { admin } from '../../server/admin.js';
import { lms } from '../../server/lms.js';

const FUNGSI = {};
for (const [k, f] of Object.entries(admin)) FUNGSI['admin.' + k] = f;
for (const [k, f] of Object.entries(lms)) FUNGSI['lms.' + k] = f;

export async function onRequestPost({ request, env }) {
  try {
    // Hanya JSON (mencegah formulir dari situs lain memanggil API ini)
    if (!(request.headers.get('Content-Type') || '').includes('application/json')) throw new Galat('Permintaan tidak valid.', 415);
    const teks = await request.text();
    if (teks.length > 1000000) throw new Galat('Permintaan terlalu besar.', 413);
    let isi; try { isi = JSON.parse(teks); } catch (e) { throw new Galat('Permintaan tidak valid.'); }
    const f = Object.prototype.hasOwnProperty.call(FUNGSI, isi.fn) ? FUNGSI[isi.fn] : null;
    if (!f) throw new Galat('Fungsi tidak dikenal.', 404);

    const db = await siapkanDb(env);
    const saya = await akunDariSesi(request, db);
    if (!saya) return json({ ok: false, error: 'Sesi berakhir. Silakan masuk lagi.', login: true }, 401);

    const data = await f({ q: dbBantu(db), saya, env }, ...(Array.isArray(isi.args) ? isi.args : []));
    return json({ ok: true, data: data === undefined ? null : data });
  } catch (e) {
    if (e instanceof Galat) return json({ ok: false, error: e.message }, e.status);
    console.error('RPC gagal:', e && e.stack || e);
    return json({ ok: false, error: 'Terjadi kesalahan di server. Coba lagi.' }, 500);
  }
}

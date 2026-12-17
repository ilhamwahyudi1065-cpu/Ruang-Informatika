// ============================================================
//  LOGIN GOOGLE (tanpa layanan pihak ketiga selain Google)
//  GET  /api/auth/google?peran=guru  -> ke halaman login Google
//  GET  /api/auth/callback           -> Google kembali ke sini
//  GET  /api/auth/saya               -> akun yang sedang masuk
//  POST /api/auth/keluar             -> keluar
//
//  Variabel di Cloudflare Pages (Settings > Variables and Secrets):
//    GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, ADMIN_EMAIL
//  ADMIN_EMAIL = email Google admin pertama. Saat email ini login dan
//  belum ada di daftar akun, ia otomatis dibuat sebagai admin.
// ============================================================
import { siapkanDb, dbBantu, akunDariSesi, buatSesi, hapusSesi, keAkun, json, cookie, bacaCookie, acakToken, sekarang, idBaru, Galat, HARI_SESI } from '../../../server/db.js';

const PERAN = ['siswa', 'guru', 'admin'];

function alihkan(lokasi, cookies = []) {
  const h = new Headers({ Location: lokasi, 'Cache-Control': 'no-store' });
  cookies.forEach((c) => h.append('Set-Cookie', c));
  return new Response(null, { status: 302, headers: h });
}
function keMasuk(peran, galat, extra = {}) {
  const p = new URLSearchParams({ peran, galat, ...extra });
  return alihkan('/masuk.html?' + p.toString(), [cookie('ri_state', '', { maxAge: 0, path: '/api/auth' })]);
}
function isiToken(idToken) {
  const b = idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  const bytes = Uint8Array.from(atob(b + '==='.slice((b.length + 3) % 4)), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

export async function onRequest({ request, env, params }) {
  const url = new URL(request.url), jalur = [].concat(params.path || []).join('/'), metode = request.method;
  try {
    const db = await siapkanDb(env), q = dbBantu(db);

    if (jalur === 'saya' && metode === 'GET') {
      return json({ ok: true, data: await akunDariSesi(request, db) });
    }

    if (jalur === 'keluar' && metode === 'POST') {
      await hapusSesi(request, db);
      return json({ ok: true }, 200, { 'Set-Cookie': cookie('ri_sesi', '', { maxAge: 0 }) });
    }

    if (jalur === 'google' && metode === 'GET') {
      const peran = PERAN.includes(url.searchParams.get('peran')) ? url.searchParams.get('peran') : 'siswa';
      if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return keMasuk(peran, 'konfigurasi');
      const state = acakToken(16) + '.' + peran;
      const g = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      g.search = new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID, redirect_uri: url.origin + '/api/auth/callback', response_type: 'code',
        scope: 'openid email profile', state, prompt: 'select_account'
      }).toString();
      return alihkan(g.toString(), [cookie('ri_state', state, { maxAge: 600, path: '/api/auth' })]);
    }

    if (jalur === 'callback' && metode === 'GET') {
      const state = url.searchParams.get('state') || '', simpan = bacaCookie(request, 'ri_state') || '';
      const peran = PERAN.includes(state.split('.')[1]) ? state.split('.')[1] : 'siswa';
      if (url.searchParams.get('error')) return keMasuk(peran, 'google', { pesan: url.searchParams.get('error') });
      if (!state || state !== simpan) return keMasuk(peran, 'state');

      // Tukar kode dengan token langsung ke Google (server ke server)
      const r = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code: url.searchParams.get('code') || '', client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET,
          redirect_uri: url.origin + '/api/auth/callback', grant_type: 'authorization_code' })
      });
      const tok = await r.json().catch(() => ({}));
      if (!r.ok || !tok.id_token) return keMasuk(peran, 'google', { pesan: tok.error_description || tok.error || ('HTTP ' + r.status) });
      // id_token diterima langsung dari Google lewat HTTPS, jadi isinya bisa dipercaya; tetap periksa penerima & masa berlaku
      const info = isiToken(tok.id_token);
      if (info.aud !== env.GOOGLE_CLIENT_ID || !['https://accounts.google.com', 'accounts.google.com'].includes(info.iss) || info.exp * 1000 < Date.now()) {
        return keMasuk(peran, 'google', { pesan: 'Token Google tidak valid.' });
      }
      if (!info.email || info.email_verified === false || info.email_verified === 'false') return keMasuk(peran, 'google', { pesan: 'Email Google belum terverifikasi.' });
      const email = String(info.email).toLowerCase();

      let akun = await q.satu('SELECT * FROM akun WHERE email = ?', email);
      // Admin pertama: dibuat otomatis dari variabel ADMIN_EMAIL
      if (!akun && env.ADMIN_EMAIL && email === String(env.ADMIN_EMAIL).trim().toLowerCase()) {
        const t = sekarang(), id = idBaru();
        await q.jalan("INSERT INTO akun (id, email, nama, peran, aktif, dibuat, diubah) VALUES (?, ?, ?, 'admin', 1, ?, ?)", id, email, info.name || 'Admin Sekolah', t, t);
        akun = await q.satu('SELECT * FROM akun WHERE id = ?', id);
      }
      if (!akun || !akun.aktif) return keMasuk(peran, 'belum_terdaftar', { email });
      if (akun.peran !== peran) return keMasuk(peran, 'peran', { email, punya: akun.peran });

      const token = await buatSesi(db, akun.id);
      return alihkan('/masuk.html?peran=' + peran, [
        cookie('ri_sesi', token, { maxAge: HARI_SESI * 86400 }), cookie('ri_state', '', { maxAge: 0, path: '/api/auth' })
      ]);
    }

    // Khusus uji di komputer sendiri (DEV_LOGIN=1 di file .dev.vars). Tidak aktif di internet.
    if (jalur === 'dev' && env.DEV_LOGIN === '1' && ['localhost', '127.0.0.1'].includes(url.hostname)) {
      const email = String(url.searchParams.get('email') || '').toLowerCase();
      if (env.ADMIN_EMAIL && email === env.ADMIN_EMAIL.toLowerCase() && !(await q.satu('SELECT 1 AS x FROM akun WHERE email = ?', email))) {
        const t = sekarang(); await q.jalan("INSERT INTO akun (id, email, nama, peran, aktif, dibuat, diubah) VALUES (?, ?, 'Admin Sekolah', 'admin', 1, ?, ?)", idBaru(), email, t, t);
      }
      const akun = await q.satu('SELECT * FROM akun WHERE email = ? AND aktif = 1', email);
      if (!akun) return json({ ok: false, error: 'Akun tidak ada.' }, 404);
      const token = await buatSesi(db, akun.id);
      return json({ ok: true, data: keAkun(akun) }, 200, { 'Set-Cookie': cookie('ri_sesi', token, { maxAge: HARI_SESI * 86400 }) });
    }

    return json({ ok: false, error: 'Tidak ditemukan.' }, 404);
  } catch (e) {
    if (e instanceof Galat) return json({ ok: false, error: e.message }, e.status);
    console.error('Auth gagal:', e && e.stack || e);
    return json({ ok: false, error: 'Terjadi kesalahan di server.' }, 500);
  }
}

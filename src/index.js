// ============================================================
//  RUANG INFORMATIKA : PINTU MASUK WORKER (Cloudflare Workers)
//  - /api/rpc       -> semua data (server/admin.js, server/lms.js)
//  - /api/auth/...  -> login Google, sesi, keluar
//  - selain itu     -> file situs di folder public/
//  Logika yang sama juga dipakai bila dipasang sebagai Cloudflare Pages
//  (folder functions/).
// ============================================================
import { onRequestPost as rpc } from '../functions/api/rpc.js';
import { onRequest as auth } from '../functions/api/auth/[[path]].js';

const jsonGalat = (pesan, status) => new Response(JSON.stringify({ ok: false, error: pesan }), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
});

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/rpc') {
      return request.method === 'POST' ? rpc({ request, env }) : jsonGalat('Metode tidak didukung.', 405);
    }
    if (url.pathname.startsWith('/api/auth/')) {
      const path = url.pathname.slice('/api/auth/'.length).split('/').filter(Boolean);
      return auth({ request, env, params: { path } });
    }
    if (url.pathname.startsWith('/api/')) return jsonGalat('Tidak ditemukan.', 404);
    return env.ASSETS.fetch(request);   // halaman situs (public/)
  }
};

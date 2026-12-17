/* ============================================================
   KONFIGURASI
   mode: 'cloudflare' = memakai server Cloudflare + database D1 (bawaan)
         'demo'       = data contoh di browser saja (untuk mencoba tampilan)
   Saat file dibuka langsung (klik dua kali), situs otomatis memakai mode demo.
   Kode rahasia (Google Client Secret, dll.) TIDAK ditaruh di sini, tetapi di
   pengaturan Cloudflare Pages > Settings > Variables and Secrets.
============================================================ */
window.RI_CONFIG = {
  mode: 'cloudflare'
};

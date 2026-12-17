/* ============================================================
   RUANG INFORMATIKA : PENGHUBUNG KE SERVER (Cloudflare)
   - Dibuka dari internet (https://...)  -> server Cloudflare + database D1,
                                            login Google asli
   - Dibuka langsung dari file (file://)  -> MODE DEMO (data contoh di browser)
   Halaman memakai objek global "ri":
     ri.siap            true bila memakai server sungguhan
     ri.ready           Promise: siap dipakai
     ri.api(fn, ...)    panggil fungsi server, mis. ri.api('lms.materiSiswa')
     ri.akunSaya()      data akun yang sedang masuk (atau null)
     ri.masukGoogle(p)  mulai login Google untuk peran p
     ri.jaga(peran)     pastikan yang membuka halaman berperan itu
     ri.keluar()        keluar
     ri.data.*          akses data admin (akun, kelas, pengampu)
============================================================ */
(function () {
  'use strict';
  var cfg = window.RI_CONFIG || {};
  var mode = location.protocol === 'file:' ? 'demo' : (cfg.mode || 'cloudflare');
  var siap = mode === 'cloudflare';
  var skrip = document.currentScript;
  var ri = window.ri = { siap: siap, mode: mode };

  function bacaSesiLokal() { try { return JSON.parse(sessionStorage.getItem('akunAktif') || localStorage.getItem('akunAktif')); } catch (e) { return null; } }
  function hapusSesiLokal() { try { sessionStorage.removeItem('akunAktif'); localStorage.removeItem('akunAktif'); } catch (e) {} }
  function simpanSesiLokal(a) { try { sessionStorage.setItem('akunAktif', JSON.stringify({ nama: a.nama, peran: a.peran, email: a.email, id: a.id })); } catch (e) {} }
  ri.simpanSesiLokal = simpanSesiLokal;
  ri.ready = Promise.resolve();
  // Nama halaman saat ini, selalu berakhiran .html (Cloudflare membuang ".html" dari alamat)
  ri.halaman = function () { var n = location.pathname.split('/').pop() || 'index'; return /\.html$/.test(n) ? n : n + '.html'; };

  // ---------- Panggil server ----------
  ri.api = async function (fn) {
    var args = Array.prototype.slice.call(arguments, 1), r, d;
    try {
      r = await fetch('/api/rpc', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fn: fn, args: args }) });
    } catch (e) { throw new Error('Tidak dapat terhubung ke server. Periksa koneksi internet.'); }
    try { d = await r.json(); } catch (e) { throw new Error('Server tidak merespons dengan benar (kode ' + r.status + ').'); }
    if (!d.ok) throw new Error(d.error || 'Terjadi kesalahan.');
    return d.data;
  };

  // ---------- Login ----------
  var akunJanji = null;
  ri.akunSaya = function () {
    if (!siap) return Promise.resolve(bacaSesiLokal());
    if (!akunJanji) {
      akunJanji = fetch('/api/auth/saya', { credentials: 'same-origin', cache: 'no-store' })
        .then(function (r) { return r.json(); }).then(function (d) { return d && d.ok ? d.data : null; })
        .catch(function (e) { akunJanji = null; throw e; });
    }
    return akunJanji;
  };

  ri.masukGoogle = async function (peran) {
    if (!siap) throw new Error('Login Google hanya berjalan saat situs dibuka dari internet.');
    location.href = '/api/auth/google?peran=' + encodeURIComponent(peran);
  };

  ri.keluar = async function () {
    try { if (siap) await fetch('/api/auth/keluar', { method: 'POST', credentials: 'same-origin' }); } catch (e) {}
    hapusSesiLokal();
    location.replace('index.html');
  };

  // Tombol "Keluar" di semua halaman dashboard
  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('#keluarLaptop, #keluarHp')) { e.preventDefault(); e.stopImmediatePropagation(); ri.keluar(); }
  }, true);

  // Pastikan pembuka halaman benar-benar berperan yang diminta.
  // Mengembalikan data akun; bila tidak sah, mengalihkan ke halaman masuk.
  ri.jaga = async function (peran) {
    function kembali() { hapusSesiLokal(); location.replace('masuk.html?peran=' + peran); return new Promise(function () {}); }
    var a = null;
    try { a = await ri.akunSaya(); if (a && siap) simpanSesiLokal(a); } catch (e) { a = null; }
    if (!a || a.peran !== peran) return kembali();
    return a;
  };
  // Halaman siswa & guru: <script src="js/app.js" data-peran="guru"> memeriksa sesi di server
  if (siap && skrip && skrip.dataset.peran) { ri.jaga(skrip.dataset.peran); }

  // ============================================================
  //  DATA ADMIN : dua implementasi dengan antarmuka yang sama
  // ============================================================
  function lempar(e) { throw (e instanceof Error ? e : new Error(String(e))); }
  function baris(a) {
    var p = a.peran;
    return { nama: String(a.nama).trim(), email: String(a.email).trim().toLowerCase(), peran: p,
      nomor_induk: a.nomor_induk ? String(a.nomor_induk).trim() : null,
      kelas_id: p === 'siswa' ? (a.kelas_id || null) : null, aktif: a.aktif !== false };
  }

  // ---------- Implementasi server (Cloudflare) ----------
  var dbServer = {};
  ['akun', 'simpanAkun', 'impor', 'setAktif', 'hapusAkun', 'kelas', 'simpanKelas', 'hapusKelas', 'pengampu', 'setPengampu'].forEach(function (n) {
    dbServer[n] = function () { return ri.api.apply(null, ['admin.' + n].concat(Array.prototype.slice.call(arguments))); };
  });

  // ---------- Implementasi DEMO (localStorage) ----------
  var KUNCI = 'ri_demo_db';
  function uid() { return 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function benih() {
    var k = [{ id: 'k1', nama: 'X-1' }, { id: 'k2', nama: 'X-2' }, { id: 'k3', nama: 'X-3' }];
    var nama = { k1: ['Andi Pratama', 'Budi Santoso', 'Citra Lestari', 'Dewi Anggraini', 'Eko Saputra'],
                 k2: ['Dimas Aditya', 'Fitri Handayani', 'Gilang Ramadhan', 'Hana Putri', 'Indra Wijaya'],
                 k3: ['Sari Wulandari', 'Rizky Maulana', 'Nadia Safitra', 'Oki Firmansyah', 'Putri Ayu'] };
    var akun = [
      { id: 'a1', email: 'admin@sekolah.contoh', nama: 'Admin Sekolah', peran: 'admin', nomor_induk: null, kelas_id: null, aktif: true },
      { id: 'a2', email: 'rina@sekolah.contoh', nama: 'Bu Rina', peran: 'guru', nomor_induk: '198001012005012001', kelas_id: null, aktif: true }
    ];
    var n = 0;
    Object.keys(nama).forEach(function (kid) {
      nama[kid].forEach(function (x) { n++; akun.push({ id: 's' + n, email: x.split(' ')[0].toLowerCase() + n + '@siswa.contoh', nama: x, peran: 'siswa', nomor_induk: String(2026000 + n), kelas_id: kid, aktif: true }); });
    });
    return { kelas: k, akun: akun, pengampu: [{ guru_id: 'a2', kelas_id: 'k1' }, { guru_id: 'a2', kelas_id: 'k2' }] };
  }
  function muat() { var d = null; try { d = JSON.parse(localStorage.getItem(KUNCI)); } catch (e) {} if (!d) { d = benih(); simpan(d); } return d; }
  function simpan(d) { try { localStorage.setItem(KUNCI, JSON.stringify(d)); } catch (e) {} }
  function adminAktifLain(d, id) { return d.akun.some(function (a) { return a.peran === 'admin' && a.aktif && a.id !== id; }); }
  function jagaAdmin(d, lama, baru) {
    if (lama.peran === 'admin' && lama.aktif && (!baru || baru.peran !== 'admin' || !baru.aktif) && !adminAktifLain(d, lama.id)) { throw new Error('Minimal harus ada satu admin aktif.'); }
  }
  function adaEmail(d, email, kecuali) { return d.akun.some(function (a) { return a.email === email && a.id !== kecuali; }); }
  function adaKelas(d, nama, kecuali) { return d.kelas.some(function (k) { return k.nama.trim().toLowerCase() === nama.trim().toLowerCase() && k.id !== kecuali; }); }

  var dbDemo = {
    akun: async function () { return muat().akun.slice().sort(function (a, b) { return a.nama.localeCompare(b.nama); }); },
    simpanAkun: async function (a) {
      var d = muat(), row = baris(a);
      if (adaEmail(d, row.email, a.id)) throw new Error('Email ini sudah terdaftar.');
      if (a.id) {
        var i = d.akun.findIndex(function (x) { return x.id === a.id; }), lama = d.akun[i];
        var baru = Object.assign({}, lama, row); jagaAdmin(d, lama, baru); d.akun[i] = baru;
        if (baru.peran !== 'guru') { d.pengampu = d.pengampu.filter(function (p) { return p.guru_id !== baru.id; }); }
      } else { row.id = uid(); d.akun.push(row); }
      simpan(d);
    },
    impor: async function (daftar) {
      var d = muat();
      daftar.forEach(function (x) {
        var row = baris(x), i = d.akun.findIndex(function (a) { return a.email === row.email; });
        if (i >= 0) { var baru = Object.assign({}, d.akun[i], row); jagaAdmin(d, d.akun[i], baru); d.akun[i] = baru; } else { row.id = uid(); d.akun.push(row); }
      });
      simpan(d);
    },
    setAktif: async function (id, v) { var d = muat(), a = d.akun.find(function (x) { return x.id === id; }); jagaAdmin(d, a, Object.assign({}, a, { aktif: v })); a.aktif = v; simpan(d); },
    hapusAkun: async function (id) {
      var d = muat(), a = d.akun.find(function (x) { return x.id === id; }); jagaAdmin(d, a, null);
      var punya = function (k, f) { return (d[k] || []).some(function (x) { return x[f] === id; }); };
      if (punya('materi', 'guru_id') || punya('tugas', 'guru_id') || punya('ujian', 'guru_id') || punya('kumpul', 'siswa_id') || punya('percobaan', 'siswa_id')) {
        throw new Error('Akun ini sudah punya data (materi, tugas, ujian, atau nilai), jadi tidak bisa dihapus. Nonaktifkan saja akunnya.');
      }
      d.akun = d.akun.filter(function (x) { return x.id !== id; }); d.pengampu = d.pengampu.filter(function (p) { return p.guru_id !== id; }); simpan(d);
    },
    kelas: async function () { return muat().kelas.slice().sort(function (a, b) { return a.nama.localeCompare(b.nama); }); },
    simpanKelas: async function (k) {
      var d = muat(), nama = String(k.nama).trim();
      if (adaKelas(d, nama, k.id)) throw new Error('Nama kelas sudah ada.');
      if (k.id) { var x = d.kelas.find(function (c) { return c.id === k.id; }); x.nama = nama; x.tahun_ajaran = k.tahun_ajaran || null; }
      else { d.kelas.push({ id: uid(), nama: nama, tahun_ajaran: k.tahun_ajaran || null }); }
      simpan(d);
    },
    hapusKelas: async function (id) {
      var d = muat();
      if (['materi', 'tugas', 'ujian'].some(function (k) { return (d[k] || []).some(function (x) { return x.kelas_id === id; }); })) {
        throw new Error('Kelas ini masih dipakai oleh materi, tugas, atau ujian guru, jadi tidak bisa dihapus.');
      } d.kelas = d.kelas.filter(function (c) { return c.id !== id; });
      d.akun.forEach(function (a) { if (a.kelas_id === id) a.kelas_id = null; });
      d.pengampu = d.pengampu.filter(function (p) { return p.kelas_id !== id; }); simpan(d);
    },
    pengampu: async function () { return muat().pengampu.slice(); },
    setPengampu: async function (guruId, kelasId, on) {
      var d = muat();
      d.pengampu = d.pengampu.filter(function (p) { return !(p.guru_id === guruId && p.kelas_id === kelasId); });
      if (on) d.pengampu.push({ guru_id: guruId, kelas_id: kelasId });
      simpan(d);
    }
  };
  ri.data = siap ? dbServer : dbDemo;
  ri._internal = { muat: muat, simpan: simpan, uid: uid, lempar: lempar, bacaSesiLokal: bacaSesiLokal };
  ri.resetDemo = function () { try { localStorage.removeItem(KUNCI); } catch (e) {} };
})();

/* ============================================================
   RUANG INFORMATIKA : DATA PEMBELAJARAN (materi, tugas, CBT)
   Dipakai halaman guru dan siswa lewat objek ri.lms.
   - Situs di internet : server Cloudflare + database D1 (server/lms.js)
   - Mode demo         : data contoh di browser (localStorage)
   Kedua mode punya fungsi dan bentuk data yang sama.
   Wajib dimuat SETELAH js/config.js dan js/app.js.
============================================================ */
(function () {
  'use strict';
  var ri = window.ri, I = ri._internal;
  var lms = ri.lms = {};

  // ---------- Bantuan umum ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  lms.esc = esc;

  // Teks bacaan dari guru (teks biasa) -> HTML aman.
  //   baris "# Judul"  -> subjudul     baris "- isi" -> butir daftar     baris kosong -> paragraf baru
  lms.teksKeHtml = function (t) {
    var out = [], daftar = [];
    function tutupDaftar() { if (daftar.length) { out.push('<ul>' + daftar.join('') + '</ul>'); daftar = []; } }
    String(t || '').replace(/\r/g, '').split(/\n{2,}/).forEach(function (blok) {
      var paragraf = [];
      blok.split('\n').forEach(function (b) {
        var x = b.trim(); if (!x) return;
        if (/^#{1,3}\s+/.test(x)) { if (paragraf.length) { out.push('<p>' + paragraf.join('<br>') + '</p>'); paragraf = []; } tutupDaftar(); out.push('<h3>' + esc(x.replace(/^#{1,3}\s+/, '')) + '</h3>'); }
        else if (/^[-*]\s+/.test(x)) { if (paragraf.length) { out.push('<p>' + paragraf.join('<br>') + '</p>'); paragraf = []; } daftar.push('<li>' + esc(x.replace(/^[-*]\s+/, '')) + '</li>'); }
        else { tutupDaftar(); paragraf.push(esc(x)); }
      });
      if (paragraf.length) out.push('<p>' + paragraf.join('<br>') + '</p>');
      tutupDaftar();
    });
    return out.join('');
  };

  // Kode video YouTube dari tautan (youtu.be/..., youtube.com/watch?v=..., /embed/, /shorts/)
  lms.kodeYoutube = function (url) {
    var m = String(url || '').match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/);
    return m ? m[1] : '';
  };
  lms.ms = function (t) { return t ? new Date(t).getTime() : null; };

  // ============================================================
  //  2. IMPLEMENTASI DEMO (meniru aturan database)
  // ============================================================
  var TAMBAH_MENIT = 60000, TOLERANSI = 60000;
  function iso(ms) { return new Date(ms).toISOString(); }
  function benihLms(d) {
    var guru = (d.akun.find(function (a) { return a.peran === 'guru'; }) || {}).id || 'a2';
    var k1 = (d.kelas[0] || {}).id || null, k2 = (d.kelas[1] || {}).id || null, t0 = Date.now(), H = 86400000;
    var sX1 = d.akun.filter(function (a) { return a.peran === 'siswa' && a.kelas_id === k1; }).map(function (a) { return a.id; });
    var budi = (d.akun.find(function (a) { return a.nama === 'Budi Santoso'; }) || {}).id;
    var mat = function (id, bab, judul, desk, isi, jenis, url, hari) { return { id: id, guru_id: guru, kelas_id: null, bab: bab, judul: judul, deskripsi: desk, isi: isi, jenis: jenis, url: url, terbit: true, dibuat: iso(t0 - hari * H), diubah: iso(t0 - hari * H) }; };
    d.materi = [
      mat('m3', 3, 'Teknologi Informasi dan Komunikasi', 'Perangkat, aplikasi, dan peran TIK dalam kehidupan sehari-hari.', '# Pengertian TIK\nTIK adalah teknologi yang dipakai untuk mengolah, menyimpan, dan menyebarkan informasi.', 'PDF', '', 40),
      mat('m4', 4, 'Sistem Komputer', 'Perangkat keras, perangkat lunak, dan cara komputer bekerja.', '# Komponen sistem komputer\nSistem komputer terdiri atas perangkat keras, perangkat lunak, dan pengguna.', 'PDF', '', 30),
      mat('m5', 5, 'Jaringan Komputer dan Internet', 'Jenis jaringan, topologi, dan cara perangkat saling terhubung.',
        '# Apa itu jaringan komputer?\nJaringan komputer adalah kumpulan perangkat (komputer, ponsel, printer) yang saling terhubung agar dapat bertukar data dan berbagi sumber daya.\n\n# Jenis jaringan berdasarkan jangkauan\n- LAN: satu ruangan atau gedung, misalnya laboratorium komputer.\n- MAN: satu kota.\n- WAN: antarkota atau negara. Internet adalah WAN terbesar.\n\n# Topologi jaringan\nTopologi adalah pola susunan perangkat dalam jaringan, misalnya bus, bintang (star), dan cincin (ring). Topologi bintang paling umum dipakai karena satu kabel putus tidak mengganggu perangkat lain.', 'Video', '', 14),
      mat('m6', 6, 'Analisis Data', 'Mengumpulkan, mengolah, dan menyajikan data menjadi informasi.', '# Dari data menjadi informasi\nData mentah diolah dan dianalisis sehingga bermakna dan dapat dipakai mengambil keputusan.', 'Slide', '', 5),
      mat('m7', 7, 'Algoritma dan Pemrograman', 'Menyusun langkah penyelesaian masalah dan menuliskannya dalam kode.', '# Apa itu algoritma?\nAlgoritma adalah urutan langkah logis untuk menyelesaikan suatu masalah.', 'PDF', '', 1),
      mat('m8', 8, 'Dampak Sosial Informatika', 'Etika, keamanan, dan dampak teknologi bagi masyarakat.', '# Etika di dunia digital\nBijak bermedia sosial, menghargai karya orang lain, dan menjaga data pribadi.', 'PDF', '', 0)
    ];
    d.materi[5].terbit = false;
    d.progres = budi ? [{ siswa_id: budi, materi_id: 'm3', persen: 100, diubah: iso(t0 - 20 * H) }, { siswa_id: budi, materi_id: 'm4', persen: 100, diubah: iso(t0 - 10 * H) }, { siswa_id: budi, materi_id: 'm5', persen: 60, diubah: iso(t0 - H) }] : [];
    d.tugas = [
      { id: 't1', guru_id: guru, kelas_id: k1, judul: 'Tugas Pemrograman: Algoritma', instruksi: 'Buat flowchart dan pseudocode untuk menghitung rata-rata nilai. Kumpulkan tautan Google Drive.', tenggat: iso(t0 + 5 * H).slice(0, 10), nilai_maks: 100, terbit: true, dibuat: iso(t0 - 2 * H) },
      { id: 't2', guru_id: guru, kelas_id: k1, judul: 'Tugas Presentasi TIK', instruksi: 'Presentasi 5 slide tentang TIK di sekitarmu.', tenggat: iso(t0 - 30 * H).slice(0, 10), nilai_maks: 100, terbit: true, dibuat: iso(t0 - 40 * H) },
      { id: 't3', guru_id: guru, kelas_id: k2, judul: 'Kuis Bab 4', instruksi: '', tenggat: iso(t0 + 2 * H).slice(0, 10), nilai_maks: 100, terbit: true, dibuat: iso(t0 - H) }
    ];
    d.kumpul = [];
    sX1.forEach(function (sid, i) {
      if (sid !== budi && i < 3) d.kumpul.push({ tugas_id: 't1', siswa_id: sid, terkumpul: true, jawaban: 'https://drive.google.com/contoh-' + i, dikumpul_pada: iso(t0 - H), skor: i === 0 ? 85 : null, catatan: '', dinilai_pada: i === 0 ? iso(t0) : null });
      d.kumpul.push({ tugas_id: 't2', siswa_id: sid, terkumpul: true, jawaban: 'Presentasi.pptx', dikumpul_pada: iso(t0 - 32 * H), skor: 70 + (i * 7) % 25, catatan: '', dinilai_pada: iso(t0 - 25 * H) });
    });
    var S = function (u, n, q, o, k, p) { return { id: u + '-' + n, ujian_id: u, urutan: n, pertanyaan: q, opsi: o, kunci: k, pembahasan: p }; };
    d.ujian = [
      { id: 'u1', guru_id: guru, kelas_id: null, judul: 'Ulangan Harian: Jaringan Komputer', buka_mulai: iso(t0 - 3600000), tutup: null, durasi_menit: 40, acak: true, boleh_ulang: false, tampil_pembahasan: true, terbit: true, jumlah_soal: 8, dibuat: iso(t0 - 3 * H) },
      { id: 'u2', guru_id: guru, kelas_id: null, judul: 'Latihan: Sistem Komputer', buka_mulai: iso(t0 - 10 * H), tutup: null, durasi_menit: 15, acak: true, boleh_ulang: true, tampil_pembahasan: true, terbit: true, jumlah_soal: 5, dibuat: iso(t0 - 10 * H) },
      { id: 'u3', guru_id: guru, kelas_id: null, judul: 'Ujian Tengah Semester', buka_mulai: iso(t0 + 12 * H), tutup: null, durasi_menit: 90, acak: true, boleh_ulang: false, tampil_pembahasan: false, terbit: true, jumlah_soal: 2, dibuat: iso(t0 - H) }
    ];
    d.soal = [
      S('u1', 1, 'Jaringan yang mencakup satu laboratorium komputer disebut...', ['WAN', 'LAN', 'MAN'], 1, 'LAN (Local Area Network) mencakup area kecil seperti satu ruangan atau gedung.'),
      S('u1', 2, 'Pada topologi bintang, semua perangkat terhubung ke...', ['Satu kabel panjang', 'Perangkat pusat seperti switch', 'Perangkat di sebelahnya saja'], 1, 'Topologi bintang memakai perangkat pusat (switch atau hub).'),
      S('u1', 3, 'Jaringan komputer terbesar di dunia adalah...', ['Intranet', 'LAN sekolah', 'Internet'], 2, 'Internet menghubungkan jutaan jaringan di seluruh dunia.'),
      S('u1', 4, 'Perangkat yang meneruskan data antarjaringan, termasuk ke internet, adalah...', ['Printer', 'Router', 'Speaker', 'Scanner'], 1, 'Router menentukan jalur paket data antarjaringan.'),
      S('u1', 5, 'Alamat unik yang dimiliki setiap perangkat dalam jaringan disebut...', ['Kata sandi', 'Alamat IP', 'Nama file'], 1, 'Alamat IP (IP address) dipakai untuk mengenali perangkat dalam jaringan.'),
      S('u1', 6, 'Jaringan yang mencakup satu kota disebut...', ['LAN', 'MAN', 'WAN'], 1, 'MAN (Metropolitan Area Network) mencakup wilayah sekitar satu kota.'),
      S('u1', 7, 'Kelebihan topologi bintang adalah...', ['Hemat kabel', 'Satu kabel putus tidak mengganggu perangkat lain', 'Tidak butuh perangkat pusat'], 1, 'Setiap perangkat punya kabel sendiri ke pusat, sehingga gangguan tidak menyebar.'),
      S('u1', 8, 'Protokol yang dipakai untuk membuka halaman web adalah...', ['HTTP/HTTPS', 'SMTP', 'FTP'], 0, 'HTTP/HTTPS mengatur permintaan dan pengiriman halaman web.'),
      S('u2', 1, 'Contoh perangkat input adalah...', ['Monitor', 'Keyboard', 'Speaker'], 1, 'Keyboard memasukkan data ke komputer.'),
      S('u2', 2, 'Bagian komputer yang bertugas memproses instruksi adalah...', ['CPU', 'Casing', 'Kabel daya'], 0, 'CPU atau prosesor menjalankan instruksi program.'),
      S('u2', 3, 'Contoh sistem operasi adalah...', ['Linux', 'Mouse', 'Flashdisk'], 0, 'Linux adalah sistem operasi, yaitu perangkat lunak yang mengelola komputer.'),
      S('u2', 4, 'Memori yang isinya hilang saat komputer dimatikan adalah...', ['RAM', 'Hard disk', 'SSD'], 0, 'RAM bersifat sementara (volatile).'),
      S('u2', 5, 'Contoh perangkat output adalah...', ['Scanner', 'Webcam', 'Monitor'], 2, 'Monitor menampilkan hasil pengolahan data.'),
      S('u3', 1, 'Satuan terkecil data digital adalah...', ['Byte', 'Bit', 'Kilobyte'], 1, 'Bit bernilai 0 atau 1.'),
      S('u3', 2, 'Bahasa pemrograman yang populer untuk pemula adalah...', ['Python', 'HTML', 'Excel'], 0, 'Python mudah dibaca dan banyak dipakai.')
    ];
    d.percobaan = [];
    if (budi) {
      d.percobaan.push({ id: 'p0', ujian_id: 'u2', siswa_id: budi, mulai: iso(t0 - 5 * H), batas: iso(t0 - 5 * H + 15 * TAMBAH_MENIT), selesai: iso(t0 - 5 * H + 9 * TAMBAH_MENIT),
        urutan: ['u2-1', 'u2-2', 'u2-3', 'u2-4', 'u2-5'], jawaban: { 'u2-1': 1, 'u2-2': 0, 'u2-3': 0, 'u2-4': 1, 'u2-5': 2 }, langgar: 0, benar: 4, total: 5, skor: 80 });
    }
  }
  function db() { var d = I.muat(); if (!d.materi) { benihLms(d); I.simpan(d); } return d; }
  function tulis(d) { I.simpan(d); }
  function akunDemo(d) {
    var s = I.bacaSesiLokal(); if (!s) throw new Error('Sesi berakhir. Silakan masuk lagi.');
    var a = d.akun.find(function (x) { return x.nama === s.nama && x.peran === s.peran && x.aktif; }) || d.akun.find(function (x) { return x.peran === s.peran && x.aktif; });
    if (!a) throw new Error('Akun demo tidak ditemukan. Reset data demo dari halaman admin.');
    return a;
  }
  function mengampu(d, g, k) { return d.pengampu.some(function (p) { return p.guru_id === g && p.kelas_id === k; }); }
  function untukSiswa(d, s, g, k) { return s.kelas_id && (k === s.kelas_id || (!k && mengampu(d, g, s.kelas_id))); }
  function salin(x) { return JSON.parse(JSON.stringify(x)); }
  function wajibGuru(d) { var a = akunDemo(d); if (a.peran !== 'guru') throw new Error('Kamu tidak punya izin untuk tindakan ini.'); return a; }
  function wajibSiswa(d) { var a = akunDemo(d); if (a.peran !== 'siswa') throw new Error('Kamu tidak punya izin untuk tindakan ini.'); return a; }
  function cekKelasGuru(d, a, k, wajib) {
    if (wajib && !k) throw new Error('Pilih kelas dulu.');
    if (k && !mengampu(d, a.id, k)) throw new Error('Kamu tidak mengampu kelas itu.');
  }
  function milik(d, tabel, id, a) { var x = d[tabel].find(function (r) { return r.id === id; }); if (!x || x.guru_id !== a.id) throw new Error('Data tidak ditemukan atau bukan milik Anda.'); return x; }
  function hitung(d, p) {
    if (p.selesai) return;
    var benar = 0;
    p.urutan.forEach(function (sid) { var s = d.soal.find(function (x) { return x.id === sid; }); if (s && typeof p.jawaban[sid] === 'number' && p.jawaban[sid] === s.kunci) benar++; });
    p.total = p.urutan.length; p.benar = benar; p.skor = p.total ? Math.round(benar * 100 / p.total) : 0;
    p.selesai = iso(Math.min(Date.now(), new Date(p.batas).getTime() + TOLERANSI));
  }

  var demo = {
    kelasSaya: async function () { var d = db(), a = akunDemo(d); return d.kelas.filter(function (k) { return mengampu(d, a.id, k.id); }).map(function (k) { return { id: k.id, nama: k.nama }; }).sort(function (x, y) { return x.nama.localeCompare(y.nama); }); },
    siswaKelas: async function () {
      var d = db(), a = akunDemo(d);
      return d.akun.filter(function (s) { return s.peran === 'siswa' && s.aktif && s.kelas_id && mengampu(d, a.id, s.kelas_id); })
        .map(function (s) { return { id: s.id, nama: s.nama, kelas_id: s.kelas_id, nomor_induk: s.nomor_induk }; }).sort(function (x, y) { return x.nama.localeCompare(y.nama); });
    },
    materiGuru: async function () { var d = db(), a = akunDemo(d); return salin(d.materi.filter(function (m) { return m.guru_id === a.id; }).sort(function (x, y) { return x.bab - y.bab; })); },
    simpanMateri: async function (m) {
      var d = db(), a = wajibGuru(d); cekKelasGuru(d, a, m.kelas_id || null, false);
      if (!m.judul || !String(m.judul).trim()) throw new Error('Isi judul materi dulu.');
      if (m.url && !/^https?:\/\//i.test(m.url)) throw new Error('Tautan harus diawali http:// atau https://');
      var row = { bab: +m.bab || 1, judul: m.judul, deskripsi: m.deskripsi || null, isi: m.isi || null, jenis: m.jenis, url: m.url || null, kelas_id: m.kelas_id || null, terbit: !!m.terbit, diubah: iso(Date.now()) };
      if (m.id) { Object.assign(milik(d, 'materi', m.id, a), row); } else { row.id = I.uid(); row.guru_id = a.id; row.dibuat = row.diubah; d.materi.push(row); }
      tulis(d);
    },
    setTerbitMateri: async function (id, v) { var d = db(), a = wajibGuru(d); milik(d, 'materi', id, a).terbit = v; tulis(d); },
    hapusMateri: async function (id) { var d = db(), a = wajibGuru(d); milik(d, 'materi', id, a); d.materi = d.materi.filter(function (m) { return m.id !== id; }); d.progres = d.progres.filter(function (p) { return p.materi_id !== id; }); tulis(d); },

    tugasGuru: async function () {
      var d = db(), a = akunDemo(d);
      return salin(d.tugas.filter(function (t) { return t.guru_id === a.id; }).sort(function (x, y) { return y.dibuat.localeCompare(x.dibuat); })
        .map(function (t) { var x = Object.assign({}, t); x.pengumpulan = d.kumpul.filter(function (k) { return k.tugas_id === t.id; }); return x; }));
    },
    simpanTugas: async function (t) {
      var d = db(), a = wajibGuru(d); cekKelasGuru(d, a, t.kelas_id, true);
      if (!t.judul || !String(t.judul).trim()) throw new Error('Isi judul tugas dulu.');
      var row = { judul: t.judul, kelas_id: t.kelas_id, tenggat: t.tenggat || null, nilai_maks: +t.nilai_maks || 100, instruksi: t.instruksi || null, terbit: t.terbit !== false };
      if (t.id) Object.assign(milik(d, 'tugas', t.id, a), row); else { row.id = I.uid(); row.guru_id = a.id; row.dibuat = iso(Date.now()); d.tugas.push(row); }
      tulis(d);
    },
    hapusTugas: async function (id) { var d = db(), a = wajibGuru(d); milik(d, 'tugas', id, a); d.tugas = d.tugas.filter(function (t) { return t.id !== id; }); d.kumpul = d.kumpul.filter(function (k) { return k.tugas_id !== id; }); tulis(d); },
    simpanNilai: async function (tugasId, rows) {
      var d = db(), a = wajibGuru(d), t = milik(d, 'tugas', tugasId, a);
      rows.forEach(function (r) {
        var skor = r.skor === '' || r.skor == null ? null : +r.skor;
        if (skor != null && (skor < 0 || skor > t.nilai_maks)) throw new Error('Nilai melebihi nilai maksimal tugas (' + t.nilai_maks + ').');
        var s = d.akun.find(function (x) { return x.id === r.siswa_id; });
        if (!s || s.peran !== 'siswa' || s.kelas_id !== t.kelas_id) throw new Error('Siswa ini bukan anggota kelas tugas tersebut.');
      });
      rows.forEach(function (r) {
        var skor = r.skor === '' || r.skor == null ? null : +r.skor;
        var k = d.kumpul.find(function (x) { return x.tugas_id === tugasId && x.siswa_id === r.siswa_id; });
        if (!k) { k = { tugas_id: tugasId, siswa_id: r.siswa_id, jawaban: null, dikumpul_pada: null, skor: null, dinilai_pada: null }; d.kumpul.push(k); }
        if (skor !== k.skor) k.dinilai_pada = skor == null ? null : iso(Date.now());
        k.terkumpul = !!r.terkumpul; k.skor = skor; k.catatan = r.catatan || null;
      });
      tulis(d);
    },

    ujianGuru: async function () {
      var d = db(), a = akunDemo(d);
      return salin(d.ujian.filter(function (u) { return u.guru_id === a.id; }).sort(function (x, y) { return y.dibuat.localeCompare(x.dibuat); })
        .map(function (u) { var x = Object.assign({}, u); x.jumlah_percobaan = d.percobaan.filter(function (p) { return p.ujian_id === u.id; }).length; return x; }));
    },
    soalUjian: async function (id) {
      var d = db(), a = akunDemo(d); milik(d, 'ujian', id, a);
      return d.soal.filter(function (s) { return s.ujian_id === id; }).sort(function (x, y) { return x.urutan - y.urutan; })
        .map(function (s) { return { q: s.pertanyaan, o: s.opsi.slice(), k: s.kunci, p: s.pembahasan || '' }; });
    },
    simpanUjian: async function (u, soal) {
      var d = db(), a = wajibGuru(d); cekKelasGuru(d, a, u.kelas_id || null, false);
      if (!u.judul || !String(u.judul).trim()) throw new Error('Isi judul ujian dulu.');
      var x = u.id ? milik(d, 'ujian', u.id, a) : null;
      if (soal && x && d.percobaan.some(function (p) { return p.ujian_id === x.id; })) throw new Error('Soal tidak bisa diubah karena ujian sudah dikerjakan siswa. Hapus hasilnya dulu atau buat ujian baru.');
      var id = x ? x.id : I.uid();
      var n = soal ? soal.length : d.soal.filter(function (s) { return s.ujian_id === id; }).length;
      if (u.terbit && !n) throw new Error('Tambahkan minimal 1 soal sebelum menerbitkan.');
      if (u.terbit && !u.buka_mulai) throw new Error('Atur waktu dibuka sebelum menerbitkan.');
      if (u.tutup && u.buka_mulai && new Date(u.tutup) <= new Date(u.buka_mulai)) throw new Error('Waktu ditutup harus setelah waktu dibuka.');
      var row = { kelas_id: u.kelas_id || null, judul: u.judul, buka_mulai: u.buka_mulai || null, tutup: u.tutup || null, durasi_menit: +u.durasi_menit || 40, acak: u.acak !== false, boleh_ulang: !!u.boleh_ulang, tampil_pembahasan: u.tampil_pembahasan !== false, terbit: !!u.terbit, jumlah_soal: n };
      if (x) Object.assign(x, row); else { row.id = id; row.guru_id = a.id; row.dibuat = iso(Date.now()); d.ujian.push(row); }
      if (soal) {
        d.soal = d.soal.filter(function (s) { return s.ujian_id !== id; });
        soal.forEach(function (s, i) { d.soal.push({ id: id + '-' + I.uid(), ujian_id: id, urutan: i + 1, pertanyaan: s.q, opsi: s.o.slice(), kunci: s.k, pembahasan: s.p || null }); });
      }
      tulis(d); return id;
    },
    setTerbitUjian: async function (id, v) {
      var d = db(), a = wajibGuru(d), u = milik(d, 'ujian', id, a);
      if (v && !d.soal.some(function (s) { return s.ujian_id === id; })) throw new Error('Tambahkan minimal 1 soal sebelum menerbitkan.');
      if (v && !u.buka_mulai) throw new Error('Atur waktu dibuka sebelum menerbitkan.');
      u.terbit = v; tulis(d);
    },
    hapusUjian: async function (id) {
      var d = db(), a = wajibGuru(d); milik(d, 'ujian', id, a);
      d.ujian = d.ujian.filter(function (u) { return u.id !== id; }); d.soal = d.soal.filter(function (s) { return s.ujian_id !== id; }); d.percobaan = d.percobaan.filter(function (p) { return p.ujian_id !== id; }); tulis(d);
    },
    hasilUjian: async function (id) {
      var d = db(), a = akunDemo(d); milik(d, 'ujian', id, a);
      return salin(d.percobaan.filter(function (p) { return p.ujian_id === id; }).map(function (p) { return { id: p.id, siswa_id: p.siswa_id, mulai: p.mulai, batas: p.batas, selesai: p.selesai, skor: p.skor, benar: p.benar, total: p.total, langgar: p.langgar }; }));
    },
    hapusPercobaan: async function (pid) {
      var d = db(), a = wajibGuru(d), p = d.percobaan.find(function (x) { return x.id === pid; });
      if (!p) return; milik(d, 'ujian', p.ujian_id, a); d.percobaan = d.percobaan.filter(function (x) { return x.id !== pid; }); tulis(d);
    },

    // ----- siswa -----
    materiSiswa: async function () {
      var d = db(), s = akunDemo(d);
      return salin(d.materi.filter(function (m) { return m.terbit && untukSiswa(d, s, m.guru_id, m.kelas_id); }).sort(function (x, y) { return x.bab - y.bab || x.dibuat.localeCompare(y.dibuat); })
        .map(function (m) { var p = d.progres.find(function (x) { return x.siswa_id === s.id && x.materi_id === m.id; }); var x = Object.assign({}, m); x.progres = p ? p.persen : 0; x.progres_diubah = p ? p.diubah : null; return x; }));
    },
    simpanProgres: async function (materiId, persen) {
      var d = db(), s = wajibSiswa(d), m = d.materi.find(function (x) { return x.id === materiId; });
      if (!m || !m.terbit || !untukSiswa(d, s, m.guru_id, m.kelas_id)) throw new Error('Materi tidak ditemukan.');
      var p = d.progres.find(function (x) { return x.siswa_id === s.id && x.materi_id === materiId; });
      if (!p) { p = { siswa_id: s.id, materi_id: materiId }; d.progres.push(p); }
      p.persen = Math.max(0, Math.min(100, persen)); p.diubah = iso(Date.now()); tulis(d);
    },
    tugasSiswa: async function () {
      var d = db(), s = akunDemo(d);
      return salin(d.tugas.filter(function (t) { return t.terbit && t.kelas_id === s.kelas_id; }).sort(function (x, y) { return y.dibuat.localeCompare(x.dibuat); })
        .map(function (t) { var k = d.kumpul.find(function (x) { return x.tugas_id === t.id && x.siswa_id === s.id; }); return { id: t.id, judul: t.judul, instruksi: t.instruksi, tenggat: t.tenggat, nilai_maks: t.nilai_maks, dibuat: t.dibuat, kumpul: k ? { terkumpul: k.terkumpul, jawaban: k.jawaban, dikumpul_pada: k.dikumpul_pada, skor: k.skor, catatan: k.catatan } : null }; }));
    },
    kumpulkanTugas: async function (id, jawaban) {
      var d = db(), s = wajibSiswa(d), t = d.tugas.find(function (x) { return x.id === id; }), j = String(jawaban || '').trim();
      if (!j) throw new Error('Isi jawaban atau tautan tugas dulu.');
      if (j.length > 5000) throw new Error('Jawaban terlalu panjang (maksimal 5000 karakter).');
      if (!t || !t.terbit || t.kelas_id !== s.kelas_id) throw new Error('Tugas tidak ditemukan.');
      var k = d.kumpul.find(function (x) { return x.tugas_id === id && x.siswa_id === s.id; });
      if (k && k.skor != null) throw new Error('Tugas ini sudah dinilai, jadi tidak bisa dikumpulkan ulang.');
      if (!k) { k = { tugas_id: id, siswa_id: s.id, skor: null, catatan: null, dinilai_pada: null }; d.kumpul.push(k); }
      k.terkumpul = true; k.jawaban = j; k.dikumpul_pada = iso(Date.now()); tulis(d);
    },
    ujianSiswa: async function () {
      var d = db(), s = akunDemo(d);
      return salin(d.ujian.filter(function (u) { return u.terbit && untukSiswa(d, s, u.guru_id, u.kelas_id); }).sort(function (x, y) { return String(x.buka_mulai).localeCompare(String(y.buka_mulai)); })
        .map(function (u) {
          return { id: u.id, judul: u.judul, buka_mulai: u.buka_mulai, tutup: u.tutup, durasi_menit: u.durasi_menit, boleh_ulang: u.boleh_ulang, jumlah_soal: u.jumlah_soal, dibuat: u.dibuat,
            percobaan: d.percobaan.filter(function (p) { return p.ujian_id === u.id && p.siswa_id === s.id; }).map(function (p) { return { id: p.id, mulai: p.mulai, batas: p.batas, selesai: p.selesai, skor: p.skor }; }) };
        }));
    },
    mulaiUjian: async function (id) {
      var d = db(), s = wajibSiswa(d), u = d.ujian.find(function (x) { return x.id === id; }), now = Date.now();
      if (!u || !u.terbit || !untukSiswa(d, s, u.guru_id, u.kelas_id)) throw new Error('Ujian tidak ditemukan.');
      d.percobaan.forEach(function (p) { if (p.ujian_id === id && p.siswa_id === s.id && !p.selesai && now > new Date(p.batas).getTime() + TOLERANSI) hitung(d, p); });
      var p = d.percobaan.find(function (x) { return x.ujian_id === id && x.siswa_id === s.id && !x.selesai; });
      if (!p) {
        if (!u.buka_mulai || now < new Date(u.buka_mulai).getTime()) throw new Error('Ujian belum dibuka.');
        if (u.tutup && now >= new Date(u.tutup).getTime()) throw new Error('Ujian sudah ditutup.');
        if (!u.boleh_ulang && d.percobaan.some(function (x) { return x.ujian_id === id && x.siswa_id === s.id; })) throw new Error('Kamu sudah mengerjakan ujian ini.');
        var ids = d.soal.filter(function (x) { return x.ujian_id === id; }).sort(function (a, b) { return a.urutan - b.urutan; }).map(function (x) { return x.id; });
        if (!ids.length) throw new Error('Ujian ini belum punya soal.');
        if (u.acak) { for (var i = ids.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = ids[i]; ids[i] = ids[j]; ids[j] = t; } }
        var batas = now + u.durasi_menit * TAMBAH_MENIT; if (u.tutup) batas = Math.min(batas, new Date(u.tutup).getTime());
        p = { id: I.uid(), ujian_id: id, siswa_id: s.id, mulai: iso(now), batas: iso(batas), selesai: null, urutan: ids, jawaban: {}, langgar: 0, benar: null, total: null, skor: null };
        d.percobaan.push(p);
      }
      tulis(d);
      return { id: p.id, ujian_id: u.id, judul: u.judul, mulai: p.mulai, batas: p.batas, sekarang: iso(now), jawaban: salin(p.jawaban), langgar: p.langgar,
        soal: p.urutan.map(function (sid) { var x = d.soal.find(function (q) { return q.id === sid; }); return x ? { id: x.id, t: x.pertanyaan, o: x.opsi.slice() } : null; }).filter(Boolean) };
    },
    simpanJawaban: async function (pid, j, langgar) {
      var d = db(), s = wajibSiswa(d), p = d.percobaan.find(function (x) { return x.id === pid && x.siswa_id === s.id; });
      if (!p || p.selesai || Date.now() > new Date(p.batas).getTime() + TOLERANSI) throw new Error('Waktu ujian sudah habis.');
      p.jawaban = salin(j || {}); p.langgar = Math.max(p.langgar, langgar || 0); tulis(d);
    },
    kumpulkanUjian: async function (pid, j, langgar) {
      var d = db(), s = wajibSiswa(d), p = d.percobaan.find(function (x) { return x.id === pid && x.siswa_id === s.id; });
      if (!p) throw new Error('Percobaan tidak ditemukan.');
      if (!p.selesai) {
        if (j && Date.now() <= new Date(p.batas).getTime() + TOLERANSI) p.jawaban = salin(j);
        p.langgar = Math.max(p.langgar, langgar || 0); hitung(d, p); tulis(d);
      }
      return { id: p.id, skor: p.skor, benar: p.benar, total: p.total };
    },
    hasilPercobaan: async function (pid) {
      var d = db(), a = akunDemo(d), p = d.percobaan.find(function (x) { return x.id === pid; });
      if (!p) throw new Error('Hasil tidak ditemukan.');
      var u = d.ujian.find(function (x) { return x.id === p.ujian_id; });
      if (!u || !(p.siswa_id === a.id || u.guru_id === a.id || a.peran === 'admin')) throw new Error('Hasil tidak ditemukan.');
      if (!p.selesai) throw new Error('Ujian belum dikumpulkan.');
      var kunci = u.tampil_pembahasan || p.siswa_id !== a.id;
      return { id: p.id, ujian_id: u.id, judul: u.judul, skor: p.skor, benar: p.benar, total: p.total, detik: Math.round((new Date(p.selesai) - new Date(p.mulai)) / 1000), langgar: p.langgar, selesai: p.selesai, pembahasan: kunci,
        soal: p.urutan.map(function (sid) { var x = d.soal.find(function (q) { return q.id === sid; }); if (!x) return null; var jj = p.jawaban[sid]; return { id: x.id, t: x.pertanyaan, o: x.opsi.slice(), b: kunci ? x.kunci : null, p: kunci ? x.pembahasan : null, j: typeof jj === 'number' ? jj : null }; }).filter(Boolean) };
    }
  };

  // ============================================================
  //  3. IMPLEMENTASI SERVER (Cloudflare): nama fungsi sama dengan demo,
  //     semua aturan akses diperiksa di server (server/lms.js)
  // ============================================================
  var server = {};
  Object.keys(demo).forEach(function (n) {
    server[n] = function () { return ri.api.apply(null, ['lms.' + n].concat(Array.prototype.slice.call(arguments))); };
  });
  Object.assign(lms, ri.siap ? server : demo);

  // ---------- Gabungan untuk halaman Nilai & Beranda siswa ----------
  // Semua nilai siswa (tugas yang sudah dinilai + CBT yang selesai), skala 0-100, terbaru dulu.
  lms.nilaiSaya = async function () {
    var h = await Promise.all([lms.tugasSiswa(), lms.ujianSiswa()]), out = [];
    h[0].forEach(function (t) {
      if (t.kumpul && t.kumpul.skor != null) out.push({ judul: t.judul, jenis: 'Tugas', tgl: lms.ms(t.kumpul.dikumpul_pada || t.dibuat), skor: Math.round(t.kumpul.skor * 100 / t.nilai_maks), href: 'tugas.html#tugas-' + t.id });
    });
    h[1].forEach(function (u) {
      u.percobaan.filter(function (p) { return p.selesai; }).forEach(function (p) { out.push({ judul: u.judul, jenis: 'CBT', tgl: lms.ms(p.selesai), skor: Math.round(+p.skor), href: 'cbt.html#hasil-' + p.id }); });
    });
    return out.sort(function (a, b) { return b.tgl - a.tgl; });
  };
})();

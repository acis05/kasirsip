# KasirSip v1.1 — Forest Executive

Pembaruan tampilan dari v1.0. Backend, skema database, pembatasan Free/Pro, admin, loyalitas, hold, split payment, dan struk tetap dipertahankan. Tidak ada dependensi baru.

## Update GitHub dan Railway (aplikasi yang sudah berjalan)
1. Unduh dan ekstrak ZIP. Buka folder `kasirsip` di dalamnya.
2. Ketika repository lama sudah memiliki folder `backend`, unggah/ganti file berikut tepat di lokasi yang sama:
   - `backend/public/index.html`
   - `backend/public/style.css`
   - `backend/public/web.js`
   - `backend/public/admin.html`
   - `backend/package.json`
3. Commit perubahan pada branch yang terhubung ke Railway. Jangan membuat folder kasirsip tambahan di dalam repository.
4. Pastikan Railway menggunakan Root Directory `/backend` dan start command `npm start` seperti sebelumnya. Jangan ubah/hapus DATABASE_URL, ADMIN_TOKEN, database, atau domain.
5. Tunggu deployment berhasil. Buka app.kasirsip.id, refresh paksa (Ctrl+F5) jika tampilan lama masih tersimpan.
6. Coba akun Free dan Pro, halaman kasir dan cetak struk. Admin tetap dapat diakses melalui /admin/; tidak ada tautan admin di halaman pengguna.

Perubahan tampilan tidak mengubah database; tetap disarankan mengambil backup sebelum deploy. Jika repository produksi memiliki perubahan tambahan setelah v1.0, gabungkan perubahan frontend terlebih dahulu agar tidak menimpa perubahan itu.

Tes lokal: `node --test pos-v1.test.js activity.test.js` dari backend, serta `node --check public/web.js`. Uji visual browser dan integrasi database produksi perlu dilakukan setelah deploy.

---

# KasirSip v0.3 Web MVP
Upload isi folder ini ke repository lama. Railway root /backend, npm start, DATABASE_URL dan ADMIN_TOKEN lama (minimal 32 karakter). Buka / untuk daftar gratis, /admin/ untuk admin, /health untuk cek. Tabel baru dibuat otomatis, data lama tidak dihapus. Admin dapat aktivasi/perpanjang Pro satu tahun, ubah Gratis, suspend/unsuspend dan reset password sementara. Pengguna dapat mengganti password di Akun. Pembayaran manual, tidak ada iklan. Web memerlukan internet; Flutter lama tetap terpisah dan belum terhubung akun. QRIS/transfer hanya pencatatan. Pro baru status langganan, fitur premium belum diterapkan. Jangan gunakan data sungguhan sebelum pengujian keamanan dan deployment. Rate limit dasar per proses, belum ada verifikasi email, reset mandiri, audit admin atau pemaksaan ganti password sementara. Uji dengan akun dummy. Sintaks JS diperiksa, belum diuji dengan PostgreSQL/Railway atau browser.

## v0.4
Upload isi folder ke repo lama. Railway tetap /backend dan variabel lama. Migrasi menambah kolom produk dan tabel pengeluaran tanpa menghapus data. Backup database sebelum deploy. Dashboard WIB, stok opsional, edit/arsip produk, diskon, kembalian, pengeluaran, struk layar. Web membutuhkan internet. Pro masih status manual; fitur premium khusus belum lengkap. Uji dengan akun dummy; belum diuji terhadap PostgreSQL atau browser nyata. Flutter tidak diubah.

## v0.5
Sidebar responsif, label produk, pencarian, pelanggan, laporan tanggal WIB. Backup database sebelum update. Periksa Deploy Logs jika masih ada error 500; penyebab aktual belum terverifikasi.

## v0.6
Backup JSON exports business records; restore currently imports products only (Pro, append). CSV export opens in Excel; no native XLSX import. Print uses browser print/PDF; USB keyboard barcode scanners supported, no camera or Bluetooth integration. Debt ledger is separate from checkout. Web still requires internet. Profit is an estimate based on recorded costs. Stock log records stock-in only. Test with dummy accounts before production. Back up PostgreSQL before upgrade. Existing Railway variables unchanged.

## v0.7 Web
Foto produk dikompres di browser dan disimpan di PostgreSQL. Setting struk per akun, 58/80 mm, preview, cetak browser dan WhatsApp. Pilih ukuran kertas sesuai driver printer. Transaksi lama tidak memiliki data tunai/diskon historis. Migrasi menambah kolom tanpa menghapus data. Flutter tidak diubah. Backup database sebelum deploy. Uji dengan akun dummy; belum diuji pada PostgreSQL atau printer fisik.

### v0.7.1
Perbaikan sidebar: satu kolom tanpa wrap, scroll vertikal, dukungan layar pendek dan tema gelap. Backend tidak diubah.

## v0.9.2
Free: 10 transaksi per hari WIB, 10 produk aktif, 10 pelanggan aktif. Foto, barcode, logo, setting struk, pengeluaran khusus Pro. Kuota transaksi tersimpan terpisah dan tidak kembali saat transaksi dihapus. Data lama dipertahankan. Migrasi awal menghitung transaksi hari ini yang masih tersimpan.

## v0.9.3
Tautan Admin di header pengguna dihapus. Halaman /admin/ tetap tersedia dan API admin tetap memakai ADMIN_TOKEN. Halaman admin meminta mesin pencari agar tidak mengindeks (bukan pengamanan akses). Tidak ada perubahan database atau konfigurasi Railway. Untuk update minimal cukup ganti backend/public/index.html dan backend/public/admin.html.

## v0.9.4 — Admin pengguna & aktivitas (WIB)

- Waktu daftar dari ks_users.created_at; data lama tetap ada. Riwayat login dan aktivitas hanya mulai tercatat sesudah deployment.
- Admin melihat jumlah produk/pelanggan aktif, transaksi tersimpan, transaksi pertama/terakhir, login dan aktivitas terakhir, hari aktif, filter, dan riwayat 100 kejadian terbaru per akun. Daftar maks. 1000 akun owner terbaru.
- Aktivitas adalah login/daftar, klik menu yang diizinkan, dan tindakan bisnis berhasil, termasuk edit/hapus. Owner dan operator digabung ke akun toko dengan peran ditampilkan dalam riwayat. Kunjungan menu sama dideduplikasi per aktor, menu dan blok 5 menit.
- Metrik aktif 7 hari memakai 7 hari kalender WIB termasuk hari ini; tidak menghitung pendaftaran atau logout saja. Jumlah login 30 hari menggunakan 30 hari terakhir. Status tahap memakai catatan transaksi/produk/pelanggan yang masih tersimpan atau kejadian relevan yang masih ada di log.
- Hanya menyimpan ID akun, ID aktor, kode kejadian dan timestamp; tidak menyimpan payload transaksi, password, IP, atau nama pelanggan di tabel analytics. Catatan transparansi ditambahkan pada layar login/daftar.
- Log dibatasi 90 hari, pembersihan otomatis setiap 24 jam dan saat startup, indeks untuk akun/waktu. Pencatatan best effort setelah respons sukses, sehingga gangguan pencatatan tidak menggagalkan transaksi atau login.
- ADMIN_TOKEN tetap sama; endpoint daftar/riwayat admin tetap dilindungi token. Link admin tetap tersembunyi. Bukan perubahan fitur Free/Pro.
- Backup PostgreSQL sebelum deploy. Migrasi hanya menambah tabel ks_activity dan indeks, tidak menghapus data transaksi atau akun. Tidak perlu variabel Railway tambahan. Root Directory tetap /backend, Start Command npm start.

Cara update repo: upload bersamaan file backend/server.js, backend/activity.js (baru), backend/package.json, backend/public/admin.html, backend/public/admin.js, backend/public/index.html, backend/public/web.js. README dan backend/activity.test.js opsional. Jangan mengganti DATABASE_URL atau ADMIN_TOKEN. Setelah commit, tunggu deploy sukses dan uji /health serta /admin/. Jika error, cek Deploy Logs; jangan reset database.

Tes: cd backend && node --test activity.test.js. Sintaks JS dan pengujian unit lulus; belum dilakukan pengujian integrasi PostgreSQL/Fastify asli atau tampilan browser di environment ini. Uji akun dummy: daftar dan login, buka menu Kasir, tambah produk, simpan satu transaksi, buka admin dan cek timestamp WIB serta log; coba transaksi invalid dan pastikan tidak muncul sebagai sukses.

## v1.0.0 — POS, Loyalitas, Hold, Split dan Dashboard

Paket Free tetap memakai batas sebelumnya. Struk Qty dan dua insight dashboard dapat dipakai Free dan Pro. Loyalitas, hold dan split payment adalah fitur Pro; harga Rp99.000/tahun tidak berubah. Operator Pro dapat melakukan hold, split dan memilih pelanggan saat checkout; kontrol poin mengikuti izin baru "Loyalitas" dan pengaturan program hanya oleh owner.

- Loyalitas: aktifkan program, isi jumlah rupiah per 1 poin (default Rp10.000), serta deskripsi reward toko. Pilih pelanggan di kasir; poin dihitung dari tagihan final setelah diskon pada transaksi lunas, dibulatkan ke bawah. Utang tidak otomatis memperoleh poin, termasuk saat pelunasan. Owner/operator berizin dapat menambah atau menukar/mengurangi poin dengan alasan. Reward ditukar manual, bukan otomatis sebagai potongan pembayaran. Saldo tidak boleh negatif. Edit/hapus transaksi mengoreksi poin memakai tarif historis, dan ditolak jika saldo poin tidak mencukupi. Log poin tetap tersimpan sebagai riwayat.
- Struk 58/80 mm: barang sama dikelompokkan menjadi jumlah (Qty) × harga satuan, subtotal, diskon, total, metode pembayaran, rincian split, dan poin. Data lama tetap berupa unit terpisah dan dapat dikelompokkan saat struk dibuka. Jumlah unit maksimal 100 per transaksi (batas lama), keranjang kini punya tombol +/−.
- Hold: maksimal 30 keranjang per usaha, tersimpan di database. Tidak mengurangi stok atau kuota transaksi hingga checkout berhasil. Bisa dilanjutkan dari perangkat operator, diperbarui atau dihapus. Metode pembayaran di-reset saat lanjut hold; produk memakai harga terkini saat dibuka. Checkout memvalidasi stok dan menghapus hold secara atomik. Jika beberapa perangkat membuka hold yang sama, hanya checkout pertama yang dapat menyelesaikannya. Harga/stock dicek ulang di server.
- Split: dua atau tiga di antara Tunai, QRIS dan Transfer. Nilai tiap metode harus positif dan jumlah tepat sesuai tagihan; tidak ada kembalian di mode split. Utang tidak dapat dicampur. Ini pencatatan metode pembayaran, bukan pemroses pembayaran. Satu checkout tetap satu transaksi/kuota.
- Dashboard: Top 10 produk berdasarkan jumlah unit penjualan dan distribusi transaksi per jam (00–23 WIB), periode 7 hari kalender termasuk hari ini. Produk nominal/manual tanpa ID tidak dimasukkan ke ranking produk, tetapi masuk hitungan transaksi per jam. Analitik berdasarkan transaksi tersimpan saat ini (koreksi/hapus memengaruhi hasil).
- Halaman admin v0.9.4 tetap ada dan mencatat aksi baru tanpa payload.

### Update Railway
Backup database sebelum update. Ekstrak ZIP dan upload **bersamaan** file berikut ke repo GitHub yang sama:
backend/server.js, backend/pos-v1.js (baru), backend/activity.js, backend/package.json,
backend/public/index.html, backend/public/web.js, backend/public/style.css,
backend/public/admin.html, backend/public/admin.js.
README dan file test opsional. Tidak mengubah variabel Railway DATABASE_URL, ADMIN_TOKEN, root /backend, maupun npm start. Migrasi additif dilakukan otomatis saat startup; tidak ada DROP atau reset data. Perubahan web juga berlaku pada APK WebView ketika online; tidak perlu rebuild APK untuk fitur web ini.

### Uji sebelum digunakan
Jalankan node --test activity.test.js pos-v1.test.js. Uji akun dummy Free dan Pro: Free tidak bisa membuat hold/split/loyalitas; Pro aktifkan reward, buat customer dan produk stok 5, masukkan 2 unit, hold dan pastikan stok tidak berubah; lanjutkan, split Tunai+QRIS sesuai total, transaksi sukses, stok berkurang 2 dan saldo poin naik; cetak struk 58/80mm dan cek Qty; edit/hapus transaksi dan verifikasi saldo/kuota/stock; uji permission operator, lihat dashboard dan admin. Gunakan data dummy dulu.

Sintaks JS, referensi ID HTML, dan 12 unit test lulus. Belum dilakukan pengujian end-to-end menggunakan PostgreSQL/Fastify produksi, browser aktual, atau printer fisik pada environment pembuatan. Jangan reset database jika deploy gagal; periksa Deploy Logs.

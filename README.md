# KasirSip v1.3 — Forest Executive Mobile, Saldo Kas & Retur Free

Pembaruan berdasarkan v1.2.1. Retur, Saldo Kas, dan Laporan Mutasi Kas dapat digunakan Free dan Pro. Buku Utang dan Loyalitas/Reward (termasuk laporannya) tetap Pro; semua pembatasan paket sebelumnya tetap berlaku. Operator Pro tetap harus mendapat izin khusus Retur/Saldo Kas dari owner. Nomor WhatsApp tetap wajib pendaftaran baru.

## Deploy web sebelum build APK

1. Backup penuh database PostgreSQL (bukan hanya backup JSON akun), serta commit sebelumnya.
2. Ekstrak arsip. Bila sudah v1.2.1, ganti/unggah file berikut dalam repository pada lokasi yang sama:
   - backend/server.js
   - backend/cash-v13.js (BARU, WAJIB)
   - backend/activity.js
   - backend/package.json
   - backend/public/index.html
   - backend/public/web.js
   - backend/public/style.css
   - backend/public/admin.html
   - backend/public/admin.js
   - backend/cash-v13.test.js dan backend/reports-v12.test.js (tes, opsional)
   - README.md (opsional)
   Modul registration-v121.js, reports-v12.js, pos-v1.js dan lainnya harus tetap ada. Bila versi produksi lebih lama dari v1.2.1, gunakan folder backend lengkap dalam ZIP.
3. Commit seluruh perubahan sekaligus dan tunggu Railway redeploy. Root /backend, start npm start, pertahankan DATABASE_URL, ADMIN_TOKEN, domain, serta database lama.
4. Migrasi otomatis menambah tabel kas dan penanda transaksi baru. Tidak menghapus data lama. Pengguna database harus punya izin CREATE/ALTER tabel/index/trigger/function dari migrasi sebelumnya.
5. Buka app.kasirsip.id, refresh, uji dengan akun dummy Free/Pro. Jangan gunakan versi lama dan baru secara bersamaan setelah migrasi.
6. Setelah web sudah v1.3, buka ZIP project Android Studio yang terpisah dan build APK. Versi Android WebView mengakses domain yang sama, sehingga data tersinkron dan tidak diperlukan server/database tambahan.

## Saldo kas — aturan pencatatan
- Saldo awal/modal, tambahan saldo, dan penarikan dicatat sebagai mutasi bertanggal WIB; modal menambah saldo, bukan menggantinya. Saldo berlanjut antar hari. Tidak ada kewajiban buka/tutup shift atau reset harian.
- Saat mulai menggunakan versi ini, masukkan jumlah uang fisik yang tersedia sebagai saldo awal. Penjualan lama tidak dimasukkan otomatis, agar tidak terhitung ganda.
- Checkout tunai mencatat nilai tagihan setelah diskon (bukan jumlah uang pelanggan sebelum kembalian). Split mencatat hanya bagian Tunai. QRIS, Transfer, dan Utang tidak masuk kas fisik.
- Retur tunai dan bagian tunai split mengurangi kas pada tanggal refund; pemindahan dana sebenarnya tetap manual. Retur transaksi sebelum v1.3 juga mengurangi saldo saat refund dilakukan.
- Edit/hapus transaksi yang dicatat sejak v1.3 menambahkan koreksi selisih kas; transaksi sebelum v1.3 tidak dikoreksi otomatis untuk kas karena belum punya saldo historis. Untuk koreksi transaksi lama, rekonsiliasi uang fisik lewat mutasi manual.
- Penarikan manual melebihi saldo ditolak; koreksi/retur otomatis yang membuat saldo negatif tetap dicatat dan diberi peringatan agar selisih bisa direkonsiliasi. Mutasi kas tersimpan tetap, tidak dapat dihapus; catat mutasi pembalik bila perlu.
- Pengeluaran dan pelunasan utang belum memiliki metode pembayaran eksplisit di kasir, sehingga catat mutasi manual saat benar-benar mengambil/menambah uang dari laci kas. Hindari pencatatan ganda untuk transaksi penjualan tunai yang sudah otomatis.
- Laporan Mutasi Kas menampilkan saldo sebelum periode, kas masuk, kas keluar, saldo akhir dan saldo berjalan. Batas 10.000 baris per periode (maksimal 366 hari).
- Laporan kas tersedia pada Free/Pro, termasuk export CSV dan print/PDF. Yang tercatat adalah saldo kas fisik internal, bukan rekening bank, bukan rekening pembayaran terintegrasi.

## Retur Free & Pro
Aturan retur sebelumnya dipertahankan, termasuk pengembalian stok bila dipilih, poin historis bila ada, refund manual dan larangan edit/hapus transaksi asli sesudah retur. Retur utang yang melebihi saldo belum dibayar dan retur dengan saldo poin tidak mencukupi tetap ditolak demi konsistensi. Retur tidak mengurangi kuota 10 checkout harian pada Free.

## Mobile
Bottom navigation (Beranda, Kasir, Transaksi, Saldo Kas, Menu), kartu katalog dua kolom, tab Produk/Keranjang, tombol bayar ukuran sentuh. Tombol Back Android mendelegasikan ke navigasi SPA: dialog/menu dahulu, kembali ke produk, kembali ke menu sebelumnya, tidak keluar pada halaman utama. Android tetap online WebView, bukan aplikasi offline native. CSV/JSON bisa disimpan via pemilih dokumen Android; cetak via Print Android. Menu mengikuti hak akses.

## Pengujian
`cd backend && node --test cash-v13.test.js registration-v121.test.js reports-v12.test.js pos-v1.test.js activity.test.js`
26 tes logika lulus (termasuk saldo, retur, role, laporan, dan navigasi Back dengan DOM tiruan), sintaks JS, ID HTML dan struktur Android diperiksa. PostgreSQL, browser dan Android SDK/Gradle tidak tersedia dalam lingkungan ini, sehingga migrasi/produksi, render visual dan build APK belum teruji secara end-to-end. Uji di staging/akun dummy dahulu.

---

## Catatan versi lama (v1.3 berlaku jika berbeda)

# KasirSip v1.2.1 — Pembatasan laporan & WhatsApp pendaftaran

Pembaruan dari v1.2 Forest Executive:
- Menu Buku Utang dan Loyalitas, termasuk masing-masing laporan, hanya tersedia untuk Pro. Sembilan laporan lain tetap Free dan Pro. Pembatasan berlaku di frontend dan endpoint backend; akun yang turun ke Free tetap menyimpan data historis, tetapi tidak dapat membuka kedua laporan Pro sebelum upgrade.
- Pendaftaran owner baru wajib memasukkan nomor WhatsApp (contoh 081234567890, 6281234567890, +6281234567890). Nomor disimpan dalam format internasional. Validasi format saja, tidak ada OTP/verifikasi kepemilikan nomor atau pengiriman pesan otomatis.
- Panel admin menampilkan dan dapat mencari nomor WhatsApp. Nomor khusus kontak akun, tidak otomatis menjadi nomor telepon pada struk, tidak disertakan di respons profil publik/operator atau log aktivitas.
- Akun lama tetap bisa masuk tanpa nomor WhatsApp; admin melihat "Belum diisi (akun lama)". Nomor WhatsApp lama tidak direkonstruksi.

## Update dari v1.2 (GitHub, Railway)

1. Backup PostgreSQL dan commit lama.
2. Ekstrak ZIP. Ganti/unggah file berikut ke lokasi yang sama di repository:
   - backend/server.js
   - backend/registration-v121.js (file baru, WAJIB)
   - backend/activity.js
   - backend/package.json
   - backend/public/index.html
   - backend/public/web.js
   - backend/public/admin.html
   - backend/public/admin.js
   - backend/registration-v121.test.js (opsional untuk tes lokal)
   - README.md (opsional)
3. Commit seluruh file sekaligus. Pastikan file reports-v12.js dari v1.2 tetap ada. Jika versi terpasang lebih lama dari v1.2, gunakan seluruh folder backend dalam paket.
4. Railway redeploy seperti biasa (root /backend, npm start). Tidak perlu mengubah DATABASE_URL, ADMIN_TOKEN atau domain. Migrasi otomatis menambahkan kolom whatsapp yang nullable, tanpa mengubah akun lama.
5. Refresh aplikasi dan admin. Coba pendaftaran akun uji, login akun lama, serta laporan Free/Pro.

Pengujian: dari backend jalankan `node --test registration-v121.test.js reports-v12.test.js pos-v1.test.js activity.test.js`. 20 tes lulus. Uji integrasi PostgreSQL dan browser production masih perlu dilakukan setelah deploy/staging.

---

## Catatan v1.2 (ketentuan update v1.2.1 di atas berlaku jika berbeda)

# KasirSip v1.2 — Laporan lengkap & retur (Forest Executive)

Pembaruan berbasis v1.1. Sembilan laporan tersedia pada akun Free maupun Pro; dua laporan (buku utang pelanggan dan loyalitas/reward) khusus Pro, dengan satu menu Laporan, filter tanggal WIB (maksimal 366 hari), cetak / simpan PDF melalui browser, dan CSV kompatibel Excel. Pencatatan pengeluaran, utang, poin, dan fitur Pro lainnya tetap mengikuti paket sebelumnya; laporan pada Free tetap dapat menampilkan data lama jika akun pernah Pro.

## Cara update GitHub dan Railway

1. Backup database PostgreSQL dan simpan commit GitHub v1.1 sebelum upgrade. Backup di menu akun dapat membantu, tetapi bukan pengganti backup database penuh.
2. Ekstrak arsip, masuk ke folder `kasirsip`. Ganti/unggah file berikut di lokasi yang sama pada repository yang sudah berjalan:
   - `backend/server.js` (diganti)
   - `backend/reports-v12.js` (file baru, wajib)
   - `backend/activity.js` (diganti)
   - `backend/package.json` (diganti)
   - `backend/public/index.html`, `backend/public/web.js`, `backend/public/style.css` (diganti)
   - `backend/public/admin.html`, `backend/public/admin.js` (diganti)
   - `backend/reports-v12.test.js` (file pengujian baru, opsional)
   - `README.md` (opsional)
3. Commit seluruh perubahan sekaligus. Jangan menambah lapisan folder kasirsip dalam repository yang sudah mempunyai folder backend.
4. Railway tetap root directory /backend dan npm start. Pertahankan DATABASE_URL, ADMIN_TOKEN, domain, serta database lama.
5. Server membuat tabel/index/trigger baru secara otomatis (migrasi additive, tanpa menghapus data usaha). Akun database harus dapat menjalankan CREATE TABLE, CREATE FUNCTION dan CREATE TRIGGER. Tunggu deployment sukses / cek /health. Jangan menjalankan instance kode lama dan baru bersamaan untuk penggunaan kasir setelah migrasi.
6. Buka app.kasirsip.id dan refresh. Coba laporan dengan akun Free serta Pro. Coba transaksi contoh pada akun uji kemudian retur sebagian, cek stok dan laporan sebelum memakai di transaksi sungguhan. Admin tetap /admin/.

## Aturan transaksi retur
- Hanya Pro aktif. Owner dapat memberikan izin Retur kepada operator melalui Hak akses.
- Buka Daftar transaksi > Retur atau menu Retur penjualan dan masukkan nomor struk. Setiap unit barang bisa dikembalikan sebagian/penuh hanya sekali.
- Refund dihitung dari penjualan asli setelah diskon, dibagi secara proporsional dalam Rupiah. Untuk split payment, refund dialokasikan ke sisa komponen metode asli. Kasir harus melakukan transfer/uang tunai/refund QRIS secara manual; tidak ada integrasi payment gateway.
- Centang restock bila barang layak dikembalikan ke stok. Untuk barang tanpa pelacakan stok atau diarsipkan, restock tidak tersedia. HPP hanya dibalik bila barang benar-benar kembali ke stok; barang rusak tetap biaya.
- Retur utang mengurangi sisa tagihan yang belum dibayar. Jika pengembalian melebihi saldo yang belum dibayar, sistem menolak; kasus pembayaran utang yang telah dilunasi memerlukan penanganan terpisah dan tidak otomatis dicatat oleh fitur retur ini.
- Poin loyalitas dihitung ulang terhadap nilai transaksi bersih; apabila poin sudah dipakai dan saldo tidak cukup, retur ditolak sampai owner menyelesaikan koreksi poin.
- Riwayat retur bersifat tetap; transaksi asli yang sudah memiliki retur tidak dapat diedit/dihapus. Nomor struk asli tetap dapat dicetak.
- Retur tercatat pada tanggal pengembalian, bukan tanggal penjualan asli. Dashboard/omzet bersih, produk terlaris, laporan dan laporan laba rugi memperhitungkan retur. Retur tidak mengurangi kuota transaksi kasir.
- Operator dengan izin Laporan dapat membaca seluruh laporan, termasuk HPP, utang, pengeluaran dan loyalitas. Izin Retur terpisah.

## Catatan laporan
- Penjualan per kategori berdasarkan kategori saat transaksi untuk transaksi baru; data lama memakai kategori master jika snapshot belum ada.
- Laporan buku utang menggunakan tanggal pembuatan utang, menampilkan saldo dan pelunasan terkini. Posisi stok juga posisi terkini; tidak menggunakan tanggal historis.
- Mutasi stok presisi mulai migrasi v1.2 termasuk perubahan stok awal, manual, penjualan, retur, stok masuk dan koreksi. Sebelum migrasi, riwayat penjualan/stok masuk yang masih ada ditampilkan sebagai perkiraan; stok sebelum/sesudah lama tidak tersedia.
- Laporan laba rugi estimasi berdasarkan HPP yang tercatat dan pengeluaran; bukan laporan akuntansi formal.
- Laporan dibatasi 10.000 baris sumber per kueri, dengan pesan untuk memperpendek periode. Tidak ada pemotongan data diam-diam.
- Tidak ada dependensi Node tambahan. Aplikasi Android WebView akan menggunakan versi web setelah deployment; aplikasi Flutter lama dalam folder mobile tidak diubah.

## Pengujian
`cd backend && node --test reports-v12.test.js pos-v1.test.js activity.test.js`
17 tes logika lulus; sintaks JS dan keterhubungan ID/menu dicek. PostgreSQL asli dan browser tidak tersedia di lingkungan pengembangan ini, sehingga migrasi SQL dan alur integrasi harus diuji pada database staging/backup sebelum penggunaan produksi.

---

## Riwayat versi sebelumnya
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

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

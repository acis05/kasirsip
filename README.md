# KasirSip v0.3 Web MVP
Upload isi folder ini ke repository lama. Railway root /backend, npm start, DATABASE_URL dan ADMIN_TOKEN lama (minimal 32 karakter). Buka / untuk daftar gratis, /admin/ untuk admin, /health untuk cek. Tabel baru dibuat otomatis, data lama tidak dihapus. Admin dapat aktivasi/perpanjang Pro satu tahun, ubah Gratis, suspend/unsuspend dan reset password sementara. Pengguna dapat mengganti password di Akun. Pembayaran manual, tidak ada iklan. Web memerlukan internet; Flutter lama tetap terpisah dan belum terhubung akun. QRIS/transfer hanya pencatatan. Pro baru status langganan, fitur premium belum diterapkan. Jangan gunakan data sungguhan sebelum pengujian keamanan dan deployment. Rate limit dasar per proses, belum ada verifikasi email, reset mandiri, audit admin atau pemaksaan ganti password sementara. Uji dengan akun dummy. Sintaks JS diperiksa, belum diuji dengan PostgreSQL/Railway atau browser.

## v0.4
Upload isi folder ke repo lama. Railway tetap /backend dan variabel lama. Migrasi menambah kolom produk dan tabel pengeluaran tanpa menghapus data. Backup database sebelum deploy. Dashboard WIB, stok opsional, edit/arsip produk, diskon, kembalian, pengeluaran, struk layar. Web membutuhkan internet. Pro masih status manual; fitur premium khusus belum lengkap. Uji dengan akun dummy; belum diuji terhadap PostgreSQL atau browser nyata. Flutter tidak diubah.

## v0.5
Sidebar responsif, label produk, pencarian, pelanggan, laporan tanggal WIB. Backup database sebelum update. Periksa Deploy Logs jika masih ada error 500; penyebab aktual belum terverifikasi.

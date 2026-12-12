# KasirSip — Kasir simpel, jualan sip.
Starter MVP, bukan release produksi. Android offline dan backend sponsor terpisah; aplikasi belum mengambil iklan dari API.

## Railway
1. Push isi folder ini ke repository GitHub.
2. Railway: New Project > Deploy from GitHub repo. Tambahkan PostgreSQL.
3. Set Root Directory service API ke `/backend`. Config file `/backend/railway.json` bila diperlukan.
4. Variables: `DATABASE_URL=${{Postgres.DATABASE_URL}}` (sesuaikan nama service), `ADMIN_TOKEN` berupa rahasia acak minimal 32 karakter (mis. `openssl rand -hex 32`). Jangan commit rahasia.
5. Generate Domain. Buka `/health` untuk tes database dan `/admin/` untuk kelola sponsor. Masukkan token admin. Jangan bagikan token.

## Android
Pasang Flutter SDK dan Android SDK. Dari root repo, jalankan `flutter create --platforms=android --org=id.kasirsip mobile` untuk membuat scaffold platform. Pastikan `mobile/lib/main.dart` dan `mobile/pubspec.yaml` tetap menggunakan file repo ini (restore dari git jika tertimpa). Kemudian `cd mobile`, `flutter pub get`, `flutter analyze`, `flutter run`. Untuk APK debug: `flutter build apk --debug`. Release memerlukan signing dan pengujian.

## Status
Ada: input nominal cepat, katalog tambah produk, keranjang, pencatatan pembayaran, kembalian, riwayat/struk tampilan, omzet harian; API sponsor dan admin HTML sederhana (bukan React).
Belum ada: edit/hapus produk, stok, diskon, utang, pelanggan, pengeluaran, backup, export/import, printer, barcode, PIN, dark mode khusus, pembatalan, tutup kasir, struk berbagi, AdMob, statistik sponsor, integrasi mobile API, login, cloud sync, Google Play Billing/validasi Pro. Harga rencana Rp99.000/tahun; tidak ada paywall palsu. Logo asli disertakan sebagai referensi, belum dipasang pada launcher. Sebelum produksi: pengujian Flutter, transaksi, keamanan, backup, kebijakan privasi, rate limit, autentikasi admin yang lebih kuat, dan billing.

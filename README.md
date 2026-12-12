# KasirSip v0.2 — tanpa iklan

## Update GitHub dan Railway
Ekstrak ZIP. Ganti isi folder backend dan mobile di repository lama dengan folder dari ZIP ini (jangan hapus .git atau file Android hasil flutter create). Ganti README.md. Commit dan push ke branch main. Railway root directory tetap /backend, start command npm start. Pertahankan DATABASE_URL dan ADMIN_TOKEN yang sudah bekerja. Railway akan deploy otomatis jika auto-deploy aktif. Cek /health, /admin/ dan /v1/config. Root / mengarah ke admin. Masuk menggunakan token lama. Endpoint sponsor dihapus; tabel ads lama tidak dihapus agar tidak merusak data. Tidak perlu membuat database baru.

## Android
Gunakan Flutter stable terbaru. Dari root, jika folder mobile/android belum ada: `flutter create --platforms=android --org=id.kasirsip mobile` (pastikan file lib/main.dart, pubspec.yaml dan assets dari ZIP tetap dipakai). Masuk mobile, jalankan `flutter pub get`, `flutter analyze`, `flutter run`. APK uji: `flutter build apk --debug`. Database SQLite versi 1 dipertahankan. Jangan uninstall aplikasi lama jika ingin menjaga data.

## Status
Kasir cepat dengan keypad, katalog, keranjang, pembayaran manual tunai/QRIS/transfer, riwayat, struk tampilan, laporan harian dan menu lainnya. Admin responsif dengan autentikasi token untuk status API/database. Tanpa iklan. Harga Pro Rp99.000/tahun hanya informasi; billing, hak akses Pro, backup, stok, utang, printer, barcode, ekspor dan fitur bisnis tambahan belum diimplementasikan. Aplikasi Android tidak bergantung pada backend untuk transaksi. Tidak ada statistik pengguna palsu. Node syntax diperiksa; Flutter SDK dan database Railway tidak tersedia untuk pengujian langsung.

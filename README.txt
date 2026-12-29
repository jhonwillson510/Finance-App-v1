FINGLASS PWA — PETUNJUK PEMAKAIAN

ISI FOLDER
- index.html       Struktur halaman aplikasi
- styles.css      Tampilan glassmorphism, responsif, tema terang/gelap
- app.js          Logika akun, transaksi, laporan, backup/restore
- manifest.json   Identitas PWA
- sw.js           Cache aplikasi untuk mode offline
- icon.svg        Ikon aplikasi

MENJALANKAN DI Acode
1. Ekstrak ZIP ini.
2. Buka folder finglass-pwa di Acode.
3. Untuk melihat cepat, jalankan index.html melalui preview Acode.
4. Penyimpanan IndexedDB dan fitur PWA paling baik diuji melalui alamat HTTPS/localhost.
   Membuka file langsung (file://) mungkin membuat Service Worker/PWA tidak aktif.
5. Untuk memasang sebagai PWA, upload seluruh isi folder ke hosting HTTPS, misalnya GitHub Pages.
6. Buka URL hosting menggunakan Chrome Android, lalu pilih Install app / Tambahkan ke layar utama.

CATATAN PENTING
- Data disimpan lokal pada browser/perangkat menggunakan IndexedDB.
- Backup secara berkala dari menu Pengaturan > Backup data.
- Jangan hapus data browser sebelum membuat backup.
- Ini versi awal untuk uji pribadi, bukan layanan cloud dan belum memiliki login/sinkronisasi lintas perangkat.
- Saldo pengeluaran dicegah menjadi negatif. Jika saldo akun belum sesuai, gunakan Koreksi saldo.
- Transfer tidak dihitung sebagai pemasukan atau pengeluaran.
- Menghapus akun yang masih memiliki transaksi ditolak agar riwayat tidak rusak.

PENGUJIAN YANG DISARANKAN
1. Buat akun bank, e-wallet, cash, dan tabungan.
2. Catat pemasukan ke salah satu akun.
3. Catat pengeluaran dari akun yang saldonya cukup.
4. Transfer antar akun.
5. Edit lalu hapus transaksi uji.
6. Periksa laporan bulan berjalan.
7. Buat backup, lalu uji restore dari file backup.
8. Coba mode pesawat setelah aplikasi pernah dibuka online.

PWA membutuhkan HTTPS (atau localhost) untuk Service Worker. Font eksternal dapat kembali ke font sistem ketika offline.

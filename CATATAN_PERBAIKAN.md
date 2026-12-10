# Catatan Perbaikan Financial Management

## Perubahan pada paket ini

### Autentikasi dan akun
- Registrasi hanya membuat akun `user`; pilihan administrator dihapus dari formulir.
- Server mengabaikan role yang dikirim client dan menetapkan role `user`.
- Login demo lama dan fallback autentikasi LocalStorage dihapus.
- Password minimal 8 karakter dan disimpan menggunakan `password_hash()`; login menggunakan `password_verify()`.
- Session ID diregenerasi setelah login/registrasi. Cookie session memakai HttpOnly dan SameSite=Lax.

### API dan kepemilikan data
- Endpoint transaksi dan target tidak lagi menerima `user_id` dari query string atau menggunakan ID default.
- Semua operasi transaksi/target dan penyimpanan aktivitas edukasi mensyaratkan session pengguna.
- Query perubahan/penghapusan dibatasi dengan `user_id` dari session.
- Validasi input ditambahkan dan detail error database tidak dikirim ke browser.
- CORS wildcard dihapus; aplikasi diharapkan berjalan same-origin melalui Apache XAMPP.

### Penyimpanan aplikasi
- Transaksi dan target sekarang dibaca/ditulis melalui API PHP dan MySQL.
- Cache transaksi/target hanya berada di memori browser untuk kebutuhan render; tidak digunakan sebagai penyimpanan permanen.
- Setoran target membuat transaksi dan log tabungan dalam satu transaksi database.
- Hasil simulasi 50/30/20, pilihan studi kasus, dan hasil kuis dapat disimpan ke tabel edukasi saat pengguna login.

### Antarmuka
- Navigasi mobile dibuat satu baris dan dapat digeser horizontal agar item menu tidak terpotong.
- Pilihan role pada registrasi dihapus.
- Tombol reset data contoh dihapus agar pengguna tidak mengira data MySQL bisa di-reset dari browser.
- Tanggal filter dan transaksi baru mengikuti tanggal lokal perangkat.

## Database

- `database.sql` adalah skrip instalasi awal dan masih berisi `DROP TABLE`. Jangan impor ulang ke database berisi data penting.
- Untuk database lama, ekspor/cadangkan database terlebih dahulu, lalu jalankan `database-migration-no-admin.sql`. Migrasi mengubah role lama menjadi `user`, membatasi enum menjadi `user`, dan hanya memperbarui hash seed lama jika hash-nya tidak valid.
- Instalasi baru mendapat akun seed `mahasiswa@financial.local` dengan kata sandi `Mahasiswa2026!`. Akun ini hanya untuk demonstrasi lokal; ubah kata sandinya setelah login atau buat akun sendiri.

## Pemeriksaan yang dilakukan
- `php -l` untuk seluruh file PHP API: lulus.
- `node --check` untuk JavaScript aplikasi dan service: lulus.
- Pemeriksaan HTML: tidak ditemukan ID duplikat pada `index.html` maupun `login.html`.
- Verifikasi `password_verify()` terhadap hash akun seed: lulus.

## Pemeriksaan yang masih perlu dilakukan di komputer pengguna
Runtime ini tidak memiliki layanan MySQL/MariaDB XAMPP, sehingga operasi SQL langsung belum dapat diuji di sini. Setelah paket dipasang, lakukan pengujian login/registrasi, tambah/edit/hapus transaksi, tambah/setor/hapus target, dan simpan kuis/studi kasus melalui browser serta phpMyAdmin.

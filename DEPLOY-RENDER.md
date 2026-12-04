# Panduan publikasi online (Render)

Project sudah disiapkan dengan `render.yaml` untuk Render. Konfigurasi memakai Node web service dan persistent disk supaya database SQLite serta sesi tidak hilang ketika aplikasi restart/deploy.

## Sebelum deploy
1. Pastikan project ZIP terbaru sudah diekstrak ke komputer.
2. Buat repository GitHub dan upload seluruh isi folder project (jangan upload folder `node_modules` atau `data`).
3. Siapkan password admin yang kuat dan unik. Jangan memakai password contoh.
4. Logo resmi Mansaca Robotic sudah terintegrasi pada `public/logo.png`.

## Deploy
1. Masuk ke https://render.com dan buat akun.
2. Hubungkan akun GitHub.
3. Pilih **New → Blueprint** dan pilih repository project.
4. Render membaca `render.yaml`. Saat diminta, isi `ADMIN_PASSWORD` dengan password kuat.
5. Jalankan deploy dan tunggu sampai status layanan **Live**.
6. Buka URL `https://...onrender.com` yang diberikan Render.
7. Login dengan username `admin` dan password yang kamu isi saat deploy.
8. Dari panel admin, buat akun untuk setiap siswa dan atur judul, materi, serta jam absensi.

## Penting tentang database
`render.yaml` memasang persistent disk pada `/opt/render/project/src/data`. Database SQLite (termasuk data sesi login) disimpan di sana. Persistent disk pada Render memerlukan paket berbayar; cek harga/ketentuan terbaru di halaman pricing Render sebelum mengaktifkan layanan. Jangan menghapus disk saat mengubah konfigurasi.

## Tes sebelum dipakai siswa
- Login admin dan buat satu akun uji.
- Login akun uji dari satu browser, lalu coba login dari browser/perangkat lain. Harus ditolak.
- Reset perangkat lewat admin, kemudian coba login dari perangkat kedua.
- Uji absensi pada hari Sabtu dan jam yang sudah diatur.
- Coba mengirim dua kali; pengiriman kedua harus ditolak.
- Uji website melalui Chrome Android dan Safari iPhone.

## Catatan operasional
- Simpan password admin dengan aman.
- Buat backup berkala file `data/robotik.sqlite`.
- Jangan mengandalkan database SQLite pada filesystem sementara.
- Website perlu HTTPS agar cookie sesi aman. Render menyediakan HTTPS pada domain layanan.
- Jam absensi mengikuti zona waktu Asia/Jakarta.

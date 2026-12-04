# Deploy Absensi Mansaca Robotic ke Railway

## Arsitektur versi ini

Versi ini tetap menggunakan SQLite agar perubahan database tidak merusak aplikasi yang sudah berjalan. Pada Railway, SQLite WAJIB ditempatkan di Railway Volume (persistent storage), bukan filesystem container biasa.

## Langkah deploy

1. Buat repository GitHub PRIVATE dan unggah isi folder `absensi-robotik`.
2. Pastikan `.env`, folder `data/`, dan file `*.sqlite` tidak ikut terunggah. `.gitignore` sudah mengecualikannya.
3. Di Railway, buat project baru → Deploy from GitHub Repo → pilih repository.
4. Tambahkan Volume ke service aplikasi dengan mount path `/app/data`.
5. Tambahkan variables berikut pada service:
   - `NODE_ENV=production`
   - `DATA_DIR=/app/data`
   - `SESSION_SECRET` = string acak rahasia minimal 32 karakter
   - `ADMIN_USERNAME` = username admin awal jika database masih kosong
   - `ADMIN_PASSWORD` = password admin awal minimal 12 karakter jika database masih kosong
6. Pastikan start command `npm start` dan health check path `/`.
7. Deploy, lalu aktifkan domain publik Railway dan uji HTTPS.

## Penting tentang database lokal

Deploy kode tidak otomatis memindahkan `data/robotik.sqlite` dari komputer ke Railway. Jangan mengunggah database ke GitHub karena berisi data pribadi dan hash kredensial. Sebelum website online dipakai, lakukan pemindahan database lokal ke volume Railway melalui prosedur transfer aman yang disiapkan dan diuji terpisah. Jangan membuat akun siswa baru di server online sebelum proses pemindahan diputuskan, agar tidak terjadi dua database yang berbeda.

## Penggunaan kuota

Paket Railway memiliki batas kredit/kuota. Pantau Usage di dashboard Railway. Volume persisten dan aplikasi yang aktif dapat menggunakan kredit. Paket gratis bukan hosting tanpa batas atau jaminan uptime.

## Backup

Simpan salinan `robotik.sqlite` secara berkala dari volume persisten. Jangan menghapus volume setelah website mulai digunakan.

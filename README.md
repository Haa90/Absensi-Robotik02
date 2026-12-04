# Absensi Online Mansaca Robotic

Website absensi responsif untuk anggota ekstrakurikuler Mansaca Robotic MAN 1 Cilacap. Mendukung Android dan iPhone melalui browser/PWA.

## Fitur
- Login siswa dan administrator.
- Akun siswa dibuat oleh admin; password disimpan dalam bentuk hash bcrypt.
- Satu akun siswa terikat pada satu profil browser/perangkat. Admin dapat mereset ikatan perangkat.
- Dashboard siswa berisi identitas, status kehadiran, materi, dan agenda kegiatan.
- Absensi pada satu atau beberapa hari pilihan admin, dalam jam yang diatur admin (zona waktu Asia/Jakarta).
- Tanggapan kegiatan wajib diisi minimal satu kalimat (12 karakter), maksimal 500 karakter.
- Geofencing server-side: radius 100 meter dari MAN 1 Cilacap (lat -7.660881720029, lon 109.100072068787).
- Akurasi GPS harus 50 meter atau lebih baik. Browser harus memberi izin lokasi dan website harus berjalan melalui HTTPS.
- Satu absensi per siswa per tanggal, ditegakkan oleh constraint database.
- Panel admin untuk materi, jadwal, akun siswa, reset perangkat, penghapusan akun, dan rekap 250 catatan terbaru.
- PWA dapat ditambahkan ke layar utama ponsel.

## Menjalankan secara lokal
Butuh Node.js 20 atau lebih baru.

```bash
npm install
cp .env.example .env
```

Ubah `SESSION_SECRET` menjadi string acak minimal 32 karakter dan `ADMIN_PASSWORD` menjadi password kuat. Jalankan:

```bash
npm start
```

Buka `http://localhost:3000`. Untuk uji GPS pada ponsel, gunakan HTTPS; browser umumnya hanya mengizinkan geolocation pada secure context (localhost dikecualikan untuk pengujian lokal).

## Login administrator pertama
Nilai awal pengembangan dari `.env.example` adalah username `admin` dan password yang kamu isi pada `ADMIN_PASSWORD`. Ganti sebelum deployment. Jika akun admin sudah pernah dibuat, password di `.env` tidak otomatis mengganti hash yang tersimpan di database.

## Deployment online (Railway)
Ikuti panduan `DEPLOY-RAILWAY.md`. Versi ini mempertahankan SQLite dan membutuhkan Railway Volume yang dipasang pada `/app/data`. Jangan menjalankan website online tanpa volume persisten. Perlu diperhatikan bahwa file database lokal tidak otomatis ikut ter-deploy; proses transfer database dilakukan secara terpisah dan aman sebelum sistem online digunakan siswa.

## Penggunaan admin
- Ubah judul kegiatan, materi, pilihan satu atau beberapa hari aktif, jam mulai/selesai, dan status buka absensi.
- Buat akun siswa dengan username, nama, kelas, dan PIN awal tepat 6 angka (0–9).
- Lihat status ikatan perangkat; reset jika siswa berganti/perlu mengaktifkan ulang browser.
- Lihat rekap absensi terbaru dan tanggapan siswa.

## Batasan pengikatan perangkat
Browser tidak menyediakan identitas perangkat keras yang dapat dipercaya. Sistem mengikat akun ke ID acak pada penyimpanan browser serta sesi server. Menghapus data situs, mengganti browser, atau memasang ulang browser dapat membuat ID baru; admin dapat melakukan reset perangkat. Ini bukan pengunci perangkat keras anti-pemalsuan.

## Catatan keamanan dan operasional
- Jangan membagikan password admin.
- Wajib HTTPS di hosting publik karena GPS dan cookie sesi aman.
- Gunakan password admin unik dan kuat.
- Batasi akses dashboard admin hanya untuk pengelola yang dipercaya.
- Lakukan backup berkala folder `data/` (terutama `robotik.sqlite`, yang juga menyimpan sesi login).
- Uji dengan beberapa ponsel dan kondisi GPS nyata sebelum absensi resmi.
- Koordinat pusat dan radius geofence ditetapkan di `server.js`, bukan dari browser.


## Aturan akun versi PIN siswa
- Akun administrator menggunakan password kuat minimal 12 karakter. Admin dapat menggantinya melalui bagian **Keamanan administrator** pada panel admin.
- PIN akun siswa harus tepat 6 digit numerik (0–9); PIN tetap disimpan sebagai hash bcrypt.
- Opsi **Ingat Saya (7 hari)** membuat sesi bertahan selama 7 hari. Jika tidak dicentang, cookie sesi berakhir ketika browser ditutup.
- Login tetap dibatasi maksimal 10 percobaan per 15 menit per alamat IP. Untuk penggunaan bersama di jaringan sekolah, pastikan admin membantu siswa yang terkunci menunggu jendela pembatasan berakhir.
- Perubahan validasi PIN berlaku untuk akun siswa baru. Akun lama tetap memakai password lama sampai diubah melalui pengelolaan akun.

## Menyiapkan akun admin utama dan admin tambahan

1. Jalankan aplikasi satu kali (`npm start`) agar database lokal terbentuk, lalu hentikan dengan `Ctrl+C`.
2. Salin `.env.example` menjadi `.env` jika belum ada. Jangan unggah `.env` ke GitHub.
3. Isi `OWNER_ADMIN_NAME`, `OWNER_ADMIN_USERNAME`, dan `OWNER_ADMIN_PASSWORD` pada `.env`.
4. Jalankan `npm run setup-owner` satu kali. Skrip ini akan menyiapkan satu akun admin utama pada database lokal dan merapikan akun admin awal lain. Data siswa dan absensi tidak dihapus.
5. Jalankan kembali `npm start`, lalu login menggunakan username dan password pada `.env`.
6. Untuk menambah admin lain, buka panel admin → Tambah administrator. Password admin minimal 12 karakter. Semua admin memiliki hak akses yang sama.

Riwayat perubahan judul dan materi kegiatan disimpan bersama nama admin dan waktu perubahan. Riwayat tersebut hanya disediakan melalui endpoint panel admin, tidak dikirim ke dashboard siswa. Tombol mata tersedia pada kolom password/PIN untuk menampilkan atau menyembunyikan isian.


## Pengaturan hari absensi fleksibel
Admin dapat memilih satu atau beberapa hari (Senin–Minggu) dan mengatur jam mulai/selesai. Default database lama tetap Sabtu agar perilaku lama tidak berubah sebelum admin menyimpan pilihan baru. Validasi hari dan jam dilakukan oleh server dengan zona waktu Asia/Jakarta. Satu siswa tetap hanya dapat mengirim satu absensi per tanggal.

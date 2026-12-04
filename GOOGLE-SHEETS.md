# Menghubungkan absensi ke Google Sheets

Website tetap menyimpan absensi di SQLite. Jika webhook Google Sheets tersedia, server juga mengirim empat kolom berikut ke tab `Absensi`: tanggal, nama siswa, waktu (WIB), dan status `Hadir`.

## 1. Siapkan spreadsheet

Buat tab bernama `Absensi`, lalu isi baris pertama persis dengan:

`Tanggal | Nama Siswa | Waktu Absensi | Status Kehadiran`

ID spreadsheet Nuha adalah `1E503DDW9sKiTnTaXFyVXnmi73m34TKn49Ti5GpGfEsI`.

## 2. Buat webhook Apps Script

1. Buka spreadsheet, pilih **Ekstensi → Apps Script**.
2. Ganti isi `Code.gs` dengan kode di folder `google-apps-script` dari ZIP ini, lalu simpan.
3. Di Apps Script, buka **Setelan project → Properti skrip**, lalu tambahkan:
   - `SPREADSHEET_ID` = `1E503DDW9sKiTnTaXFyVXnmi73m34TKn49Ti5GpGfEsI`
   - `WEBHOOK_TOKEN` = token acak panjang yang Anda buat sendiri (minimal 32 karakter).
4. Pilih **Deploy → New deployment → Web app**. Jalankan sebagai akun Anda. Atur akses sesuai opsi yang tersedia pada akun Google Anda, lalu deploy dan salin URL Web app yang berakhiran `/exec`.

URL Web app harus bisa menerima permintaan dari server Railway. Akses data spreadsheet tetap berada pada akun Google Anda; URL dan token webhook diperlukan agar server dapat mengirim baris absensi.

## 3. Atur variabel di Railway

Pada layanan website di Railway, buka **Variables** dan tambahkan:

- `SHEETS_WEBHOOK_URL` = URL Web app `/exec`
- `SHEETS_WEBHOOK_TOKEN` = token yang sama dengan properti `WEBHOOK_TOKEN`

Simpan perubahan agar Railway melakukan deploy ulang. Jangan letakkan token di `public/app.js`, HTML, atau repository publik.

## 4. Uji pengiriman

Login sebagai siswa, lakukan absensi yang memenuhi jadwal dan radius lokasi, kemudian periksa tab `Absensi`. Baris baru akan berisi tanggal, nama, waktu WIB, dan `Hadir`. Jika Apps Script diubah, deploy versi baru melalui **Deploy → Manage deployments → Edit → New version**.

Jika menu Apps Script atau opsi deployment tidak tersedia di akun Anda, jangan ubah spreadsheet menjadi publik. Beri tahu saya opsi yang terlihat agar kita sesuaikan cara koneksinya.

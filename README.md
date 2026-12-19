# WAVES · Integrated Program Monitoring and Progress Dashboard

Aplikasi pemantauan konsorsium berbahasa Indonesia. Kode program dan data operasional disimpan secara terpisah. Excel adalah sumber kebenaran. Aplikasi membaca dan mengekspor data; unggahan dokumen pendukung ke folder Drive dapat diaktifkan secara terpisah. Perubahan realisasi tetap dilakukan oleh pemilik tracker di Excel.

## Pemisahan kode dan data

Repositori publik ini hanya menyimpan source code, dokumentasi teknis, konfigurasi contoh kosong dan pengujian sintetis. Data operasional, hasil audit, daftar anggota, ID berkas/folder, tautan dokumen internal, snapshot, kredensial dan file .env harus berada di penyimpanan privat atau secret manager server. Tampilan dengan data nyata berjalan di backend yang dilindungi autentikasi. Jangan menaruh snapshot atau konfigurasi runtime di GitHub Pages.

## Mulai di komputer sendiri

Siapkan Python 3.12 dan salinan XLSX yang sesuai dengan kontrak importer. Clone repositori ini atau ekstrak arsip kode, lalu buka Terminal dari direktori yang memuat README ini, lalu jalankan perintah berikut pada macOS atau Linux.

```bash
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python scripts/validate.py "/lokasi/berkas/Tracker.xlsx"
python scripts/local.py "/lokasi/berkas/Tracker.xlsx"
```

Ganti argumen terakhir dengan jalur berkas Anda. Di macOS, seret berkas Excel ke Terminal setelah mengetik perintah dan satu spasi untuk memasukkan jalur yang benar. Buka [dashboard lokal](http://127.0.0.1:8000). Hentikan dengan Ctrl+C. Bila port dipakai, tambahkan `--port 8010` dan sesuaikan alamatnya.

Di Windows PowerShell, perintah awalnya sebagai berikut.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe scripts\local.py "C:\Data\Tracker.xlsx"
```

Mode lokal hanya untuk komputer tepercaya. Layanan terikat ke loopback tanpa login. Jangan mengeksposnya lewat tunnel atau proxy. Simpan workbook di luar repositori. Perubahan berkas lokal dibaca kembali setiap 300 detik saat tab aktif atau melalui **Sumber & validasi → Sinkronkan**.

## Cara membaca dashboard

1. **Ringkasan** menampilkan persentase berbobot, jumlah laporan, tugas bertenggat dan tugas yang perlu perhatian. Klik kolom bulan, legenda outcome, atau mitra untuk membuka tugas terkait.
2. **Aktivitas** menyajikan urutan Tahun → Outcome → Output → Aktivitas → Tugas. Klik kode atau baris untuk melihat target, indikator, PIC, jadwal dan alamat sel. Periksa menu **Indikator** dan **Baris tambahan** untuk informasi di luar rincian tugas.
3. **Tahun 1–4** menggunakan rentang resmi yang diatur admin. Jika belum tersedia, pengguna dapat memasukkan periode sementara. Periode sementara hanya hidup di tab saat ini hingga dimuat ulang. Pilihan seluruh periode mencakup tugas tanpa tenggat.
4. **Kalender** memiliki pilihan mulai, tenggat dan rentang. Gantt menunjukkan interval inklusif dari tanggal mulai hingga akhir. Deskripsi tugas yang panjang dapat dibaca dengan membuka rinciannya.
5. **Capaian** membedakan belum diisi, nol, sebagian dan selesai. Penanda terlambat terpisah. Capaian per bulan memakai bulan tenggat karena sumber tidak mencatat waktu setiap perubahan progres.
6. **Dokumen** menampilkan tautan sumber dan folder per aktivitas jika dipetakan. Anggota yang terdaftar dan memiliki izin menambah berkas dapat mengunggah dokumen baru langsung ke folder aktivitas setelah admin mengaktifkan fitur. Nama persis berkas yang disyaratkan dibandingkan dengan nama yang terlihat oleh pengguna. Kelayakan isi dan persetujuan administrasi perlu diperiksa oleh tim.
7. **Sumber & validasi** menyediakan pemeriksaan silang dengan lembar mitra dan rumus Dashboard. Identitas baris membantu penelusuran nilai pada berkas sumber.
8. Tekan **/** untuk pencarian dan Enter untuk menerapkan. Filter waktu memakai tanggal akhir secara inklusif. Ekspor CSV memuat tugas terfilter, basis tanggal WIB, identitas baris, dan SHA-256. Perlakukan hasil ekspor sebagai data privat.

## Menjalankan dengan akun Google

Ikuti [panduan deployment](docs/DEPLOYMENT.md) untuk OAuth, hak akses Drive, daftar anggota, pengaturan empat tahun, GitHub, HTTPS, Docker, pengujian integrasi nyata dan pemulihan. Mode bawaan server memerlukan konfigurasi lengkap dan menolak mulai jika ada bagian wajib yang kosong. Panduan [kontrak data](docs/DATA.md) menjelaskan rumus, status dan batas pembacaan. Lihat [hasil verifikasi](docs/VERIFICATION.md) untuk cakupan pengujian.

## Struktur

| Jalur | Peran |
| --- | --- |
| app/workbook.py | Memeriksa paket XLSX, mengurai referensi rumus, mencocokkan lembar mitra dan menghitung ringkasan |
| app/config.py | Memeriksa konfigurasi lingkungan, periode, daftar akses dan pemetaan |
| app/google.py | OIDC, PKCE, verifikasi tanda tangan dan penyegaran token |
| app/upload.py | Validasi file dan pembuatan dokumen baru melalui upload resumable Drive |
| app/sync.py | Membaca versi workbook, izin, daftar berkas dan perubahan per sesi |
| app/main.py | Server ASGI FastAPI, sesi, keamanan, rute dan aset statis |
| web/ | Antarmuka, grafik SVG dan CSS, logika filter dan ekspor. Font Inter lokal dengan lisensi OFL |
| scripts/ | Peluncur lokal dan pemeriksa workbook |
| tests/ | Uji parser, API, otorisasi, Drive, model JavaScript dan peramban |
| .github/workflows/checks.yml | Pemeriksaan otomatis saat push, pull request atau pemicu manual |
| Dockerfile, Caddyfile | Kontainer backend dan konfigurasi reverse proxy HTTPS |

## Uji ulang

```bash
python -m unittest discover -s tests -v
node --check web/app.js
node --check web/icons.js
node --test tests/model.test.js
WAVES_TEST_XLSX="/lokasi/berkas/Tracker.xlsx" python -m unittest discover -s tests -v
```

Pemeriksaan opsional WAVES_TEST_XLSX memakai berkas privat yang Anda sediakan secara lokal dan membandingkan formula cache dengan hasil penghitungan bila tersedia. Jangan menjalankannya dengan berkas operasional di CI publik. Gunakan `scripts/validate.py` untuk memeriksa workbook. Uji browser terpisah membutuhkan Node 22 atau lebih baru untuk uji model serta Playwright Python berikut.

```bash
python -m pip install playwright==1.62.0
python -m playwright install chromium firefox webkit
python tests/browser.py
```

CI memakai workbook sintetis yang dibuat sementara di dalam pengujian. Seluruh jalur aplikasi produksi membaca berkas nyata dan tidak memuat data contoh.

## Logframe EU dan dokumen Tahun 1–4

Fitur baru membaca workbook privat dengan tiga lembar: `Logframe (EU format)`, `Activity matrix`, dan `Annual targets`. Atur `WAVES_LOGFRAME_XLSX` ke salinan XLSX di volume privat server. Aktivitas dan indikator dipertahankan berdasarkan kode resmi. Target tahunan yang tidak ada tetap kosong; `Current value` tidak dialokasikan ke tahun tertentu. Untuk penilaian tahunan, tambahkan sheet opsional `Annual actuals` dengan header **Code | Year | Actual | Unit | Note**. Gunakan tahun 1–4, nilai angka (misalnya 30 untuk 30%, bukan 0.30), serta unit `count`, `%`, atau `ha`. Rasio realisasi/target hanya dihitung jika satuan sama dan target positif; jumlah target yang tercapai tidak digabung dengan persentase tugas. Nilai kosong tidak dianggap nol.

`PROGRAM_PLAN_JSON` menunjuk JSON privat dengan struktur `{"roots":{"1":"FOLDER_ID","2":"","3":"","4":""},"years":{"1":[{"key":"A1.1.1","code":"A1.1.1","name":"Nama folder tepat","outcome":"1"}],"2":[],"3":[],"4":[]}}`. Root harus berbeda untuk setiap tahun. Folder yang sudah ada dicocokkan menurut nama persis, termasuk yang tidak ada dalam daftar rencana. Folder dengan nama ganda ditandai tanpa menebak identitas. Folder yang belum ada dibuat atas tindakan pengguna yang berizin; tahun 3–4 kosong sampai pengguna memilih kegiatan resmi. Klik folder untuk melihat subfolder dan berkas, serta unggah dokumen baru (bukan menimpa). Subfolder dapat dikelola melalui tautan Drive. Data dan ID folder tidak boleh masuk Git. Root yang belum dipetakan atau folder yang belum memiliki izin tidak dapat ditulis. Mode Pages hanya demonstrasi anonim, tidak menjalankan OAuth atau transfer file.

Uji lokal dengan `python scripts/local.py /path/Tracker.xlsx --logframe /path/Logframe.xlsx --plan /path/program-plan.json`; mode lokal tidak menulis Drive.

### Tahun 2 – uraian aktivitas

Tiga Specific Objectives dan 13 uraian aktivitas pada `web/year2-plan.js` mengikuti arahan pengguna. Nama folder penyimpanan tetap mengikuti konfigurasi privat, dengan uraian lengkap ditampilkan pada dashboard untuk aktivitas yang cocok berdasarkan tahun, kode, outcome, dan kunci. FSTP tetap dikelompokkan pada Outcome 3 di dokumen Tahun 2 sambil mempertahankan kode logframe A2.2.6.

### Progres aktivitas manual (Tahun 1 dan Tahun 2)
Setiap folder aktivitas yang terdaftar menampilkan target, realisasi, status dan persentase manual, terpisah dari tracker Excel dan indikator logframe. Pilih realisasi 0–100% atau masukkan jumlah target (>0), realisasi (>=0), dan satuan. Nilai kosong berbeda dari nol; realisasi jumlah di atas target diperbolehkan, dengan bar visual maksimum 100%. Data belum diisi tidak dihitung sebagai tercapai. ID penyimpanan adalah tahun + key folder, bukan kode aktivitas saja.

- GitHub Pages: hanya data lokal pada browser/perangkat tersebut; jangan masukkan data sensitif. Isian tidak dikirim atau disimpan di GitHub.
- Server privat: opsional, aktifkan `MANUAL_PROGRESS_DB=/private/manual-progress.sqlite3` pada volume privat yang persisten dan dapat ditulis UID 10001. Tetapkan `MANUAL_PROGRESS_EDITORS` sebagai daftar email editor yang merupakan subset `ALLOWED_EMAILS` (kosong berarti hanya baca). Database dibuat otomatis; backup bersama volume privat. Akun yang diizinkan membaca workbook dapat melihat progres; hanya editor terdaftar dapat mengubah. Revisi mencegah perubahan antar pengguna tertimpa diam-diam.
- Tidak ada perubahan pada workbook, logframe, struktur Google Drive atau data capaian resmi. Jangan simpan database atau file konfigurasinya dalam repositori.

## Upgrade: Ringkasan lintas tahun & portal unggah tim

- Pilihan progres manual baru: 0%, 10%, 20%, …, 100%. Isian lama non-kelipatan 10% tetap terbaca; edit harus memakai pilihan baru. Mode jumlah/satuan tetap menghitung rasio sebenarnya.
- Ringkasan utama menggunakan seluruh aktivitas terdaftar Tahun 1–4 (bobot sama per folder). Capaian tercatat dari rencana adalah batas bawah: jumlah rasio terlapor dibatasi 100% per aktivitas, dibagi seluruh aktivitas terdaftar. Rata-rata terlapor dan cakupan pelaporan ditampilkan terpisah; tahun kosong dan status tidak diketahui bukan 0%. Data tracker/logframe berada di bagian terpisah. Jumlah berkas terlihat dilaporkan hanya untuk folder yang berhasil diperiksa; upload tidak otomatis menetapkan capaian.
- Seluruh endpoint unggah membutuhkan kode akses acak (24–128 karakter URL-safe) dengan hash SHA-256 runtime dan HTTPS. Kode dicocokkan di server, bukan di browser dan tidak disimpan di Git. Portal `/team.html` memungkinkan anggota mengirim berkas tanpa login Google; tidak ada endpoint guest untuk membaca, mengunduh, menghapus atau mengubah izin berkas.
- Hanya akun owner yang ditentukan dapat mengaktifkan sesi Drive utama, setelah login dan memverifikasi akses workbook dan root. Koneksi berlangsung maksimum delapan jam atau hingga logout, disconnect, restart/revokasi. Owner dapat menutup browser, tetapi sesi server harus tetap aktif. Untuk operasi 24/7 perlu desain penyimpanan grant persisten yang disetujui dan diaudit; versi ini sengaja tidak menyimpan refresh token ke disk.
- Root Drive utama dikonfigurasi privat. Folder tahun kosong akan terdeteksi jika dibuat sebagai anak langsung bernama persis `Tahun 1` … `Tahun 4` (atau `Year 1` … `Year 4`), tanpa duplikasi alias. Owner membuat folder aktivitas terdaftar sebelum tim mengirim. Tidak ada folder, file, atau izin yang dibuat otomatis oleh koneksi. Riwayat/progres aktual hanya pada database privat.
- [Panduan aktivasi lengkap](docs/TEAM_UPLOAD.md).

## Pilihan upload tanpa server tambahan (Google Apps Script)

Jika hanya ingin menerima berkas langsung ke Drive pemilik dari GitHub Pages dengan kode akses bersama, gunakan [panduan Google Apps Script](docs/GOOGLE_APPS_SCRIPT_UPLOAD.md). Ini jalur terpisah dari server FastAPI: form di Pages, validasi dan penyimpanan di Google. Tidak perlu Render, tetapi pemilik wajib menerbitkan Web App dan menyetujui otorisasi terlebih dahulu. Private Script Properties tidak dipublikasikan.


## Kalender dan Gantt program Tahun 1–4

Pada menu **Tahun Program**, buka tahun yang diinginkan dan pilih **Tambah program / aktivitas** atau **Atur jadwal** pada aktivitas yang sudah dipetakan. Nama program merupakan kelompok kegiatan, nama aktivitas wajib diisi; kode, PIC, tanggal mulai dan tanggal selesai dapat dilengkapi kemudian. Tanggal harus diisi berpasangan dan berada dalam periode resmi jika `PROGRAM_YEARS` sudah ditetapkan.

Kalender di Ringkasan dan menu Kalender menggabungkan jadwal empat tahun yang sama. Gantt Chart memakai tanggal tersebut dan membaca realisasi manual dari identitas aktivitas yang sama (tahun + key), termasuk kegiatan yang belum terjadwal. Progres 0% dibedakan dari progres kosong, dan rasio realisasi/target di atas 100% ditampilkan angkanya dengan batang penuh. Workbook tracker dan indikator logframe tetap sumber resmi terpisah.

Fitur ini menggunakan database privat persisten `MANUAL_PROGRESS_DB` dan akun editor `MANUAL_PROGRESS_EDITORS` yang sudah ada. Tabel jadwal dibuat otomatis tanpa menghapus data progres lama. Pengguna terdaftar yang bukan editor dapat melihat tetapi tidak mengubah data. Aktivitas yang ditambahkan lewat halaman rencana tidak membuat folder di Drive secara otomatis dan tidak menulis ke workbook. Progres dan jadwal diperbarui langsung pada halaman pemakai; pengguna lain melihat pembaruan pada sinkronisasi berikutnya atau dengan tombol Sinkron. Backup database bersama volume privat. GitHub hanya menyimpan kode; deploy versi baru pada hosting aplikasi yang sudah digunakan untuk mengaktifkan perubahan.

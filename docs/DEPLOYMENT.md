# Panduan deployment privat

## 1. Tentukan batas akses

Sediakan repositori khusus kode (tanpa data dan rahasia), satu mesin Linux yang dapat menjalankan Docker, domain HTTPS untuk aplikasi, proyek Google Cloud yang dikelola tim, workbook dengan izin berbagi terbatas dan alamat anggota yang boleh masuk. Pastikan organisasi menyetujui penggunaan data serta cakupan OAuth. Pengelola aplikasi perlu memiliki kewenangan atas program dan konfigurasi tersebut.

GitHub menyimpan kode dan menjalankan CI. Server FastAPI menangani token, pembacaan Drive dan validasi Excel. GitHub Pages hanya melayani berkas statis sehingga tidak dapat menjalankan backend ini. Jangan menaruh salinan pratinjau, hasil ekspor, workbook, konfigurasi privat atau log autentikasi di GitHub Pages.

## 2. Hubungkan Google

1. Di [Google Cloud Console](https://console.cloud.google.com/), pilih proyek dan aktifkan Google Drive API. Atur identitas aplikasi, audience dan alamat kontak melalui Google Auth Platform. Gunakan Internal jika semua anggota berasal dari organisasi Workspace yang sama. Untuk Gmail eksternal, siapkan External beserta test users selama pengujian dan selesaikan peninjauan yang diminta Google sebelum peluncuran.
2. Buat OAuth Client ID bertipe **Web application**. Misalkan domain yang dikelola adalah `https://monitor.example.org`. Daftarkan tepat `https://monitor.example.org/auth/callback` sebagai authorized redirect URI. Untuk pengujian mesin sendiri, daftarkan `http://127.0.0.1:8000/auth/callback` secara terpisah. URL ini harus sama persis dengan APP_ORIGIN diikuti /auth/callback.
3. Tetapkan hak akses minimum sesuai skenario berikut. Persetujuan akun Google berlaku bagi pengguna masing-masing. ID berkas tetap harus dimasukkan ke konfigurasi server.
4. Unggah XLSX tanpa konversi untuk pemeriksaan awal. Ambil ID dari URL Drive berformat `/file/d/ID/view` atau Sheets `/spreadsheets/d/ID/edit`. Gunakan ID workbook utama. Pastikan pengguna mendapat izin untuk melihat dan mengunduh sumber. Akun yang tidak terdaftar tidak diizinkan walaupun memiliki tautan.
5. Untuk folder, ambil ID sesudah `/folders/`. Gunakan folder terpisah per aktivitas sesuai keputusan pengelola. Izin atas workbook tidak memberikan izin baru terhadap folder.

| DRIVE_SCOPE | Pemakaian dan batas |
| --- | --- |
| drive.file | Bawaan. Memerlukan persetujuan per berkas yang dibuka dengan aplikasi. Mode ini juga meminta drive.install untuk integrasi menu Google Drive. Scope per berkas memungkinkan baca dan pembuatan berkas sesuai otorisasi Google. Upload hanya aktif jika admin mengaktifkan fitur dan folder mengizinkan penambahan berkas. |
| drive.readonly | Opsi untuk penemuan berkala semua dokumen yang terlihat di folder terpetakan. Google memberi cakupan baca seluruh Drive pengguna. Kode aplikasi membatasi permintaan ke ID yang dikonfigurasi. Scope ini restricted dan dapat memerlukan verifikasi serta asesmen tambahan. Gunakan hanya bila telah disetujui. |
| drive.file+drive.readonly | Opsi eksplisit bila organisasi menyetujui penemuan dokumen dengan cakupan baca luas sekaligus upload per berkas. Meminta kedua scope, tanpa meminta scope drive penuh. |

Untuk **drive.file**, aktifkan Drive UI integration di konfigurasi Drive API, isi Open URL dengan `https://monitor.example.org/drive/open`, atur ikon, tipe XLSX dan jenis dokumen yang dibutuhkan, simpan konfigurasi, lalu lakukan login awal untuk memberi izin aplikasi. Pengguna membuka tracker melalui menu **Open with** aplikasi di Google Drive agar berkas diberikan kepada aplikasi. Login ulang jika sesi pertama berakhir sebelum pemberian akses. Endpoint mengembalikan pengguna ke halaman utama. Parameter state dari menu Drive tidak dapat mengubah ID sumber pada server.

Izin atas satu folder pada mode per berkas tidak menjamin visibilitas anak folder atau dokumen baru. Aktivasi folder melalui menu Drive dapat dibatasi oleh konfigurasi organisasi. Gunakan drive.readonly setelah persetujuan bila kebutuhan operasional mencakup pendeteksian otomatis seluruh dokumen baru yang belum pernah diberikan ke aplikasi. Pengujian izin dengan akun nyata wajib dilakukan sebelum menafsirkan daftar dokumen yang kosong.

## 3. Konfigurasi runtime

Salin `.env.example` menjadi `.env` lokal saat pengujian. Di server, gunakan secret manager platform atau berkas privat di luar repositori dengan izin 600. Jangan mengirimkan rahasia lewat percakapan, menaruhnya di frontend atau mencetaknya di CI.

| Nama | Isi |
| --- | --- |
| WAVES_MODE | drive untuk server. Mode local hanya untuk loopback |
| APP_ORIGIN | Origin HTTPS tanpa path, query atau fragment |
| GOOGLE_CLIENT_ID | OAuth Web Client ID |
| GOOGLE_CLIENT_SECRET | Rahasia OAuth yang disimpan server |
| ALLOWED_EMAILS | Daftar alamat lengkap dipisahkan koma. Tidak menerima wildcard |
| DRIVE_WORKBOOK_ID | ID sumber XLSX atau Sheets yang telah diuji |
| DRIVE_SCOPE | drive.file, drive.readonly, atau drive.file+drive.readonly |
| DOCUMENT_UPLOAD_ENABLED | false (bawaan), true setelah akun dan izin folder diuji |
| UPLOAD_MAX_MB | 1–50 MiB, bawaan 20 MiB per berkas |
| SYNC_SECONDS | 60 sampai 3600. Bawaan 300 |
| PROGRAM_YEARS | Objek JSON, misalnya kunci "1" dengan nilai dua string tanggal ISO YYYY-MM-DD. Gunakan {} sampai ada tanggal resmi. Rentang tidak boleh tumpang tindih |
| DRIVE_FOLDERS | Objek JSON dari nomor baris Dashboard ke ID folder, judul persis dan nama dokumen wajib. Gunakan {} bila belum tersedia |

Buat kerangka pemetaan privat berdasarkan workbook dengan perintah berikut.

```bash
mkdir -p private
python scripts/validate.py "/lokasi/berkas/Tracker.xlsx" --folder-template > private/folders.json
```

Hapus entri yang belum dipetakan dari salinan JSON. Pertahankan **title** persis, isi **id** dengan ID folder dan **required** dengan array nama berkas lengkap termasuk ekstensi. Jika tidak ada aturan resmi, gunakan array kosong. Masukkan JSON hasil akhir dalam satu baris sebagai nilai DRIVE_FOLDERS. Pemetaan yang judulnya sudah tidak sesuai tidak dipakai. Periksa ulang setelah menyusun ulang aktivitas.

Contoh struktur berikut hanya menunjukkan format. Ganti penanda dengan nilai yang disetujui tim. Jangan mengaktifkan penanda ini di produksi.

```text
PROGRAM_YEARS={"1":["YYYY-MM-DD","YYYY-MM-DD"],"2":["YYYY-MM-DD","YYYY-MM-DD"]}
DRIVE_FOLDERS={"11":{"id":"ID_FOLDER","title":"JUDUL_PERSIS_DARI_TEMPLATE","required":[]}}
```

Gunakan satu baris tanpa tanda kutip luar saat memakai Docker --env-file. Untuk nilai yang mengandung karakter khusus, gunakan pengaturan environment pada platform hosting dengan injeksi nilai literal. Server tidak membaca konfigurasi baru hingga proses dimulai ulang.

## 4. Unggah ke GitHub

Gunakan repositori kode di akun atau organisasi yang sesuai. Bila repositori publik, cek bahwa semua berkas yang akan masuk commit hanya berisi source code dan contoh sintetis. Di direktori hasil ekstraksi, periksa berkas sebelum commit. Ganti OWNER dan REPO pada perintah berikut.

```bash
git init -b main
git add .github .gitignore .dockerignore .env.example app scripts tests web docs README.md requirements.txt Caddyfile Dockerfile
git diff --cached --name-only
git diff --cached --check
git commit -m "Implement WAVES monitoring dashboard"
git remote add origin https://github.com/OWNER/REPO.git
git push -u origin main
```

Gunakan pengelola kredensial resmi atau GitHub CLI. Hindari token dalam URL remote. Aktifkan proteksi cabang, ulasan perubahan dan pemeriksaan Checks. CI tidak membutuhkan kredensial Google atau data organisasi. Hanya lakukan deployment dari commit yang diperiksa.

## 5. Jalankan satu instans HTTPS

Pada komputer lokal, untuk menguji OAuth setelah mengisi .env dengan origin loopback dan mode drive, gunakan perintah berikut.

```bash
python -m uvicorn app.main:create_app --factory --host 127.0.0.1 --port 8000 --workers 1 --no-access-log --no-proxy-headers
```

Di server Linux, clone repositori source code. Contoh ini memakai Caddy pada host dan kontainer backend yang hanya dapat diakses dari localhost. Siapkan berkas runtime /etc/waves/runtime.env dengan konfigurasi produksi. DNS domain harus mengarah ke host. Buka port 80 dan 443 sesuai kebijakan jaringan. Jangan membuka 8000 ke publik.

```bash
git clone https://github.com/OWNER/REPO.git
cd REPO
REVISION=$(git rev-parse --short HEAD)
docker build --pull -t "waves:$REVISION" .
docker run -d --name waves --restart unless-stopped --read-only --tmpfs /tmp:rw,noexec,nosuid,size=64m --cap-drop=ALL --security-opt=no-new-privileges --env-file /etc/waves/runtime.env -p 127.0.0.1:8000:8000 "waves:$REVISION"
docker inspect --format='{{.State.Health.Status}}' waves
```

Instal Caddy melalui paket yang didukung host. Salin blok Caddyfile bawaan ke konfigurasi host dengan mengganti `{$WAVES_DOMAIN}` menjadi nama domain tanpa https atau menyediakan WAVES_DOMAIN di lingkungan layanan Caddy. Pertahankan blok situs lain. Lakukan validasi, reload, lalu periksa endpoint.

```bash
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
curl --fail https://monitor.example.org/healthz
```

Endpoint kesehatan hanya menunjukkan server aktif. Uji akses nyata terpisah. Matikan pencatatan query pada jalur callback di semua proxy untuk menghindari paparan kode OAuth. Terapkan pembatasan laju di gateway, pemantauan 401/403/422/503, patch image rutin dan pembatasan penggunaan memori. Allowlist jaringan keluar perlu mengizinkan endpoints Google OAuth dan Drive dengan validasi TLS.

## 6. Sesi dan sinkronisasi

- Sesi disimpan di RAM satu proses, maksimum delapan jam dan 100 sesi aktif. Cookie acak HttpOnly dan SameSite=Lax menggunakan Secure pada HTTPS. Rahasia dan token tidak dikirim ke JavaScript. Logout menghapus sesi aplikasi. Cabut pula akses aplikasi melalui akun Google jika otorisasi Google harus diakhiri.
- Validasi callback mencakup state sekali pakai, PKCE S256, nonce, tanda tangan RS256, issuer, audience, masa berlaku, email terverifikasi dan allowlist. Refresh token digunakan bila Google memberikannya. Login ulang dapat diperlukan saat akses berakhir.
- Selama dashboard terlihat, klien meminta pembaruan berkala dan mengecek lagi setelah tab kembali aktif. Server memeriksa akses dan versi workbook, mengunduh perubahan serta memindai ulang folder yang dipetakan. Permintaan yang berjarak kurang dari lima detik dapat memakai hasil sesi terakhir. Tidak ada pemantauan saat semua tab ditutup.
- Google Sheets diekspor sebagai XLSX dan tunduk pada batas ekspor Google 10 MB. Importer menerima paket maksimum 12 MiB, 64 MiB setelah dekompresi dan 5.000 baris per lembar. Gunakan hanya workbook dari editor tepercaya. Pembacaan Drive bersama menyertakan parameter Shared Drives.
- Pencarian dokumen terbatas pada anak langsung yang terlihat. Folder, shortcut dan sampah dikecualikan. Maksimum sepuluh halaman dengan 500 item per halaman per folder. Bila akses gagal atau daftar tidak lengkap, status tidak dapat diperiksa. Pernyataan lengkap berarti kecocokan nama. Isi, tanda tangan dan mutu berkas belum divalidasi.
- Perubahan ditunjukkan relatif terhadap pemeriksaan sebelumnya dalam sesi. Catatan tidak disimpan menjadi log historis. Jam sinkronisasi menunjukkan pemeriksaan workbook yang sukses. Folder yang gagal ditandai terpisah. Kegagalan sementara menampilkan peringatan data lama. Pencabutan izin saat pemeriksaan workbook memutus sesi.
- Restart menghapus sesi dan cache. Sebelum memperbanyak worker atau replika, pindahkan sesi, kunci sinkronisasi dan state OAuth ke penyimpanan bersama dengan enkripsi dan TTL. Jangan menggunakan beberapa replika independen.

## 7. Upload dokumen per aktivitas

1. Gunakan folder aktivitas yang dipetakan oleh admin, sesuai judul aktivitas saat ini. Tetapkan akun anggota dalam ALLOWED_EMAILS. Beri akun tersebut izin menambah file pada folder tujuan melalui Drive (misalnya Editor di My Drive atau Contributor pada Shared Drive sesuai kebijakan organisasi). Jangan mengubah folder menjadi publik.
2. Pilih DRIVE_SCOPE=drive.file untuk akses per file; jika aplikasi juga perlu visibilitas dokumen yang luas dan organisasi telah menyetujui scope restricted, gunakan drive.file+drive.readonly. Akun harus mengotorisasi berkas/folder untuk aplikasi; izin folder Drive saja belum menjamin akses aplikasi melalui drive.file. Google dapat membutuhkan konfigurasi integrasi Drive/Picker atau persetujuan per file/folder. Uji dengan folder staging dan akun tim nyata. Jika Drive mengembalikan 403, periksa izin dan grant, jangan memperluas scope ke drive penuh sebagai jalan pintas.
3. Setelah scope dan pemetaan diverifikasi, set DOCUMENT_UPLOAD_ENABLED=true dan UPLOAD_MAX_MB sesuai kebutuhan, kemudian mulai ulang backend dan masuk kembali untuk menyelesaikan persetujuan OAuth.
4. Buka menu Dokumen, buka folder aktivitas, pilih paling banyak sepuluh berkas, lalu klik Upload ke Google Drive. Berkas diunggah satu per satu. Status berhasil hanya muncul setelah API Google mengonfirmasi ID, parent, nama, tipe dan ukuran berkas. Daftar folder diperiksa ulang setelah upload. Pengiriman awal dapat menampilkan progres; ketika mencapai 100% klien masih menunggu konfirmasi Drive.

Batas format saat ini: PDF, DOCX, XLSX, PPTX tanpa makro, CSV/TXT UTF-8, JPG/JPEG, PNG dan WEBP. Server memeriksa ukuran, ekstensi, signature dasar dan struktur paket Office. Ini **bukan pemindaian malware atau verifikasi isi**; gunakan hanya file tepercaya dan pemindaian keamanan organisasi. Server menahan paling banyak dua permintaan upload bersamaan, dalam RAM yang dibatasi oleh ukuran konfigurasi. Pastikan batas ukuran dan timeout gateway sesuai (maksimal 180 detik pemrosesan oleh server). Google menerima media melalui sesi resumable, tetapi browser tidak melanjutkan otomatis jika koneksi terputus. Periksa folder sebelum mengulang jika hasil tidak dapat dikonfirmasi.

Tidak ada operasi mengganti, menghapus atau mengubah izin file. Nama yang sama dan terlihat ditolak; file bersamaan dari aplikasi lain tetap dapat menimbulkan duplikasi karena Drive memperbolehkan nama sama. Izin file mengikuti folder tujuan dan kebijakan Google. Aplikasi tidak mengubah progres atau workbook dari unggahan. Sesi upload ditolak jika versi workbook berubah; sinkronkan lagi sebelum mencoba.

## 8. Pengujian dan pemulihan

Gunakan salinan staging. Pastikan akun di luar daftar ditolak. Uji akun terdaftar tanpa izin workbook, akun yang hanya boleh membaca sebagian folder dan akun dengan akses lengkap. Ubah satu AB kosong menjadi 0%, 50% lalu 100% dan cocokkan Dashboard dengan Excel setelah tiap pemeriksaan. Tambah, ganti nama dan hapus berkas pada folder uji. Konfirmasi bahwa jumlah dokumen berubah dan progres tetap sama. Cabut akses folder dan workbook secara bergantian. Uji penyegaran sesi sesudah satu jam, logout, link langsung, perilaku setelah restart, dan tampilan Safari serta peramban seluler.

Untuk pembaruan, tarik commit yang ditinjau, bangun image berlabel SHA baru, jalankan di port loopback berbeda dan uji sebelum mengganti upstream Caddy. Simpan image terdahulu untuk rollback. Saat memulihkan versi, pasang kembali upstream sebelumnya, verifikasi healthz dan ulangi login. Backup dan versioning workbook tetap dikelola di Drive.

## Dokumentasi teknis Google

- [OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect)
- [OAuth untuk server web](https://developers.google.com/identity/protocols/oauth2/web-server)
- [Cakupan Drive API](https://developers.google.com/workspace/drive/api/guides/api-specific-auth)
- [Menu Open with](https://developers.google.com/workspace/drive/api/guides/integrate-open)
- [Unggah data file](https://developers.google.com/workspace/drive/api/guides/manage-uploads)
- [Unduh dan ekspor berkas](https://developers.google.com/workspace/drive/api/guides/manage-downloads)
- [Shared Drives](https://developers.google.com/workspace/drive/api/guides/enable-shareddrives)

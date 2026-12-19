# Aktivasi WAVES — Google Drive utama, kode upload tim, dan realisasi

## 1. Hosting
GitHub Pages hanya pratinjau statis. Siapkan server Linux/container dengan domain HTTPS yang Anda kendalikan, satu worker FastAPI dan volume privat yang persisten. Ikuti DEPLOYMENT.md untuk image Docker, Caddy, OAuth, batas ukuran unggahan, dan secure headers. Jangan menempatkan .env, program-plan.json, workbook, SQLite atau OAuth secret pada repositori publik. Firewall backend hanya melalui reverse proxy, batasi laju/ukuran permintaan, jangan log header kode akses, URL callback, token atau isi file. UID 10001 perlu izin baca file privat dan tulis SQLite. Pengaturan yang kosong menolak upload.

## 2. Siapkan Drive
Gunakan folder induk yang Anda tentukan dan jangan mengubah sharing menjadi publik. Buat langsung di dalamnya folder Tahun 1, Tahun 2, Tahun 3 dan Tahun 4 (bisa bertahap). Hindari alias ganda seperti Year 1 dan Tahun 1 sekaligus. Server mendeteksi folder dengan nama persis itu dari root yang diotorisasi. Jika konfigurasi explicit root dipakai, folder harus berada di bawah root utama. Activity Year 1/2 sudah dipetakan pada plan privat; klik Buat folder setelah root tahun siap. Tahun 3/4 belum mempunyai daftar aktivitas yang disetujui; tambahkan ke plan privat sebelum digunakan pada Ringkasan/portal. Jangan membuat salinan folder jika sudah tersedia.

## 3. OAuth dan secret server
Aktifkan Drive API di Google Cloud, buat OAuth Web client, dan atur redirect URL HTTPS `APP_ORIGIN/auth/callback`. Atur test user/consent sesuai jenis akun. Gunakan `drive.file` bila setiap root dan folder dapat diotorisasi untuk aplikasi; bila organisasi menyetujui cakupan baca Drive yang lebih luas, opsi `drive.file+drive.readonly` memerlukan persetujuan/verifikasi Google. Jangan meminta cakupan write penuh. Lihat DEPLOYMENT.md.
Isi konfigurasi privat:
- APP_ORIGIN: domain server HTTPS.
- GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET: simpan pada secret manager server.
- ALLOWED_EMAILS: daftar admin yang boleh melihat dashboard. TEAM_UPLOAD_OWNER_EMAIL: email Google pemilik Drive utama yang juga masuk allowlist.
- DRIVE_WORKBOOK_ID: ID tracker Excel/Sheets resmi (bukan ID folder).
- PROGRAM_MAIN_ROOT_ID: ID folder induk Drive.
- PROGRAM_PLAN_JSON, WAVES_LOGFRAME_XLSX: path berkas privat.
- MANUAL_PROGRESS_DB: path SQLite persisten di volume privat. MANUAL_PROGRESS_EDITORS: daftar email dari allowlist.
- PROGRAM_YEARS: tanggal resmi yang disetujui (isi dari jadwal resmi, tidak diasumsikan).
- DOCUMENT_UPLOAD_ENABLED=true dan TEAM_UPLOAD_CODE_SHA256 sesuai langkah 4.

## 4. Kode akses tim
Jalankan `python scripts/generate_team_code.py` pada terminal privat. Simpan hash saja dalam secret server. Bagikan kode acak melalui kanal privat kepada tim (bukan password Google). Rotasi kode dengan membuat kode/hash baru lalu restart. Jangan memakai PIN pendek atau menyimpan kode dalam JavaScript, URL, Git, log atau browser. Kode bersama tidak membuktikan identitas orang tertentu; jika perlu atribusi individual gunakan akun/kode per orang pada pengembangan berikutnya.

## 5. Aktivasi dan pengujian
1. Deploy backend, buka domain HTTPS, pemilik masuk Google dan mengotorisasi workbook serta folder, lalu klik Hubungkan Drive utama. Jangan membagikan akses Drive kepada tim hanya untuk upload.
2. Pastikan root tahun dan folder aktivitas tersedia. Periksa bahwa dashboard menemukan nama folder dan dapat menambah dokumen pada staging.
3. Bagikan alamat `APP_ORIGIN/team.html` kepada tim. Anggota memasukkan kode, memilih aktivitas dari pemetaan, lalu mengirim berkas. Upload publik tidak memberi akses baca atau daftar isi file Google Drive; hanya metadata aktivitas yang dibutuhkan dan nama/ukuran berkas yang baru berhasil diunggah.
4. Uji dengan file dummy, verifikasi file masuk folder benar, kode salah ditolak, root di luar batas ditolak, dan logout/disconnect owner memutus portal. Kode wajib pula pada upload admin di dashboard.
5. Gunakan dashboard terautentikasi untuk input realisasi. Ringkasan mengikuti perubahan manual segera pada sesi yang menyimpan dan pemeriksaan berkala sesi lain (SYNC_SECONDS=60–3600). Jumlah berkas hanya berasal dari folder yang berhasil diperiksa; file baru tidak mengubah persentase secara otomatis.
6. Backup SQLite, batasi akses secret dan volume privat. Koneksi owner disimpan dalam RAM server, maksimum 8 jam dan putus jika owner logout/restart/revokasi. Login/aktifkan ulang bila sesi habis. Ini bukan layanan unattended 24/7. Pengujian pada Google Drive nyata belum menggantikan pengujian sintetis; lakukan staging sebelum produksi.

Sistem memvalidasi ukuran/format dasar, tidak memindai malware. Terapkan pemindaian organisasi dan review dokumen yang masuk. Jangan gunakan upload anonim tanpa kode; jangan menjadikan folder publik.

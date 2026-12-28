# Portal tim WAVES

Gunakan Gateway.gs sebagai satu-satunya kode pada deployment Apps Script yang melayani cabang gh-pages. Kode ini menggantikan layanan upload lama di direktori induk. Pertahankan lokasi Drive dan zona waktu Asia/Jakarta. Simpan WAVES_TEAM_VERIFIER, WAVES_MAIN_FOLDER_ID, dan WAVES_UPLOAD_ENABLED di Script Properties privat milik pengelola. Atur WAVES_UPLOAD_ENABLED ke true hanya setelah memeriksa folder tujuan. Jangan terbitkan kredensial, data tim, ID induk, atau hasil ekspor.

Deployment berjalan atas nama pemilik. Hanya fungsi doPost yang menerima akses data tim. Permintaan selain login memerlukan token sesi. Sesi disimpan di memori tab dan cache skrip selama maksimal empat jam. Keluar menghapus token saat server menerima permintaan. Cache dapat kedaluwarsa lebih cepat. Lima kegagalan login membatasi akun bersama untuk sementara. Pengguna berbagi hak yang sama dan tindakan tidak dapat diatribusikan ke individu. Pilih kata sandi panjang dan unik. Perubahan kredensial berlaku untuk login baru.

Jadwal, progres, dan indeks lampiran dicatat bersama dalam dua salinan bergantian di Script Properties. Batas internal per salinan 200.000 karakter sesudah kompresi dan pengodean. Pantau kapasitas serta kuota Apps Script dan Drive. Berkas masuk ke Drive dalam folder induk kegiatan, atau folder stabil berdasarkan ID entri baru di tahun yang sesuai. Riwayat mencakup unggahan melalui portal ini. Portal tidak memberikan izin baca, membagikan berkas secara publik, atau menghapus berkas Drive. Tautan mengikuti izin pemilik. Penghapusan entri bisa dibatalkan lewat Sampah.

Uji lokal dengan node --test tests/portal.test.js. Gunakan versi deployment baru pada alamat yang sama, periksa login dan keluar, lalu pastikan tautan lama upload.html menampilkan login. Pertahankan versi sebelumnya untuk pemulihan oleh pengelola. Jangan aktifkan kembali alur kode upload terpisah.

## Catatan rapat dan risiko

Versi 4 menambahkan minutes dan risks ke data bersama yang sama. Instalasi tidak perlu mengatur ulang data atau kredensial. Catatan rapat memiliki ID, tanggal, lima kolom teks, dan relasi ke ID kegiatan. Ringkasan dan Gantt tetap menggunakan progres numerik dari menu Isi progres. Memindahkan induk ke Sampah menyembunyikan catatan hingga induk dipulihkan. Risiko dicatat lintas tahun atau untuk satu tahun tertentu dengan nomor otomatis yang tetap. Tiap catatan memiliki versi agar suntingan bersamaan tidak saling menimpa.

## Logframe EU

Versi 5 membaca satu berkas WAVES-Logframe-EU-v1.json dalam folder privat WAVES_MAIN_FOLDER_ID. Simpan nama, lokasi, ukuran dan isi berkas ini. Pemeriksaan SHA-256 melindungi relasi antara sel asal dan suntingan tim. Jalankan checkLogframe dari editor untuk menguji akses dan kesesuaian ketiga lembar sebelum menerapkan versi baru. Hanya jumlah sel yang masuk log.

Sesi tim diperlukan untuk membaca sumber dan menyimpan perubahan. Nilai, susunan baris, kolom, dan daftar penghapusan disimpan per lembar dalam data bersama. Pemulihan mempertahankan ID sel dan riwayat suntingan terakhir. Menu ekspor mengunduh tampilan data lembar aktif ke CSV. Mengganti sumber dengan versi lain memerlukan pemetaan ulang ID dan pengujian migrasi terlebih dahulu. Excel asli tetap terpisah.

## Versi 7

Antarmuka menyimpan pilihan bahasa Indonesia atau Inggris di perangkat. Label Target Output memakai kunci expectedOutput yang sama. Persentase per rapat disimpan sebagai bilangan bulat 10 hingga 100 dalam kelipatan 10 atau null untuk nilai kosong. Teks progres lama disimpan sebagai legacyProgress saat catatan disunting. Nilai laporan kegiatan dan Gantt tetap terpisah.

Akun tetap satu. Simpan hanya verifikator di WAVES_TEAM_VERIFIER pada Script Properties privat. Untuk membuatnya, jalankan loginProof dari language.js di lingkungan privat dengan kata sandi UTF-8 tanpa pemangkasan. Gunakan SHA-256 dari teks heksadesimal yang dihasilkan lalu simpan hasilnya sebagai 64 digit heksadesimal kecil. Jangan masukkan nilai apa pun dari proses ini dalam Git, log atau URL. Properti kata sandi lama tidak digunakan. Versi 7 memakai ruang kunci sesi baru agar sesi versi terdahulu tidak berlaku lagi.

## Training Achievement (versi 8)

Satu baris mewakili satu kelompok peserta per sesi dan jenis kelamin. Isi target serta progres dalam jumlah peserta kelompok itu. Jika achievement kosong, antarmuka menghitung progres dibagi target dalam persen. Target nol tanpa persentase manual ditampilkan sebagai tanda pisah. Nilai manual disimpan terpisah dari rumus. Tabel mencatat partisipasi per sesi dan tidak menghitung individu unik lintas pelatihan.

Setiap entri memiliki ID dan versi untuk mencegah perubahan bersamaan saling menimpa. Saat unggahan pertama, layanan membuat subfolder Training Achievement dan TA-<ID> di folder tahun program yang sudah terdaftar. Setelah ada lampiran, tahun terkunci untuk mempertahankan lokasi folder. Tidak ada izin Drive yang diubah. File maksimum 10 MiB per unggahan mengikuti validasi dan kuota portal. Tautan ke file memerlukan izin baca dari pemilik Drive. Data lama tidak perlu dimigrasikan.

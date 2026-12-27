# Portal tim WAVES

Gunakan Gateway.gs sebagai satu-satunya kode pada deployment Apps Script yang melayani cabang gh-pages. Kode ini menggantikan layanan upload lama di direktori induk. Pertahankan lokasi Drive dan zona waktu Asia/Jakarta. Simpan WAVES_TEAM_PASSWORD, WAVES_MAIN_FOLDER_ID, dan WAVES_UPLOAD_ENABLED di Script Properties privat milik pengelola. Atur WAVES_UPLOAD_ENABLED ke true hanya setelah memeriksa folder tujuan. Jangan terbitkan kredensial, data tim, ID induk, atau hasil ekspor.

Deployment berjalan atas nama pemilik. Hanya fungsi doPost yang menerima akses data tim. Permintaan selain login memerlukan token sesi. Sesi disimpan di memori tab dan cache skrip selama maksimal empat jam. Keluar menghapus token saat server menerima permintaan. Cache dapat kedaluwarsa lebih cepat. Lima kegagalan login membatasi akun bersama untuk sementara. Pengguna berbagi hak yang sama dan tindakan tidak dapat diatribusikan ke individu. Pilih kata sandi panjang dan unik. Perubahan kredensial berlaku untuk login baru.

Jadwal, progres, dan indeks lampiran dicatat bersama dalam dua salinan bergantian di Script Properties. Batas internal per salinan 200.000 karakter sesudah kompresi dan pengodean. Pantau kapasitas serta kuota Apps Script dan Drive. Berkas masuk ke Drive dalam folder induk kegiatan, atau folder stabil berdasarkan ID entri baru di tahun yang sesuai. Riwayat mencakup unggahan melalui portal ini. Portal tidak memberikan izin baca, membagikan berkas secara publik, atau menghapus berkas Drive. Tautan mengikuti izin pemilik. Penghapusan entri bisa dibatalkan lewat Sampah.

Uji lokal dengan node --test tests/portal.test.js. Gunakan versi deployment baru pada alamat yang sama, periksa login dan keluar, lalu pastikan tautan lama upload.html menampilkan login. Pertahankan versi sebelumnya untuk pemulihan oleh pengelola. Jangan aktifkan kembali alur kode upload terpisah.

## Catatan rapat dan risiko

Versi 4 menambahkan minutes dan risks ke data bersama yang sama. Instalasi tidak perlu mengatur ulang data atau kredensial. Catatan rapat memiliki ID, tanggal, lima kolom teks, dan relasi ke ID kegiatan. Ringkasan dan Gantt tetap menggunakan progres numerik dari menu Isi progres. Memindahkan induk ke Sampah menyembunyikan catatan hingga induk dipulihkan. Risiko dicatat lintas tahun atau untuk satu tahun tertentu dengan nomor otomatis yang tetap. Tiap catatan memiliki versi agar suntingan bersamaan tidak saling menimpa.

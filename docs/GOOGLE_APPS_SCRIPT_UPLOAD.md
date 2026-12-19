# WAVES — Upload tim langsung dari GitHub Pages, tanpa Render

Gunakan Google Apps Script sebagai layanan penerima HTTPS milik akun Google pengelola. Dashboard GitHub Pages tetap sama dan form upload berada pada `upload.html`. Website mengirim empat field melalui POST HTTPS: aktivitas, kode akses, nama file, dan data file (base64url). Kode tidak dimasukkan ke URL, localStorage, source publik, atau GitHub Actions. Google mengembalikan halaman penerimaan dengan status yang sebenarnya; form tidak mengklaim berhasil sebelum Drive mengonfirmasi pembuatan file. Tidak menggunakan CORS buatan, layanan perantara pihak ketiga, atau sharing Drive publik.

## 1. Buat project Apps Script

1. Masuk ke [Google Apps Script](https://script.google.com/) memakai akun Google pemilik/pengelola folder induk WAVES yang berwenang.
2. Buat **New project**, beri nama **WAVES Upload Gateway**. Ganti isi Code.gs dengan berkas [Code.gs](../apps-script/Code.gs) pada repository. Simpan.
3. Dalam **Project Settings → Script Properties**, tambahkan tiga properti berikut. Jangan menaruh nilainya di GitHub atau membagikan akses editor script kepada tim pengunggah.

| Property | Nilai |
| --- | --- |
| WAVES_MAIN_FOLDER_ID | ID setelah /folders/ pada tautan folder induk pribadi Anda |
| WAVES_UPLOAD_CODE | Kode tetap yang diberikan oleh pemilik, persis termasuk huruf besar/kecil |
| WAVES_UPLOAD_ENABLED | true (gunakan false untuk mematikan upload) |

WAVES menggunakan kode bersama pilihan pemilik. Kode pendek relatif mudah ditebak atau disebarkan; sebaiknya gunakan kode lebih panjang bila data sensitif. Siapa pun yang mengetahui kode dapat menambah file, tetapi kode tidak membuktikan identitas mereka. Rotasikan dengan mengubah Script Properties. Jangan menggunakan password akun Google.

## 2. Struktur folder

Pemilik membuat folder `Tahun 1` dan `Tahun 2` di dalam folder induk saat siap (alternatif nama `Year 1` / `Year 2`, tetapi jangan keduanya untuk tahun yang sama). Pastikan tidak ada nama duplikat. Buat folder aktivitas mengikuti daftar persis dalam [registry](../apps-script/site/upload-activities.json), langsung di bawah folder tahun. Alternatif: jalankan fungsi `prepareActivityFolders_` secara manual dari editor setelah folder tahun dibuat, untuk membuat hanya subfolder aktivitas yang belum ada. Pemilik akan diminta memberi otorisasi Google saat pertama kali menjalankan fungsi. Fungsi tidak membuat folder tahun, tidak mengubah sharing, dan tidak memindah berkas. Tahun 3 dan 4 belum mempunyai daftar kegiatan yang ditetapkan; tambahkan secara konsisten pada registry website dan script ketika rencana disetujui.

## 3. Terbitkan Web App Google

1. Pilih **Deploy → New deployment → Web app**.
2. Pilih **Execute as: Me** (akun pemilik/pengelola) dan **Who has access: Anyone** bila tersedia dalam kebijakan Google Workspace Anda. Pilihan "Anyone with Google account" masih mewajibkan login sehingga bukan kebutuhan awal.
3. Tinjau otorisasi yang diminta oleh Google. DriveApp memerlukan akses Drive pemilik yang luas; kode yang disiapkan membatasi semua penulisan ke root dan nama folder aktivitas yang dipetakan. Pastikan project tidak diberikan akses editor kepada orang tak berwenang. Jika "Anyone" diblokir oleh kebijakan organisasi, jangan mengakali larangan; minta keputusan administrator atau pilih opsi yang mewajibkan login.
4. Klik Deploy lalu salin **Web app URL production /exec**. Bukan URL editor, Script ID atau /dev. URL standar: `https://script.google.com/macros/s/DEPLOYMENT_ID/exec`. URL ini bukan kode akses, tetapi hanya tautan endpoint yang sudah disiapkan.
5. Masukkan URL production yang telah diverifikasi ke `upload-config.js` pada branch gh-pages (dan salinan di `apps-script/site/upload-config.js` bila menyinkronkan sumber). Jangan masukkan Script Properties ke GitHub. Deploy Pages; naikkan versi cache URL konfigurasi pada index.html/upload.html jika perlu. Website menolak endpoint non-Google, URL /dev, query string dan input endpoint dari pengunjung.

Bila script diubah, gunakan Manage deployments → edit → New version, pertahankan URL /exec yang sama apabila Google mengizinkan.

## 4. Uji sebelum penggunaan nyata

- Buka dashboard dalam browser biasa, pilih satu aktivitas staging, masukkan kode salah dan file dummy; harus ditolak tanpa file baru.
- Ulangi di jendela tanpa login Google dengan kode benar, pilih file TXT kecil yang tidak mengandung informasi pribadi. Konfirmasi halaman sukses dan buka Drive sebagai pemilik untuk memeriksa nama, ukuran dan folder yang tepat. Pastikan tim tidak dapat membaca daftar file atau memilih ID folder sembarang.
- Coba nama sama dua kali: pengiriman kedua harus ditolak. Tidak boleh menimpa data. Coba folder tahun yang belum tersedia: harus ditolak.
- Periksa bahwa pengiriman dari menu utama, Tahun 1 dan Tahun 2 memilih aktivitas yang sesuai. Setelah sukses, cek menu upload masih menampilkan pilihan program yang sama.
- Jika hasil gagal atau tidak dapat dipastikan, periksa folder sebagai admin sebelum mengulang. Bila upload anonim tidak diizinkan Google, atau request lintas situs ditolak, fitur tidak boleh diklaim aktif.

## Batasan

- Batas desain 10 MiB/satu file dan maksimum 200 file atau 500 MiB per hari (Asia/Jakarta, mana yang tercapai dahulu). Limit Google Apps Script atau ruang Drive dapat lebih rendah. Setelah 12 percobaan kode salah dalam jendela 10 menit, semua upload ditahan sampai jendela berakhir; ini melindungi kode tetapi bisa sementara menghalangi tim. Upload paralel diserialkan; bila sibuk, pengguna diminta mencoba lagi.
- Ekstensi PDF, DOCX, XLSX, PPTX, CSV, TXT, JPG/JPEG, PNG dan WEBP; validasi signature dasar tidak memindai malware atau mengesahkan isi. Pemilik harus memeriksa file sebelum digunakan. Nama duplikat terlihat langsung ditolak, tetapi penulisan bersamaan dari aplikasi Drive lain dapat membuat duplikat karena Drive memperbolehkan nama sama.
- Tidak ada operasi melihat, mengunduh, menimpa, menghapus, mengubah izin, atau memilih folder di luar root. Izin file tetap mengikuti pengaturan Drive pemilik. Public Web App menjalankan operasi lewat akun pemilik; awasi kuota dan matikan deployment bila akses disalahgunakan.
- Google Apps Script no additional hosting provider, tetapi tunduk pada kuota, konfigurasi akun, ketersediaan Google, dan kebijakan Workspace. Penggunaan Shared Drive perlu diuji dengan izin nyata.
- Tidak mengaktifkan sinkronisasi persentase/dokumen global: GitHub Pages masih menyimpan progres manual di browser. Upload hanya menambah dokumen, bukan angka realisasi. Backend privat FastAPI yang berbeda tetap tersedia pada main bila kemudian dibutuhkan.
- Kode dan pengujian lokal tidak membuktikan bahwa akun Google Anda telah mengotorisasi atau bahwa upload langsung telah berhasil. Lakukan uji deployment nyata.

Dokumentasi resmi: [Google Apps Script web apps](https://developers.google.com/apps-script/guides/web), [properties](https://developers.google.com/apps-script/guides/properties), [quotas](https://developers.google.com/apps-script/guides/services/quotas).

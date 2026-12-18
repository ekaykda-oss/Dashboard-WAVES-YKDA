# Data dan validasi

## Struktur logis

Sumber utama terdiri atas ringkasan, kalender tugas, serta lembar pembanding opsional. Importer mendeteksi lembar yang sesuai dengan kontrak data berdasarkan kolom dan heading teknis. Format yang berbeda memerlukan adapter baru. Nama lembar dan data aktual dibaca saat aplikasi dijalankan, bukan disimpan di repositori.

- Identitas aktivitas dan tugas menggunakan posisi baris dalam versi workbook. Kode hierarki yang berulang tidak digabungkan.
- Rujukan eksplisit pada formula ringkasan menghubungkan aktivitas ke tugas. Semua tugas harus terhubung tepat satu kali. Lembar pembanding tidak menambah jumlah tugas.
- Nilai realisasi harus berupa sel kosong atau persentase numerik dari 0 hingga 100%. Rumus atau nilai di luar rentang ditolak. Status dan progres tidak berasal dari jumlah dokumen.
- Tanggal berasal dari input sumber. ISO dan tanggal teks Indonesia yang jelas diterima. Format ambigu tidak ditebak. Tanggal yang tidak valid diberi catatan dan tidak masuk jadwal.

## Perhitungan

Capaian aktivitas adalah jumlah nilai realisasi yang tercatat dibagi jumlah seluruh tugas yang terhubung. Capaian program merupakan rata-rata capaian aktivitas, dengan bobot antaraktivitas sama. Cakupan pelaporan dihitung dengan rata-rata proporsi tugas yang memiliki realisasi numerik per aktivitas. Nilai belum diisi tidak berkontribusi pada pembilang, tetapi tetap berada dalam pembagi.

Filter menghitung ulang indikator berdasarkan tugas yang tampil. Jika tidak ada tugas, hasil ditampilkan sebagai tanda pisah. Detail aktivitas menggunakan keseluruhan tugas aktivitas tersebut. Analisis berbasis bulan mengelompokkan nilai terakhir menurut bulan tenggat; data ini bukan rangkaian historis realisasi.

| Realisasi | Status |
| --- | --- |
| Kosong | Belum dilaporkan |
| 0% | Belum dimulai |
| Di atas 0%, di bawah 100% | Berjalan |
| 100% | Selesai |

Tenggat sebelum hari ini (Asia/Jakarta) dengan realisasi di bawah target ditandai terlambat. Tenggat lewat dengan realisasi kosong memerlukan konfirmasi. Kedua penanda terpisah dari status.

## Penelusuran

Rumus diperiksa terhadap pola yang didukung dan tidak dieksekusi di server. Jumlah, target, hubungan antarbaris dan pembagi harus konsisten. Formula yang berubah karena penyuntingan atau konversi format dapat menyebabkan impor ditolak. Gunakan pemeriksa lokal sebelum menerbitkan data baru.

Antarmuka menampilkan rujukan sumber dan nilai asli. Isian pembanding yang berbeda diberi penanda. Data yang tidak tercakup KPI tersedia terpisah. Izin membaca workbook berlaku pula untuk baris tersembunyi; menyembunyikan baris tidak membatasi akses. Dokumen pendukung diperiksa secara terpisah melalui pemetaan dan izin Drive. Aplikasi tidak menulis ke sumber.

Workbook aktual, hasil audit, tautan, nama anggota dan konfigurasi pemetaan harus tetap di penyimpanan privat.

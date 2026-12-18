# RichGirl - patch hak akses dan dashboard

## Isi patch
- Memperbaiki tampilan ringkasan Admin: Total Pre-order ditampilkan sebagai jumlah pesanan, bukan Rupiah.
- Menghapus kartu "Selesai Hari Ini" dan "Pre-order Hari Ini".
- Menambahkan filter tanggal awal/akhir dan checkbox "Hari ini"; kartu ringkasan serta daftar pesanan terbaru mengikuti filter.
- Menghapus menu Pembayaran dari navigasi Admin (tabel lama tidak dihapus).
- Menambahkan nomor urut pada setiap grup status pesanan.
- Memperjelas arti Batas Minimum Stok.
- Menambahkan SQL hak akses untuk Sales mengubah/menghapus pesanan miliknya, mengubah/menghapus item pesanan, mengubah profil sendiri, serta CRUD pelanggan.
- Membersihkan dua policy SELECT profil yang duplikat dan satu policy SELECT expenses yang sudah tercakup policy ALL.
- Tetap membatasi data Sales berdasarkan sales_id / created_by dan tidak memberi izin mengubah role atau status aktif profil.

## Urutan penerapan
1. Backup database Supabase.
2. Jalankan `SUPABASE_SALES_PERMISSIONS_FIX.sql` di Supabase SQL Editor.
3. Ganti source project dengan isi ZIP ini, lalu jalankan `npm install` dan `npm run build`.
4. Deploy ulang ke Vercel.

## Catatan
- Email di tabel `profiles` adalah informasi profil. Mengubahnya tidak otomatis mengubah email login di Supabase Auth; perubahan email login perlu proses Auth tersendiri.
- Menu Pembayaran dihilangkan dari aplikasi, tetapi tabel `payments` sengaja tidak dihapus agar data lama tetap aman.
- Jangan hapus tabel `notifications`, `company_settings`, `expenses`, atau tabel historis hanya karena menu-nya tidak ditampilkan. Hapus permanen hanya setelah dipastikan tidak dipakai oleh fungsi, trigger, laporan, atau data lama.

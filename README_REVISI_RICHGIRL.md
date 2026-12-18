# Panduan Revisi RichGirl

## Perubahan aplikasi
- Katalog Sales: tombol tambah ke keranjang tersedia dari dialog detail produk; badge keranjang menghitung total kuantitas item.
- Menu `Buat Pesanan` diganti `Pesanan`; keranjang dipakai untuk checkout.
- Checkout dapat memilih pelanggan yang pernah disimpan atau mengisi pelanggan baru.
- Data Pelanggan: tambah, edit, hapus, pencarian, nomor urut tampilan, dan nama Sales yang mendaftarkan pelanggan.
- Pesanan Saya / Semua Pesanan dikelompokkan menjadi Pre-order, Dalam Proses, Pesanan Selesai, dan Dibatalkan. Nama pelanggan dan catatan dapat diedit; item dapat diedit/dihapus sebelum selesai.
- Dashboard menghitung penghasilan dari pesanan selesai dan nilai pre-order secara terpisah.
- Profit Penjualan menampilkan penjualan, HPP, dan laba per item serta filter tanggal, Sales, dan produk.
- Manajemen Stok menampilkan produk habis/stok minimum dan menyediakan penambahan stok.
- Admin dapat mengedit profil Sales; nama pengguna di header dapat diklik untuk membuka profil akun sendiri.
- Form produk menyimpan harga beli per pcs, harga jual pcs/karton, jumlah karton, dan menghitung stok pcs otomatis.

## SQL yang wajib dijalankan
1. Backup database Supabase terlebih dahulu.
2. Jalankan `SUPABASE_RICHGIRL_REVISION.sql`.
3. Setelah query migrasi berhasil dan commit, jalankan `SUPABASE_NORMALIZE_ORDER_STATUSES.sql`.
4. Jalankan ulang `SUPABASE_CREATE_ORDER_RPC.sql` untuk mengganti RPC checkout agar mendukung pilihan customer tersimpan dan pelanggan baru.
5. Pastikan RLS memberi izin yang sesuai kepada Admin/Sales untuk membaca dan mengubah tabel yang dipakai. Jangan menonaktifkan RLS secara global.
6. Pastikan view `sales_catalog` hanya menampilkan kolom katalog yang aman untuk Sales dan TIDAK memuat `purchase_price_pcs`.

## Catatan penting
- `created_by` tetap menyimpan UUID relasi ke `profiles.id`; UI menampilkan `profiles.full_name`.
- Nomor pelanggan adalah nomor urut tampilan, bukan pengganti UUID primary key.
- `owner_name` berarti nama pemilik toko atau penanggung jawab pelanggan.
- Stok dipotong saat Sales checkout. Jika pesanan dibatalkan, stok dikembalikan. Perubahan jumlah atau penghapusan item sebelum selesai juga menyesuaikan stok secara otomatis.
- HPP disalin ke `order_item_costs` ketika pesanan selesai agar laporan profit historis tidak berubah saat Admin memperbarui harga beli produk.
- Email di `profiles` dan email login Supabase Auth adalah dua data terpisah. Mengubah email sales dari panel admin memerlukan proses server-side Supabase Auth Admin/Edge Function agar kredensial login ikut berubah.
- Perubahan status pesanan ke batal mengembalikan stok dan menghapus snapshot HPP item terkait.

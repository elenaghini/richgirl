# RichGirl — Perbaikan Checkout, Pesanan, Profit, dan Riwayat Aktivitas

## Perubahan aplikasi

1. Keranjang checkout mengirim seluruh daftar item dalam satu permintaan. Tidak ada batas jumlah baris produk yang ditetapkan di UI.
2. Checkout memproses semua produk dalam satu transaksi database. Jika stok salah satu produk tidak cukup, seluruh checkout dibatalkan agar tidak ada pesanan setengah tersimpan.
3. Menu **Performa Sales** dihapus. Sebelumnya menu tersebut hanya membaca tabel `orders`, bukan memakai tabel performa khusus. Karena itu tidak ada tabel database yang perlu dihapus; tabel `orders` tetap dipakai untuk transaksi.
4. **Semua Pesanan** dan **Pesanan Saya** diubah menjadi daftar kartu per status. Detail pesanan menampilkan pelanggan, sales, alamat, catatan awal, daftar barang, total, serta riwayat status.
5. Barang dapat ditambah, diubah jumlahnya, atau dihapus hanya saat **Pre-order** dan **Dalam Proses**. Penyesuaian stok dan HPP mengikuti trigger/RPC database.
6. Pesanan **Pesanan Selesai** tidak dapat diubah isi barangnya. Pesanan **Dibatalkan** terkunci dan tidak dapat dipindahkan ke status lain.
7. Sales dapat membatalkan pesanan Pre-order/Dalam Proses melalui pilihan status. Aplikasi meminta alasan pembatalan dan menyimpannya di `order_status_history`, tanpa menimpa Catatan pesanan awal.
8. Sales tidak dapat membatalkan pesanan yang sudah selesai dan tidak dapat menghapus pesanan. Admin dapat membatalkan pesanan selesai dan menghapus pesanan yang belum selesai; pesanan selesai dilindungi agar laporan laba tidak rusak.
9. Profit menampilkan Total Penjualan (Pcs), Total HPP, Laba Kotor, dan Laba Bersih. Semua angka mengikuti filter tanggal, sales, dan produk.
10. Riwayat Aktivitas menampilkan nomor urut, ID aktivitas, nama aktor, aktivitas yang mudah dibaca, pelanggan, nomor pesanan, detail, dan waktu.

## Cara menerapkan

1. Backup database Supabase terlebih dahulu.
2. Ganti source aplikasi dengan isi ZIP ini.
3. Buka Supabase Dashboard → SQL Editor.
4. Jalankan `SUPABASE_ORDER_WORKFLOW_AND_AUDIT.sql` satu kali.
5. Deploy ulang aplikasi Vite.

File SQL ini mengasumsikan struktur tabel, enum, fungsi `is_admin()`, dan trigger stok dari revisi RichGirl sebelumnya masih tersedia. Jalankan sesudah `SUPABASE_RICHGIRL_REVISION.sql` dan `SUPABASE_CREATE_ORDER_RPC.sql` yang sudah digunakan sebelumnya.

## Catatan penting

- `Performa Sales` tidak memiliki tabel khusus di database. Menu tersebut sebelumnya hanya membaca `orders`; jadi tidak dilakukan `DROP TABLE` agar data transaksi tidak hilang.
- `Pesanan Selesai` tidak dapat dihapus melalui fitur Admin karena menjadi sumber laporan penjualan dan laba.
- Pesanan yang dibatalkan tetap menyimpan alasan pembatalan di riwayat status.
- Checkout banyak produk akan gagal seluruhnya jika ada salah satu produk yang stoknya kurang. Pesan error akan menyebut produk yang bermasalah.
- Laporan laba memakai snapshot HPP pada `order_item_costs`, bukan harga beli produk saat ini, agar harga historis tidak berubah saat Admin memperbarui harga beli.
- Pemeriksaan JSX berhasil dilakukan. Build Vite penuh belum dijalankan karena dependensi `node_modules` tidak tersedia di lingkungan pemeriksaan.

## Perbaikan perhitungan HPP (tambahan)

- Profit hanya membaca `order_items` dengan `orders.status = completed`.
- Total HPP dihitung dari `order_item_costs.total_cogs`; bila snapshot belum ada, aplikasi memakai `products.purchase_price_pcs × qty_pcs` sebagai fallback.
- Laba Kotor adalah subtotal penjualan. Laba Bersih dijumlahkan per item sebagai `(harga jual aktual per pcs - harga beli per pcs) × jumlah pcs`.
- Filter produk, Sales, dan tanggal diterapkan pada baris yang sama sehingga semua ringkasan ikut berubah.
- Jalankan `SUPABASE_BACKFILL_COMPLETED_ORDER_COSTS.sql` satu kali untuk mengisi snapshot HPP pada item pesanan selesai yang belum memilikinya. Untuk transaksi lama, script memakai harga beli yang ada saat ini; jika harga beli pernah berubah, nilai historis tidak dapat diketahui kembali tanpa catatan harga lama.

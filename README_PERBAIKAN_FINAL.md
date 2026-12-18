# RichGirl - perbaikan pesanan langsung

## Perubahan
- Sales dapat membuat pesanan tanpa persetujuan Admin.
- RPC `create_sales_order` membuat pesanan dengan status `pre_order`.
- Pesanan langsung muncul pada data orders; Admin memantau dan memproses pemenuhan/pengiriman.
- Label status `pending` (jika masih ada order lama) di UI menjadi "Pesanan Baru", bukan "Menunggu Persetujuan Admin".
- Tombol pembuatan pesanan menjadi "Buat Pesanan Sekarang".
- Pesan sukses menjelaskan pesanan langsung tercatat.
- File `SUPABASE_EXPENSES_ADMIN_READ.sql` memperbaiki SELECT expenses untuk Admin saja.

## Urutan SQL
1. Jalankan `SUPABASE_DIRECT_ORDER_STATUS.sql` terlebih dahulu. Ini menambahkan enum `processing` jika belum ada.
2. Setelah query pertama berhasil, jalankan `SUPABASE_CREATE_ORDER_RPC.sql` untuk mengganti fungsi transaksi agar order langsung berstatus `processing`.
3. Jalankan `SUPABASE_EXPENSES_ADMIN_READ.sql` untuk mengizinkan Admin membaca expenses.
4. Storage/kategori setup hanya perlu dijalankan jika belum pernah disiapkan.

## Jalankan aplikasi
Salin `.env` dari project lama ke folder ini, lalu:
```bash
npm install
npm run dev
```

## Catatan
- SQL status dan RPC harus dijalankan berurutan. Jangan jalankan RPC sebelum SQL enum berhasil.
- Stok langsung dikurangi saat Sales checkout. Pembatalan pesanan mengembalikan stok melalui trigger database.
- Admin tidak perlu menyetujui pesanan; Admin hanya melihat pesanan yang langsung tercatat lalu memperbarui status proses sesuai fitur aplikasi.
- Production build belum dapat diverifikasi karena `npm ci` timeout pada lingkungan kerja ini.

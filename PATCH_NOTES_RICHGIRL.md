# Catatan perbaikan RichGirl

## Penyesuaian terhadap skema Supabase yang diberikan
- Query dashboard pembayaran menggunakan `payments.paid_at`, bukan `payments.created_at`.
- Manajemen Produk mengambil kolom yang tersedia pada tabel `products`.
- Menghapus ketergantungan pada kolom yang tidak tersedia: `purchase_price` dan `image_url`.
- Data foto produk menggunakan `photo_url`.
- Form produk disesuaikan untuk `category_id`, `carton_qty`, `stock_pcs`, dan `min_stock`.
- Harga modal/HPP tidak lagi ditulis ke tabel `products` karena kolom tersebut tidak tersedia.
- Dropdown kategori membaca data `categories` secara dinamis; label kategori diambil dari field nama yang tersedia pada baris hasil query.
- Penyimpanan produk memakai INSERT/UPDATE Supabase dan menampilkan error Supabase bila ditolak RLS atau constraint.
- Menonaktifkan produk tetap menggunakan `is_active=false`, bukan menghapus permanen.
- File SQL setup diganti menjadi query diagnostik read-only; tidak menambahkan kolom atau mengubah policy.

## Batasan yang belum dapat diverifikasi
- Skema detail `categories`, `stock_batches`, `stock_movements`, `orders`, `order_items`, `order_item_costs`, dan tabel lain belum diberikan. Fitur transaksi dan laporan yang bergantung pada kolom tabel tersebut belum diubah.
- Upload foto file langsung belum diaktifkan karena konfigurasi bucket dan policy Storage belum dikonfirmasi. Form menerima URL foto melalui `photo_url`.
- Pembuatan pesanan masih belum menyimpan transaksi karena skema kolom `orders` dan `order_items` serta kebutuhan transaksi atomik belum diverifikasi.
- Pembuatan akun Sales belum diimplementasikan.

## Konfigurasi
Salin `.env.example` menjadi `.env` dan isi `VITE_SUPABASE_URL` serta `VITE_SUPABASE_ANON_KEY`. Jangan memasukkan `service_role` key ke frontend.

# RichGirl — Dashboard & modul awal terhubung Supabase

Versi ini memperbaiki starter login dan menambahkan dashboard role-aware, navigasi Admin/Sales, pembacaan data dashboard, tabel data dengan pencarian, serta tampilan awal katalog/keranjang pesanan.

## Menjalankan
1. Ekstrak ZIP ke folder project.
2. Pastikan `.env` di root berisi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` (publishable/anon, bukan service_role).
3. `npm install`
4. `npm run dev`
5. Jika env diubah, restart Vite.

## Role
Role dibaca dari `public.profiles` (`id`, `full_name`, `role`, `is_active`). Menu dipisah berdasarkan role. Sales query pesanan/pelanggan miliknya melalui `sales_id`. Ini hanya tambahan UI; **keamanan data wajib dipaksakan oleh RLS/policy dan RPC di Supabase**. Jangan memberikan akses SELECT ke kolom biaya/modal kepada Sales.

## Tabel yang dikenali
Nama tabel sesuai daftar pemilik: `profiles`, `products`, `categories`, `stock_batches`, `stock_movements`, `customers`, `orders`, `order_item_costs`, `payments`, `expenses`, `notifications`, `order_items`, `sales_catalog`, `product_price_history`, `order_status_history`, `company_settings`, `activity_logs`.

## PENTING — skema belum disertakan
ZIP asal hanya berisi frontend starter, tidak ada schema SQL/migration. Karena itu kolom tabel belum dapat dipastikan. Dashboard dan halaman tabel memakai beberapa kolom umum, dan halaman tabel mencoba membaca `select *`; bila nama kolom/izin berbeda, pesan error akan ditampilkan. Filter tanggal dashboard saat ini masih berupa kontrol UI, belum mengubah metrik. Modul pesanan menampilkan katalog dan keranjang, tetapi tombol simpan sengaja belum menulis transaksi: transaksi pesanan + snapshot biaya + pengurangan stok perlu fungsi PostgreSQL/RPC atomik yang disesuaikan dengan schema Anda.

Untuk implementasi penuh yang akurat, kirim export schema (Supabase SQL: CREATE TABLE, FK, policies, triggers, functions; tanpa data dan tanpa secrets). Jangan jalankan migration yang menghapus tabel/data.

## Fitur yang sudah ada
- Login Supabase Auth, pemuatan sesi saat reload, logout.
- Validasi profile dan status aktif.
- Sidebar dan menu role Admin/Sales.
- Dashboard data Supabase: statistik dasar dan pesanan terbaru.
- Halaman tabel/search untuk menu utama dengan query langsung ke Supabase.
- Sales: katalog dan keranjang (belum submit).
- Layout responsif.

## Catatan security
Frontend tidak pernah memuat tabel `order_item_costs` untuk Sales. Namun keamanan sebenarnya harus dikunci dengan RLS. Gunakan view/RPC katalog khusus Sales yang hanya mengeluarkan harga jual/stok, dan deny akses tabel biaya/expenses/reporting kepada role Sales. Admin gunakan server-side database policy atau RPC yang memvalidasi `auth.uid()` dan role.

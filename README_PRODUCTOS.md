# Manajemen Produk RichGirl

Halaman Manajemen Produk menggunakan kolom yang sudah tersedia pada tabel `public.products`:

- `id`, `name`, `sku`, `description`, `category_id`
- `selling_price_pcs`, `selling_price_carton`, `carton_qty`
- `stock_pcs`, `min_stock`, `photo_url`, `is_active`
- `created_at`, `updated_at`

## Fitur

- Admin dapat menambah dan mengedit produk.
- Admin dapat mengaktifkan atau menonaktifkan produk.
- Form mencakup kategori, harga jual per pcs/karton, isi karton, stok, minimum stok, deskripsi, dan URL foto.
- Harga modal/HPP tidak disimpan ke `products`, karena kolom tersebut tidak ada pada skema tabel yang diberikan.
- Foto menggunakan URL publik pada `photo_url`. Upload file ke Supabase Storage belum diaktifkan karena bucket dan kebijakan Storage belum diverifikasi.

## Akses Supabase

Aplikasi menggunakan Supabase Auth dan RLS. Pengguna admin harus memenuhi pemeriksaan admin pada policy Supabase. Policy yang dilaporkan sudah ada:

- `products`: `admin products manage` untuk operasi admin.
- `products`: `products authenticated read` untuk membaca produk bagi pengguna terautentikasi.
- `payments`: `payments admin only` untuk operasi admin.

Jika penyimpanan produk gagal, lihat pesan error di aplikasi. Jika muncul `new row violates row-level security policy`, periksa apakah `is_admin()` mengembalikan `true` untuk akun yang sedang login.

## Konfigurasi

Salin `.env.example` menjadi `.env`, isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`, lalu jalankan `npm install` dan `npm run dev`.

Jangan memasukkan `service_role` key ke frontend.

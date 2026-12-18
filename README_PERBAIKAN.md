# Perbaikan RichGirl

## Perubahan
- Query dashboard dan halaman Data Pelanggan tidak lagi meminta `customers.sales_id`. Akses baris pelanggan mengikuti Row Level Security (RLS) Supabase.
- Katalog Sales ditampilkan sebagai kartu produk bergambar, bukan tabel/list.
- Form Manajemen Produk menerima unggahan foto dari komputer (JPG, PNG, WEBP maksimal 5 MB), menampilkan preview, lalu menyimpan URL publik ke `products.photo_url`.
- Dropdown kategori mengambil data dari tabel `categories`.
- SQL setup menyiapkan bucket `product-images`, policy Storage, dan kategori awal.

## Setup Supabase
Buka `SUPABASE_STORAGE_AND_CATEGORIES_SETUP.sql`, jalankan sekali di Supabase SQL Editor.
Script ini tidak mengubah struktur tabel produk, pelanggan, atau pesanan. Pastikan fungsi `public.is_admin()` yang digunakan policy memang tersedia dan mengembalikan true untuk akun admin.

Bucket foto bersifat public agar gambar dapat dilihat di katalog tanpa login. Hanya admin yang boleh upload/update/delete melalui policy.

## Menjalankan aplikasi
Salin `.env` dari project lama (jangan bagikan anon/service key di chat), kemudian:
```bash
npm install
npm run dev
```

## Catatan
- Kode tidak lagi mengandalkan `customers.sales_id`; RLS perlu diatur sesuai kolom kepemilikan pelanggan yang benar-benar ada pada tabel `customers`.
- Pembuatan pesanan otomatis tetap belum diaktifkan. Struktur kolom `orders`, `order_items`, relasi, dan fungsi transaksi perlu diperiksa dahulu agar tidak menghasilkan data pesanan yang tidak konsisten.

# RichGirl – Status pembayaran & perbaikan Edge Function

## Status pembayaran pada pesanan selesai
- Saat status pesanan diubah menjadi `completed` / Pesanan Selesai, aplikasi menetapkan `orders.payment_status = 'unpaid'`.
- Di Detail Pesanan akan muncul pilihan **Unpaid** dan **Paid** untuk Admin maupun Sales.
- Perubahan disimpan langsung ke kolom `orders.payment_status` yang sudah ada.
- Struk menampilkan status pembayaran aktual (`UNPAID` atau `PAID`). Jika belum ada nilai, struk menampilkan `UNPAID`.
- Tidak diperlukan tabel atau kolom baru.

## Perbaikan Edge Function
File: `supabase/functions/admin-manage-sales/index.ts`

CORS sekarang mengizinkan header Supabase client yang digunakan browser dan mengembalikan pesan jika secrets wajib belum tersedia. Frontend juga menampilkan pesan error respons function dan petunjuk diagnostik.

### Langkah deploy
Jalankan dari folder project yang memiliki folder `supabase/functions/admin-manage-sales`:

```bash
supabase login
supabase link --project-ref PROJECT_REF_KAMU
supabase functions deploy admin-manage-sales
```

Pastikan project ref yang di-link sama dengan project URL pada file `.env` frontend (`VITE_SUPABASE_URL`). Jangan pernah memasukkan `service_role` key ke `.env` frontend.

Di Supabase Dashboard:
1. Buka **Edge Functions** dan pastikan `admin-manage-sales` berstatus deployed.
2. Buka function tersebut, lalu periksa **Logs** saat mencoba membuat akun Sales.
3. Pastikan secrets function tersedia: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`. Jangan membagikan service role key.
4. Pastikan akun yang sedang login mempunyai `profiles.role = 'admin'` dan `profiles.is_active = true`.
5. Pastikan `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` mengarah ke project yang sama, kemudian redeploy frontend bila `.env` berubah.

Jika browser masih menampilkan `Failed to send a request to the Edge Function`, penyebab paling umum adalah function belum ter-deploy / project ref berbeda, URL atau anon key salah, atau request preflight CORS masih gagal. Lihat tab **Network** di browser Developer Tools: request `OPTIONS` dan `POST` ke `/functions/v1/admin-manage-sales`, serta log function pada waktu yang sama. Status 401/403/400/500 akan memberikan petunjuk lebih spesifik.

## Validasi enum payment_status (opsional)
Jalankan di Supabase SQL Editor untuk memastikan enum mendukung dua nilai yang dipakai aplikasi:

```sql
select unnest(enum_range(null::public.payment_status)) as payment_status_value;
```

Hasilnya harus memuat `unpaid` dan `paid`. Jika type enum di project diberi schema/nama berbeda, sesuaikan query dengan nama type aktual.

## SQL permission yang perlu dijalankan
Jalankan file `SUPABASE_PAYMENT_STATUS_PERMISSION.sql` di Supabase SQL Editor agar role `authenticated` memiliki privilege kolom `payment_status`. Kebijakan RLS `orders` yang sudah ada tetap berlaku dan membatasi baris yang dapat diubah.

## Revisi POS Kopdes Merah Putih

Perubahan pada revisi ini:
- Tema antarmuka diubah dari pink menjadi merah Kopdes Merah Putih.
- Menu Sales mendapatkan **Penghasilan Saya**, rekap pembayaran harian, kalender tanggal, riwayat, dan **Close Shift**.
- Saat pesanan Sales berada di **Dalam Proses**, kasir mengisi uang yang diterima. Kembalian dihitung otomatis. Status tidak dapat dipindah ke **Pesanan Selesai** sebelum uang mencukupi.
- Saat selesai, aplikasi menyimpan transaksi tunai ke `payments`, mengatur `payment_status` menjadi `paid`, dan mengunci perpindahan kembali ke Pre-order/Dalam Proses.
- Struk tersedia sebagai dua file PNG: **R Sales & Inventory** dan **Kopdes Merah Putih**. Keduanya memakai susunan informasi dan lebar struk thermal yang sama.
- Riwayat Pesanan Selesai menampilkan lima data pertama dan tombol **Lihat lainnya**.
- Profit Penjualan mendapat filter **Hari ini** dan kartu **Selisih Penjualan - HPP**.
- Admin mendapat **Dashboard Penjualan** berisi produk terlaris, tren omzet harian, dan rekap harian.

### SQL wajib untuk fitur POS dan Close Shift

Jalankan `SUPABASE_SALES_SHIFT_CLOSING.sql` satu kali di Supabase SQL Editor. SQL ini membuat tabel `sales_shift_closings` dan policy akses untuk pembayaran/riwayat shift. Pastikan juga SQL permission pembayaran dari revisi sebelumnya sudah dijalankan.

### Catatan

- Penghasilan dihitung dari `payments.amount` (nilai transaksi), bukan `received_amount` (uang fisik yang diserahkan pelanggan); `change_amount` adalah kembalian.
- Fitur tutup shift menyimpan kekurangan yang diinput ketika kasir menjawab **Tidak**.
- Jika tabel `payments` atau policy RLS project berbeda dari skema yang dikirim, sesuaikan policy migrasi sebelum digunakan.

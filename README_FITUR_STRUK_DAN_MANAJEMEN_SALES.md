# RichGirl - fitur struk & manajemen akun Sales

## Fitur yang ditambahkan
- Tombol **Download Struk** hanya tampil pada pesanan berstatus `completed` / Pesanan Selesai.
- Tombol ada di atas **Lihat / Edit Detail** untuk Sales dan di bawahnya untuk Admin.
- Struk hitam-putih dengan format thermal, identitas `R RichGirl SALES & INVENTORY`, invoice, tanggal selesai, pelanggan, Sales, daftar barang, qty, harga, subtotal, dan grand total.
- Tombol membuka dialog cetak browser. Pilih **Save as PDF / Simpan sebagai PDF** untuk mengunduh struk.
- Manajemen Sales: tambah akun Auth + profil, edit profil, ganti password, dan hapus akun Auth.

## Penting: deploy Edge Function (wajib untuk manajemen akun)
Pembuatan/penghapusan akun dan reset password menggunakan Supabase Auth Admin API. Service role key tidak boleh diletakkan di frontend.

1. Buka folder project melalui terminal dan login/link Supabase CLI ke project yang sama.
2. Deploy function:
   ```bash
   supabase functions deploy admin-manage-sales
   ```
3. Pastikan secrets project tersedia (Supabase biasanya menyediakan `SUPABASE_URL`, `SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY` otomatis pada Edge Functions). Jika belum, atur di Dashboard > Edge Functions > Secrets. Jangan pernah memasukkan service role key ke `.env` Vite atau file frontend.
4. Pastikan akun Admin sudah memiliki `profiles.role = 'admin'` dan `profiles.is_active = true`.
5. Setelah deploy, login sebagai Admin dan coba buat akun Sales percobaan.

Function akan memverifikasi JWT pemanggil dan memastikan profil pemanggil adalah Admin aktif sebelum menjalankan operasi Auth Admin. Profil Sales dibuat/diubah di tabel `profiles`, dengan `role` selalu dipaksa menjadi `sales`.

## Catatan struk
Struk memakai data `orders`, relasi `sales`, `order_items`, dan `order_status_history` yang sudah digunakan oleh halaman pesanan. Tidak ada kolom transaksi baru yang ditambahkan. Untuk mengunduh sebagai PDF, pilih Save as PDF pada dialog print browser. Ukuran cetak diatur untuk kertas thermal 80 mm.

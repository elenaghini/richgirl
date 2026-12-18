# RichGirl - Perbaikan koneksi Supabase

## 1. Buat file `.env`
File `.env` harus berada di folder utama project, satu tingkat dengan `package.json`.
Salin `.env.example`, lalu ubah nama salinan menjadi `.env`.

Isi:
- `VITE_SUPABASE_URL`: URL project Supabase
- `VITE_SUPABASE_ANON_KEY`: publishable key (atau anon key lama)

Ambil dari Supabase Dashboard > Project Settings > API.

**Jangan gunakan `service_role` atau secret key di frontend.**

## 2. Jalankan project
Di Command Prompt, masuk ke folder project:
```bash
npm install
npm run dev
```
Jika server Vite sudah berjalan ketika `.env` dibuat/diubah, hentikan dengan `Ctrl + C` lalu jalankan `npm run dev` kembali.

## 3. Struktur profil yang diharapkan
Kode login membaca tabel `profiles` dengan kolom:
- `id` (UUID, sama dengan `auth.users.id`)
- `role` (nilai `admin` atau `sales`)
- `is_active` (boolean; akun aktif biasanya `true`)

Jika nama/struktur kolom di database berbeda, sesuaikan query di `src/App.jsx`.

## 4. Keamanan
Jangan commit file `.env` ke GitHub. File `.env.example` boleh dibagikan, tetapi harus berisi placeholder, bukan key asli.

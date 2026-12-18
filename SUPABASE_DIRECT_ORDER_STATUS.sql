-- Jalankan file ini terlebih dahulu di Supabase SQL Editor.
-- Menambahkan status processing jika belum ada; tidak menghapus status lama.
ALTER TYPE public.order_status ADD VALUE IF NOT EXISTS 'processing';

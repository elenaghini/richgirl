-- RichGirl: pemeriksaan struktur Manajemen Produk.
-- Struktur tabel products dan policies sudah disediakan di proyek Supabase.
-- Script ini hanya membaca metadata dan TIDAK mengubah tabel, data, policy, atau Storage.

SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('products', 'categories', 'payments')
ORDER BY table_name, ordinal_position;

SELECT tablename, policyname, cmd, roles, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('products', 'payments')
ORDER BY tablename, policyname;

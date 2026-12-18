-- Jalankan di Supabase SQL Editor untuk memperbaiki permission denied pada dashboard Admin.
-- Hanya Admin yang lolos public.is_admin() dapat membaca pengeluaran.
GRANT SELECT ON TABLE public.expenses TO authenticated;

DROP POLICY IF EXISTS "expenses admin read" ON public.expenses;
CREATE POLICY "expenses admin read"
ON public.expenses
FOR SELECT
TO authenticated
USING (public.is_admin());

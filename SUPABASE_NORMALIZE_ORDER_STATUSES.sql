-- Jalankan TERPISAH setelah SUPABASE_RICHGIRL_REVISION.sql berhasil di-commit.
-- Menyamakan status lama dengan empat status operasional yang dipakai UI.
update public.orders set status = 'pre_order'::public.order_status
where status::text in ('pending','draft');

update public.orders set status = 'processing'::public.order_status
where status::text in ('approved','shipped');

update public.orders set status = 'cancelled'::public.order_status
where status::text = 'rejected';

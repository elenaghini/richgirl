-- RichGirl POS: catatan penutupan shift sales
-- Jalankan satu kali di Supabase SQL Editor.
create table if not exists public.sales_shift_closings (
  id uuid primary key default gen_random_uuid(),
  sales_id uuid not null references public.profiles(id) on delete cascade,
  work_date date not null default current_date,
  expected_amount numeric not null default 0 check (expected_amount >= 0),
  shortage_amount numeric not null default 0 check (shortage_amount >= 0),
  available_amount numeric not null default 0 check (available_amount >= 0),
  confirmed_available boolean not null default false,
  closed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (sales_id, work_date)
);
alter table public.sales_shift_closings enable row level security;
drop policy if exists "Sales read own shift closings" on public.sales_shift_closings;
create policy "Sales read own shift closings" on public.sales_shift_closings
for select to authenticated using (sales_id = auth.uid());
drop policy if exists "Sales create own shift closings" on public.sales_shift_closings;
create policy "Sales create own shift closings" on public.sales_shift_closings
for insert to authenticated with check (sales_id = auth.uid());
drop policy if exists "Admin read all shift closings" on public.sales_shift_closings;
create policy "Admin read all shift closings" on public.sales_shift_closings
for select to authenticated using (exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin' and p.is_active=true));
-- Pembayaran kasir harus dapat direkam oleh sales untuk pesanan miliknya.
drop policy if exists "Sales insert own order payments" on public.payments;
create policy "Sales insert own order payments" on public.payments
for insert to authenticated with check (
  created_by = auth.uid() and exists(select 1 from public.orders o where o.id=order_id and o.sales_id=auth.uid())
);
drop policy if exists "Sales read own order payments" on public.payments;
create policy "Sales read own order payments" on public.payments
for select to authenticated using (
  exists(select 1 from public.orders o where o.id=order_id and o.sales_id=auth.uid())
);
-- Mengizinkan rollback payment yang baru dibuat jika perubahan status pesanan gagal.
drop policy if exists "Sales rollback own pending order payment" on public.payments;
create policy "Sales rollback own pending order payment" on public.payments
for delete to authenticated using (
  created_by = auth.uid() and exists(
    select 1 from public.orders o where o.id=order_id and o.sales_id=auth.uid() and o.status <> 'completed'
  )
);

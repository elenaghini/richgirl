-- RichGirl POS: pembayaran harus disimpan sebelum pesanan dapat diselesaikan.
-- Jalankan satu kali di Supabase SQL Editor sebagai project owner.

grant select, insert on public.payments to authenticated;
grant update (payment_status, payment_method, updated_at) on public.orders to authenticated;

-- Sales hanya dapat menyimpan pembayaran untuk pesanan miliknya.
drop policy if exists "Sales insert own order payments" on public.payments;
create policy "Sales insert own order payments"
on public.payments for insert to authenticated
with check (
  created_by = auth.uid()
  and exists (
    select 1 from public.orders o
    where o.id = order_id and o.sales_id = auth.uid()
  )
);

-- Admin dapat melihat seluruh pembayaran agar struk dan laporan lengkap.
drop policy if exists "Admin read all order payments" on public.payments;
create policy "Admin read all order payments"
on public.payments for select to authenticated
using (
  exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin' and p.is_active = true
  )
);

-- Admin dapat mencatat pembayaran untuk pesanan mana pun.
drop policy if exists "Admin insert order payments" on public.payments;
create policy "Admin insert order payments"
on public.payments for insert to authenticated
with check (
  created_by = auth.uid()
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'admin' and p.is_active = true
  )
);

-- Pastikan status completed tidak bisa disetel sebelum pembayaran tersimpan.
create or replace function public.richgirl_require_payment_before_completed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status::text = 'completed'
     and old.status::text <> 'completed'
     and not exists (
       select 1
       from public.payments p
       where p.order_id = new.id
         and p.amount >= new.total_amount
         and coalesce(p.received_amount, 0) >= new.total_amount
     )
  then
    raise exception 'Simpan pembayaran terlebih dahulu sebelum menyelesaikan pesanan.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_richgirl_require_payment_before_completed on public.orders;
create trigger trg_richgirl_require_payment_before_completed
before update of status on public.orders
for each row
execute function public.richgirl_require_payment_before_completed();

select
  has_table_privilege('authenticated', 'public.payments', 'INSERT') as payments_insert,
  has_column_privilege('authenticated', 'public.orders', 'payment_method', 'UPDATE') as payment_method_update,
  has_column_privilege('authenticated', 'public.orders', 'payment_status', 'UPDATE') as payment_status_update;

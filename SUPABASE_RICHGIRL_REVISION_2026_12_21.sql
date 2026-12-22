-- RichGirl POS revision 2026-12-21
-- Backup first, then run in Supabase SQL Editor.
-- Cancelled orders are excluded from income/profit; payments are removed on cancellation.
create or replace function public.richgirl_update_order_status(
 p_order_id uuid, p_new_status public.order_status, p_note text default null
) returns void language plpgsql security definer set search_path=public,auth as $$
declare v_user uuid:=auth.uid(); v_role text; v_order public.orders%rowtype;
begin
 if v_user is null then raise exception 'Sesi login tidak ditemukan.'; end if;
 select role::text into v_role from public.profiles where id=v_user and is_active=true;
 select * into v_order from public.orders where id=p_order_id for update;
 if not found then raise exception 'Pesanan tidak ditemukan.'; end if;
 if v_role='sales' and v_order.sales_id<>v_user then raise exception 'Anda tidak memiliki akses ke pesanan ini.'; end if;
 if v_role not in ('admin','sales') then raise exception 'Tidak memiliki izin.'; end if;
 if v_order.status::text='cancelled' then raise exception 'Pesanan yang sudah dibatalkan bersifat final.'; end if;
 if p_new_status::text not in ('pre_order','processing','completed','cancelled') then raise exception 'Status tujuan tidak didukung.'; end if;
 if p_new_status::text='cancelled' then
  if coalesce(trim(p_note),'')='' then raise exception 'Catatan pembatalan wajib diisi.'; end if;
  if v_role='sales' and v_order.status::text='completed' then raise exception 'Sales tidak dapat membatalkan pesanan selesai.'; end if;
 end if;
 if p_new_status::text='completed' and not exists(select 1 from public.payments p where p.order_id=p_order_id and p.amount>=v_order.total_amount) then
  raise exception 'Pembayaran belum lunas.';
 end if;
 update public.orders set status=p_new_status,updated_at=now(),
  approved_at=case when p_new_status::text='completed' then coalesce(approved_at,now()) else approved_at end
 where id=p_order_id;
 insert into public.order_status_history(order_id,old_status,new_status,note,changed_by)
 values(p_order_id,v_order.status,p_new_status,p_note,v_user);
 if p_new_status::text='cancelled' then
  -- Hapus pembayaran agar tidak tercatat sebagai penerimaan/omzet.
  delete from public.payments where order_id=p_order_id;
 end if;
end; $$;

create or replace function public.richgirl_admin_delete_order(p_order_id uuid)
returns void language plpgsql security definer set search_path=public,auth as $$
declare v_order public.orders%rowtype;
begin
 if not public.is_admin() then raise exception 'Hanya Admin yang dapat menghapus pesanan.'; end if;
 select * into v_order from public.orders where id=p_order_id for update;
 if not found then raise exception 'Pesanan tidak ditemukan.'; end if;
 if v_order.status::text<>'cancelled' then raise exception 'Admin hanya dapat menghapus pesanan berstatus Dibatalkan.'; end if;
 insert into public.activity_logs(actor_id,action,entity_type,entity_id,details)
 values(auth.uid(),'delete_cancelled_order','order',v_order.id,jsonb_build_object('order_number',v_order.order_number,'customer_name',v_order.customer_name));
 delete from public.payments where order_id=p_order_id;
 delete from public.order_item_costs where order_item_id in (select id from public.order_items where order_id=p_order_id);
 delete from public.order_items where order_id=p_order_id;
 delete from public.order_status_history where order_id=p_order_id;
 delete from public.orders where id=p_order_id;
end; $$;

create table if not exists public.cash_entries(
 id uuid primary key default gen_random_uuid(),
 entry_date date not null default current_date,
 description text not null,
 amount numeric not null check(amount>0),
 created_by uuid default auth.uid() references public.profiles(id),
 created_at timestamptz not null default now()
);
alter table public.cash_entries enable row level security;
drop policy if exists "Admin read cash entries" on public.cash_entries;
create policy "Admin read cash entries" on public.cash_entries for select to authenticated
 using(exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin' and p.is_active=true));
drop policy if exists "Admin insert cash entries" on public.cash_entries;
create policy "Admin insert cash entries" on public.cash_entries for insert to authenticated
 with check(exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin' and p.is_active=true) and created_by=auth.uid());
drop policy if exists "Admin update cash entries" on public.cash_entries;
create policy "Admin update cash entries" on public.cash_entries for update to authenticated
 using(exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin' and p.is_active=true))
 with check(exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin' and p.is_active=true));
drop policy if exists "Admin delete cash entries" on public.cash_entries;
create policy "Admin delete cash entries" on public.cash_entries for delete to authenticated
 using(exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin' and p.is_active=true));

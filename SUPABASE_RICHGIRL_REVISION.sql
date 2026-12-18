-- MIGRASI RICHGIRL: keranjang/pelanggan, harga beli, status, dan laba.
-- Backup database sebelum menjalankan. Jalankan melalui Supabase SQL Editor.

alter table public.profiles add column if not exists username text;
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists updated_at timestamptz not null default now();

alter table public.products add column if not exists purchase_price_pcs numeric not null default 0 check (purchase_price_pcs >= 0);

alter table public.customers add column if not exists owner_name text;
alter table public.customers add column if not exists district text;
alter table public.customers add column if not exists village text;

alter type public.order_status add value if not exists 'pre_order';
alter type public.order_status add value if not exists 'completed';
alter type public.order_status add value if not exists 'cancelled';

-- Tambahkan index pencarian customer dan laporan.
create index if not exists idx_customers_created_by_name on public.customers(created_by,lower(name));
create index if not exists idx_orders_status_created_at on public.orders(status,created_at);
create index if not exists idx_orders_sales_created_at on public.orders(sales_id,created_at);

-- Fungsi finalisasi pesanan didefinisikan satu kali di bagian bawah file.

-- Stok direservasi saat Sales checkout oleh RPC create_sales_order.
-- Trigger ini menyinkronkan stok/HPP saat item pesanan diubah atau dihapus.
create or replace function public.richgirl_sync_order_item_stock()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_cost numeric;
begin
  if TG_OP='UPDATE' then
    select unit_cost_pcs into v_cost from public.order_item_costs where order_item_id=OLD.id;
    if not found then return NEW; end if;
    if NEW.qty_pcs > OLD.qty_pcs then
      update public.products set stock_pcs=stock_pcs-(NEW.qty_pcs-OLD.qty_pcs),updated_at=now()
       where id=NEW.product_id and stock_pcs >= (NEW.qty_pcs-OLD.qty_pcs);
      if not found then raise exception 'Stok tidak mencukupi untuk menambah jumlah item.'; end if;
      insert into public.stock_movements(product_id,movement_type,qty_pcs,note,reference_id,created_by)
       values(NEW.product_id,'out',NEW.qty_pcs-OLD.qty_pcs,'Penyesuaian jumlah item pesanan',NEW.order_id,auth.uid());
    elsif NEW.qty_pcs < OLD.qty_pcs then
      update public.products set stock_pcs=stock_pcs+(OLD.qty_pcs-NEW.qty_pcs),updated_at=now() where id=NEW.product_id;
      insert into public.stock_movements(product_id,movement_type,qty_pcs,note,reference_id,created_by)
       values(NEW.product_id,'return',OLD.qty_pcs-NEW.qty_pcs,'Pengurangan jumlah item pesanan',NEW.order_id,auth.uid());
    end if;
    update public.order_item_costs set total_cogs=coalesce(v_cost,0)*NEW.qty_pcs where order_item_id=NEW.id;
    return NEW;
  elsif TG_OP='DELETE' then
    select unit_cost_pcs into v_cost from public.order_item_costs where order_item_id=OLD.id;
    if found then
      update public.products set stock_pcs=stock_pcs+OLD.qty_pcs,updated_at=now() where id=OLD.product_id;
      insert into public.stock_movements(product_id,movement_type,qty_pcs,note,reference_id,created_by)
       values(OLD.product_id,'return',OLD.qty_pcs,'Stok dikembalikan karena item pesanan dihapus',OLD.order_id,auth.uid());
      delete from public.order_item_costs where order_item_id=OLD.id;
    end if;
    return OLD;
  end if;
  return null;
end; $$;

drop trigger if exists trg_richgirl_sync_order_item_stock on public.order_items;
create trigger trg_richgirl_sync_order_item_stock
before update of qty_pcs or delete on public.order_items
for each row execute function public.richgirl_sync_order_item_stock();

-- Batalkan pesanan mengembalikan stok yang sebelumnya sudah direservasi saat checkout.
create or replace function public.richgirl_finalize_order_stock()
returns trigger language plpgsql security definer set search_path=public as $$
declare it record; v_old_status text;
begin
  v_old_status := OLD.status::text;
  if NEW.status::text='completed' and v_old_status is distinct from 'completed' then
    for it in select oi.id,oi.product_id,oi.qty_pcs,p.purchase_price_pcs
      from public.order_items oi join public.products p on p.id=oi.product_id
      where oi.order_id=NEW.id
    loop
      if exists(select 1 from public.order_item_costs where order_item_id=it.id) then continue; end if;
      update public.products set stock_pcs=stock_pcs-it.qty_pcs,updated_at=now()
       where id=it.product_id and stock_pcs>=it.qty_pcs;
      if not found then raise exception 'Stok tidak mencukupi untuk menyelesaikan pesanan.'; end if;
      insert into public.order_item_costs(order_item_id,unit_cost_pcs,total_cogs)
       values(it.id,coalesce(it.purchase_price_pcs,0),coalesce(it.purchase_price_pcs,0)*it.qty_pcs);
    end loop;
    NEW.approved_at:=coalesce(NEW.approved_at,now());
  elsif NEW.status::text='cancelled' and v_old_status<>'cancelled' then
    for it in select oi.id,oi.product_id,oi.qty_pcs from public.order_items oi where oi.order_id=NEW.id
    loop
      if exists(select 1 from public.order_item_costs where order_item_id=it.id) then
        update public.products set stock_pcs=stock_pcs+it.qty_pcs,updated_at=now() where id=it.product_id;
        insert into public.stock_movements(product_id,movement_type,qty_pcs,note,reference_id,created_by)
         values(it.product_id,'return',it.qty_pcs,'Stok dikembalikan karena pesanan dibatalkan',NEW.id,auth.uid());
        delete from public.order_item_costs where order_item_id=it.id;
      end if;
    end loop;
  end if;
  return NEW;
end; $$;

drop trigger if exists trg_richgirl_finalize_order_stock on public.orders;
create trigger trg_richgirl_finalize_order_stock
before update of status on public.orders
for each row execute function public.richgirl_finalize_order_stock();

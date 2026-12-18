-- RichGirl: perbaikan banyak item checkout, status pesanan, stok, dan audit aktivitas.
-- Backup database terlebih dahulu. Jalankan setelah SUPABASE_RICHGIRL_REVISION.sql
-- dan SUPABASE_CREATE_ORDER_RPC.sql.

-- 1) Checkout menerima daftar item JSONB tanpa batas jumlah baris item dari sisi aplikasi.
-- Fungsi create_sales_order yang sudah ada memang memproses p_items dengan loop;
-- definisi ini mempertahankan perilaku tersebut dan menambahkan validasi item yang jelas.
create or replace function public.create_sales_order(
  p_customer_name text,
  p_customer_phone text default null,
  p_customer_address text default null,
  p_note text default null,
  p_items jsonb default '[]'::jsonb,
  p_customer_id uuid default null,
  p_customer_owner_name text default null,
  p_customer_district text default null,
  p_customer_village text default null
)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare
  v_user_id uuid:=auth.uid(); v_role text; v_customer_id uuid; v_order public.orders%rowtype;
  v_product public.products%rowtype; v_item jsonb; v_unit text; v_qty integer;
  v_qty_pcs integer; v_unit_price numeric; v_subtotal numeric; v_total numeric:=0;
  v_order_number text; v_order_item_id uuid; v_items_count integer:=0;
begin
  if v_user_id is null then raise exception 'Sesi login tidak ditemukan. Silakan login ulang.'; end if;
  select role::text into v_role from public.profiles where id=v_user_id and is_active=true;
  if v_role not in ('admin','sales') or v_role is null then raise exception 'Akun tidak aktif atau tidak memiliki akses membuat pesanan.'; end if;
  if coalesce(trim(p_customer_name),'')='' then raise exception 'Nama pelanggan wajib diisi.'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'Format keranjang pesanan tidak valid.'; end if;
  if jsonb_array_length(p_items)=0 then raise exception 'Keranjang kosong. Tambahkan minimal satu produk.'; end if;

  if p_customer_id is not null then
    select id into v_customer_id from public.customers where id=p_customer_id and created_by=v_user_id;
    if v_customer_id is null then raise exception 'Pelanggan tidak ditemukan atau bukan milik akun Sales ini.'; end if;
  else
    select id into v_customer_id from public.customers
     where created_by=v_user_id and lower(trim(name))=lower(trim(p_customer_name))
       and coalesce(phone,'')=coalesce(nullif(trim(p_customer_phone),''),'')
     order by created_at desc limit 1;
  end if;
  if v_customer_id is null then
    insert into public.customers(name,owner_name,phone,address,district,village,created_by)
    values(trim(p_customer_name),nullif(trim(p_customer_owner_name),''),nullif(trim(p_customer_phone),''),nullif(trim(p_customer_address),''),nullif(trim(p_customer_district),''),nullif(trim(p_customer_village),''),v_user_id)
    returning id into v_customer_id;
  else
    update public.customers set address=coalesce(nullif(trim(p_customer_address),''),address),updated_at=now() where id=v_customer_id;
  end if;

  v_order_number:='RG-'||to_char(now(),'YYYYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
  insert into public.orders(order_number,sales_id,customer_id,customer_name,customer_phone,customer_address,total_amount,payment_method,status,note)
  values(v_order_number,v_user_id,v_customer_id,trim(p_customer_name),nullif(trim(p_customer_phone),''),nullif(trim(p_customer_address),''),0,'unpaid','pre_order'::public.order_status,nullif(trim(p_note),''))
  returning * into v_order;

  -- Tidak ada batas jumlah produk/baris pada loop ini.
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_items_count:=v_items_count+1;
    if coalesce(v_item->>'product_id','')='' then raise exception 'Item ke-% tidak memiliki product_id.',v_items_count; end if;
    if coalesce(v_item->>'quantity','') !~ '^[0-9]+$' then raise exception 'Jumlah item ke-% tidak valid.',v_items_count; end if;
    v_unit:=lower(coalesce(v_item->>'unit','pcs')); v_qty:=(v_item->>'quantity')::integer;
    if v_unit not in ('pcs','carton') then raise exception 'Satuan item ke-% harus pcs atau carton.',v_items_count; end if;
    if v_qty<=0 then raise exception 'Jumlah item ke-% harus lebih dari nol.',v_items_count; end if;
    select * into v_product from public.products where id=(v_item->>'product_id')::uuid and is_active=true for update;
    if not found then raise exception 'Produk pada item ke-% tidak ditemukan atau nonaktif.',v_items_count; end if;
    if v_unit='carton' then
      if coalesce(v_product.selling_price_carton,0)<=0 or coalesce(v_product.carton_qty,0)<=0 then raise exception 'Harga/isi karton produk % belum diatur.',v_product.name; end if;
      v_qty_pcs:=v_qty*v_product.carton_qty; v_unit_price:=v_product.selling_price_carton;
    else v_qty_pcs:=v_qty; v_unit_price:=v_product.selling_price_pcs; end if;
    if coalesce(v_product.stock_pcs,0)<v_qty_pcs then raise exception 'Stok % tidak cukup. Tersedia % pcs, dibutuhkan % pcs.',v_product.name,v_product.stock_pcs,v_qty_pcs; end if;
    v_subtotal:=v_qty*v_unit_price;
    insert into public.order_items(order_id,product_id,product_name,unit,quantity,qty_pcs,unit_price,subtotal)
    values(v_order.id,v_product.id,v_product.name,v_unit,v_qty,v_qty_pcs,v_unit_price,v_subtotal) returning id into v_order_item_id;
    update public.products set stock_pcs=stock_pcs-v_qty_pcs,updated_at=now() where id=v_product.id;
    insert into public.order_item_costs(order_item_id,unit_cost_pcs,total_cogs)
    values(v_order_item_id,coalesce(v_product.purchase_price_pcs,0),coalesce(v_product.purchase_price_pcs,0)*v_qty_pcs);
    insert into public.stock_movements(product_id,movement_type,qty_pcs,note,reference_id,created_by)
    values(v_product.id,'out',v_qty_pcs,'Stok keluar saat checkout pesanan',v_order.id,v_user_id);
    v_total:=v_total+v_subtotal;
  end loop;
  update public.orders set total_amount=v_total,updated_at=now() where id=v_order.id;
  insert into public.order_status_history(order_id,old_status,new_status,note,changed_by)
  values(v_order.id,null,v_order.status,'Pesanan dibuat.',v_user_id);
  insert into public.activity_logs(actor_id,action,entity_type,entity_id,details)
  values(v_user_id,'create_order','order',v_order.id,jsonb_build_object('order_number',v_order_number,'customer_name',p_customer_name,'total_amount',v_total,'items_count',v_items_count));
  return jsonb_build_object('id',v_order.id,'order_number',v_order_number,'total_amount',v_total,'items_count',v_items_count,'status',v_order.status);
end; $$;

-- 2) RPC aman untuk perubahan status. Catatan pembatalan masuk ke status history,
-- tidak menimpa Catatan pesanan yang diisi saat checkout.
create or replace function public.richgirl_update_order_status(p_order_id uuid,p_new_status public.order_status,p_note text default null)
returns void language plpgsql security definer set search_path=public,auth as $$
declare v_user uuid:=auth.uid(); v_role text; v_order public.orders%rowtype;
begin
 if v_user is null then raise exception 'Sesi login tidak ditemukan.'; end if;
 select role::text into v_role from public.profiles where id=v_user and is_active=true;
 select * into v_order from public.orders where id=p_order_id for update;
 if not found then raise exception 'Pesanan tidak ditemukan.'; end if;
 if v_role='sales' and v_order.sales_id<>v_user then raise exception 'Anda tidak memiliki akses ke pesanan ini.'; end if;
 if v_role not in ('admin','sales') then raise exception 'Tidak memiliki izin.'; end if;
 if v_order.status::text='cancelled' then raise exception 'Pesanan yang sudah dibatalkan bersifat final dan tidak dapat diubah.'; end if;
 if p_new_status::text not in ('pre_order','processing','completed','cancelled') then raise exception 'Status tujuan tidak didukung.'; end if;
 if p_new_status::text='cancelled' then
   if coalesce(trim(p_note),'')='' then raise exception 'Catatan pembatalan wajib diisi.'; end if;
   if v_role='sales' and v_order.status::text='completed' then raise exception 'Sales tidak dapat membatalkan pesanan yang sudah selesai. Hubungi Admin.'; end if;
 end if;
 update public.orders set status=p_new_status,updated_at=now() where id=p_order_id;
 insert into public.order_status_history(order_id,old_status,new_status,note,changed_by)
 values(p_order_id,v_order.status,p_new_status,case when p_new_status::text='cancelled' then trim(p_note) else null end,v_user);
 insert into public.activity_logs(actor_id,action,entity_type,entity_id,details)
 values(v_user,'update_order_status','order',p_order_id,jsonb_build_object('order_number',v_order.order_number,'customer_name',v_order.customer_name,'old_status',v_order.status::text,'new_status',p_new_status::text,'note',nullif(trim(p_note),'')));
end; $$;

-- 3) Tambah produk pada pesanan aktif. Harga beli/HPP disimpan sebagai snapshot.
create or replace function public.richgirl_add_order_item(p_order_id uuid,p_product_id uuid,p_quantity integer,p_unit text default 'pcs')
returns void language plpgsql security definer set search_path=public,auth as $$
declare v_user uuid:=auth.uid(); v_role text; v_order public.orders%rowtype; v_product public.products%rowtype; v_item_id uuid; v_qty_pcs integer; v_price numeric; v_subtotal numeric;
begin
 if v_user is null then raise exception 'Sesi login tidak ditemukan.'; end if;
 select role::text into v_role from public.profiles where id=v_user and is_active=true;
 select * into v_order from public.orders where id=p_order_id for update;
 if not found then raise exception 'Pesanan tidak ditemukan.'; end if;
 if v_role='sales' and v_order.sales_id<>v_user then raise exception 'Tidak memiliki akses ke pesanan ini.'; end if;
 if v_role not in ('admin','sales') then raise exception 'Tidak memiliki izin.'; end if;
 if v_order.status::text not in ('pre_order','processing') then raise exception 'Barang hanya dapat ditambah pada Pre-order atau Dalam Proses.'; end if;
 if p_quantity is null or p_quantity<=0 then raise exception 'Jumlah harus lebih dari nol.'; end if;
 if lower(p_unit)<>'pcs' then raise exception 'Penambahan item dari detail pesanan saat ini menggunakan satuan pcs.'; end if;
 select * into v_product from public.products where id=p_product_id and is_active=true for update;
 if not found then raise exception 'Produk tidak ditemukan atau nonaktif.'; end if;
 if v_product.stock_pcs<p_quantity then raise exception 'Stok % tidak cukup. Tersedia % pcs.',v_product.name,v_product.stock_pcs; end if;
 v_qty_pcs:=p_quantity;v_price:=v_product.selling_price_pcs;v_subtotal:=v_qty_pcs*v_price;
 insert into public.order_items(order_id,product_id,product_name,unit,quantity,qty_pcs,unit_price,subtotal)
 values(p_order_id,v_product.id,v_product.name,'pcs',p_quantity,v_qty_pcs,v_price,v_subtotal) returning id into v_item_id;
 update public.products set stock_pcs=stock_pcs-v_qty_pcs,updated_at=now() where id=v_product.id;
 insert into public.order_item_costs(order_item_id,unit_cost_pcs,total_cogs) values(v_item_id,coalesce(v_product.purchase_price_pcs,0),coalesce(v_product.purchase_price_pcs,0)*v_qty_pcs);
 insert into public.stock_movements(product_id,movement_type,qty_pcs,note,reference_id,created_by) values(v_product.id,'out',v_qty_pcs,'Barang ditambahkan ke pesanan',p_order_id,v_user);
 update public.orders set total_amount=total_amount+v_subtotal,updated_at=now() where id=p_order_id;
 insert into public.activity_logs(actor_id,action,entity_type,entity_id,details)
 values(v_user,'add_order_item','order',p_order_id,jsonb_build_object('order_number',v_order.order_number,'customer_name',v_order.customer_name,'product_name',v_product.name,'quantity',p_quantity,'unit','pcs'));
end; $$;

-- 4) Pencatatan aktivitas dari frontend tanpa memberi hak INSERT langsung ke tabel log.
create or replace function public.richgirl_log_activity(p_action text,p_entity_type text,p_entity_id uuid,p_details jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path=public,auth as $$
declare v_user uuid:=auth.uid();
begin
 if v_user is null then raise exception 'Sesi login tidak ditemukan.'; end if;
 insert into public.activity_logs(actor_id,action,entity_type,entity_id,details)
 values(v_user,p_action,p_entity_type,p_entity_id,coalesce(p_details,'{}'::jsonb));
end; $$;

-- 5) Admin menghapus pesanan. Pesanan selesai dilindungi agar laporan laba tidak rusak.
create or replace function public.richgirl_admin_delete_order(p_order_id uuid)
returns void language plpgsql security definer set search_path=public,auth as $$
declare v_order public.orders%rowtype;
begin
 if not public.is_admin() then raise exception 'Hanya Admin yang dapat menghapus pesanan.'; end if;
 select * into v_order from public.orders where id=p_order_id for update;
 if not found then raise exception 'Pesanan tidak ditemukan.'; end if;
 if v_order.status::text='completed' then raise exception 'Pesanan selesai tidak dapat dihapus karena menjadi dasar laporan penjualan dan laba.'; end if;
 insert into public.activity_logs(actor_id,action,entity_type,entity_id,details)
 values(auth.uid(),'delete_order','order',v_order.id,jsonb_build_object('order_number',v_order.order_number,'customer_name',v_order.customer_name));
 delete from public.order_items where order_id=p_order_id;
 delete from public.order_status_history where order_id=p_order_id;
 delete from public.orders where id=p_order_id;
end; $$;

-- 6) Hak akses: Sales tidak boleh menghapus pesanan. Item hanya dapat diubah pada status aktif.
drop policy if exists "orders sales delete own" on public.orders;
drop policy if exists "orders admin delete" on public.orders;
create policy "orders admin delete" on public.orders for delete to authenticated using (is_admin());
drop policy if exists "orders sales update own" on public.orders;
create policy "orders sales update own" on public.orders for update to authenticated
 using (sales_id=auth.uid() and status::text<>'cancelled')
 with check (sales_id=auth.uid() and status::text<>'cancelled');
drop policy if exists "order items sales update own" on public.order_items;
create policy "order items sales update own" on public.order_items for update to authenticated
 using (exists(select 1 from public.orders o where o.id=order_items.order_id and o.sales_id=auth.uid() and o.status::text in ('pre_order','processing')))
 with check (exists(select 1 from public.orders o where o.id=order_items.order_id and o.sales_id=auth.uid() and o.status::text in ('pre_order','processing')));
drop policy if exists "order items sales delete own" on public.order_items;
create policy "order items sales delete own" on public.order_items for delete to authenticated
 using (exists(select 1 from public.orders o where o.id=order_items.order_id and o.sales_id=auth.uid() and o.status::text in ('pre_order','processing')));

-- Sales tidak mendapat DELETE order; hanya Admin melalui RPC.
revoke delete on public.orders from authenticated;
revoke delete on public.order_status_history from authenticated;
grant select,insert,update on public.order_status_history to authenticated;
grant execute on function public.create_sales_order(text,text,text,text,jsonb,uuid,text,text,text) to authenticated;
grant execute on function public.richgirl_update_order_status(uuid,public.order_status,text) to authenticated;
grant execute on function public.richgirl_add_order_item(uuid,uuid,integer,text) to authenticated;
grant execute on function public.richgirl_log_activity(text,text,uuid,jsonb) to authenticated;
grant execute on function public.richgirl_admin_delete_order(uuid) to authenticated;

-- Verifikasi hak akses penting.
select has_table_privilege('authenticated','public.orders','DELETE') as direct_order_delete_should_be_false,
       has_table_privilege('authenticated','public.order_items','UPDATE') as item_update_table_privilege,
       has_function_privilege('authenticated','public.richgirl_update_order_status(uuid,public.order_status,text)','EXECUTE') as status_rpc_enabled;

-- 7) Proteksi di level database: item hanya bisa ditambah/diubah pada Pre-order
-- atau Dalam Proses. Item Pesanan Selesai tidak dapat diubah, termasuk oleh Admin.
-- Item Dibatalkan boleh dihapus oleh RPC Admin ketika menghapus pesanan, tanpa
-- mengubah stok karena snapshot HPP sudah dihapus saat pembatalan.
create or replace function public.richgirl_guard_order_item_mutation()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_order_id uuid; v_status text;
begin
 v_order_id:=case when TG_OP='DELETE' then OLD.order_id else NEW.order_id end;
 select status::text into v_status from public.orders where id=v_order_id;
 if v_status is null then raise exception 'Pesanan induk tidak ditemukan.'; end if;
 if TG_OP='INSERT' and v_status not in ('pre_order','pending','processing') then
   raise exception 'Barang hanya dapat ditambahkan pada Pre-order atau Dalam Proses.';
 end if;
 if TG_OP='UPDATE' and v_status not in ('pre_order','pending','processing') then
   raise exception 'Isi barang pesanan yang sudah selesai atau dibatalkan terkunci.';
 end if;
 if TG_OP='DELETE' and v_status='completed' then
   raise exception 'Isi barang pesanan selesai tidak dapat dihapus.';
 end if;
 if TG_OP='DELETE' then return OLD; else return NEW; end if;
end; $$;
drop trigger if exists trg_00_richgirl_guard_order_item_mutation on public.order_items;
create trigger trg_00_richgirl_guard_order_item_mutation
before insert or update or delete on public.order_items
for each row execute function public.richgirl_guard_order_item_mutation();

-- Tutup akses eksekusi anonim; hanya sesi authenticated yang dapat memanggil RPC.
revoke all on function public.create_sales_order(text,text,text,text,jsonb,uuid,text,text,text) from public;
revoke all on function public.richgirl_update_order_status(uuid,public.order_status,text) from public;
revoke all on function public.richgirl_add_order_item(uuid,uuid,integer,text) from public;
revoke all on function public.richgirl_log_activity(text,text,uuid,jsonb) from public;
revoke all on function public.richgirl_admin_delete_order(uuid) from public;
grant execute on function public.create_sales_order(text,text,text,text,jsonb,uuid,text,text,text) to authenticated;
grant execute on function public.richgirl_update_order_status(uuid,public.order_status,text) to authenticated;
grant execute on function public.richgirl_add_order_item(uuid,uuid,integer,text) to authenticated;
grant execute on function public.richgirl_log_activity(text,text,uuid,jsonb) to authenticated;
grant execute on function public.richgirl_admin_delete_order(uuid) to authenticated;

grant select on public.activity_logs to authenticated;
revoke all on function public.richgirl_guard_order_item_mutation() from public;

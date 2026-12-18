-- RichGirl: pesanan Sales langsung tercatat tanpa persetujuan Admin.
-- Jalankan setelah SUPABASE_RICHGIRL_REVISION.sql menambahkan label 'pre_order'.
-- Membuat/menemukan customer, orders, order_items, status history, dan activity log.
-- Stok langsung dikurangi saat checkout dan dicatat sebagai HPP snapshot.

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
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_user_id uuid := auth.uid();
  v_role text;
  v_customer_id uuid;
  v_order public.orders%rowtype;
  v_product public.products%rowtype;
  v_item jsonb;
  v_unit text;
  v_qty integer;
  v_qty_pcs integer;
  v_unit_price numeric;
  v_subtotal numeric;
  v_total numeric := 0;
  v_order_number text;
  v_order_item_id uuid;
begin
  if v_user_id is null then
    raise exception 'Sesi login tidak ditemukan. Silakan login ulang.';
  end if;

  select role::text into v_role
  from public.profiles
  where id = v_user_id and is_active = true;

  if v_role is null or v_role not in ('admin','sales') then
    raise exception 'Akun tidak aktif atau tidak memiliki akses membuat pesanan.';
  end if;

  if coalesce(trim(p_customer_name),'') = '' then
    raise exception 'Nama pelanggan wajib diisi.';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Format keranjang pesanan tidak valid.';
  end if;
  if jsonb_array_length(p_items) = 0 then
    raise exception 'Keranjang pesanan masih kosong.';
  end if;

  -- Gunakan customer milik sales yang sama bila nama dan nomor cocok.
  if p_customer_id is not null then
    select id into v_customer_id from public.customers
    where id=p_customer_id and created_by=v_user_id;
    if v_customer_id is null then raise exception 'Pelanggan tidak ditemukan atau bukan milik akun Sales ini.'; end if;
  end if;

  if v_customer_id is null then
  select id into v_customer_id
  from public.customers
  where created_by = v_user_id
    and lower(trim(name)) = lower(trim(p_customer_name))
    and coalesce(phone,'') = coalesce(nullif(trim(p_customer_phone),''),'')
  order by created_at desc
  limit 1;
  end if;

  if v_customer_id is null then
    insert into public.customers(name, owner_name, phone, address, district, village, created_by)
    values(trim(p_customer_name), nullif(trim(p_customer_owner_name),''), nullif(trim(p_customer_phone),''), nullif(trim(p_customer_address),''), nullif(trim(p_customer_district),''), nullif(trim(p_customer_village),''), v_user_id)
    returning id into v_customer_id;
  else
    update public.customers
       set address = coalesce(nullif(trim(p_customer_address),''), address),
           updated_at = now()
     where id = v_customer_id;
  end if;

  v_order_number := 'RG-' || to_char(now(),'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));

  insert into public.orders(
    order_number, sales_id, customer_id, customer_name,
    customer_phone, customer_address, total_amount, payment_method, status, note
  ) values (
    v_order_number, v_user_id, v_customer_id, trim(p_customer_name),
    nullif(trim(p_customer_phone),''), nullif(trim(p_customer_address),''), 0, 'unpaid', 'pre_order'::public.order_status, nullif(trim(p_note),'')
  ) returning * into v_order;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    if coalesce(v_item->>'product_id','') = '' then
      raise exception 'Ada produk tanpa product_id.';
    end if;
    v_unit := lower(coalesce(v_item->>'unit','pcs'));
    v_qty := coalesce((v_item->>'quantity')::integer,0);
    if v_unit not in ('pcs','carton') then
      raise exception 'Satuan produk harus pcs atau carton.';
    end if;
    if v_qty <= 0 then
      raise exception 'Jumlah produk harus lebih dari nol.';
    end if;

    select * into v_product
    from public.products
    where id = (v_item->>'product_id')::uuid and is_active = true
    for update;

    if not found then
      raise exception 'Produk tidak ditemukan atau sedang nonaktif (ID %).', v_item->>'product_id';
    end if;

    if v_unit = 'carton' then
      if coalesce(v_product.selling_price_carton,0) <= 0 then
        raise exception 'Harga karton belum diatur untuk produk %.', v_product.name;
      end if;
      v_qty_pcs := v_qty * v_product.carton_qty;
      v_unit_price := v_product.selling_price_carton;
    else
      v_qty_pcs := v_qty;
      v_unit_price := v_product.selling_price_pcs;
    end if;

    if coalesce(v_product.stock_pcs,0) < v_qty_pcs then
      raise exception 'Stok % tidak mencukupi. Tersedia % pcs, dibutuhkan % pcs.', v_product.name, v_product.stock_pcs, v_qty_pcs;
    end if;

    v_subtotal := v_qty * v_unit_price;
    insert into public.order_items(
      order_id, product_id, product_name, unit, quantity, qty_pcs, unit_price, subtotal
    ) values (
      v_order.id, v_product.id, v_product.name, v_unit, v_qty, v_qty_pcs, v_unit_price, v_subtotal
    ) returning id into v_order_item_id;
    update public.products set stock_pcs=stock_pcs-v_qty_pcs,updated_at=now() where id=v_product.id;
    insert into public.order_item_costs(order_item_id,unit_cost_pcs,total_cogs)
      values(v_order_item_id,coalesce(v_product.purchase_price_pcs,0),coalesce(v_product.purchase_price_pcs,0)*v_qty_pcs);
    insert into public.stock_movements(product_id,movement_type,qty_pcs,note,reference_id,created_by)
      values(v_product.id,'out',v_qty_pcs,'Stok keluar saat Sales checkout',v_order.id,v_user_id);
    v_total := v_total + v_subtotal;
  end loop;

  update public.orders set total_amount = v_total, updated_at = now()
  where id = v_order.id;

  insert into public.order_status_history(order_id, old_status, new_status, note, changed_by)
  values (v_order.id, null, v_order.status, 'Pesanan langsung dibuat oleh Sales tanpa persetujuan Admin.', v_user_id);

  insert into public.activity_logs(actor_id, action, entity_type, entity_id, details)
  values (v_user_id, 'create_order', 'order', v_order.id,
          jsonb_build_object('order_number',v_order_number,'total_amount',v_total,'items_count',jsonb_array_length(p_items)));

  return jsonb_build_object('id',v_order.id,'order_number',v_order_number,'total_amount',v_total,'status',v_order.status);
end;
$$;

revoke all on function public.create_sales_order(text,text,text,text,jsonb,uuid,text,text,text) from public;
grant execute on function public.create_sales_order(text,text,text,text,jsonb,uuid,text,text,text) to authenticated;

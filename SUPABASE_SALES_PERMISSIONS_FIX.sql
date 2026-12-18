-- RICHGIRL: PERBAIKAN HAK AKSES SALES & ADMIN
-- Jalankan sekali di Supabase SQL Editor menggunakan akun pemilik project.
-- Tidak mengubah atau menghapus data pesanan.

grant usage on schema public to authenticated;

-- 1. SALES boleh mengelola pesanan miliknya sendiri; Admin boleh mengelola semua.
grant select, insert, delete on public.orders to authenticated;
grant update (customer_name, customer_phone, customer_address, total_amount,
              status, note, expected_delivery, updated_at)
on public.orders to authenticated;

drop policy if exists "orders sales update own" on public.orders;
create policy "orders sales update own"
on public.orders for update to authenticated
using (sales_id = auth.uid())
with check (sales_id = auth.uid());

drop policy if exists "orders sales delete own" on public.orders;
create policy "orders sales delete own"
on public.orders for delete to authenticated
using (sales_id = auth.uid());

drop policy if exists "orders admin delete" on public.orders;
create policy "orders admin delete"
on public.orders for delete to authenticated
using (is_admin());

-- 2. Sales boleh mengubah/menghapus item hanya dari pesanan miliknya.
grant select, delete on public.order_items to authenticated;
grant update (quantity, qty_pcs, subtotal, unit, unit_price)
on public.order_items to authenticated;

drop policy if exists "order items sales update own" on public.order_items;
create policy "order items sales update own"
on public.order_items for update to authenticated
using (
  exists (
    select 1 from public.orders o
    where o.id = order_items.order_id and o.sales_id = auth.uid()
  )
)
with check (
  exists (
    select 1 from public.orders o
    where o.id = order_items.order_id and o.sales_id = auth.uid()
  )
);

drop policy if exists "order items sales delete own" on public.order_items;
create policy "order items sales delete own"
on public.order_items for delete to authenticated
using (
  exists (
    select 1 from public.orders o
    where o.id = order_items.order_id and o.sales_id = auth.uid()
  )
);

drop policy if exists "order items admin manage" on public.order_items;
create policy "order items admin manage"
on public.order_items for all to authenticated
using (is_admin())
with check (is_admin());

-- 3. Hapus riwayat status hanya saat menghapus pesanan milik sendiri.
grant select, delete on public.order_status_history to authenticated;

drop policy if exists "status history sales delete own" on public.order_status_history;
create policy "status history sales delete own"
on public.order_status_history for delete to authenticated
using (
  exists (
    select 1 from public.orders o
    where o.id = order_status_history.order_id and o.sales_id = auth.uid()
  )
);

drop policy if exists "status history admin delete" on public.order_status_history;
create policy "status history admin delete"
on public.order_status_history for delete to authenticated
using (is_admin());

-- 4. Sales boleh memperbarui profil sendiri, tetapi tidak boleh mengubah role/is_active.
grant update (full_name, username, email, phone, updated_at)
on public.profiles to authenticated;

drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own"
on public.profiles for update to authenticated
using (id = auth.uid())
with check (id = auth.uid());

-- 5. Lengkapi CRUD pelanggan. Baris tetap dibatasi berdasarkan created_by.
grant select, insert, update, delete on public.customers to authenticated;

drop policy if exists "customer delete scoped" on public.customers;
create policy "customer delete scoped"
on public.customers for delete to authenticated
using (is_admin() or created_by = auth.uid());


-- 7. Bersihkan policy duplikat yang tidak menambah hak akses.
-- Policy "profiles self or admin read" sudah mencakup SELECT milik sendiri.
drop policy if exists "User dapat membaca profil sendiri" on public.profiles;
drop policy if exists "profiles_select_own" on public.profiles;

-- Policy "expenses admin only" bertipe ALL, sehingga SELECT sudah tercakup.
drop policy if exists "expenses admin read" on public.expenses;

-- 8. Verifikasi hak akses tabel (hasilnya harus menampilkan true untuk privilege di atas).
select
  has_table_privilege('authenticated', 'public.orders', 'SELECT') as orders_select,
  has_table_privilege('authenticated', 'public.orders', 'INSERT') as orders_insert,
  has_column_privilege('authenticated', 'public.orders', 'status', 'UPDATE') as orders_update_status,
  has_table_privilege('authenticated', 'public.orders', 'DELETE') as orders_delete,
  has_table_privilege('authenticated', 'public.order_items', 'DELETE') as order_items_delete,
  has_column_privilege('authenticated', 'public.profiles', 'full_name', 'UPDATE') as profiles_update_name,
  has_table_privilege('authenticated', 'public.customers', 'DELETE') as customers_delete;

-- RICHGIRL: Supabase Storage untuk foto produk + kategori awal
-- Jalankan sekali di Supabase > SQL Editor.
-- Tidak mengubah struktur tabel products/customers/orders.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images',
  'product-images',
  true,
  5242880,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update
set public = true,
    file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg','image/png','image/webp'];

-- Foto dapat ditampilkan di katalog publik.
drop policy if exists "Product images public read" on storage.objects;
create policy "Product images public read"
on storage.objects for select
to public
using (bucket_id = 'product-images');

-- Hanya admin yang boleh mengunggah, mengganti, atau menghapus foto.
drop policy if exists "Product images admin insert" on storage.objects;
create policy "Product images admin insert"
on storage.objects for insert
to authenticated
with check (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "Product images admin update" on storage.objects;
create policy "Product images admin update"
on storage.objects for update
to authenticated
using (bucket_id = 'product-images' and public.is_admin())
with check (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "Product images admin delete" on storage.objects;
create policy "Product images admin delete"
on storage.objects for delete
to authenticated
using (bucket_id = 'product-images' and public.is_admin());

-- Kategori awal. Bagian ini mendeteksi nama kolom label kategori yang tersedia.
do $$
declare
  label_col text;
  active_col text;
  description_col text;
  category_name text;
  category_names text[] := array[
    'Perawatan & Kecantikan',
    'Sembako',
    'Makanan & Minuman',
    'Kebutuhan Rumah Tangga',
    'Kesehatan',
    'Bayi & Anak',
    'Alat Tulis & Perlengkapan Kantor',
    'Elektronik & Aksesori',
    'Fashion & Aksesori',
    'Lainnya'
  ];
begin
  select column_name into label_col
  from information_schema.columns
  where table_schema='public' and table_name='categories'
    and column_name in ('name','category_name','title','label')
  order by case column_name when 'name' then 1 when 'category_name' then 2 when 'title' then 3 else 4 end
  limit 1;

  select column_name into active_col
  from information_schema.columns
  where table_schema='public' and table_name='categories' and column_name='is_active'
  limit 1;

  select column_name into description_col
  from information_schema.columns
  where table_schema='public' and table_name='categories' and column_name='description'
  limit 1;

  if label_col is null then
    raise notice 'Kategori tidak di-seed: kolom name/category_name/title/label tidak ditemukan. Periksa struktur tabel categories.';
  else
    foreach category_name in array category_names loop
      if active_col is not null and description_col is not null then
        execute format(
          'insert into public.categories (%I,%I,%I) select $1,true,$2 where not exists (select 1 from public.categories where lower(%I)=lower($1))',
          label_col, active_col, description_col, label_col
        ) using category_name, 'Kategori produk '||category_name;
      elsif active_col is not null then
        execute format(
          'insert into public.categories (%I,%I) select $1,true where not exists (select 1 from public.categories where lower(%I)=lower($1))',
          label_col, active_col, label_col
        ) using category_name;
      elsif description_col is not null then
        execute format(
          'insert into public.categories (%I,%I) select $1,$2 where not exists (select 1 from public.categories where lower(%I)=lower($1))',
          label_col, description_col, label_col
        ) using category_name, 'Kategori produk '||category_name;
      else
        execute format(
          'insert into public.categories (%I) select $1 where not exists (select 1 from public.categories where lower(%I)=lower($1))',
          label_col, label_col
        ) using category_name;
      end if;
    end loop;
  end if;
end $$;

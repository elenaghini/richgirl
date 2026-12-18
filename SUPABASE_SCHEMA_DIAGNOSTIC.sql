-- Pemeriksaan struktur tabel RichGirl (read-only, aman dijalankan berulang kali)
select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
  and table_name in (
    'profiles','categories','products','stock_batches','customers','orders',
    'order_items','order_item_costs','stock_movements','payments','expenses',
    'notifications','order_status_history','product_price_history','company_settings','activity_logs'
  )
order by table_name, ordinal_position;

-- Periksa apakah view katalog tersedia dan kolom yang dipublikasikan.
select table_name, column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'sales_catalog'
order by ordinal_position;

-- Periksa policy RLS tabel penting.
select schemaname, tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('customers','orders','order_items','products','categories','stock_batches','stock_movements','payments')
order by tablename, policyname;

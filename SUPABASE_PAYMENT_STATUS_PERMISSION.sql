-- Izinkan Admin dan Sales menyimpan pilihan pembayaran pada pesanan.
-- RLS pada tabel orders tetap membatasi baris yang dapat diperbarui.
grant update (payment_status) on public.orders to authenticated;

-- Verifikasi privilege kolom:
select has_column_privilege('authenticated', 'public.orders', 'payment_status', 'UPDATE')
  as orders_update_payment_status;

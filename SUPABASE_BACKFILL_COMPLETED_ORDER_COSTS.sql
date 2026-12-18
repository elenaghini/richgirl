-- Mengisi snapshot HPP untuk item dari pesanan yang SUDAH SELESAI
-- tetapi belum memiliki baris di order_item_costs.
-- Backup database sebelum menjalankan.
-- Catatan: untuk transaksi lama, harga beli historis tidak dapat dipulihkan
-- jika harga produk pernah berubah. Script ini memakai purchase_price_pcs
-- yang tersimpan saat script dijalankan.

INSERT INTO public.order_item_costs (order_item_id, unit_cost_pcs, total_cogs)
SELECT
    oi.id,
    COALESCE(p.purchase_price_pcs, 0) AS unit_cost_pcs,
    COALESCE(p.purchase_price_pcs, 0) * COALESCE(oi.qty_pcs, 0) AS total_cogs
FROM public.order_items oi
JOIN public.orders o ON o.id = oi.order_id
LEFT JOIN public.products p ON p.id = oi.product_id
WHERE o.status::text = 'completed'
  AND NOT EXISTS (
      SELECT 1
      FROM public.order_item_costs oic
      WHERE oic.order_item_id = oi.id
  );

-- Verifikasi: pesanan selesai yang masih belum memiliki snapshot HPP.
SELECT
    COUNT(*) AS completed_items_without_cost_snapshot
FROM public.order_items oi
JOIN public.orders o ON o.id = oi.order_id
WHERE o.status::text = 'completed'
  AND NOT EXISTS (
      SELECT 1
      FROM public.order_item_costs oic
      WHERE oic.order_item_id = oi.id
  );

# Patch POS Pembayaran & Struk

- Menambahkan tombol **Simpan Pembayaran** yang terpisah dari perubahan status.
- Pembayaran disimpan ke `public.payments` dengan total, uang diterima, kembalian, metode tunai, kasir pencatat, dan waktu `paid_at`.
- Komponen pembayaran muncul untuk Sales maupun Admin ketika pesanan berstatus `processing`.
- Setelah pembayaran tersimpan, nominal terkunci dan status tersimpan ditampilkan.
- Pesanan tidak dapat diselesaikan tanpa pembayaran yang tersimpan dan valid; SQL trigger menegakkan aturan ini di database.
- Penghasilan Sales dihitung berdasarkan pemilik pesanan (`orders.sales_id`), termasuk jika pembayaran dicatat oleh Admin.
- Kedua struk memakai format thermal hitam-putih yang sama dengan contoh. Logo Kopdes diubah menjadi monokrom saat dirender; logo R juga hitam.
- Struk berisi waktu, invoice, kasir, item, jumlah barang, grand total, voucher, total pembayaran, uang tunai, kembalian, DPP, PPN, dan ucapan.

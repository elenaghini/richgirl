# Perbaikan pembayaran POS RichGirl

1. Buka Supabase Dashboard → SQL Editor.
2. Jalankan seluruh isi `SUPABASE_POS_PAYMENT_SUBMIT.sql` satu kali sebagai project owner.
3. Pastikan query verifikasi paling bawah menghasilkan `true` untuk ketiga kolom.
4. Deploy ulang aplikasi.

Di detail pesanan berstatus **Dalam Proses**, Sales maupun Admin mengisi uang tunai lalu menekan **Simpan Pembayaran**. Pembayaran disimpan pada `public.payments`; `received_amount`, `change_amount`, `amount`, `created_by`, dan `paid_at` menjadi sumber struk dan riwayat penghasilan. Status pesanan baru dapat diubah menjadi `completed` setelah pembayaran valid tersimpan.

Struk kedua mereplikasi susunan struk thermal pada contoh. Logo Kopdes pada struk dibuat monokrom hitam-putih seperti contoh; logo R juga hitam.

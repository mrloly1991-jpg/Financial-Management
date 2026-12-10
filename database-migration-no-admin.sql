-- MIGRASI AMAN: jalankan satu kali di phpMyAdmin pada database db_financial_management.
-- Tidak menghapus tabel atau data. Semua akun lama yang ber-role admin dijadikan user.
USE `db_financial_management`;
UPDATE `users` SET `role` = 'user' WHERE `role` <> 'user';
ALTER TABLE `users` MODIFY `role` ENUM('user') NOT NULL DEFAULT 'user';

-- Perbaiki hanya hash seed lama yang tidak valid; hash akun yang sudah valid/telah diubah tidak disentuh.
UPDATE `users` SET `password_hash` = '$2y$12$7YO75DFt2dYJiD8AXHp5d.15Kmr2sQCjEpNT2J5wQcXNwnqnN4nXe' WHERE `email` = 'mahasiswa@financial.local' AND (CHAR_LENGTH(`password_hash`) <> 60 OR LEFT(`password_hash`, 4) NOT IN ('$2y$', '$2a$', '$2b$'));

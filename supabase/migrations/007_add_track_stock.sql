-- ============================================================
-- 007_add_track_stock.sql
-- Add track_stock column to products table
-- ============================================================

ALTER TABLE products
    ADD COLUMN IF NOT EXISTS track_stock BOOLEAN NOT NULL DEFAULT TRUE;

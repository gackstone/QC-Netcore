-- Add thumbnail_path column to products table
ALTER TABLE products
    ADD COLUMN IF NOT EXISTS thumbnail_path TEXT;

CREATE INDEX IF NOT EXISTS idx_products_thumbnail_path ON products (thumbnail_path) WHERE thumbnail_path IS NOT NULL;

-- ============================================================
-- 005_product_image_storage.sql
-- Kenya POS System – Product Image Storage
-- ============================================================

-- Add image metadata columns to products table
ALTER TABLE products
    ADD COLUMN IF NOT EXISTS image_path       TEXT,
    ADD COLUMN IF NOT EXISTS image_provider   TEXT NOT NULL DEFAULT 'supabase',
    ADD COLUMN IF NOT EXISTS image_mime_type  TEXT,
    ADD COLUMN IF NOT EXISTS image_size       INTEGER,
    ADD COLUMN IF NOT EXISTS image_width      INTEGER,
    ADD COLUMN IF NOT EXISTS image_height     INTEGER;

CREATE INDEX IF NOT EXISTS idx_products_image_provider ON products (image_provider) WHERE image_path IS NOT NULL;

-- ============================================================
-- STORAGE BUCKET: product-images
-- ============================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'product-images',
    'product-images',
    TRUE,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- STORAGE RLS POLICIES
-- ============================================================

-- Public read access (bucket is public, product images are catalog data)
CREATE POLICY "Public can view product images"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'product-images');

-- Authenticated users can upload to their own company folder
CREATE POLICY "Users can upload product images to their company folder"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'product-images'
        AND (storage.foldername(name))[1] = (
            SELECT company_id::text FROM public.users
            WHERE id = auth.uid() AND deleted_at IS NULL
        )
    );

-- Authenticated users can update images in their own company folder
CREATE POLICY "Users can update product images in their company folder"
    ON storage.objects FOR UPDATE
    TO authenticated
    USING (
        bucket_id = 'product-images'
        AND (storage.foldername(name))[1] = (
            SELECT company_id::text FROM public.users
            WHERE id = auth.uid() AND deleted_at IS NULL
        )
    );

-- Authenticated users can delete images from their own company folder
CREATE POLICY "Users can delete product images from their company folder"
    ON storage.objects FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'product-images'
        AND (storage.foldername(name))[1] = (
            SELECT company_id::text FROM public.users
            WHERE id = auth.uid() AND deleted_at IS NULL
        )
    );

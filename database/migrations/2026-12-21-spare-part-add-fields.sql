-- =============================================================================
-- Spare part add form fields (2026-12-21)
-- เพิ่มข้อมูลสำหรับหน้าเพิ่มสินค้าใหม่: ข้อมูลจัดซื้อ ราคา/VAT และรูปภาพ
-- ใช้กับฐานข้อมูลเดิมได้ (idempotent)
-- =============================================================================

BEGIN;

ALTER TABLE spare_parts
  ADD COLUMN IF NOT EXISTS erp_material_code     VARCHAR(100),
  ADD COLUMN IF NOT EXISTS supplier_name         VARCHAR(200),
  ADD COLUMN IF NOT EXISTS storage_location      VARCHAR(150) NOT NULL DEFAULT 'คลังพื้นห้องเทคนิค',
  ADD COLUMN IF NOT EXISTS is_external_purchase  BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS price_mode            VARCHAR(10) NOT NULL DEFAULT 'excl',
  ADD COLUMN IF NOT EXISTS vat_rate              NUMERIC(5, 2),
  ADD COLUMN IF NOT EXISTS cost_incl_vat         NUMERIC(12, 2) NOT NULL DEFAULT 0;

ALTER TABLE spare_parts
  DROP CONSTRAINT IF EXISTS spare_parts_price_mode_check,
  ADD CONSTRAINT spare_parts_price_mode_check CHECK (price_mode IN ('excl', 'incl')),
  DROP CONSTRAINT IF EXISTS spare_parts_vat_rate_check,
  ADD CONSTRAINT spare_parts_vat_rate_check CHECK (vat_rate IS NULL OR (vat_rate >= 0 AND vat_rate <= 100)),
  DROP CONSTRAINT IF EXISTS spare_parts_cost_incl_vat_check,
  ADD CONSTRAINT spare_parts_cost_incl_vat_check CHECK (cost_incl_vat >= 0);

UPDATE spare_parts
SET cost_incl_vat = cost_per_unit
WHERE cost_incl_vat = 0 AND cost_per_unit > 0;

COMMIT;

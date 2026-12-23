-- =============================================================================
-- Ticket workflow completion (2026-12-17)
-- เพิ่มข้อมูลตรวจรับ/ลายเซ็นผู้แจ้ง, ผู้รับเหมากายนอก และรายละเอียดต้องเปลี่ยนใหม่
-- ใช้กับฐานข้อมูลเดิมได้ (idempotent)
-- =============================================================================

BEGIN;

ALTER TABLE tickets
  ADD COLUMN IF NOT EXISTS reporter_signature_url   TEXT,
  ADD COLUMN IF NOT EXISTS reporter_signature_name  VARCHAR(150),
  ADD COLUMN IF NOT EXISTS reporter_signed_at       TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS inspected_by             BIGINT REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS inspected_at             TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS inspection_note          TEXT,
  ADD COLUMN IF NOT EXISTS vendor_name              VARCHAR(150),
  ADD COLUMN IF NOT EXISTS vendor_phone             VARCHAR(30),
  ADD COLUMN IF NOT EXISTS vendor_appointment_at    TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS vendor_quote_no          VARCHAR(100),
  ADD COLUMN IF NOT EXISTS vendor_cost              NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (vendor_cost >= 0),
  ADD COLUMN IF NOT EXISTS vendor_note              TEXT,
  ADD COLUMN IF NOT EXISTS replacement_reason       TEXT,
  ADD COLUMN IF NOT EXISTS replacement_items        TEXT,
  ADD COLUMN IF NOT EXISTS replacement_budget       NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (replacement_budget >= 0),
  ADD COLUMN IF NOT EXISTS replacement_approver     VARCHAR(150);

COMMIT;

-- ============================================================
-- Migration 002: Add created_at and updated_at to cv_deposits
-- Ensures compatibility with DepositService queries and index tracking.
-- ============================================================

IF NOT EXISTS (
  SELECT * FROM sys.columns 
  WHERE object_id = OBJECT_ID('cv_deposits') AND name = 'created_at'
)
BEGIN
  ALTER TABLE cv_deposits ADD created_at DATETIMEOFFSET NOT NULL DEFAULT SYSDATETIMEOFFSET();
END
GO

IF NOT EXISTS (
  SELECT * FROM sys.columns 
  WHERE object_id = OBJECT_ID('cv_deposits') AND name = 'updated_at'
)
BEGIN
  ALTER TABLE cv_deposits ADD updated_at DATETIMEOFFSET NOT NULL DEFAULT SYSDATETIMEOFFSET();
END
GO

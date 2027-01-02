-- Existing orders have no discount. Issued snapshots and documents remain unchanged.
ALTER TABLE `PurchaseOrder`
    ADD COLUMN `discountType` ENUM('NONE', 'PERCENTAGE', 'FIXED') NOT NULL DEFAULT 'NONE',
    ADD COLUMN `discountValue` DECIMAL(16, 4) NOT NULL DEFAULT 0,
    ADD COLUMN `discountAmount` DECIMAL(14, 2) NOT NULL DEFAULT 0;

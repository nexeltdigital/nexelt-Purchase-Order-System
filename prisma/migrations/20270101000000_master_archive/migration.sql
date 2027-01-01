-- Existing records retain their current status. No PO or document changes.
ALTER TABLE `User` ADD COLUMN `archivedAt` DATETIME(3) NULL;
ALTER TABLE `Customer` ADD COLUMN `archivedAt` DATETIME(3) NULL;
ALTER TABLE `Vendor` ADD COLUMN `archivedAt` DATETIME(3) NULL;

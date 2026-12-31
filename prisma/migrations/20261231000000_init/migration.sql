-- CreateTable
CREATE TABLE `User` (
    `id` VARCHAR(36) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `passwordHash` VARCHAR(255) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `mustChangePassword` BOOLEAN NOT NULL DEFAULT false,
    `twoFactorEnabled` BOOLEAN NOT NULL DEFAULT false,
    `twoFactorSecret` VARCHAR(255) NULL,
    `failedLoginCount` INTEGER NOT NULL DEFAULT 0,
    `lockedUntil` DATETIME(3) NULL,
    `lastLoginAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `User_email_key`(`email`),
    INDEX `User_isActive_idx`(`isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Role` (
    `id` VARCHAR(36) NOT NULL,
    `code` ENUM('MASTER_ADMIN', 'PO_STAFF', 'VIEWER') NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `description` VARCHAR(255) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Role_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Permission` (
    `id` VARCHAR(36) NOT NULL,
    `code` VARCHAR(100) NOT NULL,
    `description` VARCHAR(255) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Permission_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RolePermission` (
    `roleId` VARCHAR(36) NOT NULL,
    `permissionId` VARCHAR(36) NOT NULL,

    INDEX `RolePermission_permissionId_idx`(`permissionId`),
    PRIMARY KEY (`roleId`, `permissionId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `UserRole` (
    `userId` VARCHAR(36) NOT NULL,
    `roleId` VARCHAR(36) NOT NULL,

    INDEX `UserRole_roleId_idx`(`roleId`),
    PRIMARY KEY (`userId`, `roleId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LoginThrottle` (
    `id` VARCHAR(36) NOT NULL,
    `throttleKey` VARCHAR(191) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `windowStart` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lockedUntil` DATETIME(3) NULL,
    `userId` VARCHAR(36) NULL,

    UNIQUE INDEX `LoginThrottle_throttleKey_key`(`throttleKey`),
    INDEX `LoginThrottle_lockedUntil_idx`(`lockedUntil`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Company` (
    `id` VARCHAR(36) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `addressLines` JSON NOT NULL,
    `city` VARCHAR(100) NOT NULL,
    `state` VARCHAR(100) NOT NULL,
    `stateCode` VARCHAR(2) NOT NULL,
    `pinCode` VARCHAR(10) NOT NULL,
    `country` VARCHAR(100) NOT NULL,
    `phone` VARCHAR(40) NOT NULL,
    `gstin` VARCHAR(20) NOT NULL,
    `defaultCurrency` VARCHAR(8) NOT NULL DEFAULT 'INR',
    `defaultPaymentTerms` VARCHAR(60) NOT NULL DEFAULT 'Net 30',
    `timezone` VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
    `logoStorageKey` VARCHAR(255) NULL,
    `pdfFooterText` VARCHAR(500) NOT NULL,
    `vendorTemplateVersion` VARCHAR(32) NOT NULL DEFAULT 'VENDOR-PO-1.0',
    `placeholderTemplateVersion` VARCHAR(32) NOT NULL DEFAULT 'INTERNAL-PO-1.0',
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Customer` (
    `id` VARCHAR(36) NOT NULL,
    `customerCode` VARCHAR(24) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `legalName` VARCHAR(191) NULL,
    `gstin` VARCHAR(20) NULL,
    `addressLine1` VARCHAR(255) NOT NULL,
    `addressLine2` VARCHAR(255) NULL,
    `city` VARCHAR(100) NOT NULL,
    `state` VARCHAR(100) NOT NULL,
    `stateCode` VARCHAR(2) NULL,
    `pinCode` VARCHAR(10) NULL,
    `country` VARCHAR(100) NOT NULL DEFAULT 'India',
    `contactPerson` VARCHAR(120) NULL,
    `phone` VARCHAR(40) NULL,
    `billingEmail` VARCHAR(191) NULL,
    `apEmail` VARCHAR(191) NULL,
    `domain` VARCHAR(191) NULL,
    `tenantAccountId` VARCHAR(191) NULL,
    `notes` TEXT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `deactivatedAt` DATETIME(3) NULL,
    `createdById` VARCHAR(36) NOT NULL,
    `updatedById` VARCHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Customer_customerCode_key`(`customerCode`),
    INDEX `Customer_name_idx`(`name`),
    INDEX `Customer_gstin_idx`(`gstin`),
    INDEX `Customer_isActive_idx`(`isActive`),
    INDEX `Customer_createdById_idx`(`createdById`),
    INDEX `Customer_updatedById_idx`(`updatedById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Vendor` (
    `id` VARCHAR(36) NOT NULL,
    `vendorCode` VARCHAR(16) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `legalName` VARCHAR(191) NULL,
    `gstin` VARCHAR(20) NOT NULL,
    `addressLine1` VARCHAR(255) NOT NULL,
    `addressLine2` VARCHAR(255) NULL,
    `addressLine3` VARCHAR(255) NULL,
    `city` VARCHAR(100) NOT NULL,
    `state` VARCHAR(100) NOT NULL,
    `stateCode` VARCHAR(2) NOT NULL,
    `pinCode` VARCHAR(10) NULL,
    `country` VARCHAR(100) NOT NULL DEFAULT 'India',
    `contactPerson` VARCHAR(120) NULL,
    `phone` VARCHAR(40) NULL,
    `email` VARCHAR(191) NULL,
    `defaultPaymentTerms` VARCHAR(60) NOT NULL DEFAULT 'Net 30',
    `notes` TEXT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `deactivatedAt` DATETIME(3) NULL,
    `createdById` VARCHAR(36) NOT NULL,
    `updatedById` VARCHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Vendor_vendorCode_key`(`vendorCode`),
    INDEX `Vendor_name_idx`(`name`),
    INDEX `Vendor_gstin_idx`(`gstin`),
    INDEX `Vendor_isActive_idx`(`isActive`),
    INDEX `Vendor_createdById_idx`(`createdById`),
    INDEX `Vendor_updatedById_idx`(`updatedById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Product` (
    `id` VARCHAR(36) NOT NULL,
    `sku` VARCHAR(64) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `servicePlatform` VARCHAR(120) NOT NULL,
    `defaultUnit` VARCHAR(40) NOT NULL DEFAULT 'Seat',
    `defaultPurchaseRate` DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    `defaultGstRate` DECIMAL(5, 2) NOT NULL DEFAULT 18.00,
    `subscriptionType` VARCHAR(80) NULL,
    `billingFrequency` VARCHAR(40) NULL,
    `defaultCommitmentPeriod` VARCHAR(40) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `archivedAt` DATETIME(3) NULL,
    `createdById` VARCHAR(36) NOT NULL,
    `updatedById` VARCHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Product_sku_key`(`sku`),
    INDEX `Product_servicePlatform_idx`(`servicePlatform`),
    INDEX `Product_isActive_idx`(`isActive`),
    INDEX `Product_createdById_idx`(`createdById`),
    INDEX `Product_updatedById_idx`(`updatedById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OrderAction` (
    `id` VARCHAR(36) NOT NULL,
    `code` VARCHAR(64) NOT NULL,
    `label` VARCHAR(120) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `OrderAction_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CustomerPOReference` (
    `id` VARCHAR(36) NOT NULL,
    `kind` ENUM('ORIGINAL', 'PLACEHOLDER') NOT NULL,
    `customerId` VARCHAR(36) NOT NULL,
    `originalPoNumber` VARCHAR(80) NULL,
    `originalPoDate` DATE NULL,
    `placeholderPoNumber` VARCHAR(40) NULL,
    `sourceCode` VARCHAR(16) NULL,
    `sourceReference` VARCHAR(255) NULL,
    `notes` TEXT NULL,
    `createdById` VARCHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `CustomerPOReference_placeholderPoNumber_key`(`placeholderPoNumber`),
    INDEX `CustomerPOReference_customerId_idx`(`customerId`),
    INDEX `CustomerPOReference_kind_idx`(`kind`),
    INDEX `CustomerPOReference_originalPoNumber_idx`(`originalPoNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PurchaseOrder` (
    `id` VARCHAR(36) NOT NULL,
    `poType` ENUM('VENDOR', 'INTERNAL_PLACEHOLDER') NOT NULL,
    `status` ENUM('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `basePoNumber` VARCHAR(40) NULL,
    `currentRevisionNo` INTEGER NOT NULL DEFAULT 0,
    `customerId` VARCHAR(36) NOT NULL,
    `vendorId` VARCHAR(36) NULL,
    `customerPoReferenceId` VARCHAR(36) NULL,
    `sourceCode` VARCHAR(16) NULL,
    `sourceReference` VARCHAR(255) NULL,
    `poDate` DATE NULL,
    `deliveryDue` DATE NULL,
    `paymentTerms` VARCHAR(60) NULL,
    `currency` VARCHAR(8) NOT NULL DEFAULT 'INR',
    `servicePlatform` VARCHAR(120) NULL,
    `tenantAccountId` VARCHAR(191) NULL,
    `orderAction` VARCHAR(80) NULL,
    `domain` VARCHAR(191) NULL,
    `taxTreatment` ENUM('IGST', 'CGST_SGST', 'GST', 'ZERO_RATED') NULL,
    `placeOfSupplyStateCode` VARCHAR(2) NULL,
    `subtotal` DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    `gstAmount` DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    `grandTotal` DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    `amountInWords` VARCHAR(500) NULL,
    `notes` TEXT NULL,
    `softDeletedAt` DATETIME(3) NULL,
    `submittedAt` DATETIME(3) NULL,
    `issuedAt` DATETIME(3) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `cancelReason` VARCHAR(500) NULL,
    `createdById` VARCHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `PurchaseOrder_basePoNumber_key`(`basePoNumber`),
    INDEX `PurchaseOrder_status_idx`(`status`),
    INDEX `PurchaseOrder_poType_idx`(`poType`),
    INDEX `PurchaseOrder_customerId_idx`(`customerId`),
    INDEX `PurchaseOrder_vendorId_idx`(`vendorId`),
    INDEX `PurchaseOrder_customerPoReferenceId_idx`(`customerPoReferenceId`),
    INDEX `PurchaseOrder_poDate_idx`(`poDate`),
    INDEX `PurchaseOrder_createdById_idx`(`createdById`),
    INDEX `PurchaseOrder_softDeletedAt_idx`(`softDeletedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PurchaseOrderDraftItem` (
    `id` VARCHAR(36) NOT NULL,
    `purchaseOrderId` VARCHAR(36) NOT NULL,
    `lineNo` INTEGER NOT NULL,
    `description` VARCHAR(500) NOT NULL,
    `sku` VARCHAR(64) NULL,
    `quantity` DECIMAL(14, 3) NOT NULL,
    `unit` VARCHAR(40) NOT NULL,
    `unitRate` DECIMAL(14, 2) NOT NULL,
    `taxRate` DECIMAL(5, 2) NOT NULL,
    `amount` DECIMAL(14, 2) NOT NULL,
    `subscriptionStartDate` DATE NULL,
    `subscriptionEndDate` DATE NULL,
    `subscriptionTerm` VARCHAR(120) NULL,
    `autoRenew` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `PurchaseOrderDraftItem_purchaseOrderId_idx`(`purchaseOrderId`),
    UNIQUE INDEX `PurchaseOrderDraftItem_purchaseOrderId_lineNo_key`(`purchaseOrderId`, `lineNo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PurchaseOrderRevision` (
    `id` VARCHAR(36) NOT NULL,
    `purchaseOrderId` VARCHAR(36) NOT NULL,
    `revisionNo` INTEGER NOT NULL,
    `revisionLabel` VARCHAR(16) NOT NULL,
    `poNumber` VARCHAR(40) NOT NULL,
    `poType` ENUM('VENDOR', 'INTERNAL_PLACEHOLDER') NOT NULL,
    `poDate` DATE NOT NULL,
    `deliveryDue` DATE NOT NULL,
    `paymentTerms` VARCHAR(60) NOT NULL,
    `currency` VARCHAR(8) NOT NULL,
    `companySnapshot` JSON NOT NULL,
    `vendorSnapshot` JSON NULL,
    `customerSnapshot` JSON NOT NULL,
    `orderReferenceSnapshot` JSON NOT NULL,
    `lineItemSnapshot` JSON NOT NULL,
    `financialSnapshot` JSON NOT NULL,
    `approvalSnapshot` JSON NOT NULL,
    `templateVersion` VARCHAR(32) NOT NULL,
    `revisionReason` VARCHAR(500) NULL,
    `isCancellationSnapshot` BOOLEAN NOT NULL DEFAULT false,
    `issuedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdById` VARCHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `PurchaseOrderRevision_poNumber_idx`(`poNumber`),
    INDEX `PurchaseOrderRevision_issuedAt_idx`(`issuedAt`),
    INDEX `PurchaseOrderRevision_createdById_idx`(`createdById`),
    UNIQUE INDEX `PurchaseOrderRevision_purchaseOrderId_revisionNo_key`(`purchaseOrderId`, `revisionNo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PurchaseOrderRevisionItem` (
    `id` VARCHAR(36) NOT NULL,
    `revisionId` VARCHAR(36) NOT NULL,
    `lineNo` INTEGER NOT NULL,
    `description` VARCHAR(500) NOT NULL,
    `sku` VARCHAR(64) NULL,
    `quantity` DECIMAL(14, 3) NOT NULL,
    `unit` VARCHAR(40) NOT NULL,
    `unitRate` DECIMAL(14, 2) NOT NULL,
    `taxRate` DECIMAL(5, 2) NOT NULL,
    `taxTreatment` ENUM('IGST', 'CGST_SGST', 'GST', 'ZERO_RATED') NOT NULL,
    `amount` DECIMAL(14, 2) NOT NULL,
    `taxableAmount` DECIMAL(14, 2) NOT NULL,
    `cgstAmount` DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    `sgstAmount` DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    `igstAmount` DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    `totalTaxAmount` DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    `lineTotal` DECIMAL(14, 2) NOT NULL,
    `subscriptionStartDate` DATE NULL,
    `subscriptionEndDate` DATE NULL,
    `subscriptionTerm` VARCHAR(120) NULL,
    `autoRenew` BOOLEAN NOT NULL DEFAULT false,

    INDEX `PurchaseOrderRevisionItem_revisionId_idx`(`revisionId`),
    UNIQUE INDEX `PurchaseOrderRevisionItem_revisionId_lineNo_key`(`revisionId`, `lineNo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PurchaseOrderApproval` (
    `id` VARCHAR(36) NOT NULL,
    `poId` VARCHAR(36) NOT NULL,
    `revisionId` VARCHAR(36) NULL,
    `action` ENUM('SUBMIT', 'APPROVE', 'CANCEL', 'REVISE', 'ISSUE') NOT NULL,
    `comment` VARCHAR(500) NULL,
    `actorId` VARCHAR(36) NOT NULL,
    `ipAddress` VARCHAR(64) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `PurchaseOrderApproval_poId_idx`(`poId`),
    INDEX `PurchaseOrderApproval_revisionId_idx`(`revisionId`),
    INDEX `PurchaseOrderApproval_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PurchaseOrderDocument` (
    `id` VARCHAR(36) NOT NULL,
    `purchaseOrderId` VARCHAR(36) NOT NULL,
    `revisionId` VARCHAR(36) NOT NULL,
    `kind` ENUM('ISSUED_PDF', 'DRAFT_PREVIEW') NOT NULL,
    `status` ENUM('PENDING', 'READY', 'FAILED') NOT NULL DEFAULT 'PENDING',
    `storageKey` VARCHAR(255) NOT NULL,
    `filename` VARCHAR(255) NOT NULL,
    `mimeType` VARCHAR(100) NOT NULL DEFAULT 'application/pdf',
    `byteSize` INTEGER NOT NULL,
    `sha256` CHAR(64) NOT NULL,
    `templateVersion` VARCHAR(32) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 1,
    `lastError` TEXT NULL,
    `generatedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `PurchaseOrderDocument_revisionId_key`(`revisionId`),
    UNIQUE INDEX `PurchaseOrderDocument_storageKey_key`(`storageKey`),
    INDEX `PurchaseOrderDocument_purchaseOrderId_idx`(`purchaseOrderId`),
    INDEX `PurchaseOrderDocument_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DocumentAttachment` (
    `id` VARCHAR(36) NOT NULL,
    `purchaseOrderId` VARCHAR(36) NULL,
    `customerPoReferenceId` VARCHAR(36) NULL,
    `kind` ENUM('ORIGINAL_CUSTOMER_PO', 'SUPPORTING_DOCUMENT') NOT NULL,
    `storageKey` VARCHAR(255) NOT NULL,
    `originalFilename` VARCHAR(255) NOT NULL,
    `mimeType` VARCHAR(100) NOT NULL,
    `byteSize` INTEGER NOT NULL,
    `sha256` CHAR(64) NOT NULL,
    `uploadedById` VARCHAR(36) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `DocumentAttachment_storageKey_key`(`storageKey`),
    INDEX `DocumentAttachment_purchaseOrderId_idx`(`purchaseOrderId`),
    INDEX `DocumentAttachment_customerPoReferenceId_idx`(`customerPoReferenceId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `NumberSequence` (
    `id` VARCHAR(36) NOT NULL,
    `family` ENUM('VENDOR', 'INTERNAL') NOT NULL,
    `year` SMALLINT NOT NULL,
    `lastValue` INTEGER NOT NULL DEFAULT 0,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `NumberSequence_family_year_key`(`family`, `year`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AuditLog` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `actorId` VARCHAR(36) NULL,
    `action` VARCHAR(100) NOT NULL,
    `entityType` VARCHAR(80) NOT NULL,
    `entityId` VARCHAR(80) NULL,
    `previousValues` JSON NULL,
    `newValues` JSON NULL,
    `requestId` VARCHAR(80) NULL,
    `ipAddress` VARCHAR(64) NULL,
    `userAgent` VARCHAR(255) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AuditLog_createdAt_idx`(`createdAt`),
    INDEX `AuditLog_actorId_idx`(`actorId`),
    INDEX `AuditLog_action_idx`(`action`),
    INDEX `AuditLog_entityType_entityId_idx`(`entityType`, `entityId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SystemSetting` (
    `id` VARCHAR(36) NOT NULL,
    `key` VARCHAR(100) NOT NULL,
    `value` JSON NOT NULL,
    `description` VARCHAR(255) NULL,
    `updatedById` VARCHAR(36) NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `SystemSetting_key_key`(`key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BackupRun` (
    `id` VARCHAR(36) NOT NULL,
    `kind` ENUM('FULL', 'INCREMENTAL', 'PRE_MIGRATION') NOT NULL,
    `status` ENUM('RUNNING', 'SUCCESS', 'FAILED') NOT NULL DEFAULT 'RUNNING',
    `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `finishedAt` DATETIME(3) NULL,
    `dbStorageKey` VARCHAR(255) NULL,
    `documentsStorageKey` VARCHAR(255) NULL,
    `manifestStorageKey` VARCHAR(255) NULL,
    `byteSize` BIGINT NULL,
    `sha256` CHAR(64) NULL,
    `retryCount` INTEGER NOT NULL DEFAULT 0,
    `errorMessage` TEXT NULL,
    `verifiedRestoreAt` DATETIME(3) NULL,
    `verifiedById` VARCHAR(36) NULL,

    INDEX `BackupRun_startedAt_idx`(`startedAt`),
    INDEX `BackupRun_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `DocumentGenerationJob` (
    `id` VARCHAR(36) NOT NULL,
    `poId` VARCHAR(36) NOT NULL,
    `revisionId` VARCHAR(36) NOT NULL,
    `status` ENUM('PENDING', 'READY', 'FAILED') NOT NULL DEFAULT 'PENDING',
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `lastError` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `DocumentGenerationJob_status_idx`(`status`),
    INDEX `DocumentGenerationJob_poId_idx`(`poId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `RolePermission` ADD CONSTRAINT `RolePermission_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `Role`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `RolePermission` ADD CONSTRAINT `RolePermission_permissionId_fkey` FOREIGN KEY (`permissionId`) REFERENCES `Permission`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `UserRole` ADD CONSTRAINT `UserRole_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `UserRole` ADD CONSTRAINT `UserRole_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `Role`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `LoginThrottle` ADD CONSTRAINT `LoginThrottle_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `Customer` ADD CONSTRAINT `Customer_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `Customer` ADD CONSTRAINT `Customer_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `Vendor` ADD CONSTRAINT `Vendor_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `Vendor` ADD CONSTRAINT `Vendor_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `Product` ADD CONSTRAINT `Product_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `Product` ADD CONSTRAINT `Product_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `CustomerPOReference` ADD CONSTRAINT `CustomerPOReference_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `Customer`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `PurchaseOrder` ADD CONSTRAINT `PurchaseOrder_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `Customer`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `PurchaseOrder` ADD CONSTRAINT `PurchaseOrder_vendorId_fkey` FOREIGN KEY (`vendorId`) REFERENCES `Vendor`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `PurchaseOrder` ADD CONSTRAINT `PurchaseOrder_customerPoReferenceId_fkey` FOREIGN KEY (`customerPoReferenceId`) REFERENCES `CustomerPOReference`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `PurchaseOrder` ADD CONSTRAINT `PurchaseOrder_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `PurchaseOrderDraftItem` ADD CONSTRAINT `PurchaseOrderDraftItem_purchaseOrderId_fkey` FOREIGN KEY (`purchaseOrderId`) REFERENCES `PurchaseOrder`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `PurchaseOrderRevision` ADD CONSTRAINT `PurchaseOrderRevision_purchaseOrderId_fkey` FOREIGN KEY (`purchaseOrderId`) REFERENCES `PurchaseOrder`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `PurchaseOrderRevision` ADD CONSTRAINT `PurchaseOrderRevision_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `PurchaseOrderRevisionItem` ADD CONSTRAINT `PurchaseOrderRevisionItem_revisionId_fkey` FOREIGN KEY (`revisionId`) REFERENCES `PurchaseOrderRevision`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `PurchaseOrderApproval` ADD CONSTRAINT `PurchaseOrderApproval_poId_fkey` FOREIGN KEY (`poId`) REFERENCES `PurchaseOrder`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `PurchaseOrderApproval` ADD CONSTRAINT `PurchaseOrderApproval_revisionId_fkey` FOREIGN KEY (`revisionId`) REFERENCES `PurchaseOrderRevision`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `PurchaseOrderApproval` ADD CONSTRAINT `PurchaseOrderApproval_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `PurchaseOrderDocument` ADD CONSTRAINT `PurchaseOrderDocument_purchaseOrderId_fkey` FOREIGN KEY (`purchaseOrderId`) REFERENCES `PurchaseOrder`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `PurchaseOrderDocument` ADD CONSTRAINT `PurchaseOrderDocument_revisionId_fkey` FOREIGN KEY (`revisionId`) REFERENCES `PurchaseOrderRevision`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `DocumentAttachment` ADD CONSTRAINT `DocumentAttachment_purchaseOrderId_fkey` FOREIGN KEY (`purchaseOrderId`) REFERENCES `PurchaseOrder`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `DocumentAttachment` ADD CONSTRAINT `DocumentAttachment_customerPoReferenceId_fkey` FOREIGN KEY (`customerPoReferenceId`) REFERENCES `CustomerPOReference`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `DocumentAttachment` ADD CONSTRAINT `DocumentAttachment_uploadedById_fkey` FOREIGN KEY (`uploadedById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `AuditLog` ADD CONSTRAINT `AuditLog_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `SystemSetting` ADD CONSTRAINT `SystemSetting_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `BackupRun` ADD CONSTRAINT `BackupRun_verifiedById_fkey` FOREIGN KEY (`verifiedById`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `DocumentGenerationJob` ADD CONSTRAINT `DocumentGenerationJob_poId_fkey` FOREIGN KEY (`poId`) REFERENCES `PurchaseOrder`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `DocumentGenerationJob` ADD CONSTRAINT `DocumentGenerationJob_revisionId_fkey` FOREIGN KEY (`revisionId`) REFERENCES `PurchaseOrderRevision`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

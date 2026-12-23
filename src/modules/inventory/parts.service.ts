// The list of spare parts, and adding new ones.
import type { McUser } from '../../types';
import type { SparePartPriceMode } from './pricing';
import type { SparePartItem, StockMovement } from './types';

import pool, { withTransaction } from '../../db/client';
import { audit } from '../../shared/audit';
import { requireRole, STOCK_STAFF } from '../../shared/auth-guard';
import { AppError } from '../../shared/errors';
import { amount, optionalId, text, textOrNull } from '../../shared/input';
import { saveImageFile } from '../../shared/uploads';
import { toMovement, toPart } from './mapper';
import * as repo from './parts.repository';
import { calculatePartCost, DEFAULT_STORAGE_LOCATION } from './pricing';

export async function getSpareParts(): Promise<SparePartItem[]> {
  return (await repo.listParts(pool)).map(toPart);
}

export async function getStockMovements(): Promise<StockMovement[]> {
  return (await repo.listMovements(pool)).map(toMovement);
}

export type NewPartInput = {
  code: string;
  barcode: string;
  erpMaterialCode: string;
  name: string;
  unit: string;
  costInput: string;
  priceMode: SparePartPriceMode;
  vatRate: string;
  reorderPoint: string;
  stockQty: string;
  supplierName: string;
  storageLocation: string;
  isExternalPurchase: boolean;
  categoryId: string;
  image: File | null;
};

function parseVatRate(value: string) {
  if (!value) return null;
  const rate = Number(value);
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
    throw new AppError('VAT ต้องอยู่ระหว่าง 0 ถึง 100');
  }
  return rate;
}

export async function createSparePart(user: McUser | null, input: NewPartInput) {
  const actor = requireRole(user, STOCK_STAFF);

  const name = text(input.name);
  const unit = text(input.unit);
  if (!name || !unit) throw new AppError('กรุณากรอกชื่ออะไหล่และหน่วยนับ');
  const { priceMode } = input;
  const costInput = amount(input.costInput, 'ราคาต้นทุนต่อหน่วยไม่ถูกต้อง');
  const vatRate = parseVatRate(input.vatRate);
  const reorderPoint = Math.floor(amount(input.reorderPoint, 'จุดสั่งซื้อไม่ถูกต้อง'));
  const stockQty = Math.floor(amount(input.stockQty, 'จำนวนคงเหลือไม่ถูกต้อง'));
  const categoryId = optionalId(input.categoryId, 'หมวดอะไหล่ไม่ถูกต้อง');
  const barcode = textOrNull(input.barcode);
  const { costPerUnit, costInclVat } = calculatePartCost({ costInput, priceMode, vatRate });

  return withTransaction(async (client) => {
    if (categoryId !== null && !(await repo.partCategoryExists(client, categoryId))) {
      throw new AppError('ไม่พบหมวดอะไหล่ที่เลือก');
    }
    const code = text(input.code) || (await repo.nextPartCode(client));
    const duplicate = await repo.findDuplicate(client, code, barcode);
    if (duplicate) {
      throw new AppError(duplicate.code === code ? 'รหัสอะไหล่นี้มีอยู่แล้ว' : 'บาร์โค้ดนี้มีอยู่แล้ว');
    }

    const image = input.image ? await saveImageFile(input.image, 'spare-parts') : null;
    const details = {
      barcode,
      name,
      unit,
      costPerUnit,
      costInclVat,
      priceMode,
      vatRate,
      categoryId,
      erpMaterialCode: textOrNull(input.erpMaterialCode),
      supplierName: textOrNull(input.supplierName),
      storageLocation: text(input.storageLocation) || DEFAULT_STORAGE_LOCATION,
      isExternalPurchase: input.isExternalPurchase,
      imageUrl: image?.filePath ?? null,
    };
    const partId = await repo.insertPart(client, { ...details, code, reorderPoint });
    const opening =
      stockQty > 0
        ? await repo.moveStock(client, {
            partId,
            partName: name,
            type: 'receive',
            change: stockQty,
            refDoc: 'OPENING',
            by: actor,
            note: 'ยอดยกเข้าครั้งแรก',
          })
        : null;
    await audit(client, actor, 'spare_part.create', 'spare_part', code, { ...details, stockQty });

    const part = await repo.findPart(client, partId);
    return { item: toPart(part!), movement: opening && toMovement(opening) };
  });
}

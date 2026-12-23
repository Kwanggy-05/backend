import type { SparePartPriceMode } from '../lib/spare-part-pricing';
import type { StockReportFilters } from '../types';

import { Elysia } from 'elysia';

import { authPlugin } from '../shared/auth-guard';
import { errText } from '../shared/errors';
import { formFile, formString } from '../shared/form-data';
import {
  createSparePart,
  createStockReturn,
  createStockTransfer,
  getBranchIssueInitialData,
  getSpareParts,
  getStockMovements,
  getStockReport,
  receiveStockBatch,
  receiveStockByBarcode,
} from '../services/inventory';

// ----------------------------------------------------------------------

export const inventoryRoutes = new Elysia()
  .use(authPlugin)
  .get('/api/spare-parts', async ({ set, user }) => {
    if (!user) {
      set.status = 401;
      return { message: 'Unauthenticated' };
    }
    return getSpareParts();
  })
  .get('/api/stock-movements', async ({ set, user }) => {
    if (!user) {
      set.status = 401;
      return { message: 'Unauthenticated' };
    }
    return getStockMovements();
  })
  .get('/api/branch-issue', async ({ set, user }) => {
    if (!user) {
      set.status = 401;
      return { message: 'Unauthenticated' };
    }
    return getBranchIssueInitialData();
  })
  .post('/api/reports/stock', async ({ body, set, user }) => {
    if (!user) {
      set.status = 401;
      return { message: 'กรุณาเข้าสู่ระบบ' };
    }
    try {
      return await getStockReport((body ?? {}) as StockReportFilters);
    } catch (err) {
      set.status = 500;
      return { message: errText(err, 'โหลดรายงานสต็อกไม่สำเร็จ') };
    }
  })
  .post(
    '/api/spare-parts',
    async ({ request, user }) => {
      if (!user) {
        return createSparePart(user, {
          name: '',
          unit: '',
          costInput: 0,
          priceMode: 'excl',
          reorderPoint: 0,
          stockQty: 0,
        });
      }
      const formData = (await request.formData()) as unknown as FormData;
      const vatRaw = formString(formData, 'vatRate');
      const payload = {
        code: formString(formData, 'code') || undefined,
        barcode: formString(formData, 'barcode') || undefined,
        erpMaterialCode: formString(formData, 'erpMaterialCode') || undefined,
        name: formString(formData, 'name'),
        unit: formString(formData, 'unit'),
        costInput: Number(formString(formData, 'costInput') || 0),
        priceMode: (formString(formData, 'priceMode') === 'incl' ? 'incl' : 'excl') as SparePartPriceMode,
        vatRate: vatRaw === '' ? null : Number(vatRaw),
        reorderPoint: Number(formString(formData, 'reorderPoint') || 0),
        stockQty: Number(formString(formData, 'stockQty') || 0),
        supplierName: formString(formData, 'supplierName') || undefined,
        storageLocation: formString(formData, 'storageLocation') || undefined,
        isExternalPurchase: formString(formData, 'isExternalPurchase') === 'true',
        categoryId: formString(formData, 'categoryId') || undefined,
        image: formFile(formData, 'image'),
      };
      return createSparePart(user, payload);
    },
    { parse: 'none' }
  )
  .post('/api/stock/receive-barcode', async ({ body, user }) => {
    const { barcode } = (body ?? {}) as { barcode?: string };
    return receiveStockByBarcode(user, String(barcode ?? ''));
  })
  .post('/api/stock/receive-batch', async ({ body, user }) => {
    const payload = (body ?? {}) as { barcode: string; qty: number; refDoc?: string };
    return receiveStockBatch(user, payload);
  })
  .post(
    '/api/stock/transfers',
    async ({ request, user }) => {
      if (!user) return createStockTransfer(user, new FormData());
      const formData = (await request.formData()) as unknown as FormData;
      return createStockTransfer(user, formData);
    },
    { parse: 'none' }
  )
  .post(
    '/api/stock/returns',
    async ({ request, user }) => {
      if (!user) return createStockReturn(user, new FormData());
      const formData = (await request.formData()) as unknown as FormData;
      return createStockReturn(user, formData);
    },
    { parse: 'none' }
  );

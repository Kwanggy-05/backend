import type { StockReportFilters } from './types';

import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { errText, respond } from '../../shared/errors';
import { formFile, formFiles, formString, readForm } from '../../shared/form-data';
import { createSparePart, getSpareParts, getStockMovements } from './parts.service';
import { receiveStockBatch, receiveStockByBarcode } from './receive.service';
import { getStockReport } from './report.service';
import { createStockReturn, createStockTransfer, getBranchIssueInitialData } from './transfer.service';

const UNAUTHENTICATED = { message: 'Unauthenticated' };

// Handlers must be async; see modules/tickets/routes.ts.
export const inventoryRoutes = new Elysia({ prefix: '/api' })
  .use(authPlugin)

  .get('/spare-parts', async ({ user, status }) => (user ? getSpareParts() : status(401, UNAUTHENTICATED)))
  .get('/stock-movements', async ({ user, status }) =>
    user ? getStockMovements() : status(401, UNAUTHENTICATED)
  )
  .get('/branch-issue', async ({ user, status }) =>
    user ? getBranchIssueInitialData() : status(401, UNAUTHENTICATED)
  )
  .post('/reports/stock', async ({ body, user, status }) => {
    if (!user) return status(401, { message: 'กรุณาเข้าสู่ระบบ' });
    try {
      return await getStockReport((body as Partial<StockReportFilters> | null) ?? {});
    } catch (err) {
      return status(500, { message: errText(err, 'โหลดรายงานสต็อกไม่สำเร็จ') });
    }
  })

  .post(
    '/spare-parts',
    ({ request, user }) =>
      respond('เพิ่มสินค้าไม่สำเร็จ', async () => {
        const form = await readForm(request, user);
        return createSparePart(user, {
          code: formString(form, 'code'),
          barcode: formString(form, 'barcode'),
          erpMaterialCode: formString(form, 'erpMaterialCode'),
          name: formString(form, 'name'),
          unit: formString(form, 'unit'),
          costInput: formString(form, 'costInput'),
          priceMode: formString(form, 'priceMode') === 'incl' ? 'incl' : 'excl',
          vatRate: formString(form, 'vatRate'),
          reorderPoint: formString(form, 'reorderPoint'),
          stockQty: formString(form, 'stockQty'),
          supplierName: formString(form, 'supplierName'),
          storageLocation: formString(form, 'storageLocation'),
          isExternalPurchase: formString(form, 'isExternalPurchase') === 'true',
          categoryId: formString(form, 'categoryId'),
          image: formFile(form, 'image'),
        });
      }),
    { parse: 'none' }
  )

  .post('/stock/receive-barcode', ({ body, user }) =>
    respond('บันทึกรับเข้าไม่สำเร็จ', () =>
      receiveStockByBarcode(user, (body as { barcode?: unknown } | null)?.barcode)
    )
  )
  .post('/stock/receive-batch', ({ body, user }) =>
    respond('บันทึกรับเข้าเป็นชุดไม่สำเร็จ', () => receiveStockBatch(user, (body as object | null) ?? {}))
  )

  .post(
    '/stock/transfers',
    ({ request, user }) =>
      respond('ยืนยันเบิกจ่ายไม่สำเร็จ', async () => {
        const form = await readForm(request, user);
        return createStockTransfer(user, {
          mode: formString(form, 'mode'),
          sourceBranchName: formString(form, 'sourceBranchName'),
          destBranchName: formString(form, 'destBranchName'),
          sourceAddress: formString(form, 'sourceAddress'),
          transferAt: formString(form, 'transferAt'),
          senderName: formString(form, 'senderName'),
          receiverName: formString(form, 'receiverName'),
          note: formString(form, 'note'),
          items: formString(form, 'items'),
          evidence: formFiles(form, 'evidence'),
          signatures: {
            keyer: formFile(form, 'signatureKeyer'),
            sender: formFile(form, 'signatureSender'),
            receiver: formFile(form, 'signatureReceiver'),
          },
        });
      }),
    { parse: 'none' }
  )
  .post(
    '/stock/returns',
    ({ request, user }) =>
      respond('บันทึกการคืนไม่สำเร็จ', async () => {
        const form = await readForm(request, user);
        return createStockReturn(user, {
          returnType: formString(form, 'returnType'),
          refDocNo: formString(form, 'refDocNo'),
          returnedAt: formString(form, 'returnedAt'),
          note: formString(form, 'note'),
          items: formString(form, 'items'),
        });
      }),
    { parse: 'none' }
  );

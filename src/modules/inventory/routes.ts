import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { errText, INVALID_INPUT, respond, userMessage } from '../../shared/errors';
import { formFile, formFiles, formString, readForm } from '../../shared/form-data';
import { doc } from '../../shared/schema';
import { createSparePart, getSpareParts, getStockMovements, updateSparePart } from './parts.service';
import { receiveStockBatch, receiveStockByBarcode } from './receive.service';
import { getStockReport } from './report.service';
import * as schema from './schema';
import {
  createStockReturn,
  createStockTransfer,
  getBranchIssueInitialData,
  getStockTransferDetail,
} from './transfer.service';

const UNAUTHENTICATED = { message: 'Unauthenticated' };

// Handlers must be async; see modules/tickets/routes.ts.
export const inventoryRoutes = new Elysia({ prefix: '/api', tags: ['อะไหล่และสต๊อก'] })
  .use(authPlugin)

  .get(
    '/spare-parts',
    async ({ user, status }) => (user ? getSpareParts() : status(401, UNAUTHENTICATED)),
    doc('อะไหล่ทั้งหมด')
  )
  .get(
    '/stock-movements',
    async ({ user, status }) => (user ? getStockMovements() : status(401, UNAUTHENTICATED)),
    doc('ประวัติการเคลื่อนไหวสต๊อก')
  )
  .get(
    '/branch-issue',
    async ({ user, status }) => (user ? getBranchIssueInitialData() : status(401, UNAUTHENTICATED)),
    doc('ข้อมูลเริ่มต้นของหน้าจ่ายสาขา')
  )
  .get(
    '/stock/transfers/:docNo',
    async ({ params, user, status }) => {
      if (!user) return status(401, UNAUTHENTICATED);
      const detail = await getStockTransferDetail(params.docNo);
      return detail ?? status(404, { message: 'ไม่พบเอกสาร' });
    },
    doc('รายละเอียดเอกสารจ่ายอะไหล่ พร้อมรูปหลักฐานและลายเซ็น')
  )
  .post(
    '/reports/stock',
    async ({ body, user, status }) => {
      if (!user) return status(401, { message: 'กรุณาเข้าสู่ระบบ' });
      try {
        return await getStockReport(body ?? {});
      } catch (err) {
        const fallback = 'โหลดรายงานสต็อกไม่สำเร็จ';
        return status(userMessage(err) ? 400 : 500, { message: errText(err, fallback) });
      }
    },
    {
      body: schema.reportBody,
      // This one returns data rather than { ok }, so a refusal is an HTTP error.
      error: ({ code, status }) =>
        code === 'VALIDATION' ? status(400, { message: INVALID_INPUT }) : undefined,
      ...doc('รายงานสต๊อก'),
    }
  )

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
    { parse: 'none', ...doc('เพิ่มอะไหล่ใหม่', schema.partForm) }
  )

  .patch(
    '/spare-parts/:id',
    ({ params, request, user }) =>
      respond('แก้ไขข้อมูลอะไหล่ไม่สำเร็จ', async () => {
        const form = await readForm(request, user);
        return updateSparePart(user, params.id, {
          code: formString(form, 'code'),
          barcode: formString(form, 'barcode'),
          erpMaterialCode: formString(form, 'erpMaterialCode'),
          name: formString(form, 'name'),
          unit: formString(form, 'unit'),
          costInput: formString(form, 'costInput'),
          priceMode: formString(form, 'priceMode') === 'incl' ? 'incl' : 'excl',
          vatRate: formString(form, 'vatRate'),
          reorderPoint: formString(form, 'reorderPoint'),
          supplierName: formString(form, 'supplierName'),
          storageLocation: formString(form, 'storageLocation'),
          isExternalPurchase: formString(form, 'isExternalPurchase') === 'true',
          categoryId: formString(form, 'categoryId'),
          removeImage: formString(form, 'removeImage') === 'true',
          image: formFile(form, 'image'),
        });
      }),
    { parse: 'none', ...doc('แก้ไขข้อมูลอะไหล่', schema.partUpdateForm) }
  )

  .post(
    '/stock/receive-barcode',
    ({ body, user }) =>
      respond('บันทึกรับเข้าไม่สำเร็จ', () => receiveStockByBarcode(user, body?.barcode)),
    { body: schema.barcodeBody, ...doc('รับเข้าทีละชิ้นด้วยบาร์โค้ด') }
  )
  .post(
    '/stock/receive-batch',
    ({ body, user }) =>
      respond('บันทึกรับเข้าเป็นชุดไม่สำเร็จ', () => receiveStockBatch(user, body ?? {})),
    { body: schema.batchBody, ...doc('รับเข้าเป็นชุด') }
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
    { parse: 'none', ...doc('จ่ายอะไหล่ออก', schema.transferForm) }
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
    { parse: 'none', ...doc('รับคืนหรือยกเลิกการจ่าย', schema.returnForm) }
  );

import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { respond } from '../../shared/errors';
import { formFile, formFiles, formString, readForm } from '../../shared/form-data';
import { doc } from '../../shared/schema';
import * as schema from './schema';
import * as tickets from './service';

// Handlers must be async: Elysia does not catch a promise that a plain handler returns, and
// the caller would get its debug page. respond() never fails, so handlers using it are safe.
export const ticketRoutes = new Elysia({ prefix: '/api/tickets', tags: ['ใบแจ้งซ่อม'] })
  .use(authPlugin)

  .get(
    '',
    async ({ user, status }) =>
      user ? tickets.getTickets() : status(401, { message: 'Unauthenticated' }),
    doc('ใบแจ้งซ่อมทั้งหมด')
  )
  .get(
    '/form-options',
    async ({ user }) => tickets.getTicketFormOptions(user),
    doc('ตัวเลือกในฟอร์มแจ้งซ่อม')
  )
  .post(
    '',
    ({ request, user }) =>
      respond('สร้างใบแจ้งซ่อมไม่สำเร็จ', async () => {
        const form = await readForm(request, user);
        return tickets.createTicket(user, {
          categoryId: formString(form, 'categoryId'),
          issue: formString(form, 'issue'),
          location: formString(form, 'location'),
          deviceName: formString(form, 'deviceName'),
          urgency: formString(form, 'urgency'),
          zoneId: formString(form, 'zoneId'),
          zoneName: formString(form, 'zoneName'),
          assetId: formString(form, 'assetId'),
          photos: formFiles(form, 'photos'),
        });
      }),
    { parse: 'none', ...doc('แจ้งซ่อมใหม่', schema.createForm) }
  )

  .patch(
    '/:ticketNo/status',
    ({ body, params, user }) =>
      respond('บันทึกสถานะไม่สำเร็จ', () =>
        tickets.updateTicketStatus(user, params.ticketNo, body?.status)
      ),
    { body: schema.statusBody, ...doc('เปลี่ยนสถานะตามขั้นตอนงาน') }
  )
  .patch(
    '/:ticketNo/details',
    ({ body, params, user }) =>
      respond('บันทึกการแก้ไขไม่สำเร็จ', () =>
        tickets.updateTicketDetails(user, params.ticketNo, body ?? {})
      ),
    { body: schema.detailsBody, ...doc('แก้ไขรายละเอียด') }
  )
  .post(
    '/:ticketNo/accept',
    ({ params, user }) =>
      respond('รับงานไม่สำเร็จ', () => tickets.acceptTicket(user, params.ticketNo)),
    doc('ช่างรับงาน')
  )
  .post(
    '/:ticketNo/assign',
    ({ body, params, user }) =>
      respond('มอบหมายงานไม่สำเร็จ', () =>
        tickets.assignTicket(user, params.ticketNo, body ?? {})
      ),
    { body: schema.assignBody, ...doc('มอบหมายงานให้ช่าง') }
  )
  .post(
    '/:ticketNo/cancel',
    ({ body, params, user }) =>
      respond('ยกเลิกใบงานไม่สำเร็จ', () =>
        tickets.cancelTicket(user, params.ticketNo, body?.reason)
      ),
    { body: schema.cancelBody, ...doc('Admin ยกเลิกใบงานทันที') }
  )
  .post(
    '/:ticketNo/cancel-request',
    ({ body, params, user }) =>
      respond('ส่งคำขอยกเลิกใบงานไม่สำเร็จ', () =>
        tickets.requestTicketCancel(user, params.ticketNo, body?.reason)
      ),
    { body: schema.cancelBody, ...doc('ส่งคำขอยกเลิกใบงานให้ Admin อนุมัติ') }
  )

  .put(
    '/:ticketNo/expenses',
    ({ body, params, user }) =>
      respond('บันทึกค่าใช้จ่ายไม่สำเร็จ', () =>
        tickets.saveTicketExpenses(user, params.ticketNo, body?.items ?? [])
      ),
    { body: schema.expensesBody, ...doc('บันทึกค่าใช้จ่าย') }
  )
  .post(
    '/:ticketNo/repair-logs',
    ({ body, params, user }) =>
      respond('บันทึกรายละเอียดการซ่อมไม่สำเร็จ', () =>
        tickets.addRepairDetailLog(user, params.ticketNo, body?.detail)
      ),
    { body: schema.repairLogBody, ...doc('เพิ่มบันทึกการซ่อม') }
  )
  .put(
    '/:ticketNo/repair-team',
    ({ body, params, user }) =>
      respond('บันทึกผู้ร่วมงานไม่สำเร็จ', () =>
        tickets.saveRepairTeam(user, params.ticketNo, body ?? {})
      ),
    { body: schema.repairTeamBody, ...doc('บันทึกผู้ร่วมงาน') }
  )
  .put(
    '/:ticketNo/vendor',
    ({ body, params, user }) =>
      respond('บันทึกข้อมูลผู้รับเหมาไม่สำเร็จ', () =>
        tickets.saveVendorDetails(user, params.ticketNo, body ?? {})
      ),
    { body: schema.vendorBody, ...doc('บันทึกผู้รับเหมา') }
  )
  .put(
    '/:ticketNo/replacement',
    ({ body, params, user }) =>
      respond('บันทึกรายละเอียดต้องเปลี่ยนใหม่ไม่สำเร็จ', () =>
        tickets.saveReplacementDetails(user, params.ticketNo, body ?? {})
      ),
    { body: schema.replacementBody, ...doc('บันทึกรายการที่ต้องเปลี่ยนใหม่') }
  )

  .post(
    '/:ticketNo/submit-repair',
    ({ request, params, user }) =>
      respond('ส่งงานให้ผู้แจ้งไม่สำเร็จ', async () => {
        const form = await readForm(request, user);
        const rawPassword = form.get('password');
        return tickets.submitRepairToReporter(
          user,
          params.ticketNo,
          formFiles(form, 'photos'),
          typeof rawPassword === 'string' ? rawPassword : ''
        );
      }),
    { parse: 'none', ...doc('ส่งงานให้ผู้แจ้งตรวจรับ', schema.submitForm) }
  )
  .post(
    '/:ticketNo/inspection',
    ({ request, params, user }) =>
      respond('บันทึกผลตรวจรับไม่สำเร็จ', async () => {
        const form = await readForm(request, user);
        return tickets.submitReporterInspection(user, params.ticketNo, {
          result: formString(form, 'result'),
          note: formString(form, 'note'),
          signerName: formString(form, 'signerName'),
          signature: formFile(form, 'signature'),
        });
      }),
    { parse: 'none', ...doc('ผู้แจ้งตรวจรับและลงลายเซ็น', schema.inspectionForm) }
  );

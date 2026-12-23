import type {
  ReplacementDetailsPayload,
  TicketExpenseInput,
  UpdateTicketDetailsPayload,
  VendorDetailsPayload,
} from './types';

import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { respond } from '../../shared/errors';
import { formFile, formFiles, formString, readForm } from '../../shared/form-data';
import * as tickets from './service';

type Body<T> = Partial<T> | null | undefined;

// Handlers must be async: Elysia does not catch a promise that a plain handler returns, and
// the caller would get its debug page. respond() never fails, so handlers using it are safe.
export const ticketRoutes = new Elysia({ prefix: '/api/tickets' })
  .use(authPlugin)

  .get('', async ({ user, status }) =>
    user ? tickets.getTickets() : status(401, { message: 'Unauthenticated' })
  )
  .get('/form-options', async ({ user }) => tickets.getTicketFormOptions(user))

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
          assetId: formString(form, 'assetId'),
          photos: formFiles(form, 'photos'),
        });
      }),
    { parse: 'none' }
  )

  .patch('/:ticketNo/status', ({ body, params, user }) =>
    respond('บันทึกสถานะไม่สำเร็จ', () =>
      tickets.updateTicketStatus(user, params.ticketNo, (body as Body<{ status: string }>)?.status ?? '')
    )
  )
  .patch('/:ticketNo/details', ({ body, params, user }) =>
    respond('บันทึกการแก้ไขไม่สำเร็จ', () =>
      tickets.updateTicketDetails(user, params.ticketNo, (body as Body<UpdateTicketDetailsPayload>) ?? {})
    )
  )
  .post('/:ticketNo/accept', ({ params, user }) =>
    respond('รับงานไม่สำเร็จ', () => tickets.acceptTicket(user, params.ticketNo))
  )
  .post('/:ticketNo/assign', ({ body, params, user }) =>
    respond('มอบหมายงานไม่สำเร็จ', () =>
      tickets.assignTicket(
        user,
        params.ticketNo,
        (body as Body<{ technicianId: string; urgency: string }>) ?? {}
      )
    )
  )
  .post('/:ticketNo/cancel', ({ body, params, user }) =>
    respond('ยกเลิกใบงานไม่สำเร็จ', () =>
      tickets.cancelTicket(user, params.ticketNo, (body as Body<{ reason: string }>)?.reason)
    )
  )

  .put('/:ticketNo/expenses', ({ body, params, user }) =>
    respond('บันทึกค่าใช้จ่ายไม่สำเร็จ', () => {
      const items = (body as Body<{ items: TicketExpenseInput[] }>)?.items;
      return tickets.saveTicketExpenses(user, params.ticketNo, Array.isArray(items) ? items : []);
    })
  )
  .post('/:ticketNo/repair-logs', ({ body, params, user }) =>
    respond('บันทึกรายละเอียดการซ่อมไม่สำเร็จ', () =>
      tickets.addRepairDetailLog(user, params.ticketNo, (body as Body<{ detail: string }>)?.detail)
    )
  )
  .put('/:ticketNo/repair-team', ({ body, params, user }) =>
    respond('บันทึกผู้ร่วมงานไม่สำเร็จ', () =>
      tickets.saveRepairTeam(
        user,
        params.ticketNo,
        (body as Body<{ workingWith: string; serviceReceiver: string }>) ?? {}
      )
    )
  )
  .put('/:ticketNo/vendor', ({ body, params, user }) =>
    respond('บันทึกข้อมูลผู้รับเหมาไม่สำเร็จ', () =>
      tickets.saveVendorDetails(user, params.ticketNo, (body as Body<VendorDetailsPayload>) ?? {})
    )
  )
  .put('/:ticketNo/replacement', ({ body, params, user }) =>
    respond('บันทึกรายละเอียดต้องเปลี่ยนใหม่ไม่สำเร็จ', () =>
      tickets.saveReplacementDetails(user, params.ticketNo, (body as Body<ReplacementDetailsPayload>) ?? {})
    )
  )

  .post(
    '/:ticketNo/submit-repair',
    ({ request, params, user }) =>
      respond('ส่งงานให้ผู้แจ้งไม่สำเร็จ', async () => {
        const form = await readForm(request, user);
        return tickets.submitRepairToReporter(user, params.ticketNo, formFiles(form, 'photos'));
      }),
    { parse: 'none' }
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
    { parse: 'none' }
  );

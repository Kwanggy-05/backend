import type {
  ReplacementDetailsPayload,
  TicketExpenseInput,
  UpdateTicketDetailsPayload,
  VendorDetailsPayload,
} from '../types';

import { Elysia } from 'elysia';

import { authPlugin } from '../shared/auth-guard';
import {
  acceptTicket,
  addRepairDetailLog,
  assignTicket,
  cancelTicket,
  createTicket,
  getTicketFormOptions,
  getTickets,
  saveReplacementDetails,
  saveRepairTeam,
  saveTicketExpenses,
  saveVendorDetails,
  submitRepairToReporter,
  submitReporterInspection,
  updateTicketDetails,
  updateTicketStatus,
} from '../services/tickets';

// ----------------------------------------------------------------------

export const ticketRoutes = new Elysia()
  .use(authPlugin)
  .get('/api/tickets', async ({ set, user }) => {
    if (!user) {
      set.status = 401;
      return { message: 'Unauthenticated' };
    }
    return getTickets();
  })
  .get('/api/tickets/form-options', async ({ user }) => {
    return getTicketFormOptions(user);
  })
  .post(
    '/api/tickets',
    async ({ request, user }) => {
      if (!user) return createTicket(user, new FormData());
      const formData = (await request.formData()) as unknown as FormData;
      return createTicket(user, formData);
    },
    { parse: 'none' }
  )
  .patch('/api/tickets/:ticketNo/status', async ({ body, params, user }) => {
    const { status } = (body ?? {}) as { status?: string };
    return updateTicketStatus(user, params.ticketNo, String(status ?? ''));
  })
  .patch('/api/tickets/:ticketNo/details', async ({ body, params, user }) => {
    return updateTicketDetails(
      user,
      params.ticketNo,
      (body ?? {}) as UpdateTicketDetailsPayload
    );
  })
  .post('/api/tickets/:ticketNo/accept', async ({ params, user }) => {
    return acceptTicket(user, params.ticketNo);
  })
  .post('/api/tickets/:ticketNo/assign', async ({ body, params, user }) => {
    const { technicianId, urgency } = (body ?? {}) as { technicianId?: string; urgency?: string };
    return assignTicket(
      user,
      params.ticketNo,
      String(technicianId ?? ''),
      String(urgency ?? '')
    );
  })
  .post('/api/tickets/:ticketNo/cancel', async ({ body, params, user }) => {
    const { reason } = (body ?? {}) as { reason?: string };
    return cancelTicket(user, params.ticketNo, String(reason ?? ''));
  })
  .put('/api/tickets/:ticketNo/expenses', async ({ body, params, user }) => {
    const { items } = (body ?? {}) as { items?: TicketExpenseInput[] };
    return saveTicketExpenses(user, params.ticketNo, Array.isArray(items) ? items : []);
  })
  .post('/api/tickets/:ticketNo/repair-logs', async ({ body, params, user }) => {
    const { detail } = (body ?? {}) as { detail?: string };
    return addRepairDetailLog(user, params.ticketNo, String(detail ?? ''));
  })
  .put('/api/tickets/:ticketNo/repair-team', async ({ body, params, user }) => {
    const { workingWith, serviceReceiver } = (body ?? {}) as {
      workingWith?: string;
      serviceReceiver?: string;
    };
    return saveRepairTeam(
      user,
      params.ticketNo,
      String(workingWith ?? ''),
      String(serviceReceiver ?? '')
    );
  })
  .put('/api/tickets/:ticketNo/vendor', async ({ body, params, user }) => {
    return saveVendorDetails(user, params.ticketNo, (body ?? {}) as VendorDetailsPayload);
  })
  .put('/api/tickets/:ticketNo/replacement', async ({ body, params, user }) => {
    return saveReplacementDetails(
      user,
      params.ticketNo,
      (body ?? {}) as ReplacementDetailsPayload
    );
  })
  .post(
    '/api/tickets/:ticketNo/submit-repair',
    async ({ request, params, user }) => {
      if (!user) return submitRepairToReporter(user, params.ticketNo, undefined);
      const contentType = request.headers.get('content-type') ?? '';
      const formData =
        contentType.includes('multipart/form-data') || contentType.includes('application/x-www-form-urlencoded')
          ? ((await request.formData()) as unknown as FormData)
          : undefined;
      return submitRepairToReporter(user, params.ticketNo, formData);
    },
    { parse: 'none' }
  )
  .post(
    '/api/tickets/:ticketNo/inspection',
    async ({ request, params, user }) => {
      if (!user) return submitReporterInspection(user, params.ticketNo, new FormData());
      const formData = (await request.formData()) as unknown as FormData;
      return submitReporterInspection(user, params.ticketNo, formData);
    },
    { parse: 'none' }
  );

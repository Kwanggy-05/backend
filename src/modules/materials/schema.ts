import { field, jsonBody } from '../../shared/schema';

export const createBody = jsonBody({
  ticketNo: field('เลขใบงาน (จำเป็น)'),
  partId: field('id อะไหล่ (จำเป็น)'),
  qty: field('จำนวน (จำเป็น)'),
  note: field('หมายเหตุ'),
});

export const rejectBody = jsonBody({ reason: field('เหตุผล') });

import { beforeAll, expect, test } from 'bun:test';

import { call, fail, form, photo, row, rows, signedIn, whileInsertsFail, type Session } from './support';

let reporter: Session;
let supervisor: Session;
let categoryId: string;
let seq = 0;

beforeAll(async () => {
  reporter = await signedIn('M-REPORTER', 'reporter', 'technician');
  supervisor = await signedIn('M-SUP', 'supervisor');
  categoryId = (await row(`SELECT id FROM master_data WHERE code = 'JOB-EL'`)).id;
});

async function ticketIn(status: string) {
  const { ticketNo } = (await call(reporter, 'POST', '/api/tickets', form({ categoryId, issue: 'x', photos: photo() }))).body;
  await rows(`UPDATE tickets SET status = $2::ticket_status WHERE ticket_no = $1`, [ticketNo, status]);
  return ticketNo as string;
}

async function part(stockQty: number) {
  seq += 1;
  const fields = { code: `M-${seq}`, name: 'ฟิวส์', unit: 'ตัว', costInput: '25', stockQty: String(stockQty), reorderPoint: '0' };
  return (await call(reporter, 'POST', '/api/spare-parts', form(fields))).body.item.id as string;
}

const ask = (body: unknown) => call(reporter, 'POST', '/api/material-requests', body);
const decide = (requestNo: string, action: string, body?: unknown) =>
  call(supervisor, 'POST', `/api/material-requests/${requestNo}/${action}`, body);
const stockOf = async (id: string) => (await row(`SELECT stock_qty FROM spare_parts WHERE id = $1`, [id])).stock_qty;
const ticket = (no: string) => row(`SELECT status::text AS status, parts_cost::float AS cost FROM tickets WHERE ticket_no = $1`, [no]);

test('request, then approve: stock goes down, the cost lands on the ticket and repair resumes', async () => {
  const ticketNo = await ticketIn('waiting_parts');
  const partId = await part(10);
  const asked = await ask({ ticketNo, partId, qty: 4, note: ' ด่วน ' });
  expect(asked.body).toEqual({
    ok: true,
    item: {
      id: expect.stringMatching(/^MR-\d{4}-\d{3}$/),
      jobId: ticketNo,
      partCode: `M-${seq}`,
      partName: 'ฟิวส์',
      qty: 4,
      unit: 'ตัว',
      requester: 'M-REPORTER',
      status: 'รออนุมัติ',
      erpDocNo: '-',
      createdAt: expect.stringMatching(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/),
      note: 'ด่วน',
      amount: 100,
    },
  });
  expect(await stockOf(partId)).toBe(10);

  const requestNo = asked.body.item.id;
  expect((await call(reporter, 'GET', '/api/material-requests')).body.at(-1)).toEqual(asked.body.item);

  const approved = await decide(requestNo, 'approve');
  expect(approved.body).toEqual({
    ok: true,
    requestNo,
    erpDocNo: expect.stringMatching(/^ERP-IS-\d+$/),
    status: 'เบิก ERP แล้ว',
    ticketNo,
    ticketStatus: 'repairing',
    partsCostAdded: 100,
  });
  expect(await stockOf(partId)).toBe(6);
  expect(await ticket(ticketNo)).toEqual({ status: 'repairing', cost: 100 });
  expect(
    await row(`SELECT movement_type::text AS type, quantity_change AS change, balance_after AS balance, ref_doc AS ref
               FROM stock_movements WHERE part_id = $1 ORDER BY id DESC LIMIT 1`, [partId])
  ).toEqual({ type: 'issue', change: -4, balance: 6, ref: approved.body.erpDocNo });
  expect(
    await row(`SELECT h.to_status::text AS "to", h.note FROM ticket_status_history h JOIN tickets t ON t.id = h.ticket_id
               WHERE t.ticket_no = $1 ORDER BY h.id DESC LIMIT 1`, [ticketNo])
  ).toEqual({ to: 'repairing', note: `เบิกอะไหล่ ${requestNo} แล้ว กลับเข้าสู่การซ่อม` });

  expect((await decide(requestNo, 'approve')).body).toEqual(fail('รายการนี้เบิก ERP แล้ว'));
  expect((await decide(requestNo, 'reject')).body).toEqual(fail('ไม่สามารถปฏิเสธรายการที่เบิก ERP แล้ว'));
  expect(await stockOf(partId)).toBe(6);
});

test('a ticket that is not waiting for parts keeps its status', async () => {
  const ticketNo = await ticketIn('accepted');
  const requestNo = (await ask({ ticketNo, partId: await part(1), qty: 1 })).body.item.id;
  expect((await decide(requestNo, 'approve')).body).toMatchObject({ ok: true, ticketStatus: 'accepted' });
});

test('issue works only for requests that are already approved', async () => {
  const requestNo = (await ask({ ticketNo: await ticketIn('repairing'), partId: await part(1), qty: 1 })).body.item.id;
  expect((await decide(requestNo, 'issue')).body).toEqual(fail('สถานะรายการไม่สามารถดำเนินการได้'));
  await rows(`UPDATE material_requests SET status = 'approved' WHERE request_no = $1`, [requestNo]);
  expect((await decide(requestNo, 'issue')).body).toMatchObject({ ok: true, status: 'เบิก ERP แล้ว' });
});

test('approving more than the stock changes nothing', async () => {
  const ticketNo = await ticketIn('waiting_parts');
  const partId = await part(2);
  const requestNo = (await ask({ ticketNo, partId, qty: 3 })).body.item.id;
  expect((await decide(requestNo, 'approve')).body).toEqual(fail('สต๊อกอะไหล่ไม่เพียงพอ (คงเหลือ 2 ฟิวส์)'));
  expect(await stockOf(partId)).toBe(2);
  expect(await ticket(ticketNo)).toEqual({ status: 'waiting_parts', cost: 0 });
});

test('approving is undone when a later step fails', async () => {
  const ticketNo = await ticketIn('waiting_parts');
  const partId = await part(5);
  const requestNo = (await ask({ ticketNo, partId, qty: 1 })).body.item.id;
  await whileInsertsFail('ticket_status_history', async () => {
    expect((await decide(requestNo, 'approve')).body.ok).toBe(false);
  });
  expect(await stockOf(partId)).toBe(5);
  expect(await ticket(ticketNo)).toEqual({ status: 'waiting_parts', cost: 0 });
  expect((await decide(requestNo, 'approve')).body.ok).toBe(true);
});

test('approving twice at the same moment takes the stock once', async () => {
  const partId = await part(5);
  const requestNo = (await ask({ ticketNo: await ticketIn('repairing'), partId, qty: 2 })).body.item.id;
  const results = await Promise.all([decide(requestNo, 'approve'), decide(requestNo, 'approve')]);
  expect(results.map((r) => r.body.ok).sort()).toEqual([false, true]);
  expect(await stockOf(partId)).toBe(3);
});

test('reject', async () => {
  const partId = await part(5);
  const requestNo = (await ask({ ticketNo: await ticketIn('repairing'), partId, qty: 2 })).body.item.id;
  expect((await decide(requestNo, 'reject', { reason: 'ไม่จำเป็น' })).body).toEqual({ ok: true, requestNo, status: 'ปฏิเสธ' });
  expect(await stockOf(partId)).toBe(5);
  expect((await decide(requestNo, 'approve')).body).toEqual(fail('รายการนี้ถูกปฏิเสธแล้ว'));
  expect((await decide(requestNo, 'reject')).body).toEqual(fail('รายการนี้ถูกปฏิเสธแล้ว'));
  expect((await decide('MR-NONE', 'reject')).body).toEqual(fail('ไม่พบรายการขอเบิก'));
});

test('requests are refused without a valid ticket, part or quantity', async () => {
  const ticketNo = await ticketIn('repairing');
  const partId = await part(5);
  expect((await ask({ partId, qty: 1 })).body).toEqual(fail('กรุณาเลือก Job'));
  expect((await ask({ ticketNo, qty: 1 })).body).toEqual(fail('กรุณาเลือกอะไหล่'));
  expect((await ask({ ticketNo, partId, qty: 0 })).body).toEqual(fail('จำนวนต้องมากกว่า 0'));
  expect((await ask({ ticketNo: 'MT-NONE', partId, qty: 1 })).body).toEqual(fail('ไม่พบ Job ที่เลือก'));
  expect((await ask({ ticketNo, partId: '999999', qty: 1 })).body).toEqual(fail('ไม่พบอะไหล่ที่เลือก'));
  expect((await ask({ ticketNo: await ticketIn('closed'), partId, qty: 1 })).body).toEqual(
    fail('ไม่สามารถขอเบิกอะไหล่ให้ใบงานที่ปิดหรือยกเลิกแล้วได้')
  );
});

import { beforeAll, expect, test } from 'bun:test';

import { call, fail, form, photo, row, rows, signedIn, steady, whileInsertsFail, type Session } from './support';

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

test('request, approve, then issue: stock goes down only on issue, the cost lands on the ticket and repair resumes', async () => {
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

  expect((await decide(requestNo, 'approve')).body).toEqual({ ok: true, requestNo, status: 'อนุมัติแล้ว' });
  expect(await stockOf(partId)).toBe(10);
  expect(await ticket(ticketNo)).toEqual({ status: 'waiting_parts', cost: 0 });
  expect((await decide(requestNo, 'approve')).body).toEqual(fail('รายการนี้อนุมัติแล้ว'));

  const approved = await decide(requestNo, 'issue');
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
  expect((await decide(requestNo, 'issue')).body).toEqual(fail('รายการนี้เบิก ERP แล้ว'));
  expect((await decide(requestNo, 'reject')).body).toEqual(fail('ไม่สามารถปฏิเสธรายการที่เบิก ERP แล้ว'));
  expect(await stockOf(partId)).toBe(6);
});

test('a ticket that is not waiting for parts keeps its status', async () => {
  const ticketNo = await ticketIn('accepted');
  const requestNo = (await ask({ ticketNo, partId: await part(1), qty: 1 })).body.item.id;
  await decide(requestNo, 'approve');
  expect((await decide(requestNo, 'issue')).body).toMatchObject({ ok: true, ticketStatus: 'accepted' });
});

test('issue works only for requests that are already approved', async () => {
  const requestNo = (await ask({ ticketNo: await ticketIn('repairing'), partId: await part(1), qty: 1 })).body.item.id;
  expect((await decide(requestNo, 'issue')).body).toEqual(fail('กรุณาอนุมัติรายการก่อนเบิก ERP'));
  await decide(requestNo, 'approve');
  expect((await decide(requestNo, 'issue')).body).toMatchObject({ ok: true, status: 'เบิก ERP แล้ว' });
});

test('issuing more than the stock changes nothing', async () => {
  const ticketNo = await ticketIn('waiting_parts');
  const partId = await part(2);
  const requestNo = (await ask({ ticketNo, partId, qty: 3 })).body.item.id;
  expect((await decide(requestNo, 'approve')).body.ok).toBe(true);
  expect((await decide(requestNo, 'issue')).body).toEqual(fail('สต๊อกอะไหล่ไม่เพียงพอ (คงเหลือ 2 ฟิวส์)'));
  expect(await stockOf(partId)).toBe(2);
  expect(await ticket(ticketNo)).toEqual({ status: 'waiting_parts', cost: 0 });
});

test('issuing is undone when a later step fails', async () => {
  const ticketNo = await ticketIn('waiting_parts');
  const partId = await part(5);
  const requestNo = (await ask({ ticketNo, partId, qty: 1 })).body.item.id;
  await decide(requestNo, 'approve');
  await whileInsertsFail('ticket_status_history', async () => {
    expect((await decide(requestNo, 'issue')).body.ok).toBe(false);
  });
  expect(await stockOf(partId)).toBe(5);
  expect(await ticket(ticketNo)).toEqual({ status: 'waiting_parts', cost: 0 });
  expect((await decide(requestNo, 'issue')).body.ok).toBe(true);
});

test('issuing twice at the same moment takes the stock once', async () => {
  const partId = await part(5);
  const requestNo = (await ask({ ticketNo: await ticketIn('repairing'), partId, qty: 2 })).body.item.id;
  await decide(requestNo, 'approve');
  const results = await Promise.all([decide(requestNo, 'issue'), decide(requestNo, 'issue')]);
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

test('an approved request can no longer be rejected', async () => {
  const partId = await part(5);
  const requestNo = (await ask({ ticketNo: await ticketIn('repairing'), partId, qty: 2 })).body.item.id;
  await decide(requestNo, 'approve');
  expect((await decide(requestNo, 'reject')).body).toEqual(fail('ไม่สามารถปฏิเสธรายการที่อนุมัติแล้ว'));
  expect((await decide(requestNo, 'issue')).body).toMatchObject({ ok: true, status: 'เบิก ERP แล้ว' });
  expect(await stockOf(partId)).toBe(3);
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

test('every action leaves the same records behind', async () => {
  const { audit } = await row(`SELECT max(id) AS audit FROM audit_logs`);
  const ticketNo = await ticketIn('waiting_parts');
  const partId = await part(9);
  const first = (await ask({ ticketNo, partId, qty: 2.9, note: 'ก' })).body.item.id;
  const second = (await ask({ ticketNo, partId, qty: 1 })).body.item.id;
  const third = (await ask({ ticketNo, partId, qty: 1 })).body.item.id;
  await decide(first, 'approve');
  await decide(first, 'issue');
  await decide(second, 'reject', { reason: ' ไม่ใช้ ' });
  await rows(`UPDATE material_requests SET status = 'approved', erp_doc_no = 'ERP-X' WHERE request_no = $1`, [third]);
  await decide(third, 'issue');

  const names = { [ticketNo.slice(-5)]: 'TICKET', [first.slice(-3)]: 'R1', [second.slice(-3)]: 'R2', [third.slice(-3)]: 'R3' };
  const asked = [first, second, third];
  const id = await row(`SELECT id FROM material_requests WHERE request_no = $1`, [first]);
  expect(
    steady(
      {
        audit: await rows(`SELECT actor_name, action, entity_type, entity_id, detail FROM audit_logs WHERE id > $1 AND entity_type = 'material_request' ORDER BY id`, [audit]),
        requests: await rows(
          `SELECT part_code, part_name, qty, unit, requester_name, status::text, erp_doc_no, note, approved_by IS NOT NULL AS has_approver, approved_at IS NOT NULL AS has_time
           FROM material_requests WHERE request_no = ANY($1) ORDER BY id`,
          [asked]
        ),
        movements: await rows(
          `SELECT part_name, movement_type::text, quantity_change, balance_after, ref_doc, actor_name, note FROM stock_movements WHERE part_id = $1 ORDER BY id`,
          [partId]
        ),
        history: await rows(
          `SELECT from_status::text, to_status::text, changed_by_name, note FROM ticket_status_history WHERE ticket_id = (SELECT id FROM tickets WHERE ticket_no = $1) ORDER BY id`,
          [ticketNo]
        ),
        ticket: await ticket(ticketNo),
      },
      { [`ERP-IS-${88250 + Number(id.id)}`]: 'ERP-NEW', ...names }
    )
  ).toMatchSnapshot();
});

const direct = (body: unknown, who: Session = reporter) =>
  call(who, 'POST', '/api/material-requests/direct-issue', body);

test('direct issue deducts stock, books cost and records issued requests without approval', async () => {
  const ticketNo = await ticketIn('waiting_parts');
  const partA = await part(10);
  const partB = await part(5);
  const res = await direct({
    ticketNo,
    items: [
      { partId: partA, qty: 3 },
      { partId: partB, qty: 2 },
    ],
    note: ' เปลี่ยนด่วน ',
  });

  expect(res.body).toMatchObject({
    ok: true,
    ticketNo,
    ticketStatus: 'repairing',
    partsCostAdded: 125,
  });
  expect(res.body.items).toHaveLength(2);
  expect(res.body.items[0]).toMatchObject({
    partId: partA,
    partName: 'ฟิวส์',
    qty: 3,
    unit: 'ตัว',
    unitCost: 25,
    amount: 75,
    stockAfter: 7,
  });
  expect(res.body.items[0].requestNo).toMatch(/^MR-\d{4}-\d{3}$/);
  expect(res.body.items[0].erpDocNo).toMatch(/^ERP-IS-\d+$/);
  expect(res.body.items[1]).toMatchObject({
    partId: partB,
    qty: 2,
    amount: 50,
    stockAfter: 3,
  });
  expect(await stockOf(partA)).toBe(7);
  expect(await stockOf(partB)).toBe(3);
  expect(await ticket(ticketNo)).toEqual({ status: 'repairing', cost: 125 });

  const requests = await rows(
    `SELECT request_no, qty, status::text AS status, erp_doc_no, approved_by, approved_at, note
     FROM material_requests WHERE ticket_id = (SELECT id FROM tickets WHERE ticket_no = $1) ORDER BY id`,
    [ticketNo]
  );
  expect(requests).toHaveLength(2);
  expect(requests[0]).toMatchObject({
    request_no: res.body.items[0].requestNo,
    qty: 3,
    status: 'erp_issued',
    erp_doc_no: res.body.items[0].erpDocNo,
    approved_by: String(reporter.id),
    note: 'เปลี่ยนด่วน',
  });
  expect(requests[0].approved_at).not.toBeNull();
  expect(requests[1]).toMatchObject({ qty: 2, status: 'erp_issued' });

  const movements = await rows(
    `SELECT movement_type::text AS type, quantity_change AS change, balance_after AS balance, ref_doc AS ref
     FROM stock_movements WHERE part_id = ANY($1::bigint[]) AND movement_type = 'issue' ORDER BY id`,
    [[partA, partB]]
  );
  expect(movements).toEqual([
    { type: 'issue', change: -3, balance: 7, ref: res.body.items[0].erpDocNo },
    { type: 'issue', change: -2, balance: 3, ref: res.body.items[1].erpDocNo },
  ]);
  expect(
    await rows(
      `SELECT to_status::text AS to_status, note FROM ticket_status_history
       WHERE ticket_id = (SELECT id FROM tickets WHERE ticket_no = $1) AND to_status = 'repairing'
       ORDER BY id`,
      [ticketNo]
    )
  ).toEqual([{ to_status: 'repairing', note: expect.stringContaining(res.body.items[0].requestNo) }]);
  expect(
    await row(
      `SELECT count(*)::int AS count FROM audit_logs
       WHERE action = 'material_request.direct_issue' AND entity_id = ANY($1::text[])`,
      [[res.body.items[0].requestNo, res.body.items[1].requestNo]]
    )
  ).toEqual({ count: 2 });
});

test('direct issue takes stock only once when the same part is listed twice', async () => {
  const ticketNo = await ticketIn('repairing');
  const partId = await part(3);
  const res = await direct({
    ticketNo,
    items: [
      { partId, qty: 2 },
      { partId, qty: 1 },
    ],
  });

  expect(res.body).toMatchObject({ ok: true, ticketStatus: 'repairing', partsCostAdded: 75 });
  expect(res.body.items).toHaveLength(1);
  expect(res.body.items[0]).toMatchObject({ partId, qty: 3, amount: 75, stockAfter: 0 });
  expect(await stockOf(partId)).toBe(0);
  expect(
    await row(
      `SELECT count(*)::int AS count FROM material_requests
       WHERE ticket_id = (SELECT id FROM tickets WHERE ticket_no = $1)`,
      [ticketNo]
    )
  ).toEqual({ count: 1 });
});

test('direct issue changes nothing when any part in the list is short of stock', async () => {
  const ticketNo = await ticketIn('waiting_parts');
  const enough = await part(5);
  const short = await part(1);
  const res = await direct({
    ticketNo,
    items: [
      { partId: enough, qty: 2 },
      { partId: short, qty: 2 },
    ],
  });

  expect(res.body).toEqual(fail('สต๊อกอะไหล่ไม่เพียงพอ (คงเหลือ 1 ฟิวส์)'));
  expect(await stockOf(enough)).toBe(5);
  expect(await stockOf(short)).toBe(1);
  expect(await ticket(ticketNo)).toEqual({ status: 'waiting_parts', cost: 0 });
  expect(
    await row(
      `SELECT count(*)::int AS count FROM material_requests
       WHERE ticket_id = (SELECT id FROM tickets WHERE ticket_no = $1)`,
      [ticketNo]
    )
  ).toEqual({ count: 0 });
  expect(
    await row(
      `SELECT count(*)::int AS count FROM stock_movements
       WHERE part_id = ANY($1::bigint[]) AND movement_type = 'issue'`,
      [[enough, short]]
    )
  ).toEqual({ count: 0 });
});

test('direct issue is undone when recording the ticket status change fails', async () => {
  const ticketNo = await ticketIn('waiting_parts');
  const partId = await part(4);
  await whileInsertsFail('ticket_status_history', async () => {
    expect((await direct({ ticketNo, items: [{ partId, qty: 2 }] })).body.ok).toBe(false);
  });
  expect(await stockOf(partId)).toBe(4);
  expect(await ticket(ticketNo)).toEqual({ status: 'waiting_parts', cost: 0 });
  expect(
    await row(
      `SELECT count(*)::int AS count FROM material_requests
       WHERE ticket_id = (SELECT id FROM tickets WHERE ticket_no = $1)`,
      [ticketNo]
    )
  ).toEqual({ count: 0 });
});

test('direct issue validates inputs, ticket state and staff permission', async () => {
  const ticketNo = await ticketIn('repairing');
  const partId = await part(5);
  const onlyReporter = await signedIn('M-ONLY-REPORTER', 'reporter');

  expect((await direct({ ticketNo, items: [] })).body).toEqual(
    fail('กรุณาเลือกอะไหล่ที่ต้องการเบิก')
  );
  expect((await direct({ ticketNo, items: [{ partId, qty: 0 }] })).body).toEqual(
    fail('จำนวนต้องมากกว่า 0')
  );
  expect((await direct({ items: [{ partId, qty: 1 }] })).body).toEqual(fail('กรุณาเลือก Job'));
  expect((await direct({ ticketNo: 'MT-NONE', items: [{ partId, qty: 1 }] })).body).toEqual(
    fail('ไม่พบ Job ที่เลือก')
  );
  expect((await direct({ ticketNo: await ticketIn('closed'), items: [{ partId, qty: 1 }] })).body).toEqual(
    fail('ไม่สามารถเบิกอะไหล่ให้ใบงานที่ปิดหรือยกเลิกแล้วได้')
  );
  expect(
    (await direct({ ticketNo: await ticketIn('pending_cancel'), items: [{ partId, qty: 1 }] })).body
  ).toEqual(fail('ใบงานนี้อยู่ระหว่างรออนุมัติยกเลิก ไม่สามารถเบิกอะไหล่ได้'));
  expect((await direct({ ticketNo, items: [{ partId, qty: 1 }] }, onlyReporter)).body).toEqual(
    fail('ไม่มีสิทธิ์ดำเนินการนี้')
  );
});


test('concurrent direct issues on the same part never oversell stock', async () => {
  const ticketNo = await ticketIn('repairing');
  const partId = await part(3);
  const results = await Promise.all([
    direct({ ticketNo, items: [{ partId, qty: 2 }] }),
    direct({ ticketNo, items: [{ partId, qty: 2 }] }),
  ]);
  expect(results.map((r) => r.body.ok).sort()).toEqual([false, true]);
  expect(await stockOf(partId)).toBe(1);
  expect(
    await row(
      `SELECT count(*)::int AS count FROM material_requests
       WHERE ticket_id = (SELECT id FROM tickets WHERE ticket_no = $1)`,
      [ticketNo]
    )
  ).toEqual({ count: 1 });
});

test('direct issue and an approved ERP issue on the same ticket do not deadlock', async () => {
  for (let i = 0; i < 10; i += 1) {
    const ticketNo = await ticketIn('repairing');
    const partId = await part(50);
    const requestNo = (await ask({ ticketNo, partId, qty: 1 })).body.item.id;
    await decide(requestNo, 'approve');
    const results = await Promise.all([
      decide(requestNo, 'issue'),
      direct({ ticketNo, items: [{ partId, qty: 1 }] }),
    ]);
    expect(results.map((r) => r.body.ok)).toEqual([true, true]);
  }
});

test.each(['closed', 'cancelled'])('an approved request is not issued once its ticket is %s', async (status) => {
  const ticketNo = await ticketIn('repairing');
  const partId = await part(5);
  const requestNo = (await ask({ ticketNo, partId, qty: 2 })).body.item.id;
  await decide(requestNo, 'approve');
  await rows(`UPDATE tickets SET status = $2::ticket_status WHERE ticket_no = $1`, [ticketNo, status]);

  expect((await decide(requestNo, 'issue')).body).toEqual(fail('ใบงานนี้ปิดหรือยกเลิกแล้ว'));
  expect(await stockOf(partId)).toBe(5);
  expect(await ticket(ticketNo)).toEqual({ status, cost: 0 });
  expect(await row(`SELECT status::text AS status, erp_doc_no FROM material_requests WHERE request_no = $1`, [requestNo])).toEqual({
    status: 'approved',
    erp_doc_no: null,
  });
});

// Last in this file, because every later request in it would get a number above 1000.
test('request numbers go on after 999', async () => {
  const ticketNo = await ticketIn('repairing');
  const partId = await part(5);
  const next = async () => (await ask({ ticketNo, partId, qty: 1 })).body.item?.id as string;
  const first = await next();
  const month = first.slice(0, 'MR-0000-'.length);
  await rows(`UPDATE material_requests SET request_no = $2 WHERE request_no = $1`, [first, `${month}999`]);

  expect([await next(), await next(), await next()]).toEqual([`${month}1000`, `${month}1001`, `${month}1002`]);
});

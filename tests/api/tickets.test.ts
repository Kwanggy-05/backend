import { beforeAll, describe, expect, test } from 'bun:test';

import { call, fail, form, photo, row, rows, signedIn, whileInsertsFail, PASSWORD, type Session } from './support';

let reporter: Session;
let tech: Session;
let otherTech: Session;
let supervisor: Session;
let categoryId: string;

beforeAll(async () => {
  reporter = await signedIn('K-REPORTER', 'reporter');
  tech = await signedIn('K-TECH', 'technician');
  otherTech = await signedIn('K-TECH2', 'technician');
  supervisor = await signedIn('K-SUP', 'supervisor');
  categoryId = (await row(`SELECT id FROM master_data WHERE code = 'JOB-EL'`)).id;
});

const THAI_TIME = /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2}$/;

const create = (fields: Parameters<typeof form>[0] = {}, who = reporter) =>
  call(who, 'POST', '/api/tickets', form({ categoryId, issue: 'ไฟดับ', photos: photo(), ...fields }));

/** A ticket already in the given status. */
async function ticketIn(status: string) {
  const { ticketNo } = (await create()).body;
  await rows(`UPDATE tickets SET status = $2::ticket_status WHERE ticket_no = $1`, [ticketNo, status]);
  return ticketNo as string;
}

const db = (ticketNo: string) => row(`SELECT * FROM tickets WHERE ticket_no = $1`, [ticketNo]);
const act = (who: Session, method: string, ticketNo: string, action: string, body?: unknown) =>
  call(who, method, `/api/tickets/${ticketNo}/${action}`, body);
const lastHistory = (ticketNo: string) =>
  row(
    `SELECT h.from_status::text AS "from", h.to_status::text AS "to", h.changed_by_name AS by, h.note
     FROM ticket_status_history h JOIN tickets t ON t.id = h.ticket_id
     WHERE t.ticket_no = $1 ORDER BY h.id DESC LIMIT 1`,
    [ticketNo]
  );
const lastAudit = (ticketNo: string) =>
  row(`SELECT action, actor_name AS by, detail FROM audit_logs WHERE entity_id = $1 ORDER BY id DESC LIMIT 1`, [ticketNo]);
const shown = async (ticketNo: string) =>
  (await call(reporter, 'GET', '/api/tickets')).body.find((t: any) => t.id === ticketNo);

describe('create', () => {
  test('saves the ticket, its first history line, photos, notification and audit log', async () => {
    const zone = await row(`SELECT id FROM master_data WHERE code = 'ZONE-A'`);
    const asset = await row(`SELECT id, asset_code, name FROM assets ORDER BY id LIMIT 1`);
    const before = await row(`SELECT COALESCE(MAX(queue_no), 0) AS q FROM tickets WHERE status NOT IN ('closed','cancelled')`);
    const res = await create({
      issue: '  ไฟกระพริบ  ',
      location: 'อาคาร 1',
      urgency: 'เร่งด่วน',
      zoneId: zone.id,
      assetId: asset.id,
      photos: [photo('a.png'), photo('b.jpg', 'image/jpeg')],
    });
    expect(res.body).toEqual({ ok: true, ticketNo: expect.stringMatching(/^MT-\d{4}-\d{5}$/) });
    const no = res.body.ticketNo;

    expect(await db(no)).toMatchObject({
      status: 'waiting',
      source: 'user',
      queue_no: before.q + 1,
      reporter_id: String(reporter.id),
      reporter_name: 'K-REPORTER',
      reporter_dept: 'Test dept',
      reporter_phone: '0800000000',
      issue: 'ไฟกระพริบ',
      location: 'อาคาร 1',
      urgency: 'urgent',
      zone_id: zone.id,
      asset_id: asset.id,
      asset_code: asset.asset_code,
      device_name: asset.name,
      category_short: 'ไฟ',
    });
    expect(await lastHistory(no)).toEqual({ from: null, to: 'waiting', by: 'K-REPORTER', note: 'สร้างใบแจ้งซ่อม' });
    expect(await lastAudit(no)).toMatchObject({ action: 'ticket.create', by: 'K-REPORTER', detail: { attachmentCount: 2 } });
    expect(await row(`SELECT title, message, user_id FROM notifications ORDER BY id DESC LIMIT 1`)).toEqual({
      title: 'ใบแจ้งซ่อมใหม่',
      message: `${no} · ไฟกระพริบ`,
      user_id: null,
    });

    const { photos } = await shown(no);
    expect(photos.map((p: any) => [p.type, p.fileName])).toEqual([
      ['reporter_photo', 'a.png'],
      ['reporter_photo', 'b.jpg'],
    ]);
    const file = await call(reporter, 'GET', photos[0].url);
    expect(file.status).toBe(200);
    expect(file.headers.get('content-type')).toContain('image/png');
  });

  test.each([
    ['no category', { categoryId: undefined }, 'กรุณาเลือกประเภทงาน'],
    ['category is not a number', { categoryId: 'abc' }, 'กรุณาเลือกประเภทงาน'],
    ['unknown category', { categoryId: '999999' }, 'ไม่พบประเภทงานที่เลือก'],
    ['blank issue', { issue: '   ' }, 'กรุณาระบุปัญหาที่พบ'],
    ['bad urgency', { urgency: 'asap' }, 'ระดับความเร่งด่วนไม่ถูกต้อง'],
    ['bad zone', { zoneId: 'x' }, 'โซนไม่ถูกต้อง'],
    ['unknown zone', { zoneId: '999999' }, 'ไม่พบโซนที่เลือก'],
    ['bad asset', { assetId: 'x' }, 'อุปกรณ์ไม่ถูกต้อง'],
    ['unknown asset', { assetId: '999999' }, 'ไม่พบอุปกรณ์ที่เลือก'],
    ['no photo', { photos: undefined }, 'กรุณาแนบรูปงานที่แจ้งซ่อมอย่างน้อย 1 รูป'],
    ['empty photo', { photos: photo('a.png', 'image/png', 0) }, 'ไฟล์รูปภาพว่างเปล่า'],
    ['not an image', { photos: photo('a.pdf', 'application/pdf') }, 'รองรับเฉพาะไฟล์รูปภาพเท่านั้น'],
    ['svg', { photos: photo('a.svg', 'image/svg+xml') }, 'รองรับเฉพาะรูปภาพ JPG, PNG, WEBP, GIF, HEIC หรือ BMP'],
    ['over 10 MB', { photos: photo('a.png', 'image/png', 10 * 1024 * 1024 + 1) }, 'ไฟล์รูปภาพต้องมีขนาดไม่เกิน 10 MB'],
    [
      'more than 4 photos',
      { photos: Array.from({ length: 5 }, (_, i) => photo(`p${i + 1}.png`)) },
      'แนบรูปงานได้สูงสุด 4 รูป',
    ],
  ])('is refused: %s', async (_name, fields, message) => {
    const count = `SELECT count(*)::int AS n FROM tickets`;
    const before = await row(count);
    expect((await create(fields)).body).toEqual(fail(message));
    expect(await row(count)).toEqual(before);
  });

  test('tickets created at the same moment get different numbers', async () => {
    const made = await Promise.all(Array.from({ length: 5 }, () => create()));
    expect(new Set(made.map((r) => r.body.ticketNo)).size).toBe(5);
  });

  test('nothing is saved when a later step fails', async () => {
    const count = `SELECT (SELECT count(*) FROM tickets) AS t, (SELECT count(*) FROM ticket_attachments) AS a`;
    const before = await row(count);
    await whileInsertsFail('notifications', async () => {
      expect((await create()).body.ok).toBe(false);
    });
    expect(await row(count)).toEqual(before);
  });
});

describe('accept and assign', () => {
  test('accept gives the ticket to the caller', async () => {
    const no = await ticketIn('waiting');
    expect((await act(tech, 'POST', no, 'accept')).body).toEqual({
      ok: true,
      technicianId: String(tech.id),
      technicianName: 'K-TECH',
      technicianPhone: '0800000000',
      status: 'accepted',
      acceptedAt: expect.stringMatching(THAI_TIME),
    });
    expect(await db(no)).toMatchObject({ status: 'accepted', technician_id: String(tech.id), accepted_at: expect.any(Date) });
    expect(await lastHistory(no)).toEqual({ from: 'waiting', to: 'accepted', by: 'K-TECH', note: 'รับงานโดย K-TECH' });
    expect((await act(otherTech, 'POST', no, 'accept')).body).toEqual(fail('งานนี้มีช่างผู้รับผิดชอบแล้ว'));
  });

  test('assign gives the ticket to the chosen technician', async () => {
    const no = await ticketIn('waiting');
    const body = { technicianId: String(tech.id), urgency: 'วิกฤต' };
    expect((await act(supervisor, 'POST', no, 'assign', body)).body).toEqual({
      ok: true,
      status: 'accepted',
      technicianId: String(tech.id),
      technicianName: 'K-TECH',
      technicianPhone: '0800000000',
      urgency: 'วิกฤต',
    });
    expect(await lastHistory(no)).toEqual({ from: 'waiting', to: 'accepted', by: 'K-SUP', note: 'มอบหมายงานให้ K-TECH' });
  });

  test('assign is refused once a technician has the ticket', async () => {
    const taken = fail('งานนี้มีช่างผู้รับผิดชอบแล้ว');
    const accepted = await ticketIn('waiting');
    await act(tech, 'POST', accepted, 'accept');
    const assigned = await ticketIn('waiting');
    await act(supervisor, 'POST', assigned, 'assign', { technicianId: String(tech.id) });

    for (const no of [accepted, assigned]) {
      const before = await db(no);
      const history = await lastHistory(no);
      for (const who of [otherTech, tech]) {
        const body = { technicianId: String(who.id), urgency: 'วิกฤต' };
        expect((await act(supervisor, 'POST', no, 'assign', body)).body).toEqual(taken);
      }
      expect(await db(no)).toEqual(before);
      expect(await lastHistory(no)).toEqual(history);
    }
  });

  test('assigning work in progress that has no technician keeps its status', async () => {
    const no = await ticketIn('repairing');
    const res = await act(supervisor, 'POST', no, 'assign', { technicianId: String(otherTech.id) });
    expect(res.body).toMatchObject({ ok: true, status: 'repairing', technicianName: 'K-TECH2', urgency: 'ปกติ' });
  });

  test('assign is refused without a valid technician or urgency', async () => {
    const no = await ticketIn('waiting');
    const assign = async (body: unknown) => (await act(supervisor, 'POST', no, 'assign', body)).body;
    expect(await assign({})).toEqual(fail('กรุณาเลือกช่างผู้รับผิดชอบ'));
    expect(await assign({ technicianId: String(reporter.id) })).toEqual(fail('ไม่พบช่างผู้รับผิดชอบ'));
    expect(await assign({ technicianId: String(tech.id), urgency: 'asap' })).toEqual(fail('ระดับความเร่งด่วนไม่ถูกต้อง'));
  });
});

describe('status changes', () => {
  const ALLOWED: Record<string, string[]> = {
    waiting: [],
    accepted: ['repairing'],
    repairing: ['waiting_parts', 'waiting_vendor', 'done', 'need_replace'],
    waiting_parts: ['repairing'],
    waiting_vendor: ['repairing'],
    done: ['repairing', 'need_replace'],
    need_replace: ['repairing', 'done'],
    waiting_inspect: ['repairing'],
    pending_cancel: [],
    closed: [],
    cancelled: [],
  };
  const ALL = Object.keys(ALLOWED);

  test.each(ALL)('from %s only the allowed steps work', async (from) => {
    const no = await ticketIn(from);
    for (const to of ALL) {
      await rows(`UPDATE tickets SET status = $2::ticket_status WHERE ticket_no = $1`, [no, from]);
      const res = await act(tech, 'PATCH', no, 'status', { status: to });
      // Setting the current status again is accepted and changes nothing.
      expect([to, res.body.ok]).toEqual([to, to === from || ALLOWED[from]!.includes(to)]);
      expect((await db(no)).status).toBe(res.body.ok ? to : from);
    }
  });

  test('the refusal names both statuses in Thai', async () => {
    const no = await ticketIn('waiting');
    expect((await act(tech, 'PATCH', no, 'status', { status: 'done' })).body).toEqual(
      fail('ไม่สามารถเปลี่ยนสถานะจาก "รอช่างรับ" เป็น "ซ่อมเสร็จ" ได้ตามขั้นตอนงาน')
    );
  });

  test('finishing records the repair result, going back clears it', async () => {
    const no = await ticketIn('repairing');
    await act(tech, 'PATCH', no, 'status', { status: 'done' });
    expect((await db(no)).repair_result).toBe('ซ่อมสำเร็จ');
    expect(await lastHistory(no)).toEqual({ from: 'repairing', to: 'done', by: 'K-TECH', note: 'บันทึกผลการซ่อม: ซ่อมสำเร็จ' });
    await act(tech, 'PATCH', no, 'status', { status: 'need_replace' });
    expect((await db(no)).repair_result).toBe('ต้องเปลี่ยนใหม่');
    await act(tech, 'PATCH', no, 'status', { status: 'repairing' });
    expect((await db(no)).repair_result).toBeNull();
  });

  test('unknown status and unknown ticket are refused', async () => {
    const no = await ticketIn('waiting');
    expect((await act(tech, 'PATCH', no, 'status', { status: 'flying' })).body).toEqual(fail('สถานะไม่ถูกต้อง'));
    expect((await act(tech, 'PATCH', 'MT-NONE', 'status', { status: 'done' })).body).toEqual(fail('ไม่พบใบแจ้งซ่อม'));
  });

  test('the status is unchanged when a later step fails', async () => {
    const no = await ticketIn('accepted');
    await whileInsertsFail('audit_logs', async () => {
      expect((await act(tech, 'PATCH', no, 'status', { status: 'repairing' })).body.ok).toBe(false);
    });
    expect((await db(no)).status).toBe('accepted');
    expect((await lastHistory(no)).to).toBe('waiting');
  });
});

describe('details, team, vendor and costs', () => {
  test('edit details', async () => {
    const no = await ticketIn('accepted');
    const body = { issue: ' แก้แล้ว ', categoryId, urgency: 'ปกติ', location: 'ชั้น 2', deviceName: 'ปั๊ม', breakdownGroup: 'ไฟฟ้า' };
    expect((await act(tech, 'PATCH', no, 'details', body)).body).toEqual({ ok: true });
    expect(await db(no)).toMatchObject({
      issue: 'แก้แล้ว',
      location: 'ชั้น 2',
      device_name: 'ปั๊ม',
      breakdown_group: 'ไฟฟ้า',
      urgency: 'normal',
      zone_id: null,
      asset_id: null,
    });
    expect((await act(tech, 'PATCH', no, 'details', { ...body, issue: '' })).body).toEqual(fail('กรุณาระบุอาการที่พบ'));
    expect((await act(tech, 'PATCH', no, 'details', { ...body, categoryId: '' })).body).toEqual(fail('กรุณาเลือกประเภทงาน'));
  });

  test('add a repair log', async () => {
    const no = await ticketIn('repairing');
    const res = await act(tech, 'POST', no, 'repair-logs', { detail: ' เปลี่ยนหลอด ' });
    expect(res.body).toEqual({
      ok: true,
      log: { id: expect.any(String), by: 'K-TECH', at: expect.stringMatching(THAI_TIME), detail: 'เปลี่ยนหลอด' },
    });
    expect((await shown(no)).repairLogs).toEqual([res.body.log]);
    expect((await act(tech, 'POST', no, 'repair-logs', { detail: ' ' })).body).toEqual(fail('กรุณาระบุรายละเอียดการซ่อม'));
  });

  test('save the repair team', async () => {
    const no = await ticketIn('repairing');
    expect((await act(tech, 'PUT', no, 'repair-team', { workingWith: ' เอ ', serviceReceiver: '' })).body).toEqual({
      ok: true,
      workingWith: 'เอ',
    });
    expect(await db(no)).toMatchObject({ working_with: 'เอ', service_receiver: null });
  });

  test('the total extra cost always includes the vendor, in either order', async () => {
    const no = await ticketIn('waiting_vendor');
    const expenses = {
      items: [
        { type: 'labor', amount: 100, detail: 'ค่าแรง' },
        { type: 'labor', amount: 50 },
        { type: 'external', amount: 20 },
        { type: 'travel', amount: 5 },
        { type: 'other', amount: 1.5 },
      ],
    };
    expect((await act(tech, 'PUT', no, 'expenses', expenses)).body).toEqual({
      ok: true,
      laborCost: 150,
      externalServiceCost: 20,
      travelCost: 5,
      extraCost: 176.5,
    });
    const vendor = { vendorName: 'ช่างนอก', vendorPhone: '021234567', appointmentAt: '2026-12-25T09:30', quoteNo: 'Q-1', cost: 1000, note: 'ด่วน' };
    expect((await act(tech, 'PUT', no, 'vendor', vendor)).body).toEqual({
      ok: true,
      vendorName: 'ช่างนอก',
      vendorPhone: '021234567',
      vendorAppointmentAt: '25/12/2569 09:30:00',
      vendorQuoteNo: 'Q-1',
      vendorCost: 1000,
      vendorNote: 'ด่วน',
    });
    expect(Number((await db(no)).extra_cost)).toBe(1176.5);
    // Changing the vendor price replaces the old one instead of adding to it.
    await act(tech, 'PUT', no, 'vendor', { ...vendor, cost: 400 });
    expect(Number((await db(no)).extra_cost)).toBe(576.5);
    expect((await act(tech, 'PUT', no, 'expenses', expenses)).body.extraCost).toBe(576.5);
  });

  test('bad amounts are refused', async () => {
    const no = await ticketIn('repairing');
    const expenses = async (item: unknown) => (await act(tech, 'PUT', no, 'expenses', { items: [item] })).body;
    expect(await expenses({ type: 'labor', amount: -1 })).toEqual(fail('จำนวนเงินไม่ถูกต้อง'));
    expect(await expenses({ type: 'labor', amount: 'abc' })).toEqual(fail('จำนวนเงินไม่ถูกต้อง'));
    expect(await expenses({ type: 'bribe', amount: 1 })).toEqual(fail('ประเภทค่าใช้จ่ายไม่ถูกต้อง'));
    expect((await act(tech, 'PUT', no, 'vendor', {})).body).toEqual(fail('กรุณาระบุชื่อผู้รับเหมา'));
    expect((await act(tech, 'PUT', no, 'vendor', { vendorName: 'x', cost: -1 })).body).toEqual(
      fail('ค่าบริการผู้รับเหมาไม่ถูกต้อง')
    );
  });

  test('replacement details are only for tickets that need replacing', async () => {
    const no = await ticketIn('repairing');
    const body = { reason: 'ไหม้', items: 'มอเตอร์', budget: 5000, approver: 'หัวหน้า' };
    expect((await act(tech, 'PUT', no, 'replacement', body)).body).toEqual(
      fail('บันทึกรายละเอียดต้องเปลี่ยนใหม่ได้เฉพาะสถานะ "ต้องเปลี่ยนใหม่" เท่านั้น')
    );
    await act(tech, 'PATCH', no, 'status', { status: 'need_replace' });
    expect((await act(tech, 'PUT', no, 'replacement', body)).body).toEqual({
      ok: true,
      replacementReason: 'ไหม้',
      replacementItems: 'มอเตอร์',
      replacementBudget: 5000,
      replacementApprover: 'หัวหน้า',
    });
    expect((await act(tech, 'PUT', no, 'replacement', { ...body, reason: '' })).body).toEqual(fail('กรุณาระบุสาเหตุที่ซ่อมไม่ได้'));
  });
});

describe('hand-over to the reporter', () => {
  const submit = (no: string, photos?: File | File[]) =>
    act(tech, 'POST', no, 'submit-repair', form({ photos, password: PASSWORD }));
  const inspect = (who: Session, no: string, fields: Parameters<typeof form>[0]) =>
    act(who, 'POST', no, 'inspection', form({ result: 'accepted', signature: photo('sign.png'), ...fields }));
  const addLog = (no: string) =>
    act(tech, 'POST', no, 'repair-logs', {
      detail: 'การตรวจสอบ: ตรวจแล้ว\nการแก้ไข: ซ่อมแล้ว\nสาเหตุที่ยืนยันแล้ว (Root Cause): สายไฟหลุด',
    });

  test('submit needs step 2 details, a closing photo and the sender password, then sends directly', async () => {
    const no = await ticketIn('repairing');
    expect((await submit(no, photo())).body).toEqual(
      fail('กรุณากรอกรายละเอียดและสาเหตุในขั้นตอนที่ 2 ก่อนส่งตรวจรับ')
    );
    expect((await addLog(no)).body.ok).toBe(true);
    expect((await submit(no)).body).toEqual(fail('กรุณาแนบรูปหลังซ่อมอย่างน้อย 1 รูปก่อนส่งตรวจรับ'));
    expect((await act(tech, 'POST', no, 'submit-repair')).body.ok).toBe(false);
    expect(
      (await act(tech, 'POST', no, 'submit-repair', form({ photos: photo('after.png') }))).body
    ).toEqual(fail('กรุณากรอกรหัสผ่านบัญชีของคุณ'));
    expect(
      (
        await act(
          tech,
          'POST',
          no,
          'submit-repair',
          form({ photos: photo('after.png'), password: 'wrong-password' })
        )
      ).body
    ).toEqual(fail('รหัสผ่านบัญชีไม่ถูกต้อง'));
    expect((await submit(no, photo('after.png'))).body).toEqual({
      ok: true,
      status: 'waiting_inspect',
      photos: [
        { id: expect.any(String), type: 'closing_photo', url: expect.stringContaining(`/uploads/tickets/${no}/`), fileName: 'after.png' },
      ],
    });
    expect(await db(no)).toMatchObject({ status: 'waiting_inspect', repair_result: 'ซ่อมสำเร็จ' });
    expect(await row(`SELECT user_id, title FROM notifications ORDER BY id DESC LIMIT 1`)).toEqual({
      user_id: String(reporter.id),
      title: 'งานซ่อมพร้อมตรวจรับ',
    });
  });

  test('submit accepts at most 4 closing photos in total', async () => {
    const no = await ticketIn('repairing');
    await addLog(no);

    const tooMany = Array.from({ length: 5 }, (_, i) => photo(`p${i + 1}.png`));
    expect((await submit(no, tooMany)).body).toEqual(fail('แนบรูปหลังซ่อมได้สูงสุด 4 รูป'));
    expect(await db(no)).toMatchObject({ status: 'repairing' });
    expect(
      await row(
        `SELECT count(*)::int AS n FROM ticket_attachments a JOIN tickets t ON t.id = a.ticket_id
         WHERE t.ticket_no = $1 AND a.attachment_type = 'closing_photo'`,
        [no]
      )
    ).toEqual({ n: 0 });

    expect((await submit(no, Array.from({ length: 3 }, (_, i) => photo(`a${i}.png`)))).body.ok).toBe(true);
    expect((await inspect(reporter, no, { result: 'rejected', note: 'ยังไม่เรียบร้อย' })).body.ok).toBe(true);
    expect((await submit(no, photo('fourth.png'))).body.ok).toBe(true);
    expect((await inspect(reporter, no, { result: 'rejected', note: 'อีกครั้ง' })).body.ok).toBe(true);
    expect((await submit(no, photo('fifth.png'))).body).toEqual(fail('แนบรูปหลังซ่อมได้สูงสุด 4 รูป'));
  });

  test('accepting closes the ticket with a signature', async () => {
    const no = await ticketIn('waiting_inspect');
    const res = await inspect(reporter, no, { signerName: 'คุณเอ', note: 'ดีมาก' });
    expect(res.body).toEqual({
      ok: true,
      status: 'closed',
      signatureUrl: expect.stringContaining(`/uploads/tickets/${no}/inspection/`),
      signerName: 'คุณเอ',
      signedAt: expect.stringMatching(THAI_TIME),
      inspectionResult: 'accepted',
      inspectionNote: 'ดีมาก',
    });
    expect(await db(no)).toMatchObject({ status: 'closed', queue_no: null, closer_name: 'K-REPORTER', closed_at: expect.any(Date) });
    expect(await lastHistory(no)).toMatchObject({ from: 'waiting_inspect', to: 'closed', note: 'ผู้แจ้งตรวจรับและลงลายเซ็น: คุณเอ' });
  });

  test('rejecting sends it back to repair, and submitting again clears the rejection', async () => {
    const no = await ticketIn('waiting_inspect');
    expect((await inspect(reporter, no, { result: 'rejected' })).body).toEqual(fail('กรุณาระบุเหตุผลที่ตรวจรับไม่ผ่าน'));
    expect((await inspect(reporter, no, { result: 'rejected', note: 'ยังดับ' })).body).toMatchObject({ ok: true, status: 'repairing' });
    expect(await db(no)).toMatchObject({ status: 'repairing', inspection_result: 'rejected', closed_at: null });
    await addLog(no);
    await submit(no, photo());
    expect(await db(no)).toMatchObject({ inspection_result: null, inspection_note: null, reporter_signature_url: null });
  });

  test('inspection is refused without a result, a signature or the right status', async () => {
    const no = await ticketIn('waiting_inspect');
    expect((await inspect(reporter, no, { result: 'maybe' })).body).toEqual(fail('กรุณาเลือกผลการตรวจรับ'));
    expect((await inspect(reporter, no, { signature: undefined })).body).toEqual(fail('กรุณาลงลายเซ็นผู้แจ้งก่อนยืนยันผลตรวจรับ'));
    expect((await inspect(reporter, await ticketIn('done'), {})).body).toEqual(
      fail('ตรวจรับได้เฉพาะใบงานสถานะ "รอตรวจรับ" เท่านั้น')
    );
  });

  test('nobody but the reporter can sign for this ticket, staff included', async () => {
    const no = await ticketIn('waiting_inspect');
    const others = [
      await signedIn('K-STRANGER', 'reporter'),
      tech,
      supervisor,
      await signedIn('K-ADMIN-SIGN', 'admin'),
    ];
    for (const who of others) {
      expect((await inspect(who, no, {})).body).toEqual(
        fail('เฉพาะผู้แจ้งของใบงานนี้เท่านั้นที่ลงลายเซ็นตรวจรับได้')
      );
    }
    expect(await db(no)).toMatchObject({ status: 'waiting_inspect', reporter_signature_url: null });
  });
});

describe('cancel', () => {
  test('an admin cancels at once: needs a reason, removes the ticket from the queue and blocks further work', async () => {
    const admin = await signedIn('K-ADMIN-CANCEL', 'admin');
    const no = await ticketIn('accepted');
    expect((await act(admin, 'POST', no, 'cancel', { reason: ' ' })).body).toEqual(fail('กรุณาระบุเหตุผลการยกเลิก'));
    expect((await act(admin, 'POST', no, 'cancel', { reason: 'แจ้งซ้ำ' })).body).toEqual({ ok: true, status: 'cancelled' });
    expect(await db(no)).toMatchObject({ status: 'cancelled', queue_no: null });
    expect(await lastHistory(no)).toEqual({ from: 'accepted', to: 'cancelled', by: 'K-ADMIN-CANCEL', note: 'แจ้งซ้ำ' });

    const closed = fail('ใบงานนี้ปิดหรือยกเลิกแล้ว');
    expect((await act(tech, 'POST', no, 'accept')).body).toEqual(closed);
    expect((await act(supervisor, 'POST', no, 'assign', { technicianId: String(tech.id) })).body).toEqual(closed);
    expect((await act(admin, 'POST', no, 'cancel', { reason: 'อีกครั้ง' })).body).toEqual(closed);
    expect((await act(tech, 'POST', no, 'cancel-request', { reason: 'อีกครั้ง' })).body).toEqual(closed);
    expect((await act(tech, 'PUT', no, 'expenses', { items: [] })).body).toEqual(closed);
    expect((await act(tech, 'POST', no, 'repair-logs', { detail: 'x' })).body).toEqual(closed);
    expect((await act(tech, 'PUT', no, 'repair-team', {})).body).toEqual(closed);
    expect((await act(tech, 'PUT', no, 'vendor', { vendorName: 'x' })).body).toEqual(closed);
    expect((await act(tech, 'POST', no, 'submit-repair', form({ photos: photo(), password: PASSWORD }))).body).toEqual(closed);
  });

  test('technician and supervisor cannot cancel directly', async () => {
    const no = await ticketIn('accepted');
    for (const who of [tech, supervisor]) {
      expect((await act(who, 'POST', no, 'cancel', { reason: 'x' })).body).toEqual(fail('ไม่มีสิทธิ์ดำเนินการนี้'));
    }
    expect((await db(no)).status).toBe('accepted');
  });
});

describe('cancel requests', () => {
  let admin: Session;
  beforeAll(async () => {
    admin = await signedIn('K-ADMIN2', 'admin');
  });

  const request = (who: Session, no: string, reason = 'ลูกค้ายกเลิก') =>
    act(who, 'POST', no, 'cancel-request', { reason });
  const requestOf = (no: string) =>
    row(
      `SELECT r.id, r.status, r.previous_status::text AS previous_status, r.requested_by_name, r.reviewed_by_name
       FROM ticket_cancel_requests r JOIN tickets t ON t.id = r.ticket_id
       WHERE t.ticket_no = $1 ORDER BY r.id DESC LIMIT 1`,
      [no]
    );
  const review = (who: Session, id: string, decision: 'approve' | 'reject') =>
    call(who, 'POST', `/api/cancel-requests/${id}/${decision}`);

  test('a technician request puts the ticket on hold and keeps its queue', async () => {
    const no = await ticketIn('repairing');
    const queue = (await db(no)).queue_no;
    expect((await request(tech, no, ' ')).body).toEqual(fail('กรุณาระบุเหตุผลการยกเลิก'));

    const res = await request(tech, no);
    expect(res.body).toMatchObject({
      ok: true,
      status: 'pending_cancel',
      request: { status: 'pending', reason: 'ลูกค้ายกเลิก', previousStatus: 'repairing', requestedByName: 'K-TECH' },
    });
    expect(res.body.request.requestedAt).toMatch(THAI_TIME);
    expect(await db(no)).toMatchObject({ status: 'pending_cancel', queue_no: queue });
    expect(await lastHistory(no)).toEqual({ from: 'repairing', to: 'pending_cancel', by: 'K-TECH', note: 'ขอยกเลิกใบงาน: ลูกค้ายกเลิก' });
    expect(await lastAudit(no)).toMatchObject({ action: 'ticket.cancel_request', by: 'K-TECH' });
    expect((await shown(no)).cancelRequests).toEqual([
      expect.objectContaining({ status: 'pending', reason: 'ลูกค้ายกเลิก', requestedById: String(tech.id) }),
    ]);
  });

  test('an admin may ask too, supervisors cannot', async () => {
    const no = await ticketIn('accepted');
    expect((await request(supervisor, no)).body).toEqual(fail('ไม่มีสิทธิ์ดำเนินการนี้'));
    const both = await signedIn('K-SUP-TECH', 'supervisor', 'technician');
    expect((await request(both, no)).body).toEqual(fail('ไม่มีสิทธิ์ดำเนินการนี้'));
    expect((await request(admin, no)).body).toMatchObject({ ok: true, status: 'pending_cancel' });
    expect((await request(reporter, await ticketIn('accepted'))).body).toEqual(fail('ไม่มีสิทธิ์ดำเนินการนี้'));
  });

  test('a ticket on hold takes no other work and no second request', async () => {
    const no = await ticketIn('repairing');
    await request(tech, no);
    const onHold = fail('ใบงานนี้อยู่ระหว่างรออนุมัติยกเลิก ไม่สามารถดำเนินการได้');
    expect((await request(otherTech, no)).body).toEqual(onHold);
    expect((await act(admin, 'POST', no, 'cancel', { reason: 'x' })).body).toEqual(onHold);
    expect((await act(tech, 'POST', no, 'accept')).body).toEqual(onHold);
    expect((await act(supervisor, 'POST', no, 'assign', { technicianId: String(tech.id) })).body).toEqual(onHold);
    expect((await act(tech, 'PUT', no, 'expenses', { items: [] })).body).toEqual(onHold);
    expect((await act(tech, 'POST', no, 'repair-logs', { detail: 'x' })).body).toEqual(onHold);
    expect((await act(tech, 'PUT', no, 'repair-team', {})).body).toEqual(onHold);
    expect((await act(tech, 'PUT', no, 'vendor', { vendorName: 'x' })).body).toEqual(onHold);
    expect((await act(tech, 'POST', no, 'submit-repair', form({ photos: photo() }))).body).toEqual(onHold);
    expect((await act(tech, 'PATCH', no, 'details', { issue: 'x', categoryId })).body).toEqual(onHold);
    expect((await act(tech, 'PATCH', no, 'status', { status: 'repairing' })).body.ok).toBe(false);
    expect((await call(tech, 'POST', '/api/material-requests', { ticketNo: no, partId: '1', qty: 1 })).body).toEqual(
      fail('ใบงานนี้อยู่ระหว่างรออนุมัติยกเลิก ไม่สามารถขอเบิกอะไหล่ได้')
    );
    expect((await db(no)).status).toBe('pending_cancel');
  });

  test('approving cancels the ticket and closes its queue', async () => {
    const no = await ticketIn('waiting_parts');
    await request(tech, no);
    const { id } = await requestOf(no);
    expect((await review(supervisor, id, 'approve')).body).toEqual(fail('ไม่มีสิทธิ์ดำเนินการนี้'));
    expect((await review(tech, id, 'approve')).body).toEqual(fail('ไม่มีสิทธิ์ดำเนินการนี้'));

    const res = await review(admin, id, 'approve');
    expect(res.body).toMatchObject({ ok: true, ticketNo: no, status: 'cancelled', request: { status: 'approved', reviewedByName: 'K-ADMIN2' } });
    expect(await db(no)).toMatchObject({ status: 'cancelled', queue_no: null });
    expect(await requestOf(no)).toMatchObject({ status: 'approved', reviewed_by_name: 'K-ADMIN2' });
    expect(await lastHistory(no)).toEqual({ from: 'pending_cancel', to: 'cancelled', by: 'K-ADMIN2', note: 'อนุมัติคำขอยกเลิก: ลูกค้ายกเลิก' });
    expect(await lastAudit(no)).toMatchObject({ action: 'ticket.cancel_approve', by: 'K-ADMIN2' });
    expect((await review(admin, id, 'reject')).body).toEqual(fail('คำขอนี้ได้รับการพิจารณาแล้ว'));
  });

  test('rejecting puts the ticket back where it was, and it may be asked again', async () => {
    const no = await ticketIn('waiting_vendor');
    await request(tech, no);
    const first = await requestOf(no);
    const res = await review(admin, first.id, 'reject');
    expect(res.body).toMatchObject({ ok: true, status: 'waiting_vendor', request: { status: 'rejected' } });
    expect((await db(no)).status).toBe('waiting_vendor');
    expect(await lastHistory(no)).toEqual({
      from: 'pending_cancel',
      to: 'waiting_vendor',
      by: 'K-ADMIN2',
      note: 'ไม่อนุมัติคำขอยกเลิก กลับเป็น "รอผู้รับเหมา"',
    });
    expect(await lastAudit(no)).toMatchObject({ action: 'ticket.cancel_reject', by: 'K-ADMIN2' });
    expect((await act(tech, 'PUT', no, 'vendor', { vendorName: 'x' })).body.ok).toBe(true);

    expect((await request(tech, no, 'อีกรอบ')).body.ok).toBe(true);
    expect((await shown(no)).cancelRequests.map((r: any) => r.status)).toEqual(['rejected', 'pending']);
  });

  test('unknown requests are refused', async () => {
    expect((await review(admin, '999999', 'approve')).body).toEqual(fail('ไม่พบคำขอยกเลิกใบงาน'));
    expect((await review(admin, 'abc', 'reject')).body).toEqual(fail('ไม่พบคำขอยกเลิกใบงาน'));
  });

  test('admin sees every request with its ticket, waiting ones first', async () => {
    const no = await ticketIn('repairing');
    await request(tech, no, 'ล่าสุด');
    const list = (await call(admin, 'GET', '/api/cancel-requests')).body;
    expect(list[0]).toMatchObject({
      ticketNo: no,
      ticketIssue: 'ไฟดับ',
      ticketStatus: 'pending_cancel',
      reporterName: 'K-REPORTER',
      status: 'pending',
      reason: 'ล่าสุด',
    });
    const firstDone = list.findIndex((r: any) => r.status !== 'pending');
    expect(list.slice(firstDone).every((r: any) => r.status !== 'pending')).toBe(true);
  });

  test('nothing is saved when a later step fails', async () => {
    const no = await ticketIn('repairing');
    await whileInsertsFail('audit_logs', async () => {
      expect((await request(tech, no)).body.ok).toBe(false);
    });
    expect((await db(no)).status).toBe('repairing');
    expect(await requestOf(no)).toBeUndefined();
  });
});

test('every action leaves the same trail: audit log, history and notifications', async () => {
  const { ticketNo: no } = (await create({ location: 'ชั้น 1' })).body;
  const steps: [Session, string, string, unknown?][] = [
    [supervisor, 'POST', 'assign', { technicianId: String(tech.id), urgency: 'วิกฤต' }],
    [tech, 'PATCH', 'details', { issue: 'แก้', categoryId, zoneId: '37', assetId: '1', location: ' ', urgency: 'urgent' }],
    [tech, 'PATCH', 'status', { status: 'repairing' }],
    [tech, 'POST', 'repair-logs', { detail: 'ตรวจ' }],
    [tech, 'PUT', 'repair-team', { workingWith: 'เอ', serviceReceiver: 'บี' }],
    [tech, 'PUT', 'vendor', { vendorName: 'นอก', appointmentAt: '2026-12-25T09:30', cost: '10' }],
    [tech, 'PUT', 'expenses', { items: [{ type: 'labor', detail: ' ก ', amount: '7' }, { type: 'other', amount: 1 }] }],
    [tech, 'PATCH', 'status', { status: 'need_replace' }],
    [tech, 'PUT', 'replacement', { reason: 'พัง', budget: '99' }],
    [tech, 'POST', 'submit-repair', form({ photos: photo(), password: PASSWORD })],
    [reporter, 'POST', 'inspection', form({ result: 'rejected', note: 'ไม่ผ่าน', signature: photo() })],
    [tech, 'PATCH', 'status', { status: 'done' }],
    [tech, 'POST', 'submit-repair', form({ photos: [photo('x.png'), photo('y.png')], password: PASSWORD })],
    [reporter, 'POST', 'inspection', form({ result: 'accepted', signature: photo() })],
  ];
  for (const [who, method, action, body] of steps) {
    expect([action, (await act(who, method, no, action, body)).body.ok]).toEqual([action, true]);
  }
  const other = await ticketIn('waiting');
  await act(tech, 'POST', other, 'accept');
  const admin = await signedIn('K-ADMIN-TRAIL', 'admin');
  await act(admin, 'POST', other, 'cancel', { reason: 'ซ้ำ' });

  const names = new Map([reporter, tech, supervisor, admin].map((u) => [String(u.id), u.name]));
  const tidy = (value: unknown) =>
    JSON.parse(
      JSON.stringify(value)
        .replaceAll(no, 'TICKET')
        .replaceAll(other, 'OTHER')
        .replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'FILE')
        .replace(/"(technicianId|user_id)":"?(\d+)"?/g, (_m, key, id) => `"${key}":"${names.get(id)}"`)
    );
  const ids = [no, other];
  const inTickets = `(SELECT id FROM tickets WHERE ticket_no = ANY($1))`;
  expect(
    tidy({
      audit: await rows(`SELECT actor_name, action, entity_type, entity_id, detail FROM audit_logs WHERE entity_id = ANY($1) ORDER BY id`, [ids]),
      history: await rows(
        `SELECT from_status::text, to_status::text, changed_by_name, note FROM ticket_status_history WHERE ticket_id IN ${inTickets} ORDER BY id`,
        [ids]
      ),
      notifications: await rows(
        `SELECT user_id, title, message, type, ref_type FROM notifications WHERE ref_type = 'ticket' AND ref_id IN ${inTickets} ORDER BY id`,
        [ids]
      ),
      attachments: await rows(
        `SELECT attachment_type::text, file_path, file_name, mime_type, size_bytes, sort_order FROM ticket_attachments WHERE ticket_id IN ${inTickets} ORDER BY id`,
        [ids]
      ),
      shown: { ...(await shown(no)), queueNo: null, repairLogs: null, photos: null, ...Object.fromEntries(
        ['createdAt', 'createdShort', 'acceptedAt', 'closedAt', 'inspectedAt', 'reporterSignedAt'].map((k) => [k, 'TIME'])
      ), reporterId: null },
    })
  ).toMatchSnapshot();
});

// PostgreSQL returns ids as text ("12") while the signed-in user has a number (12).
describe('recognising the person behind an id', () => {
  test('the reporter can sign off their own ticket', async () => {
    const no = await ticketIn('waiting_inspect');
    const res = await act(reporter, 'POST', no, 'inspection', form({ result: 'accepted', signature: photo() }));
    expect(res.body).toMatchObject({ ok: true, status: 'closed', signerName: 'K-REPORTER' });
  });

  test('a technician can accept a ticket that is already theirs', async () => {
    const no = await ticketIn('waiting');
    await act(tech, 'POST', no, 'accept');
    expect((await act(tech, 'POST', no, 'accept')).body).toMatchObject({ ok: true, status: 'accepted' });
  });
});

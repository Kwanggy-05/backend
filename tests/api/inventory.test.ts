import { beforeAll, describe, expect, test } from 'bun:test';

import { call, fail, form, photo, row, rows, signedIn, steady, whileInsertsFail, type Session } from './support';

let tech: Session;
beforeAll(async () => {
  tech = await signedIn('I-TECH', 'technician');
});

const A = 'โกลบอลเฮ้าส์ สาขากาฬสินธุ์';
const B = 'โกลบอลเฮ้าส์ สาขานครสวรรค์';
let seq = 0;

const addPart = (fields: Parameters<typeof form>[0] = {}) =>
  call(tech, 'POST', '/api/spare-parts', form({ name: 'น็อต', unit: 'ตัว', costInput: '10', stockQty: '5', reorderPoint: '1', ...fields }));

/** A new part with the given stock. */
async function part(stockQty: number, costInput = 10) {
  seq += 1;
  const { item } = (await addPart({ code: `T-${seq}`, stockQty: String(stockQty), costInput: String(costInput) })).body;
  return item as { id: string; code: string };
}

const stockOf = async (id: string) => (await row(`SELECT stock_qty FROM spare_parts WHERE id = $1`, [id])).stock_qty;
const movements = (id: string) =>
  rows(
    `SELECT movement_type::text AS type, quantity_change AS change, balance_after AS balance, ref_doc AS ref
     FROM stock_movements WHERE part_id = $1 ORDER BY id`,
    [id]
  );

const transfer = (items: { partId: string; qty: number }[], fields: Parameters<typeof form>[0] = {}) =>
  call(
    tech,
    'POST',
    '/api/stock/transfers',
    form({ mode: 'branch', sourceBranchName: A, destBranchName: B, items: JSON.stringify(items), evidence: photo(), ...fields })
  );
const giveBack = (refDocNo: string, returnType: string, items: { partId: string; qty: number }[]) =>
  call(tech, 'POST', '/api/stock/returns', form({ refDocNo, returnType, items: JSON.stringify(items) }));

describe('add a part', () => {
  test('price before VAT, with an image and opening stock', async () => {
    const category = await row(`SELECT id, name FROM master_data WHERE code = 'PART-EL'`);
    const res = await addPart({
      code: 'NEW-1',
      barcode: '885000000001',
      name: ' หลอดไฟ ',
      unit: 'ดวง',
      costInput: '100',
      vatRate: '7',
      categoryId: category.id,
      supplierName: 'ร้านไฟ',
      isExternalPurchase: 'true',
      image: photo(),
    });
    expect(res.body).toEqual({
      ok: true,
      item: {
        id: expect.any(String),
        code: 'NEW-1',
        barcode: '885000000001',
        name: 'หลอดไฟ',
        unit: 'ดวง',
        costPerUnit: 100,
        costInclVat: 107,
        priceMode: 'excl',
        vatRate: 7,
        reorderPoint: 1,
        stockQty: 5,
        category: category.name,
        imageUrl: expect.stringContaining('/uploads/spare-parts/'),
        erpMaterialCode: '',
        supplierName: 'ร้านไฟ',
        storageLocation: 'คลังพื้นห้องเทคนิค',
        isExternalPurchase: true,
      },
      movement: expect.objectContaining({ type: 'รับเข้า', change: 5, balance: 5, refDoc: 'OPENING', actor: 'I-TECH' }),
    });
    const listed = (await call(tech, 'GET', '/api/spare-parts')).body.find((p: any) => p.code === 'NEW-1');
    expect(listed).toEqual(res.body.item);
  });

  test('price including VAT is split back', async () => {
    const { item, movement } = (await addPart({ code: 'NEW-2', costInput: '107', vatRate: '7', priceMode: 'incl', stockQty: '0' })).body;
    expect(item).toMatchObject({ costPerUnit: 100, costInclVat: 107, priceMode: 'incl' });
    expect(movement).toBeNull();
  });

  test('codes are generated when left empty', async () => {
    const first = (await addPart()).body.item.code;
    const second = (await addPart()).body.item.code;
    expect(first).toMatch(/^SP-\d{5}$/);
    expect(Number(second.slice(3))).toBe(Number(first.slice(3)) + 1);
  });

  test.each([
    ['no name', { name: ' ' }, 'กรุณากรอกชื่ออะไหล่และหน่วยนับ'],
    ['negative price', { costInput: '-1' }, 'ราคาต้นทุนต่อหน่วยไม่ถูกต้อง'],
    ['VAT over 100', { vatRate: '101' }, 'VAT ต้องอยู่ระหว่าง 0 ถึง 100'],
    ['negative reorder point', { reorderPoint: '-1' }, 'เกณฑ์แจ้งเตือนสต๊อกต่ำไม่ถูกต้อง'],
    ['negative stock', { stockQty: '-1' }, 'จำนวนคงเหลือไม่ถูกต้อง'],
    ['unknown category', { categoryId: '999999' }, 'ไม่พบหมวดอะไหล่ที่เลือก'],
    ['duplicate code', { code: 'EL-LED-120' }, 'รหัสอะไหล่นี้มีอยู่แล้ว'],
    ['duplicate barcode', { code: 'NEW-3', barcode: '8859001001204' }, 'บาร์โค้ดนี้มีอยู่แล้ว'],
  ])('is refused: %s', async (_name, fields, message) => {
    expect((await addPart(fields)).body).toEqual(fail(message));
  });
});

describe('receive', () => {
  test('one by barcode or code, then a batch', async () => {
    const { id, code } = await part(5);
    const one = await call(tech, 'POST', '/api/stock/receive-barcode', { barcode: ` ${code} ` });
    expect(one.body).toMatchObject({
      ok: true,
      part: { id, stockQty: 6 },
      movement: { type: 'รับเข้า', change: 1, balance: 6, refDoc: expect.stringMatching(/^GR-\d{6}-\d{4}$/) },
    });
    const batch = await call(tech, 'POST', '/api/stock/receive-batch', { barcode: code, qty: 4, refDoc: 'PO-9' });
    expect(batch.body).toMatchObject({ ok: true, part: { stockQty: 10 }, movement: { change: 4, balance: 10, refDoc: 'PO-9' } });
    expect(await stockOf(id)).toBe(10);
  });

  test('is refused for an unknown part or a bad quantity', async () => {
    const { code } = await part(1);
    expect((await call(tech, 'POST', '/api/stock/receive-barcode', { barcode: 'NOPE' })).body).toEqual(fail('ไม่พบบาร์โค้ดหรือรหัสอะไหล่'));
    expect((await call(tech, 'POST', '/api/stock/receive-barcode', { barcode: '' })).body).toEqual(fail('กรุณาระบุบาร์โค้ดหรือรหัสอะไหล่'));
    for (const qty of [0, -1, 'abc']) {
      expect((await call(tech, 'POST', '/api/stock/receive-batch', { barcode: code, qty })).body).toEqual(fail('จำนวนต้องมากกว่า 0'));
    }
  });

  test('receiving the same part at the same moment counts every one', async () => {
    const { id, code } = await part(0);
    await Promise.all(Array.from({ length: 5 }, () => call(tech, 'POST', '/api/stock/receive-barcode', { barcode: code })));
    expect(await stockOf(id)).toBe(5);
  });
});

describe('send out', () => {
  test('to a branch: takes stock, merges repeated lines and lists the document', async () => {
    const a = await part(10, 20);
    const b = await part(3, 5);
    const res = await transfer(
      [
        { partId: a.id, qty: 2 },
        { partId: b.id, qty: 3 },
        { partId: a.id, qty: 1 },
      ],
      { transferAt: '2026-12-20T08:00', senderName: 'ผู้ส่ง', receiverName: 'ผู้รับ', note: 'ด่วน', signatureKeyer: photo() }
    );
    expect(res.body).toEqual({ ok: true, docNo: expect.stringMatching(/^BI-\d{6}-\d{4}$/), totalQty: 6, totalAmount: 75 });
    const { docNo } = res.body;
    expect([await stockOf(a.id), await stockOf(b.id)]).toEqual([7, 0]);
    expect((await movements(a.id)).at(-1)).toEqual({ type: 'branch_issue', change: -3, balance: 7, ref: docNo });

    const doc = (await call(tech, 'GET', '/api/branch-issue')).body.docs.find((d: any) => d.docNo === docNo);
    expect(doc).toMatchObject({
      mode: 'branch',
      sourceBranchName: A,
      destBranchName: B,
      transferAt: '20/12/2569 08:00:00',
      keyerName: 'I-TECH',
      senderName: 'ผู้ส่ง',
      receiverName: 'ผู้รับ',
      note: 'ด่วน',
      status: 'confirmed',
      totalQty: 6,
      totalAmount: 75,
    });
    expect(doc.items.map((i: any) => [i.partId, i.qty, i.unitCost, i.amount])).toEqual([
      [a.id, 3, 20, 60],
      [b.id, 3, 5, 15],
    ]);
  });

  test('sending more than the stock changes nothing, even for the other lines', async () => {
    const a = await part(10);
    const b = await part(1);
    expect((await transfer([{ partId: a.id, qty: 2 }, { partId: b.id, qty: 2 }])).body).toEqual(
      fail(`สต๊อก ${b.code} ไม่เพียงพอ (คงเหลือ 1)`)
    );
    expect([await stockOf(a.id), await stockOf(b.id)]).toEqual([10, 1]);
  });

  test('two people cannot take the same last items', async () => {
    const a = await part(5);
    const results = await Promise.all([transfer([{ partId: a.id, qty: 4 }]), transfer([{ partId: a.id, qty: 4 }])]);
    expect(results.map((r) => r.body.ok).sort()).toEqual([false, true]);
    expect(await stockOf(a.id)).toBe(1);
  });

  test('stock is given back when a later step fails', async () => {
    const a = await part(5);
    await whileInsertsFail('stock_transfer_evidence', async () => {
      expect((await transfer([{ partId: a.id, qty: 2 }])).body.ok).toBe(false);
    });
    expect(await stockOf(a.id)).toBe(5);
    expect(await movements(a.id)).toHaveLength(1);
  });

  test.each([
    ['unknown mode', { mode: 'gift' }, 'ประเภทยืม/เบิกไม่ถูกต้อง'],
    ['unknown source', { sourceBranchName: 'x' }, 'กรุณาเลือกสาขาต้นทาง'],
    ['unknown destination', { destBranchName: 'x' }, 'กรุณาเลือกสาขาปลายทาง'],
    ['unknown test site', { mode: 'loan', destBranchName: 'x' }, 'กรุณาเลือกสถานที่/สาขาที่นำไปทดสอบ'],
    ['no evidence photo', { evidence: undefined }, 'กรุณาแนบรูปหลักฐานการส่งออกอย่างน้อย 1 รูป'],
    [
      'more than 4 evidence photos',
      { evidence: Array.from({ length: 5 }, (_, i) => photo(`e${i + 1}.png`)) },
      'แนบรูปหลักฐานได้สูงสุด 4 รูป',
    ],
    ['no items', { items: undefined }, 'กรุณาเพิ่มรายการอะไหล่'],
    ['empty items', { items: '[]' }, 'กรุณาเพิ่มรายการอะไหล่'],
    ['broken items', { items: '{' }, 'รายการอะไหล่ไม่ถูกต้อง'],
    ['zero quantity', { items: '[{"partId":1,"qty":0}]' }, 'จำนวนอะไหล่ต้องมากกว่า 0'],
    ['unknown part', { items: '[{"partId":999999,"qty":1}]' }, 'ไม่พบอะไหล่บางรายการในสต๊อก'],
  ])('is refused: %s', async (_name, fields, message) => {
    expect((await transfer([{ partId: '1', qty: 1 }], fields)).body).toEqual(fail(message));
  });
});

describe('give back', () => {
  test('a loan can come back in parts, but never more than was lent', async () => {
    const a = await part(5);
    const { docNo } = (await transfer([{ partId: a.id, qty: 3 }], { mode: 'loan' })).body;
    expect((await movements(a.id)).at(-1)).toMatchObject({ type: 'loan_out' });

    const res = await giveBack(docNo, 'loan_return', [{ partId: a.id, qty: 2 }]);
    expect(res.body).toEqual({ ok: true, docNo: expect.stringMatching(/^RT-\d{6}-\d{4}$/), refDocNo: docNo, totalQty: 2 });
    expect(await stockOf(a.id)).toBe(4);
    expect((await movements(a.id)).at(-1)).toEqual({ type: 'return_in', change: 2, balance: 4, ref: res.body.docNo });

    expect((await giveBack(docNo, 'loan_return', [{ partId: a.id, qty: 2 }])).body).toEqual(
      fail(`จำนวนคืนของ ${a.code} เกินยอดคงค้าง (เหลือ 1)`)
    );
    expect(await stockOf(a.id)).toBe(4);
  });

  test('assembly goes out without a destination and comes back', async () => {
    const a = await part(5);
    const { docNo } = (await transfer([{ partId: a.id, qty: 1 }], { mode: 'assembly', destBranchName: undefined })).body;
    expect((await giveBack(docNo, 'assembly_receive', [{ partId: a.id, qty: 1 }])).body.ok).toBe(true);
    expect(await stockOf(a.id)).toBe(5);
  });

  test('cancelling a document returns the stock and closes it', async () => {
    const a = await part(5);
    const { docNo } = (await transfer([{ partId: a.id, qty: 5 }])).body;
    const res = await giveBack(docNo, 'cancel', [{ partId: a.id, qty: 5 }]);
    expect(res.body.docNo).toMatch(/^CN-/);
    expect(await stockOf(a.id)).toBe(5);
    expect((await movements(a.id)).at(-1)).toMatchObject({ type: 'cancel_in' });
    expect((await giveBack(docNo, 'cancel', [{ partId: a.id, qty: 1 }])).body).toEqual(fail('เอกสารนี้ไม่อยู่ในสถานะที่ยืนยันแล้ว'));
  });

  test('is refused for the wrong document or part', async () => {
    const a = await part(5);
    const { docNo } = (await transfer([{ partId: a.id, qty: 1 }])).body;
    const items = [{ partId: a.id, qty: 1 }];
    expect((await giveBack(docNo, 'gift', items)).body).toEqual(fail('ประเภทการคืนไม่ถูกต้อง'));
    expect((await giveBack('', 'cancel', items)).body).toEqual(fail('กรุณาเลือกเลขที่เอกสารอ้างอิง'));
    expect((await giveBack('BI-NONE', 'cancel', items)).body).toEqual(fail('ไม่พบเอกสารอ้างอิง'));
    expect((await giveBack(docNo, 'loan_return', items)).body).toEqual(fail('เอกสารนี้ไม่ใช่รายการยืมทดสอบ'));
    expect((await giveBack(docNo, 'assembly_receive', items)).body).toEqual(fail('เอกสารนี้ไม่ใช่รายการนำไปประกอบ'));
    expect((await giveBack(docNo, 'cancel', [{ partId: '1', qty: 1 }])).body).toEqual(
      fail('มีรายการอะไหล่ที่ไม่อยู่ในเอกสารอ้างอิง')
    );
  });
});

describe('stock report', () => {
  const report = async (filters: unknown) => (await call(tech, 'POST', '/api/reports/stock', filters)).body;

  test('stock, in and out for one part in a fixed period', async () => {
    const a = await part(10, 20);
    await transfer([{ partId: a.id, qty: 4 }]);
    // Movements are dated now; move them to a month no other test touches.
    await rows(`UPDATE stock_movements SET occurred_at = '2025-02-10 10:00+07' WHERE part_id = $1`, [a.id]);
    const base = { period: 'monthly', month: '2025-02', search: a.code };

    const stock = await report({ ...base, tab: 'stock' });
    expect(stock.range).toEqual({ from: '2025-02-01', to: '2025-02-28' });
    expect(stock.summary).toEqual({ skuCount: 1, totalStockQty: 6, receivedQty: 10, issuedQty: 4, totalStockValue: 120 });
    expect(stock.rows).toEqual([expect.objectContaining({ code: a.code, movementType: 'คงเหลือ', qty: 6, value: 120 })]);

    const incoming = await report({ ...base, tab: 'in' });
    expect(incoming.rows.map((r: any) => [r.movementType, r.qty, r.balance])).toEqual([['รับเข้า', 10, 10]]);
    const outgoing = await report({ ...base, tab: 'out' });
    expect(outgoing.rows.map((r: any) => [r.movementType, r.qty, r.change])).toEqual([['จ่ายสาขา', 4, -4]]);
  });

  test('periods', async () => {
    const range = async (filters: object) => (await report({ tab: 'stock', ...filters })).range;
    expect(await range({ period: 'day', date: '2026-03-05' })).toEqual({ from: '2026-03-05', to: '2026-03-05' });
    expect(await range({ period: 'monthly', month: '2024-02' })).toEqual({ from: '2024-02-01', to: '2024-02-29' });
    expect(await range({ period: 'years', month: '2026-03' })).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    // Dates given the wrong way round are swapped.
    expect(await range({ period: 'custom', from: '2026-03-09', to: '2026-03-01' })).toEqual({ from: '2026-03-01', to: '2026-03-09' });
  });
});

test('every action leaves the same records behind', async () => {
  const since = await row(`SELECT (SELECT max(id) FROM audit_logs) AS audit, (SELECT max(id) FROM notifications) AS notes,
    (SELECT max(id) FROM stock_movements) AS moves, (SELECT COALESCE(max(id), 0) FROM stock_transfer_docs) AS docs,
    (SELECT COALESCE(max(id), 0) FROM stock_returns) AS returns`);
  const a = (await addPart({ code: 'TR-A', barcode: 'TR-BAR', vatRate: '7', costInput: '33.33', supplierName: 'ร้าน', image: photo() })).body.item;
  const b = (await addPart({ code: 'TR-B', stockQty: '0', priceMode: 'incl', categoryId: '32' })).body.item;
  await call(tech, 'POST', '/api/stock/receive-barcode', { barcode: 'TR-BAR' });
  await call(tech, 'POST', '/api/stock/receive-batch', { barcode: 'TR-B', qty: 4.9 });
  const when = { transferAt: '2026-12-20T08:00', note: 'หมายเหตุ' };
  const sent = await transfer([{ partId: a.id, qty: 2 }, { partId: b.id, qty: 1 }], {
    ...when, sourceAddress: 'คลัง', senderName: 'ส่ง', signatureSender: photo(), signatureReceiver: photo(), evidence: [photo(), photo('b.png')],
  });
  const lent = await transfer([{ partId: a.id, qty: 1 }], { ...when, mode: 'loan' });
  const built = await transfer([{ partId: b.id, qty: 2 }], { ...when, mode: 'assembly' });
  const back = (refDocNo: string, returnType: string, items: object[]) =>
    call(tech, 'POST', '/api/stock/returns', form({ refDocNo, returnType, items: JSON.stringify(items), returnedAt: '2026-12-20T09:00', note: 'คืน' }));
  const results = [
    await back(lent.body.docNo, 'loan_return', [{ partId: a.id, qty: 1 }]),
    await back(built.body.docNo, 'assembly_receive', [{ partId: b.id, qty: 1 }]),
    await back(sent.body.docNo, 'cancel', [{ partId: a.id, qty: 2 }, { partId: b.id, qty: 1 }]),
  ];
  expect(results.map((r) => r.body.ok)).toEqual([true, true, true]);

  const records = {
    audit: await rows(`SELECT actor_name, action, entity_type, entity_id, detail FROM audit_logs WHERE id > $1 ORDER BY id`, [since.audit]),
    notifications: await rows(`SELECT user_id, title, message, type, ref_type FROM notifications WHERE id > $1 ORDER BY id`, [since.notes]),
    movements: await rows(
      `SELECT part_name, movement_type::text, quantity_change, balance_after, ref_doc, actor_name, note, occurred_at FROM stock_movements WHERE id > $1 ORDER BY id`,
      [since.moves]
    ),
    parts: await rows(`SELECT * FROM spare_parts WHERE code IN ('TR-A', 'TR-B') ORDER BY code`),
    docs: await rows(`SELECT * FROM stock_transfer_docs WHERE id > $1 ORDER BY id`, [since.docs]),
    items: await rows(`SELECT part_code, part_name, barcode, qty, unit, unit_cost, amount FROM stock_transfer_items WHERE doc_id > $1 ORDER BY id`, [since.docs]),
    evidence: await rows(`SELECT file_path, file_name, mime_type, size_bytes FROM stock_transfer_evidence WHERE doc_id > $1 ORDER BY id`, [since.docs]),
    returns: await rows(`SELECT doc_no, ref_doc_no, return_type::text, returned_at, note FROM stock_returns WHERE id > $1 ORDER BY id`, [since.returns]),
    returnItems: await rows(`SELECT part_code, part_name, qty, unit, note FROM stock_return_items WHERE return_id > $1 ORDER BY id`, [since.returns]),
  };
  expect(steady(records)).toMatchSnapshot();
});

test('a saved part can be edited without changing its stock', async () => {
  const created = (await addPart({
    code: 'EDIT-1',
    barcode: 'EDIT-BAR-1',
    name: 'ชื่อเดิม',
    unit: 'ตัว',
    costInput: '10',
    vatRate: '7',
    stockQty: '4',
    reorderPoint: '1',
    image: photo('old.png'),
  })).body.item;
  const fields = {
    code: 'EDIT-1',
    barcode: 'EDIT-BAR-2',
    erpMaterialCode: 'ERP-9',
    name: 'ชื่อใหม่',
    unit: 'ชุด',
    costInput: '107',
    priceMode: 'incl',
    vatRate: '7',
    reorderPoint: '3',
    supplierName: 'ผู้ขายใหม่',
    storageLocation: 'คลังพื้นห้องเทคนิค',
    isExternalPurchase: 'true',
  };
  const res = await call(tech, 'PATCH', `/api/spare-parts/${created.id}`, form({ ...fields, image: photo('new.png') }));
  expect(res.body).toEqual({
    ok: true,
    item: expect.objectContaining({
      id: created.id,
      code: 'EDIT-1',
      barcode: 'EDIT-BAR-2',
      erpMaterialCode: 'ERP-9',
      name: 'ชื่อใหม่',
      unit: 'ชุด',
      costPerUnit: 100,
      costInclVat: 107,
      priceMode: 'incl',
      vatRate: 7,
      reorderPoint: 3,
      supplierName: 'ผู้ขายใหม่',
      isExternalPurchase: true,
      stockQty: 4,
      imageUrl: expect.stringMatching(/^\/uploads\/spare-parts\/.+\.png$/),
    }),
  });
  expect(await stockOf(created.id)).toBe(4);
  expect((await call(tech, 'GET', '/api/spare-parts')).body.find((p: any) => p.id === created.id)).toEqual(res.body.item);

  const removed = await call(tech, 'PATCH', `/api/spare-parts/${created.id}`, form({ ...fields, removeImage: 'true' }));
  expect(removed.body.item.imageUrl).toBe('');
  expect(removed.body.item.stockQty).toBe(4);

  const other = await part(0);
  expect((await call(tech, 'PATCH', `/api/spare-parts/${created.id}`, form({ ...fields, code: other.code }))).body).toEqual(
    fail('รหัสอะไหล่นี้มีอยู่แล้ว')
  );
  expect((await call(tech, 'PATCH', `/api/spare-parts/${created.id}`, form({ ...fields, code: '' }))).body).toEqual(
    fail('กรุณากรอกรหัสอะไหล่')
  );
  expect((await call(tech, 'PATCH', '/api/spare-parts/999999', form(fields))).body).toEqual(fail('ไม่พบอะไหล่ที่ต้องการแก้ไข'));
  expect((await call(tech, 'PATCH', '/api/spare-parts/abc', form(fields))).body).toEqual(fail('รหัสอะไหล่ไม่ถูกต้อง'));

  const conflict = await call(tech, 'PATCH', `/api/spare-parts/${other.id}`, form({ ...fields, code: other.code }));
  expect(conflict.body).toEqual(fail('บาร์โค้ดนี้มีอยู่แล้ว'));
});

test('a document opens with its items, evidence photos and signatures', async () => {
  const a = await part(5, 20);
  const created = await transfer([{ partId: a.id, qty: 2 }], {
    sourceAddress: 'คลัง',
    evidence: [photo('one.png'), photo('two.png', 'image/jpeg'), photo('three.png'), photo('four.png')],
    signatureKeyer: photo('keyer.png'),
    signatureSender: photo('sender.png'),
    signatureReceiver: photo('receiver.png'),
  });
  const res = await call(tech, 'GET', `/api/stock/transfers/${created.body.docNo}`);
  expect(res.status).toBe(200);
  expect(res.body).toMatchObject({
    docNo: created.body.docNo,
    mode: 'branch',
    sourceAddress: 'คลัง',
    totalQty: 2,
    totalAmount: 40,
    items: [expect.objectContaining({ partCode: a.code, qty: 2, unitCost: 20, amount: 40 })],
    signatures: {
      keyerUrl: expect.stringMatching(/^\/uploads\/transfers\/.+\.png$/),
      senderUrl: expect.stringMatching(/^\/uploads\/transfers\/.+\.png$/),
      receiverUrl: expect.stringMatching(/^\/uploads\/transfers\/.+\.png$/),
    },
  });
  expect(res.body.evidence.map((e: any) => e.fileName)).toEqual(['one.png', 'two.png', 'three.png', 'four.png']);
  expect(res.body.evidence.every((e: any) => /^\/uploads\/transfers\//.test(e.url))).toBe(true);

  const plain = await transfer([{ partId: a.id, qty: 1 }]);
  const plainDetail = (await call(tech, 'GET', `/api/stock/transfers/${plain.body.docNo}`)).body;
  expect(plainDetail.signatures).toEqual({ keyerUrl: null, senderUrl: null, receiverUrl: null });
  expect(plainDetail.evidence).toHaveLength(1);

  expect((await call(tech, 'GET', '/api/stock/transfers/BI-NONE')).status).toBe(404);
});

// After the snapshot above, which holds the codes of the parts made before it.
describe('documents and their numbers', () => {
  test('a reference typed by hand does not disturb the automatic numbers', async () => {
    const a = await part(1);
    const receive = async (refDoc?: string) =>
      (await call(tech, 'POST', '/api/stock/receive-batch', { barcode: a.code, qty: 1, refDoc })).body.movement.refDoc as string;
    const first = await receive();
    await receive(`${first}-EXTRA`);
    expect(Number((await receive()).slice(-4))).toBe(Number(first.slice(-4)) + 1);
  });

  test('cancelling part of a document keeps it open until everything is back', async () => {
    const [a, b] = [await part(5), await part(5)];
    const { docNo } = (await transfer([{ partId: a.id, qty: 5 }, { partId: b.id, qty: 2 }])).body;
    const status = async () =>
      (await row(`SELECT status::text AS status FROM stock_transfer_docs WHERE doc_no = $1`, [docNo])).status;

    expect((await giveBack(docNo, 'cancel', [{ partId: a.id, qty: 1 }])).body).toMatchObject({ ok: true, totalQty: 1 });
    expect(await status()).toBe('confirmed');
    expect((await giveBack(docNo, 'cancel', [{ partId: a.id, qty: 5 }])).body).toEqual(
      fail(`จำนวนคืนของ ${a.code} เกินยอดคงค้าง (เหลือ 4)`)
    );
    // All of one part is back, but the other is still out.
    expect((await giveBack(docNo, 'cancel', [{ partId: a.id, qty: 4 }])).body.ok).toBe(true);
    expect(await status()).toBe('confirmed');

    expect((await giveBack(docNo, 'cancel', [{ partId: b.id, qty: 2 }])).body.ok).toBe(true);
    expect(await status()).toBe('cancelled');
    expect([await stockOf(a.id), await stockOf(b.id)]).toEqual([5, 5]);
  });

  test('cancelling what is left of a loan counts what already came back', async () => {
    const a = await part(5);
    const { docNo } = (await transfer([{ partId: a.id, qty: 3 }], { mode: 'loan' })).body;
    await giveBack(docNo, 'loan_return', [{ partId: a.id, qty: 2 }]);
    expect((await giveBack(docNo, 'cancel', [{ partId: a.id, qty: 1 }])).body.ok).toBe(true);
    expect(await stockOf(a.id)).toBe(5);
    expect((await giveBack(docNo, 'cancel', [{ partId: a.id, qty: 1 }])).body).toEqual(fail('เอกสารนี้ไม่อยู่ในสถานะที่ยืนยันแล้ว'));
  });
});

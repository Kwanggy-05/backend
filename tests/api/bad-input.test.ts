// Sends odd values in every field of every API that accepts data. Whatever arrives, the
// caller must get a clear refusal: never a crash, and never a fault that ends up in our log.
import { beforeAll, expect, spyOn, test } from 'bun:test';

import { call, form, photo, PASSWORD, routeNames, row, rows, signedIn, type Session } from './support';

type Fields = Record<string, unknown>;
type Case = { fields: Fields; form?: Record<string, File | File[]>; path?: () => Promise<string> };

let admin: Session;
let memberId: number;
let count = 0;

beforeAll(async () => {
  admin = await signedIn('X-ADMIN', 'admin', 'technician');
  memberId = (await signedIn('X-MEMBER', 'reporter')).id;
});

/** A ticket in the given status, so that every attempt starts from the same situation. */
async function ticket(status: string) {
  count += 1;
  const no = `X-${count}`;
  await rows(
    `INSERT INTO tickets (ticket_no, reporter_name, category_short, issue, status, source)
     VALUES ($1, 'x', 'x', 'x', $2::ticket_status, 'user')`,
    [no, status]
  );
  return no;
}

async function materialRequest() {
  const { id } = await row(`SELECT id FROM tickets WHERE ticket_no = $1`, [await ticket('repairing')]);
  await rows(
    `INSERT INTO material_requests (request_no, ticket_id, part_id, part_code, part_name, qty, unit, requester_name)
     VALUES ($1, $2, 1, 'x', 'x', 1, 'x', 'x')`,
    [`XR-${count}`, id]
  );
  return `XR-${count}`;
}

const onTicket = (status: string, action: string) => async () => `/api/tickets/${await ticket(status)}/${action}`;
const BRANCH = 'โกลบอลเฮ้าส์ สาขากาฬสินธุ์';
const PNG = photo();

/** One valid request for every API that accepts data. */
const CASES: Record<string, Case> = {
  'POST /api/auth/sign-in': { fields: { employeeCode: 'x', password: 'x' } },
  'POST /api/tickets': {
    fields: { categoryId: '4', issue: 'x', location: 'x', deviceName: 'x', urgency: 'normal', zoneId: '37', assetId: '1' },
    form: { photos: PNG },
  },
  'PATCH /api/tickets/:ticketNo/status': { fields: { status: 'repairing' }, path: onTicket('accepted', 'status') },
  'PATCH /api/tickets/:ticketNo/details': {
    fields: { categoryId: '4', issue: 'x', deviceName: 'x', location: 'x', zoneId: '37', assetId: '', assetCode: 'x', breakdownGroup: 'x', urgency: 'normal' },
    path: onTicket('accepted', 'details'),
  },
  'POST /api/tickets/:ticketNo/assign': { fields: { technicianId: '1', urgency: 'normal' }, path: onTicket('waiting', 'assign') },
  'POST /api/tickets/:ticketNo/cancel': { fields: { reason: 'x' }, path: onTicket('waiting', 'cancel') },
  'POST /api/tickets/:ticketNo/cancel-request': { fields: { reason: 'x' }, path: onTicket('waiting', 'cancel-request') },
  'PUT /api/tickets/:ticketNo/expenses': { fields: { items: [{ type: 'labor', detail: 'x', amount: 1 }] }, path: onTicket('repairing', 'expenses') },
  'POST /api/tickets/:ticketNo/repair-logs': { fields: { detail: 'x' }, path: onTicket('repairing', 'repair-logs') },
  'PUT /api/tickets/:ticketNo/repair-team': { fields: { workingWith: 'x', serviceReceiver: 'x' }, path: onTicket('repairing', 'repair-team') },
  'PUT /api/tickets/:ticketNo/vendor': {
    fields: { vendorName: 'x', vendorPhone: 'x', appointmentAt: '2026-12-25T09:30', quoteNo: 'x', cost: 1, note: 'x' },
    path: onTicket('waiting_vendor', 'vendor'),
  },
  'PUT /api/tickets/:ticketNo/replacement': {
    fields: { reason: 'x', items: 'x', budget: 1, approver: 'x' },
    path: onTicket('need_replace', 'replacement'),
  },
  'POST /api/tickets/:ticketNo/submit-repair': { fields: { password: PASSWORD }, form: { photos: PNG }, path: onTicket('done', 'submit-repair') },
  'POST /api/tickets/:ticketNo/inspection': {
    fields: { result: 'accepted', note: 'x', signerName: 'x' },
    form: { signature: PNG },
    path: onTicket('waiting_inspect', 'inspection'),
  },
  'POST /api/material-requests': { fields: { ticketNo: 'MT-NONE', partId: '1', qty: 1, note: 'x' } },
  'POST /api/material-requests/direct-issue': {
    fields: { ticketNo: 'MT-NONE', items: [{ partId: '1', qty: 1 }], note: 'x' },
  },
  'POST /api/material-requests/:requestNo/reject': {
    fields: { reason: 'x' },
    path: async () => `/api/material-requests/${await materialRequest()}/reject`,
  },
  'POST /api/spare-parts': {
    fields: {
      code: '', barcode: '', erpMaterialCode: 'x', name: 'x', unit: 'x', costInput: '1', priceMode: 'excl', vatRate: '7',
      reorderPoint: '1', stockQty: '1', supplierName: 'x', storageLocation: 'x', isExternalPurchase: 'false', categoryId: '32',
    },
    form: { image: PNG },
  },
  'PATCH /api/spare-parts/:id': {
    fields: {
      code: 'X-EDIT', barcode: '', erpMaterialCode: 'x', name: 'x', unit: 'x', costInput: '1', priceMode: 'excl',
      vatRate: '7', reorderPoint: '1', supplierName: 'x', storageLocation: 'x', isExternalPurchase: 'false', categoryId: '32',
      removeImage: 'false',
    },
    form: { image: PNG },
    path: async () => `/api/spare-parts/${(await row('SELECT id FROM spare_parts ORDER BY id LIMIT 1')).id}`,
  },
  'POST /api/stock/receive-barcode': { fields: { barcode: 'EL-LED-120' } },
  'POST /api/stock/receive-batch': { fields: { barcode: 'EL-LED-120', qty: 1, refDoc: 'x' } },
  'POST /api/stock/transfers': {
    fields: {
      mode: 'branch', sourceBranchName: BRANCH, destBranchName: BRANCH, sourceAddress: 'x', transferAt: '2026-12-20T08:00',
      senderName: 'x', receiverName: 'x', note: 'x', items: '[{"partId":1,"qty":1}]',
    },
    form: { evidence: PNG },
  },
  'POST /api/stock/returns': {
    fields: { returnType: 'cancel', refDocNo: 'BI-NONE', returnedAt: '2026-12-20T08:00', note: 'x', items: '[{"partId":1,"qty":1}]' },
    form: {},
  },
  'POST /api/reports/stock': { fields: { tab: 'in', period: 'custom', date: 'x', month: 'x', from: '2026-01-01', to: '2026-01-31', search: 'x' } },
  'POST /api/members': {
    fields: { employeeCode: 'X-DUP', fullName: 'x', nickname: 'x', department: 'x', position: 'x', sectionId: '26', phone: '1234', password: 'Strong-pass1', roles: { admin: true } },
  },
  'PATCH /api/members/:userId': {
    fields: { employeeCode: 'X-MEMBER', fullName: 'x', nickname: 'x', department: 'x', position: 'x', sectionId: '26', phone: '1234' },
    path: async () => `/api/members/${memberId}`,
  },
  'PATCH /api/members/:userId/role': { fields: { role: 'reporter', value: true }, path: async () => `/api/members/${memberId}/role` },
  'PATCH /api/members/:userId/status': { fields: { status: 'ใช้งาน' }, path: async () => `/api/members/${memberId}/status` },
  'POST /api/members/:userId/reset-password': { fields: { newPassword: 'Strong-pass1' }, path: async () => `/api/members/${memberId}/reset-password` },
  'POST /api/master-data': { fields: { group: 'โซน', code: 'X', name: 'x', parentId: '37', parentCode: 'x', order: 1 } },
  'POST /api/assets': {
    fields: { code: 'X', name: 'x', model: 'x', serial: 'x', location: 'x', zone: 'x', locationId: '', zoneId: '', warrantyEnd: '2027-01-31' },
  },
  'POST /api/pm-plans': { fields: { assetId: '1', name: 'x', frequency: 1, nextDue: '2030-01-01', checklist: 'x' } },
  'PUT /api/settings/manpower': { fields: { techCount: 1, asrsCount: 1 } },
  'POST /api/reports/line-snapshot': {
    fields: { content: 'x', periodType: 'monthly', periodFrom: '2026-01-01', periodTo: '2026-01-31', section: 'maint', filters: { a: 1 } },
  },
  'POST /api/nas-tokens': { fields: { name: 'x' } },
};

/** APIs that change something but take nothing except what is in the address. */
const NO_BODY = [
  'POST /api/auth/sign-out',
  'POST /api/auth/heartbeat',
  'POST /api/auth/offline',
  'POST /api/tickets/:ticketNo/accept',
  'POST /api/cancel-requests/:id/approve',
  'POST /api/cancel-requests/:id/reject',
  'POST /api/material-requests/:requestNo/approve',
  'POST /api/material-requests/:requestNo/issue',
  'POST /api/members/refresh-online',
  'POST /api/members/presence',
  'POST /api/pm-plans/generate-due',
  'POST /api/notifications/:notificationId/read',
  'POST /api/notifications/read-all',
  'DELETE /api/nas-tokens/:tokenId',
  'POST /api/nas-tokens/refresh',
];

const ODD_TEXT: [string, string][] = [
  ['very long text', 'ก'.repeat(5000)],
  ['a NUL character', 'a\u0000b'],
  ['a huge number', '99999999999999999999'],
  ['a large number', '9999999999'],
  ['a fraction', '1.5'],
  ['a date that does not exist', '2026-02-31'],
  ['SQL', "'; DROP TABLE users; --"],
];
const ODD_JSON: [string, unknown][] = [
  ...ODD_TEXT,
  ['a number', 1e30],
  ['a negative number', -1],
  ['null', null],
  ['true', true],
  ['a list', ['x']],
  ['an object', { a: 1 }],
];

/** Calls an API and checks that the answer is one a person can act on. */
async function send(route: string, fields: Fields | unknown[] | string, what: string) {
  const { form: files, path } = CASES[route] ?? {};
  const [method, pattern] = route.split(' ') as [string, string];
  const body = files ? form({ ...(fields as Record<string, string>), ...files }) : fields;
  const log = spyOn(console, 'error').mockImplementation(() => {});
  try {
    const res = await call(admin, method, path ? await path() : pattern, body);
    const problem =
      res.status >= 500 ? 'crashed' : log.mock.calls.length > 0 ? `faulted: ${String((log.mock.calls[0] as unknown[]).at(-1)).slice(0, 80)}` : null;
    return problem && `${what}: ${problem}`;
  } finally {
    log.mockRestore();
  }
}

test('every API that accepts data is tested here', () => {
  const writes = routeNames.filter((name) => !name.startsWith('GET '));
  expect([...Object.keys(CASES), ...NO_BODY].sort()).toEqual(writes);
});

test.each(Object.keys(CASES))('%s refuses odd values clearly', async (route) => {
  const { fields, form: files } = CASES[route]!;
  const problems = [await send(route, fields, 'the valid request')];
  for (const name of Object.keys(fields)) {
    for (const [label, value] of files ? ODD_TEXT : ODD_JSON) {
      problems.push(await send(route, { ...fields, [name]: value }, `${name} is ${label}`));
    }
  }
  if (!files) for (const body of [[], 'text', {}]) problems.push(await send(route, body, `body ${JSON.stringify(body)}`));
  expect(problems.filter(Boolean)).toEqual([]);
});

test('odd values in the address are refused clearly', async () => {
  const problems: unknown[] = [];
  const log = spyOn(console, 'error').mockImplementation(() => {});
  for (const route of routeNames.filter((name) => name.includes(':'))) {
    const [method, pattern] = route.split(' ') as [string, string];
    for (const odd of ['abc', '-1', '1.5', '99999999999999999999', '%00', "'", 'ก'.repeat(300)]) {
      log.mockClear();
      const body = method === 'DELETE' ? undefined : CASES[route]?.form ? form({ ...CASES[route]!.form }) : { ...CASES[route]?.fields };
      const res = await call(admin, method, pattern.replace(/:[^/]+/, odd), body);
      if (res.status >= 500 || log.mock.calls.length > 0) {
        problems.push(`${route} with ${odd.slice(0, 10)}: ${String((log.mock.calls[0] as unknown[] | undefined)?.at(-1)).slice(0, 80)}`);
      }
    }
  }
  log.mockRestore();
  expect(problems).toEqual([]);
});

test('objects and lists are never stored as text', async () => {
  for (const [table, columns] of [
    ['tickets', 'issue, location, device_name, vendor_name, working_with'],
    ['users', 'full_name, nickname, department'],
    ['assets', 'name, model'],
    ['master_data', 'code, name'],
    ['pm_plans', 'plan_name, checklist'],
    ['nas_tokens', 'name'],
  ]) {
    const found = await rows(`SELECT ${columns} FROM ${table} WHERE concat_ws(' ', ${columns}) LIKE '%[object%'`);
    expect([table, found]).toEqual([table, []]);
  }
});

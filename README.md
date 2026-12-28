# Maintenance Control — Backend (ElysiaJS + PostgreSQL)

API ของระบบแจ้งซ่อม รันบน **Bun** ด้วย **ElysiaJS** และเป็นตัวเดียวที่ต่อ **PostgreSQL**

หน้าจออยู่คนละ repo: [Maintanance-Control](https://github.com/Kwanggy-05/Maintanance-Control)

| | port |
|---|---|
| Backend (repo นี้) | 3001 |
| หน้าจอ | 8084 |
| PostgreSQL | 5432 |

เปิด backend แล้วดูเอกสาร API พร้อมคำอธิบายทุกช่องได้ที่ <http://localhost:3001/docs>

## Requirements

- [Bun](https://bun.sh/) (พัฒนา/ทดสอบบน Bun 1.4)
- PostgreSQL 15+ (พัฒนา/ทดสอบบน 19)

## Environment

ค่าใน `.env`:

```env
PORT=3001
DB_HOST=localhost
DB_PORT=5432
DB_NAME=servicedc_db
DB_USER=postgres
DB_PASSWORD=
```

- ใช้ `DATABASE_URL=postgresql://user:password@host:5432/servicedc_db` แทน `DB_*` ได้ ถ้าใส่ทั้งคู่ `DATABASE_URL` จะถูกใช้
- `UPLOAD_DIR` (ไม่บังคับ): โฟลเดอร์เก็บไฟล์อัปโหลด ค่าเริ่มต้นคือ `<backend>/uploads`
  (อ้างอิงจากตำแหน่งโปรเจกต์ backend ไม่ขึ้นกับ cwd; ถ้าตั้งเป็น relative path จะ resolve จาก cwd)
  ใช้ทั้งการเขียนไฟล์และ static serving ที่ `/uploads/*`
- ไฟล์อัปโหลดถูกเสิร์ฟที่ `/uploads/*` และเก็บ path ใน DB เป็น `/uploads/...` เหมือนเดิม

## ติดตั้งครั้งแรก

1. สร้าง database เปล่าชื่อ `servicedc_db` (encoding `UTF8`) ใน Navicat
2. คัดลอก `.env.example` เป็น `.env` แล้วใส่ค่า `DB_*`
3. รัน

```bash
bun install
bun run db:setup   # สร้างตาราง ใส่ข้อมูลทดสอบและรูป ถ้ามีตารางอยู่แล้วจะหยุดโดยไม่แก้อะไร
bun run dev        # เปิดที่ http://localhost:3001
```

แล้ว login ด้วย `demo@minimals.cc` / `@2Minimal`

ถ้า database เดิมติดตั้งจาก `schema_main.sql` หรือไฟล์ Navicat แล้ว login ไม่ได้ หรือขึ้น `duplicate key`
ให้รัน `scripts/fix-sequences.sql` ใน Navicat หนึ่งครั้ง

คำสั่งอื่น:

```bash
bun run typecheck
bun run test
```

หน้าจอเรียก backend จากค่า `API_INTERNAL_URL` ใน `.env` ของหน้าจอ (ค่าเริ่มต้น `http://localhost:3001`)

## โครงสร้างโปรเจกต์

แบ่งตามเรื่อง เหตุผลและแผนอยู่ใน [`docs/restructure-plan.md`](docs/restructure-plan.md)

```
backend/
├─ src/
│  ├─ index.ts          # เปิด server
│  ├─ app.ts            # รวมทุก module และตัวจัดการ error
│  ├─ config/env.ts     # อ่านและตรวจ .env
│  ├─ db/client.ts      # การต่อ PostgreSQL และ transaction
│  ├─ shared/           # สิทธิ์, error, audit log, เลขเอกสาร, รูป, วันที่
│  ├─ types.ts          # ข้อมูลผู้ใช้ที่ทุกเรื่องใช้ร่วมกัน
│  ├─ modules/
│  │  ├─ auth/          # login, session, ใครออนไลน์
│  │  ├─ tickets/       # ใบแจ้งซ่อม
│  │  ├─ inventory/     # อะไหล่, รับเข้า, จ่ายและคืน, รายงานสต๊อก
│  │  ├─ materials/     # ขอเบิกอะไหล่
│  │  ├─ members/       # สมาชิก
│  │  ├─ master-data/   # สถานที่, โซน, ประเภทงาน ฯลฯ
│  │  ├─ assets/        # เครื่องจักร
│  │  ├─ pm-plans/      # แผน PM และสร้างใบงานตามแผน
│  │  ├─ reports/       # สูตรรายงานทั้งหมด, ข้อความ LINE, กำลังคน
│  │  ├─ audit-logs/    # ดูประวัติการใช้งาน
│  │  ├─ notifications/ # แจ้งเตือน
│  │  ├─ backup/        # สำรองข้อมูล, NAS token
│  │  └─ health/        # สถานะ database
│  └─ services/, routes/ intelligence.ts  # รอยืนยันว่าจะตัดหน้านี้ไหม
├─ database/
│  ├─ schema.sql        # โครงตารางที่ใช้จริง
│  ├─ seed.sql          # ข้อมูลทดสอบ
│  ├─ seed-uploads/     # รูปของข้อมูลทดสอบ
│  ├─ migrations/       # สำหรับ database เก่า (schema.sql รวมไว้แล้ว)
│  └─ maintenance_control_schema.sql  # ฉบับมีคำอธิบาย ไว้อ่านอย่างเดียว
├─ scripts/             # setup-db, test, fix-sequences และสคริปต์ข้อมูลเดิม
├─ tests/
└─ uploads/             # รูปที่ผู้ใช้อัปโหลด (ไม่เก็บใน git)
```

### แต่ละ module

| ไฟล์ | หน้าที่ |
|---|---|
| `routes.ts` | รับคำขอ เรียก service ส่งคำตอบ |
| `schema.ts` | ช่องข้อมูลที่รับ ใช้ตรวจชนิดข้อมูลและเป็นเอกสารที่ `/docs` |
| `service.ts` | สิทธิ์ กติกา และ transaction |
| `repository.ts` | SQL ทั้งหมดของเรื่องนั้น |
| `mapper.ts` | แปลงข้อมูลจาก database เป็นข้อมูลที่ส่งหน้าจอ |
| `workflow.ts` | (เฉพาะ tickets) สถานะไหนไปสถานะไหนได้ |
| `sla.ts` | (เฉพาะ tickets) เกณฑ์ SLA, งานค้าง และงานวิกฤต |
| `calculations.ts` | (เฉพาะ reports) สูตรคำนวณ ไม่แตะ database |

เรื่องใหญ่แยก service และ repository ย่อยได้ เช่น `inventory/transfer.service.ts`

สต๊อกเปลี่ยนได้ที่เดียวคือ `moveStock()` ใน `inventory/parts.repository.ts` ซึ่งปรับยอดและบันทึกการเคลื่อนไหวพร้อมกันเสมอ

`tests/structure.test.mts` คอยตรวจกติกาเหล่านี้

### เพิ่ม API ใหม่

1. SQL ใน `repository.ts`
2. กติกาใน `service.ts` เริ่มด้วย `requireRole(user, [...])` ถ้าบันทึกหลายที่ให้ใช้ `withTransaction`
3. ช่องข้อมูลใน `schema.ts` และเส้นทางใน `routes.ts` (ถ้าเป็นเรื่องใหม่ ต่อเข้า `app.ts`)
4. เทสต์: ใส่ใน `permissions.test.ts` ว่าใครใช้ได้, ใน `bad-input.test.ts` ถ้ารับข้อมูล และเขียนกรณีใช้งานปกติ
   ถ้าลืม เทสต์จะบอกว่าขาดอะไร

### Error

- ข้อความที่ผู้ใช้ควรเห็นให้ `throw new AppError('...')`
- ค่าที่ database ไม่รับ เช่น ยาวหรือมากเกินไป ระบบแปลงเป็นข้อความไทยให้เอง (`shared/errors.ts`)
- error อื่นผู้ใช้จะเห็นแค่ข้อความกลาง รายละเอียดอยู่ใน log ของ backend

## Auth / Session

- Cookie `mc_session` เป็น `httpOnly`, `sameSite=lax`, `path=/`, อายุ 7 วัน
  (`secure` เมื่อ `NODE_ENV=production`)
- session เก็บในตาราง `user_sessions` (token hash แบบ sha256) รหัสผ่านเก็บด้วย scrypt
- route ที่ต้องล็อกอิน (`U`) จะได้ `401 { "message": "Unauthenticated" }`
- action endpoints ที่ตอบแบบ `ActionResult` (`{ ok, ... }` / `{ ok: false, error }`)
  จะตอบ HTTP 200 เสมอ รวมถึงกรณีไม่มี session/ไม่มีสิทธิ์ (ค่า `error` เป็นข้อความไทยเหมือนเดิม)
- NAS backup ใช้ token แยก (`Authorization: Bearer <token>` หรือ header `x-nas-token`)

## Endpoints

ตารางนี้บอกว่าใครใช้ได้ ส่วนรายละเอียดช่องข้อมูลดูที่ `/docs`

| Method | Path | Auth / Role | หมายเหตุ |
|---|---|---|---|
| POST | `/api/auth/sign-in` | public | body `{ employeeCode?, email?, password }`, sets cookie |
| POST | `/api/auth/sign-out` | cookie | revoke session + clear cookie |
| GET | `/api/auth/me` | session | คืน `{ user }` หรือ 401 |
| POST | `/api/auth/heartbeat` | cookie | presence heartbeat |
| POST | `/api/auth/offline` | cookie | mark offline |
| GET | `/api/maintenance-control/db-status` | public | `{ connected }` |
| GET | `/api/tickets` | U | รายการใบงานทั้งหมด |
| GET | `/api/tickets/form-options` | cookie | ตัวเลือกฟอร์ม (คืน array ว่างถ้าไม่ล็อกอิน) |
| POST | `/api/tickets` | reporter/tech/sup/admin | `multipart/form-data` (`photos`), สร้างใบงาน |
| PATCH | `/api/tickets/:ticketNo/status` | tech/sup/admin | body `{ status }` |
| PATCH | `/api/tickets/:ticketNo/details` | tech/admin | body `UpdateTicketDetailsPayload` |
| POST | `/api/tickets/:ticketNo/accept` | tech/sup/admin | รับงาน |
| POST | `/api/tickets/:ticketNo/assign` | sup/admin | body `{ technicianId, urgency }` ใบที่มีช่างแล้วจะถูกปฏิเสธ |
| POST | `/api/tickets/:ticketNo/cancel` | tech/sup/admin | body `{ reason }` |
| PUT | `/api/tickets/:ticketNo/expenses` | tech/sup/admin | body `{ items }` |
| POST | `/api/tickets/:ticketNo/repair-logs` | tech/sup/admin | body `{ detail }` |
| PUT | `/api/tickets/:ticketNo/repair-team` | tech/sup/admin | body `{ workingWith, serviceReceiver }` |
| PUT | `/api/tickets/:ticketNo/vendor` | tech/sup/admin | body `VendorDetailsPayload` |
| PUT | `/api/tickets/:ticketNo/replacement` | tech/sup/admin | body `ReplacementDetailsPayload` |
| POST | `/api/tickets/:ticketNo/submit-repair` | tech/sup/admin | multipart (optional files) |
| POST | `/api/tickets/:ticketNo/inspection` | session | multipart |
| GET | `/api/members` | U | รายชื่อสมาชิก |
| GET | `/api/members/sections` | U | ตัวเลือกส่วนงาน |
| POST | `/api/members` | admin | body `MemberFormInput` |
| PATCH | `/api/members/:userId` | admin | body `MemberFormInput` |
| PATCH | `/api/members/:userId/role` | admin | body `{ role, value }` |
| PATCH | `/api/members/:userId/status` | admin | body `{ status }` |
| POST | `/api/members/:userId/reset-password` | admin | body `{ newPassword? }` |
| POST | `/api/members/refresh-online` | admin | อัปเดตสถานะออนไลน์ |
| POST | `/api/members/presence` | session | `{ ok, statuses }` |
| GET | `/api/material-requests` | U | รายการขอเบิก |
| POST | `/api/material-requests` | reporter/tech/sup/admin | body `{ ticketNo, partId, qty, note?, requesterName? }` |
| POST | `/api/material-requests/:requestNo/approve` | sup/admin | อนุมัติ + เบิก ERP |
| POST | `/api/material-requests/:requestNo/issue` | sup/admin | เบิก ERP |
| POST | `/api/material-requests/:requestNo/reject` | sup/admin | body `{ reason? }` |
| GET | `/api/spare-parts` | U | รายการอะไหล่ |
| GET | `/api/stock-movements` | U | ประวัติเคลื่อนไหวสต็อก |
| GET | `/api/branch-issue` | U | ข้อมูลหน้าเบิก/ยืมสาขา |
| POST | `/api/reports/stock` | U | body `StockReportFilters` |
| GET | `/api/reports/overview` | U | ใบงานทั้งหมด + สรุป SLA |
| GET | `/api/reports/tv` | U | ข้อมูลหน้าจอ TV |
| GET | `/api/reports/realtime?month=&section=&techCount=&asrsCount=` | U | ตัวเลขสด + ข้อความ LINE |
| GET | `/api/reports/jobs?period=&month=&from=&to=&section=&status=&category=` | U | ใบงานตามตัวกรอง + ตัวเลขสรุป |
| GET | `/api/reports/monthly-summary?month=&section=` | U | สรุปประจำเดือน |
| GET | `/api/reports/dashboard?month=&section=&techCount=&asrsCount=` | U | Dashboard ผู้บริหาร |
| GET | `/api/reports/history?search=&category=&range=` | U | ประวัติการซ่อม + ค่าใช้จ่าย |
| POST | `/api/spare-parts` | tech/sup/admin | `multipart/form-data` (fields + optional `image` file) |
| POST | `/api/stock/receive-barcode` | tech/sup/admin | body `{ barcode }` |
| POST | `/api/stock/receive-batch` | tech/sup/admin | body `{ barcode, qty, refDoc? }` |
| POST | `/api/stock/transfers` | tech/sup/admin | `multipart/form-data` |
| POST | `/api/stock/returns` | tech/sup/admin | `multipart/form-data` |
| GET | `/api/master-data` | U | ข้อมูลกลาง |
| GET | `/api/assets` | U | ทรัพย์สิน (หน้าตั้งค่า) |
| GET | `/api/pm-plans` | U | แผน PM |
| GET | `/api/audit-logs` | U | audit log |
| GET | `/api/intelligence` | U | ข้อมูล Maintenance Intelligence |
| GET | `/api/settings/app?key=&fallback=` | session | `fallback` เป็น URL-encoded JSON |
| POST | `/api/master-data` | admin | body `CreateMasterDataPayload` |
| POST | `/api/assets` | admin | body `CreateAssetPayload` |
| POST | `/api/pm-plans` | admin | body `CreatePmPlanPayload` |
| POST | `/api/pm-plans/generate-due` | admin | สร้างใบงาน PM ที่ถึงกำหนด |
| PUT | `/api/settings/manpower` | sup/admin | body `{ techCount, asrsCount }` |
| POST | `/api/reports/line-snapshot` | session | body `SaveLineReportSnapshotPayload` |
| GET | `/api/notifications` | cookie | คืน array (ว่างถ้าไม่ล็อกอิน) |
| POST | `/api/notifications/:notificationId/read` | session | อ่านแล้ว |
| POST | `/api/notifications/read-all` | session | อ่านทั้งหมด |
| GET | `/api/maintenance-control/backup/export` | session + admin | ดาวน์โหลด JSON (attachment) |
| GET | `/api/maintenance-control/nas/backup` | NAS token | ดาวน์โหลด JSON (attachment) |
| GET | `/api/backup/summary` | U | สรุปข้อมูล backup |
| GET | `/api/nas-tokens` | U | รายการ NAS token |
| POST | `/api/nas-tokens` | admin | body `{ name }` (คืน plaintext token ครั้งเดียว) |
| DELETE | `/api/nas-tokens/:tokenId` | admin | ยกเลิก token |
| POST | `/api/nas-tokens/refresh` | admin | รีเฟรชรายการ token |
| GET | `/uploads/*` | public | static ไฟล์อัปโหลด |

หมายเหตุ: `U` = ต้องมี session (401 `Unauthenticated` ถ้าไม่มี), `session` = ต้องมี session
แต่ไม่บังคับ role (action คืน `ActionResult` HTTP 200), role ในตารางคือ role ที่ `requireRole` ตรวจใน service

## Database & Scripts

- ติดตั้งด้วย `bun run db:setup` รายละเอียดตารางอยู่ใน `DATABASE_README.md`
- `scripts/ensure-demo-user.mjs` — สร้าง/อัปเดตบัญชี demo
- `scripts/apply-data-fixes.mjs` — เติมข้อมูลหลักให้ database รุ่นเก่า (ติดตั้งใหม่ไม่ต้องใช้)
- สคริปต์อ่านค่า DB จาก `.env` อัตโนมัติ (สามารถส่งผ่าน env ของ shell ได้เช่นกัน)
- รันสคริปต์ด้วย `bun scripts/<script>.mjs`

## Tests

```bash
bun run test                   # ทั้งหมด พร้อมเช็กว่าทุก API ถูกทดสอบ
bun run test tickets           # เฉพาะไฟล์ใน tests/api ที่ชื่อมีคำว่า tickets
bun run typecheck              # tsc --noEmit
```

- ต้องใช้ `bun run test` ไม่ใช่ `bun test` เพราะตัวรันจะเปิด PostgreSQL ชั่วคราวที่ port 55432 แล้วลบทิ้งเอง
  เทสต์จึงไม่แตะ database ใน `.env`
- ต้องมี PostgreSQL ติดตั้งในเครื่อง ถ้าไม่ได้อยู่ที่ `C:/Program Files/PostgreSQL/19/bin` ให้ตั้ง `PG_BIN`
- เพิ่ม API ใหม่แล้วต้องใส่ใน `tests/api/permissions.test.ts` ว่าใครใช้ได้ ไม่อย่างนั้นเทสต์จะไม่ผ่าน
- `tests/api/__snapshots__` คือข้อมูลที่หน้าจอได้รับ ถ้าตั้งใจเปลี่ยน ให้รัน `bun run test reads -u` แล้วบอกคนทำหน้าจอ

## Frontend integration

- Frontend เรียกผ่าน relative URL (`/api/...`, `/uploads/...`) แล้วให้ Next.js rewrite
  ต่อไปยัง `API_INTERNAL_URL` (same-origin cookie ทำงานเหมือนเดิม)
- Next rewrite proxy ตั้ง `experimental.proxyClientMaxBodySize = '50mb'` ใน `next.config.ts`
  เพื่อรองรับอัปโหลดหลายไฟล์ (ไฟล์ละไม่เกิน 10 MB)
- Server components เรียก backend โดยตรงพร้อมส่ง cookie ต่อ (`src/lib/api-server.ts`)
- `apiFetch` ของหน้าจอถือว่า HTTP status นอกกลุ่ม 2xx เป็น error ถ้าจะเปลี่ยน status ของ API ต้องแก้พร้อมกัน

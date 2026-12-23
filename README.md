# Maintenance Control — Backend (ElysiaJS + PostgreSQL)

Backend แยกออกมาจากโปรเจกต์ Next.js (`starter-next-ts/`) ให้เป็นโปรเจกต์อิสระ
รันบน **Bun** ด้วย **ElysiaJS** และใช้ **PostgreSQL** ฐานข้อมูลเดียวกับเดิม (ไม่ต้อง migrate schema ใหม่)

## Requirements

- [Bun](https://bun.sh/) (พัฒนา/ทดสอบบน Bun 1.4)
- PostgreSQL 15+ (ใช้ฐานข้อมูลเดิมของโปรเจกต์)

## Environment

คัดลอก `backend/.env.example` เป็น `backend/.env` แล้วกรอกค่า:

```env
PORT=3001
DATABASE_URL=postgresql://user:password@localhost:5432/servicedc_db
DB_HOST=localhost
DB_PORT=5432
DB_NAME=servicedc_db
DB_USER=postgres
DB_PASSWORD=
```

- `UPLOAD_DIR` (ไม่บังคับ): โฟลเดอร์เก็บไฟล์อัปโหลด ค่าเริ่มต้นคือ `<backend>/uploads`
  (อ้างอิงจากตำแหน่งโปรเจกต์ backend ไม่ขึ้นกับ cwd; ถ้าตั้งเป็น relative path จะ resolve จาก cwd)
  ใช้ทั้งการเขียนไฟล์และ static serving ที่ `/uploads/*`
- ไฟล์อัปโหลดถูกเสิร์ฟที่ `/uploads/*` และเก็บ path ใน DB เป็น `/uploads/...` เหมือนเดิม

## Run

```bash
cd backend
bun install
bun run dev      # รันแบบ watch ที่ http://localhost:3001
# หรือ
bun run start
```

คำสั่งอื่น:

```bash
bun run typecheck
bun run test
```

Frontend (`starter-next-ts/`) ต้องตั้ง `API_INTERNAL_URL=http://localhost:3001`
(ค่าเริ่มต้นในโค้ดคือ `http://localhost:3001`) และรันด้วย `npm run dev` ที่ port `8084`

## โครงสร้างโปรเจกต์

```
backend/
├─ src/
│  ├─ index.ts          # Elysia app + static /uploads + route registration
│  ├─ env.ts            # อ่าน env (PORT, DB_*)
│  ├─ db.ts             # pg Pool, query, withTransaction, checkDatabaseConnection
│  ├─ auth.ts           # scrypt password, session cookie, getCurrentUser(request), authPlugin
│  ├─ types.ts          # DTO types (mirror ฝั่ง frontend)
│  ├─ lib/              # branches, spare-part-pricing, format helpers
│  ├─ services/         # business logic แยกตามโดเมน (tickets, members, materials,
│  │                    #   inventory, settings, notifications, backup) + helpers
│  └─ routes/           # Elysia route modules (auth, tickets, members, materials,
│                       #   inventory, settings, notifications, backup, health)
├─ tests/               # bun:test unit tests (auth, backup adapter)
├─ uploads/             # ไฟล์อัปโหลด (runtime, gitignored สำหรับไฟล์ใหม่)
├─ database/            # schema + migrations (ย้ายมาจาก starter-next-ts/database)
├─ scripts/             # DB scripts (ensure-demo-user, import-mock-data, apply-data-fixes)
├─ DATABASE_README.md
└─ DB_REMAINING_FIXES_README.md
```

## Auth / Session

- Cookie `mc_session` เป็น `httpOnly`, `sameSite=lax`, `path=/`, อายุ 7 วัน
  (`secure` เมื่อ `NODE_ENV=production`)
- session เก็บในตาราง `user_sessions` (token hash แบบ sha256) รหัสผ่านเก็บด้วย scrypt
- route ที่ต้องล็อกอิน (`U`) จะได้ `401 { "message": "Unauthenticated" }`
- action endpoints ที่ตอบแบบ `ActionResult` (`{ ok, ... }` / `{ ok: false, error }`)
  จะตอบ HTTP 200 เสมอ รวมถึงกรณีไม่มี session/ไม่มีสิทธิ์ (ค่า `error` เป็นข้อความไทยเหมือนเดิม)
- NAS backup ใช้ token แยก (`Authorization: Bearer <token>` หรือ header `x-nas-token`)

## Endpoints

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
| POST | `/api/tickets/:ticketNo/assign` | sup/admin | body `{ technicianId, urgency }` |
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
แต่ไม่บังคับ role (action คืน `ActionResult` HTTP 200), role ในตารางคือ role ที่ `requireActor` ตรวจใน service

## Database & Scripts

- schema/migrations อยู่ใน `backend/database/` (ดู `backend/DATABASE_README.md`)
- `backend/scripts/ensure-demo-user.mjs` — สร้าง/อัปเดตบัญชี demo
- `backend/scripts/import-mock-data.mjs`, `backend/scripts/apply-data-fixes.mjs` — สคริปต์จัดการข้อมูล
- สคริปต์อ่านค่า DB จาก `backend/.env` อัตโนมัติ (สามารถส่งผ่าน env ของ shell ได้เช่นกัน)
- รันสคริปต์ด้วย `bun scripts/<script>.mjs` (หรือ `node --experimental-strip-types` สำหรับ `import-mock-data.mjs` ที่ import ไฟล์ `.ts`)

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
- ดูรายละเอียด design ได้ที่ `docs/superpowers/specs/2026-12-22-backend-separation-elysia-design.md`

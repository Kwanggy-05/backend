# Maintenance Control — แนวทางแก้ไขส่วนที่ยังไม่เชื่อมต่อฐานข้อมูล

> **เอกสารเก่า (17 ธ.ค. 2026)** เก็บไว้ดูที่มา โค้ดเปลี่ยนไปมากแล้ว ชื่อไฟล์ในนี้หลายไฟล์ไม่มีแล้ว

อัปเดต: 2026-12-17
สถานะ: เอกสารวางแผน/วิธีแก้ไข (ยังไม่แก้โค้ดในส่วนที่ระบุไว้ด้านล่าง)

ส่วนที่เชื่อม PostgreSQL แล้ว: tickets (tracking/accept/closed/overview/history/realtime-report/tv-realtime), members, spare-parts, material-request, settings (master/assets/PM/audit), backup (NAS token)

---

## 1. ข้อมูลนำเข้าไม่ครบ (ทำให้แสดง `-` หรือ `NULL`)

| ปัญหา | วิธีแก้ |
|---|---|
| `tickets.section_id` เป็น `NULL` ทั้ง 12 ใบ | เพิ่ม `master_data` กลุ่ม `section` (`ส่วนงานซ่อมบำรุงเทคนิค`, `ส่วนงาน Support ASRS`) แล้วผูก `section_id` ให้ tickets และ `users.section_id` |
| `tickets.category_id` ว่าง 7/12 ใบ | เพิ่ม `master_data` กลุ่ม `job_category` ที่ขาด: `งานซ่อมบำรุงทั่วไป`, `งานซ่อม ASRS`, `งานสาธารณูปโภค`, `งาน PM ASRS` แล้วอัปเดต `category_id` |
| `spare_parts.category_id` ว่างทั้ง 5 รายการ | เพิ่มหมวดอะไหล่ใน `master_data` เช่น `part_category` (ต้องขยาย CHECK ของ `group_code`) หรือ map เข้ากลุ่มเดิม แล้วผูก `category_id` |
| `master_data.parent_id` ว่าง 6 แถว | สร้าง parent ที่อ้างถึง (`DC-01`, `ASRS`, `MT`, `ROOT`) หรือแก้ UI ให้เลือก parent จากรายการที่มีจริงแทนการพิมพ์ `parentCode` อิสระ |
| `reporter_id` / `technician_id` / `closer_id` ว่าง | ชื่อใน mock ถูกปิดบางส่วน (`กิตติพงษ์ จ***`) จับคู่ย้อนหลังไม่ได้ — ต้องแก้ที่ต้นทางให้เก็บ `user_id`/`employee_code` ตอนสร้าง ticket ไม่ใช่เก็บแค่ชื่อ snapshot |
| `users.password_hash` เป็น placeholder `!mock-import-no-login` | ต้องมีระบบ reset/set password จริง (bcrypt/argon2) แล้วตั้ง `must_change_password = true` — บัญชีที่ import ยัง login ไม่ได้ |
| `assets.location_id` / `zone_id` เก็บจากข้อความอิสระไม่ได้ | เปลี่ยนช่อง "สถานที่/โซน" ในหน้าตั้งค่าเป็น dropdown จาก `master_data` แล้วเก็บเป็น `location_id` / `zone_id` |
| `audit_logs.actor_id` ว่างทั้ง 5 แถว | ตอนเขียน audit log ใหม่ให้ resolve จาก user ที่ login อยู่ (employee_code/ชื่อ) ไม่ควรพึ่งชื่อจาก mock |
| `nas_tokens` เป็น hash จำลอง ใช้ยืนยันตัวตนไม่ได้ | ลบ/เพิกถอน token เดิม แล้วสร้างใหม่ผ่าน flow ที่สร้าง plaintext token จริง แสดงครั้งเดียว เก็บแค่ hash |
| `assets.asset_code` ใช้ `M-01`..`M-05` | ต้องกำหนดรหัสทรัพย์สินจริง (เช่น `SRM-01`) หรือยอมรับว่าเป็นรหัสชั่วคราว |

### ตัวอย่าง SQL เพิ่ม master data ที่ขาด

```sql
INSERT INTO master_data (group_code, code, name, sort_order) VALUES
  ('section',      'SEC-MAINT',    'ส่วนงานซ่อมบำรุงเทคนิค', 1),
  ('section',      'SEC-ASRS',     'ส่วนงาน Support ASRS', 2),
  ('job_category', 'JOB-GEN',      'งานซ่อมบำรุงทั่วไป', 3),
  ('job_category', 'JOB-ASRS',     'งานซ่อม ASRS', 4),
  ('job_category', 'JOB-UTIL',     'งานสาธารณูปโภค', 5),
  ('job_category', 'JOB-PM-ASRS',  'งาน PM ASRS', 6)
ON CONFLICT (group_code, code) DO NOTHING;
```

> หมายเหตุ: ตอน import ครั้งแรกไม่ได้เก็บชื่อ section/category ดิบลงใน `tickets` จึงต้อง backfill โดยอ้างอิง mapping จาก `src/sections/maintenance-control/mock-data.ts` หรือแก้ `scripts/import-mock-data.mjs` ให้ resolve master data ก่อน import แล้ว import ใหม่/อัปเดตตาม `ticket_no`

ตัวอย่างการผูกใหม่ (ปรับ mapping ตามข้อมูลจริง):

```sql
-- users.section_id
UPDATE users u
SET section_id = m.id
FROM master_data m
WHERE m.group_code = 'section'
  AND m.code = CASE
    WHEN u.employee_code IN ('0188402109', '0195501122') THEN 'SEC-ASRS'
    ELSE 'SEC-MAINT'
  END;

-- tickets.category_id (ตัวอย่าง ต้อง map ตาม ticket_no จาก mock)
UPDATE tickets t
SET category_id = m.id
FROM master_data m
WHERE m.group_code = 'job_category'
  AND m.code = CASE t.ticket_no
    WHEN 'MC-2610-00108' THEN 'JOB-EL'
    WHEN 'MC-2610-00142' THEN 'JOB-GEN'
    -- ...เพิ่ม mapping ที่เหลือ
  END;
```

---

## 2. ปุ่ม/ฟอร์มที่ยังเป็น mock อยู่ในหน้าที่เชื่อมแล้ว

### 2.1 ปุ่ม "แจ้งซ่อมใหม่" (modal กลางทุกหน้า)

ไฟล์ที่เกี่ยวข้อง:
- `src/sections/maintenance-control/components/new-ticket-modal.tsx`
- `src/sections/maintenance-control/components/mc-shell.tsx`
- `src/sections/maintenance-control/actions.ts`

ขั้นตอนแก้:
1. เพิ่ม server action `createTicket`
2. Generate `ticket_no` รูปแบบ `MT-YYMM-#####` โดยกันชนกัน (sequence หรือ transaction + `MAX`/retry)
3. Resolve `category_id`, `section_id`, `reporter_id` จาก master data + current user
4. Insert `tickets` (`status='waiting'`, `source='user'`, `queue_no` ตามคิวถัดไป)
5. แนบรูปจริง:
   - เลือกที่เก็บไฟล์ (local uploads / NAS / object storage)
   - เปลี่ยนปุ่มกล้อง/เลือกไฟล์จากชื่อ mock (`camera-capture-mock.jpg`, `upload-sample-mock.png`) เป็น file input/กล้องจริง
   - Insert `ticket_attachments` (`attachment_type='reporter_photo'`, `file_path`, `mime_type`, `size_bytes`, `captured_at`)
6. หลังบันทึกให้ refresh หน้า tracking/accept/overview (`revalidatePath`)

### 2.2 Ticket Detail Modal แก้ไขได้แค่สถานะ

ไฟล์ที่เกี่ยวข้อง:
- `src/sections/maintenance-control/components/ticket-detail-modal.tsx`
- `src/sections/maintenance-control/actions.ts`

ขั้นตอนแก้:
1. เพิ่ม action `updateTicketDetails`
2. อัปเดตเฉพาะ field ที่อนุญาต: `category_id`, `device_name`, `location`, `zone_id`, `asset_id`, `asset_code`, `breakdown_group`, `urgency`, `issue`
3. ตรวจสิทธิ์ผู้แก้ (ช่าง/แอดมิน) และบันทึก `audit_logs`
4. เพิ่ม toast แจ้งผลสำเร็จ/ล้มเหลว

### 2.3 หน้าคลังอะไหล่ (`/spare-parts`)

ไฟล์ที่เกี่ยวข้อง:
- `src/sections/maintenance-control/spare-parts-view.tsx`
- `src/sections/maintenance-control/actions.ts`

ปุ่มที่ยังเป็น toast: รับเข้า +1, รับเข้าเป็นชุด, เพิ่มสินค้าใหม่

ขั้นตอนแก้:
1. `receiveStockByBarcode` / `receiveStockBatch`
   - ใช้ transaction + `SELECT ... FOR UPDATE`
   - บวก `spare_parts.stock_qty`
   - Insert `stock_movements` (`movement_type='receive'`, `quantity_change`, `balance_after`, `ref_doc`, `actor_id`, `actor_name`)
2. `createSparePart`
   - Insert `spare_parts` พร้อมเลือก category จาก master data
   - ตรวจ `code` / `barcode` ซ้ำ
3. ปุ่มพิมพ์บาร์โค้ด/QR Code ทำต่อฝั่ง frontend ได้เลย

### 2.4 Material Request ยังทำแค่ครึ่งเดียว

ไฟล์ที่เกี่ยวข้อง:
- `src/sections/maintenance-control/material-request-view.tsx`
- `src/sections/maintenance-control/actions.ts`
- `DATABASE_README.md` (flow อ้างอิง)

ตอนนี้อนุมัติแค่เปลี่ยน `status='approved'` + `erp_doc_no`

ขั้นตอนแก้:
1. ตอนอนุมัติ/เบิก ERP:
   - ตรวจ `qty <= spare_parts.stock_qty`
   - ตัด `spare_parts.stock_qty`
   - Insert `stock_movements` (`movement_type='issue'`, `quantity_change=-qty`, `balance_after`, `ref_doc=erp_doc_no`)
   - ทำทั้งหมดใน transaction เดียว
2. เพิ่มปุ่มปฏิเสธ → `status='rejected'`
3. บันทึก `approved_by`, `approved_at` จาก user จริง และ `audit_logs`

### 2.5 หน้าตั้งค่าระบบ (`/settings`)

ไฟล์ที่เกี่ยวข้อง:
- `src/sections/maintenance-control/settings-view.tsx`
- `src/sections/maintenance-control/actions.ts`

จุดที่ยังเป็น mock:
- ปุ่ม **"สร้างใบงาน PM ที่ถึงกำหนด"** → ต้องเพิ่ม action สร้าง `tickets` จาก `pm_plans` ที่ `next_due <= CURRENT_DATE` (`source='pm'`, `pm_plan_id`) แล้วเลื่อน `next_due` ใน transaction
- ฟอร์มเพิ่ม master data ใช้ `parentCode` พิมพ์อิสระ → เปลี่ยนเป็น dropdown เลือก parent จาก master data
- ฟอร์มเพิ่มอุปกรณ์มีช่องสถานที่/โซนเป็น free text → เปลี่ยนเป็น dropdown จาก `master_data` گروه `location` / `zone`

### 2.6 หน้าสำรองข้อมูล (`/backup`)

ไฟล์ที่เกี่ยวข้อง:
- `src/sections/maintenance-control/backup-view.tsx`
- `src/sections/maintenance-control/actions.ts`
- `src/app` (ต้องเพิ่ม API route)

จุดที่ยังเป็น mock:
- ปุ่ม **ดาวน์โหลด Backup JSON** → ทำ API route export ข้อมูลจาก DB จริง (ไม่รวม password/session/NAS token) และบันทึก `backup_runs`
- ปุ่ม **ตรวจสอบสถานะ Token** → อ่าน `status`, `last_used_at`, `revoked_at` จาก `nas_tokens`
- ยังไม่มี API ให้ Synology NAS ดึงข้อมูลด้วย token → เพิ่ม endpoint ตรวจ token hash, อัปเดต `last_used_at`/`last_used_ip`, บันทึก `backup_runs`

---

## 3. หน้าที่ยังไม่ได้เชื่อมทั้งหมด

### 3.1 Maintenance Intelligence (`/intelligence`)

ไฟล์ที่เกี่ยวข้อง:
- `src/sections/maintenance-control/intelligence-view.tsx`
- `src/sections/maintenance-control/server-data.ts`

สาเหตุที่ยังไม่ได้ต่อ:
- `MACHINE_RELIABILITY_DATA` เป็น mock และค่าตายตัว
- ค่า `breakdowns`, `closed`, `MTTR`, `MTBF`, `repeatCount` ไม่มีคอลัมน์ใน schema (ออกแบบให้คำนวณจาก query)
- ticket ที่ import ยังไม่มี `asset_id` จึงผูกกับ `assets` ไม่ได้

ขั้นตอนแก้:
1. ทำให้ ticket ผูก `asset_id` ได้ (จากหน้าแจ้งซ่อม/แก้ไข ticket หรือ import เพิ่ม)
2. เขียน query คำนวณ:
   - `breakdowns` = จำนวน ticket ต่อ `asset_id`
   - `closed` = จำนวน ticket สถานะ `closed`
   - `MTTR` = `AVG(duration_hours)` ของงานปิด
   - `MTBF` = ค่าเฉลี่ยช่วงเวลาระหว่างการเสียแต่ละครั้ง (จาก `created_at` ต่อ asset)
   - `repeatCount` = จำนวนครั้งที่เกิดซ้ำ (เช่น เกิน 1 ครั้งในช่วงเวลาเดียวกัน)
3. PM Suggestions ดึงจาก `pm_plans` + คำนวณคำแนะนำจาก repeat breakdown
4. ลบ `MACHINE_RELIABILITY_DATA` ออกจาก view

### 3.2 สต๊อกเบิกจ่ายสาขา (`/branch-issue`)

ไฟล์ที่เกี่ยวข้อง:
- `src/sections/maintenance-control/branch-issue-view.tsx`
- `src/sections/maintenance-control/actions.ts`
- `src/sections/maintenance-control/server-data.ts`

สถานะปัจจุบัน: ฟอร์มเปล่า/placeholder ทั้งหน้า ยังไม่มีข้อมูลจริง

ขั้นตอนแก้ (ทั้ง feature):
1. โหลด `master_data` (สาขา/สถานที่) + `spare_parts` มาเลือกต้นทาง/ปลายทาง/อะไหล่
2. สร้างเอกสาร: insert `stock_transfer_docs` + `stock_transfer_items` + `stock_transfer_evidence`
3. ยืนยันเอกสาร: ตัดสต๊อก + insert `stock_movements` (`branch_issue`/`loan_out`/`assembly_out`) ใน transaction
4. แท็บคืนของ/รับกลับ/ยกเลิก: insert `stock_returns` + `stock_return_items` + คืนสต๊อก
5. รายงานสต๊อก 4 แท็บ: query จาก `spare_parts` + `stock_movements` ตามช่วงวันที่
6. อัปโหลดรูปหลักฐาน/ลายเซ็นจริง (ต้องมี file storage)

### 3.3 ระบบ Auth / ผู้ใช้ปัจจุบัน

ไฟล์ที่เกี่ยวข้อง:
- `src/sections/maintenance-control/mock-data.ts` (`CURRENT_USER`)
- `src/sections/maintenance-control/components/mc-shell.tsx`
- `src/sections/maintenance-control/components/new-ticket-modal.tsx`
- `src/sections/maintenance-control/actions.ts`

ขั้นตอนแก้:
1. เชื่อม login กับตาราง `users` (ตรวจ `password_hash` ด้วย bcrypt/argon2)
2. สร้าง/เก็บ session ใน `user_sessions`
3. ทำ `getCurrentUser()` ฝั่ง server แล้วส่งเข้า `McPageShell` / `NewTicketModal` / actions
4. **สำคัญ:** Server Actions ตอนนี้ยังไม่มี authorization — ต้องเช็คสิทธิ์ (`is_admin`, `is_technician`, `is_reporter`) ทุกครั้งก่อนแก้ข้อมูล
5. เปลี่ยนปุ่มออกจากระบบจาก toast mock เป็นการลบ/เพิกถอน session จริง

### 3.4 ตารางที่ยังว่างและยังไม่มี flow

| ตาราง | สิ่งที่ต้องทำ |
|---|---|
| `backup_runs` | บันทึกทุกครั้งที่ backup สำเร็จ/ล้มเหลว |
| `report_snapshots` | บันทึกข้อความ LINE / ไฟล์ export |
| `notifications` | ระบบแจ้งเตือนบน header |
| `app_settings` | เก็บค่าตั้งเช่น manpower, TV config |
| `ticket_status_history` | เริ่มมีข้อมูลบางส่วนเมื่ออัปเดตสถานะ แต่ยังไม่มี flow ครบ |
| `ticket_attachments` | ต้องมี flow แนบรูปจริงก่อน |

---

## 4. ลำดับที่แนะนำถ้าจะเริ่มแก้

- [ ] **ขั้นที่ 1:** เติม master data ที่ขาด + ผูก FK (`section`, `job_category`, `part_category`, `parent_id`)
- [ ] **ขั้นที่ 2:** ระบบ current user + auth + ตรวจสิทธิ์ใน Server Actions
- [ ] **ขั้นที่ 3:** แจ้งซ่อมใหม่ + แนบรูป + แก้ไขรายละเอียด ticket
- [ ] **ขั้นที่ 4:** สต๊อกอะไหล่รับเข้า/เพิ่มสินค้า + Material Request flow เต็ม
- [ ] **ขั้นที่ 5:** สร้างใบงาน PM + Backup JSON / NAS API
- [ ] **ขั้นที่ 6:** Intelligence (คำนวณจาก ticket + asset)
- [ ] **ขั้นที่ 7:** Branch-issue ทั้งหน้า (งานใหญ่สุด ควรแยกเป็นอีก phase)

---

## 5. Checklist ตรวจสอบหลังแก้แต่ละขั้น

- `npx tsc --noEmit` ผ่าน
- เปิด route ที่แก้ผ่าน browser แล้วไม่มี console error
- ทดสอบ write action แล้วค่าใน PostgreSQL เปลี่ยนจริง
- ตรวจว่าไม่มีการส่ง `password_hash`, token หรือ session ออกไปฝั่ง client
- ตรวจสิทธิ์ผู้ใช้ก่อน action ที่แก้ข้อมูล

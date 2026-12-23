# Maintenance Control — Database Design README

เอกสารวิเคราะห์ข้อมูลรายหน้าและโครงสร้างฐานข้อมูลที่แนะนำสำหรับระบบ **Maintenance Control**
(ไฟล์อ้างอิงจากโค้ดจริงใน `src/sections/maintenance-control` และ `src/app/dashboard/maintenance-control`)

> **เอกสารออกแบบช่วงเริ่มโปรเจกต์** ใช้อ่านความหมายของตารางและช่องข้อมูลได้ แต่ตอนนี้ทุกหน้าต่อ database จริงแล้ว
> โครงตารางที่ใช้จริงคือ [`database/schema.sql`](database/schema.sql)
>
> **ฐานข้อมูลที่แนะนำ:** PostgreSQL 15+ (ใช้ `TIMESTAMPTZ`, `JSONB`, `ENUM`) — ถ้าใช้ MySQL ดูตารางแปลงชนิดข้อมูลท้ายเอกสาร

---

## สารบัญ

1. [หลักการและชนิดข้อมูลที่ใช้](#1-หลักการและชนิดข้อมูลที่ใช้)
2. [ความสัมพันธ์ระหว่างตาราง](#2-ความสัมพันธ์ระหว่างตาราง)
3. [Enum ที่ต้องสร้าง](#3-enum-ที่ต้องสร้าง)
4. [โครงสร้างตารางทั้งหมด (Fields + Types)](#4-โครงสร้างตารางทั้งหมด)
5. [รายละเอียดรายหน้า (อ่าน/เขียน/ฟิลด์ที่เก็บ)](#5-รายละเอียดรายหน้า)
6. [Index ที่แนะนำ](#6-index-ที่แนะนำ)
7. [หมายเหตุการออกแบบและความปลอดภัย](#7-หมายเหตุการออกแบบและความปลอดภัย)
8. [ตารางแปลงชนิดข้อมูลสำหรับ MySQL](#8-ตารางแปลงชนิดข้อมูลสำหรับ-mysql)

---

## 1. หลักการและชนิดข้อมูลที่ใช้

| แนวคิด | ชนิดที่แนะนำ (PostgreSQL) | หมายเหตุ |
|---|---|---|
| รหัสภายใน (surrogate key) | `BIGSERIAL` หรือ `BIGINT GENERATED ALWAYS AS IDENTITY` | ใช้เป็น PK |
| เลขเอกสารที่แสดงผล | `VARCHAR(20–40)` + `UNIQUE` | เช่น `MT-2612-00001`, `MR-2612-012`, `BI-261201-0012-AB12` |
| ข้อความสั้น | `VARCHAR(n)` | ชื่อ, รหัส, เบอร์โทร |
| ข้อความยาว | `TEXT` | อาการเสีย, บันทึกการซ่อม, Checklist |
| วันที่อย่างเดียว | `DATE` | วันหมดประกัน, กำหนด PM, ช่วงรายงาน |
| วันเวลา | `TIMESTAMPTZ` | ทุก timestamp ควรมี timezone |
| เงิน | `NUMERIC(12,2)` / `NUMERIC(14,2)` | ห้ามใช้ FLOAT |
| จำนวนนับ | `INTEGER` / `SMALLINT` | stock, qty, frequency_days |
| true/false | `BOOLEAN` | `critical`, `carried_over`, `online` |
| สถานะ/ประเภทที่มีค่าตายตัว | `ENUM` หรือ `VARCHAR` + `CHECK` | ดูข้อ 3 |
| ข้อมูลยืดหยุ่น | `JSONB` | `detail` ของ audit log, `table_counts` ของ backup, `filters` ของ report |
| ไฟล์/รูปภาพ | `TEXT` (path หรือ URL) + metadata | ไม่เก็บ binary ใน DB |

**ข้อกำหนดสำคัญ**

- รองรับภาษาไทย: ฐานข้อมูลต้องเป็น `UTF8` (Postgres) หรือ `utf8mb4` (MySQL)
- ทุกตารางธุรกิจควรมี `created_at TIMESTAMPTZ NOT NULL DEFAULT now()` และ `updated_at TIMESTAMPTZ`
- เก็บ snapshot ชื่อ (เช่น `reporter_name`, `part_name`, `actor_name`) คู่กับ FK เพื่อให้เอกสารย้อนหลังไม่เปลี่ยนตามข้อมูล master
- ตัวเลขสรุป (KPI, กราฟ, % ปิดงาน) **คำนวณจาก query/aggregate** ไม่เก็บซ้ำ ยกเว้นตาราง snapshot ที่ระบุไว้

---

## 2. ความสัมพันธ์ระหว่างตาราง

```
master_data (id)
 ├──< users.section_id
 ├──< assets.location_id / zone_id
 ├──< tickets.section_id / category_id / zone_id
 ├──< spare_parts.category_id
 └──< stock_transfer_docs.source_branch_id / dest_branch_id

users (id)
 ├──< user_sessions.user_id
 ├──< tickets.reporter_id / technician_id / closer_id / created_by
 ├──< ticket_repair_logs.by_user_id
 ├──< ticket_status_history.changed_by
 ├──< ticket_attachments.uploaded_by
 ├──< material_requests.requester_id / approved_by
 ├──< stock_movements.actor_id
 ├──< stock_transfer_docs.keyer_user_id / created_by
 ├──< stock_returns.created_by
 ├──< nas_tokens.created_by
 ├──< backup_runs.triggered_by
 ├──< audit_logs.actor_id
 └──< report_snapshots.generated_by

assets (id)
 ├──< pm_plans.asset_id
 └──< tickets.asset_id

pm_plans (id) ──< tickets.pm_plan_id

tickets (id)
 ├──< ticket_repair_logs.ticket_id
 ├──< ticket_status_history.ticket_id
 ├──< ticket_attachments.ticket_id
 └──< material_requests.ticket_id

spare_parts (id)
 ├──< stock_movements.part_id
 ├──< material_requests.part_id
 ├──< stock_transfer_items.part_id
 └──< stock_return_items.part_id

stock_transfer_docs (id)
 ├──< stock_transfer_items.doc_id
 ├──< stock_transfer_evidence.doc_id
 └──< stock_returns.ref_doc_id
stock_returns (id) ──< stock_return_items.return_id
```

---

## 3. Enum ที่ต้องสร้าง

```sql
-- สถานะใบแจ้งซ่อม (ตรงกับ TicketStatus ใน theme.ts)
CREATE TYPE ticket_status AS ENUM (
  'waiting', 'accepted', 'repairing', 'waiting_parts', 'waiting_vendor',
  'done', 'need_replace', 'waiting_inspect', 'closed', 'cancelled'
);
-- waiting=รอช่างรับ, accepted=รับงาน, repairing=กำลังซ่อม, waiting_parts=รออะไหล่,
-- waiting_vendor=รอผู้รับเหมา, done=ซ่อมเสร็จ, need_replace=ต้องเปลี่ยนใหม่,
-- waiting_inspect=รอตรวจรับ, closed=ปิดงาน, cancelled=ยกเลิกงาน

CREATE TYPE urgency_level AS ENUM ('normal', 'urgent', 'critical');
-- normal=ปกติ, urgent=เร่งด่วน, critical=วิกฤต

CREATE TYPE account_status AS ENUM ('active', 'suspended');
-- active=ใช้งาน, suspended=ระงับชั่วคราว

CREATE TYPE attachment_type AS ENUM ('reporter_photo', 'closing_photo');

CREATE TYPE material_request_status AS ENUM ('pending', 'approved', 'erp_issued', 'rejected');
-- pending=รออนุมัติ, approved=อนุมัติแล้ว, erp_issued=เบิก ERP แล้ว, rejected=ปฏิเสธ

CREATE TYPE stock_movement_type AS ENUM (
  'receive', 'issue', 'branch_issue', 'loan_out', 'assembly_out', 'return_in', 'cancel_in', 'adjust'
);
-- receive=รับเข้า, issue=เบิกใช้, branch_issue=จ่ายสาขา, loan_out=ยืมทดสอบ,
-- assembly_out=นำไปประกอบ, return_in=คืนเข้า, cancel_in=ยกเลิกใบเบิก, adjust=ปรับยอด

CREATE TYPE transfer_mode AS ENUM ('branch', 'loan', 'assembly');
CREATE TYPE transfer_status AS ENUM ('draft', 'confirmed', 'cancelled');
CREATE TYPE return_type AS ENUM ('loan_return', 'assembly_receive', 'cancel');
CREATE TYPE nas_token_status AS ENUM ('active', 'revoked');
CREATE TYPE backup_mode AS ENUM ('manual', 'auto_pull');
CREATE TYPE backup_status AS ENUM ('running', 'success', 'failed');
CREATE TYPE report_type AS ENUM ('line_summary', 'job_document');
```

> ค่า `master_data.group_code` แนะนำใช้ `VARCHAR(30)` + CHECK:
> `location` (สถานที่), `zone` (โซน), `job_category` (ประเภทงาน), `issue_topic` (หัวข้องาน),
> `unit` (หน่วยนับ), `department` (แผนก), `position` (ตำแหน่ง), `section` (ส่วนงาน),
> `breakdown_group` (กลุ่ม Breakdown), `erp_doc_prefix` (ถ้าต้องการ)

---

## 4. โครงสร้างตารางทั้งหมด

> สัญลักษณ์: **PK** = Primary Key, **FK** = Foreign Key, **UQ** = Unique, **NN** = NOT NULL

### 4.1 `users` — บัญชีสมาชิก / ผู้ใช้งาน

| Column | Type | Constraints | หมายเหตุ |
|---|---|---|---|
| id | BIGSERIAL | PK | |
| employee_code | VARCHAR(20) | UQ, NN | รหัสพนักงาน |
| full_name | VARCHAR(150) | NN | ชื่อ-นามสกุล |
| nickname | VARCHAR(80) | | ชื่อเล่น |
| department | VARCHAR(120) | | แผนก (ข้อความที่แสดง) |
| position | VARCHAR(120) | | ตำแหน่ง |
| section_id | BIGINT | FK → master_data(id) | ส่วนงาน |
| phone | VARCHAR(20) | | เบอร์โทร |
| password_hash | VARCHAR(255) | NN | hash เท่านั้น (Argon2/bcrypt) |
| account_status | account_status | NN DEFAULT 'active' | |
| online | BOOLEAN | NN DEFAULT false | สถานะออนไลน์ล่าสุด |
| last_seen_at | TIMESTAMPTZ | | เวลาที่ใช้งานล่าสุด |
| is_reporter | BOOLEAN | NN DEFAULT false | สิทธิ์ผู้แจ้งซ่อม |
| is_technician | BOOLEAN | NN DEFAULT false | สิทธิ์ช่างผู้ซ่อม |
| is_supervisor | BOOLEAN | NN DEFAULT false | สิทธิ์ Supervisor |
| is_admin | BOOLEAN | NN DEFAULT false | สิทธิ์ Admin |
| must_change_password | BOOLEAN | NN DEFAULT false | หลังรีเซ็ตรหัสผ่าน |
| password_changed_at | TIMESTAMPTZ | | |
| created_at | TIMESTAMPTZ | NN DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NN DEFAULT now() | |

### 4.2 `user_sessions` — Session / Presence

| Column | Type | Constraints | หมายเหตุ |
|---|---|---|---|
| id | BIGSERIAL | PK | |
| user_id | BIGINT | NN, FK → users(id) ON DELETE CASCADE | |
| session_token_hash | VARCHAR(255) | NN, UQ | เก็บ hash ของ token |
| ip_address | VARCHAR(45) | | รองรับ IPv6 |
| user_agent | TEXT | | |
| started_at | TIMESTAMPTZ | NN DEFAULT now() | |
| last_active_at | TIMESTAMPTZ | NN DEFAULT now() | heartbeat |
| expires_at | TIMESTAMPTZ | NN | |
| revoked_at | TIMESTAMPTZ | | |

### 4.3 `master_data` — ข้อมูลกลาง (สถานที่/โซน/ประเภทงาน/แผนก/ฯลฯ)

| Column | Type | Constraints | หมายเหตุ |
|---|---|---|---|
| id | BIGSERIAL | PK | |
| group_code | VARCHAR(30) | NN | location, zone, job_category, issue_topic, unit, department, position, section |
| code | VARCHAR(50) | NN | รหัส |
| name | VARCHAR(150) | NN | ชื่อ |
| parent_id | BIGINT | FK → master_data(id) | แทน `parentCode` |
| sort_order | INTEGER | NN DEFAULT 0 | ลำดับ |
| is_active | BOOLEAN | NN DEFAULT true | |
| created_at | TIMESTAMPTZ | NN DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NN DEFAULT now() | |
| — | — | UQ (group_code, code) | |

### 4.4 `assets` — ทะเบียนอุปกรณ์/Machine Master

| Column | Type | Constraints | หมายเหตุ |
|---|---|---|---|
| id | BIGSERIAL | PK | |
| asset_code | VARCHAR(50) | NN, UQ | รหัสทรัพย์สิน (เช่น `SRM-01`) |
| name | VARCHAR(150) | NN | ชื่ออุปกรณ์ |
| model | VARCHAR(100) | | รุ่น |
| serial_no | VARCHAR(100) | | Serial Number |
| location_id | BIGINT | FK → master_data(id) | สถานที่ |
| zone_id | BIGINT | FK → master_data(id) | โซน |
| warranty_end | DATE | | วันสิ้นสุดประกัน |
| is_active | BOOLEAN | NN DEFAULT true | |
| created_at | TIMESTAMPTZ | NN DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NN DEFAULT now() | |

### 4.5 `pm_plans` — แผนงาน Preventive Maintenance

| Column | Type | Constraints | หมายเหตุ |
|---|---|---|---|
| id | BIGSERIAL | PK | |
| asset_id | BIGINT | NN, FK → assets(id) ON DELETE CASCADE | |
| plan_name | VARCHAR(150) | NN | ชื่อแผน |
| frequency_days | SMALLINT | NN CHECK (frequency_days > 0) | ความถี่ (วัน) |
| next_due | DATE | | กำหนดครั้งถัดไป |
| checklist | TEXT | | รายการตรวจเช็ก |
| is_active | BOOLEAN | NN DEFAULT true | |
| created_by | BIGINT | FK → users(id) | |
| created_at | TIMESTAMPTZ | NN DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NN DEFAULT now() | |

### 4.6 `tickets` — ใบแจ้งซ่อม

| Column | Type | Constraints | หมายเหตุ |
|---|---|---|---|
| id | BIGSERIAL | PK | |
| ticket_no | VARCHAR(20) | NN, UQ | เลขใบงานรูปแบบ `MT-YYMM-#####` เช่น `MT-2612-00001` (ข้อมูลเก่าที่ขึ้นต้น `MC-` คงไว้เป็นประวัติ) |
| queue_no | INTEGER | | คิวปัจจุบัน (NULL เมื่อปิด/ยกเลิก) |
| created_at | TIMESTAMPTZ | NN DEFAULT now() | วันที่แจ้ง (อัตโนมัติ) |
| reporter_id | BIGINT | FK → users(id) ON DELETE SET NULL | ผู้แจ้ง |
| reporter_name | VARCHAR(150) | NN | snapshot ชื่อผู้แจ้ง |
| reporter_dept | VARCHAR(120) | | แผนกผู้แจ้ง (snapshot) |
| reporter_phone | VARCHAR(20) | | เบอร์ผู้แจ้ง |
| technician_id | BIGINT | FK → users(id) ON DELETE SET NULL | ช่างผู้รับงาน |
| technician_name | VARCHAR(150) | | snapshot |
| technician_phone | VARCHAR(20) | | |
| closer_id | BIGINT | FK → users(id) ON DELETE SET NULL | ผู้ปิดงาน |
| closer_name | VARCHAR(150) | | snapshot |
| working_with | TEXT | | ผู้ปฏิบัติงานร่วม |
| service_receiver | VARCHAR(150) | | ผู้รับบริการ |
| section_id | BIGINT | FK → master_data(id) | ส่วนงานรับผิดชอบ |
| category_id | BIGINT | FK → master_data(id) | ประเภทงาน |
| category_short | VARCHAR(10) | | ตัวย่อแสดงผล เช่น `ไฟ`, `AS`, `PM` |
| issue | TEXT | NN | ปัญหาที่พบ/อาการ |
| device_name | VARCHAR(150) | | ชื่ออุปกรณ์ |
| location | VARCHAR(150) | | สถานที่ (ข้อความอิสระ) |
| zone_id | BIGINT | FK → master_data(id) | โซน |
| asset_id | BIGINT | FK → assets(id) ON DELETE SET NULL | เครื่องจักรที่ผูก |
| asset_code | VARCHAR(50) | | snapshot รหัสทรัพย์สิน |
| breakdown_group | VARCHAR(100) | | กลุ่ม Breakdown (เช่น Brake Fault) |
| urgency | urgency_level | NN DEFAULT 'normal' | ระดับความเร่งด่วน |
| status | ticket_status | NN DEFAULT 'waiting' | สถานะงาน |
| carried_over | BOOLEAN | NN DEFAULT false | งานค้างยกมาจากเดือนก่อน |
| critical | BOOLEAN | NN DEFAULT false | งานวิกฤต |
| duration_hours | NUMERIC(10,2) | NN DEFAULT 0 | snapshot ระยะเวลา (ชม.) — คำนวณจากเวลา |
| parts_cost | NUMERIC(12,2) | NN DEFAULT 0 CHECK (>=0) | ค่าอะไหล่ก่อน VAT |
| vat_cost | NUMERIC(12,2) | NN DEFAULT 0 CHECK (>=0) | VAT อะไหล่ |
| extra_cost | NUMERIC(12,2) | NN DEFAULT 0 CHECK (>=0) | ค่าใช้จ่ายอื่น |
| labor_cost | NUMERIC(12,2) | NN DEFAULT 0 CHECK (>=0) | ค่าแรง |
| external_service_cost | NUMERIC(12,2) | NN DEFAULT 0 CHECK (>=0) | ค่า Service ภายนอก |
| travel_cost | NUMERIC(12,2) | NN DEFAULT 0 CHECK (>=0) | ค่าเดินทาง |
| inspection_result | VARCHAR(100) | | ผลตรวจสอบ/ผลตรวจรับ (`accepted` / `rejected`) |
| repair_result | VARCHAR(100) | | ผลการแก้ไข (`ซ่อมสำเร็จ` / `ต้องเปลี่ยนใหม่`) |
| reporter_signature_url | TEXT | | path รูปลายเซ็นผู้แจ้งตรวจรับ |
| reporter_signature_name | VARCHAR(150) | | ชื่อผู้ลงลายเซ็นตรวจรับ |
| reporter_signed_at | TIMESTAMPTZ | | เวลาที่ผู้แจ้งลงลายเซ็น |
| inspected_by | BIGINT | FK → users(id) ON DELETE SET NULL | ผู้บันทึกผลตรวจรับ |
| inspected_at | TIMESTAMPTZ | | เวลาตรวจรับ |
| inspection_note | TEXT | | หมายเหตุผลตรวจรับ |
| vendor_name | VARCHAR(150) | | ชื่อผู้รับเหมากายนอก |
| vendor_phone | VARCHAR(30) | | เบอร์ติดต่อผู้รับเหมา |
| vendor_appointment_at | TIMESTAMPTZ | | วันที่นัดหมายผู้รับเหมา |
| vendor_quote_no | VARCHAR(100) | | เลขที่ใบเสนอราคา |
| vendor_cost | NUMERIC(12,2) | NN DEFAULT 0 CHECK (>=0) | ค่าบริการผู้รับเหมา |
| vendor_note | TEXT | | หมายเหตุการประสานงานผู้รับเหมา |
| replacement_reason | TEXT | | สาเหตุที่ซ่อมไม่ได้ |
| replacement_items | TEXT | | อุปกรณ์/อะไหล่ที่ต้องเปลี่ยน |
| replacement_budget | NUMERIC(12,2) | NN DEFAULT 0 CHECK (>=0) | งบประมาณเปลี่ยนใหม่ |
| replacement_approver | VARCHAR(150) | | ผู้อนุมัติเปลี่ยนใหม่ |
| source | VARCHAR(20) | NN DEFAULT 'user' | `user` หรือ `pm` |
| pm_plan_id | BIGINT | FK → pm_plans(id) ON DELETE SET NULL | ถ้าสร้างจากแผน PM |
| accepted_at | TIMESTAMPTZ | | เวลารับงาน |
| closed_at | TIMESTAMPTZ | | เวลาปิดงาน |
| created_by | BIGINT | FK → users(id) | ผู้สร้างเอกสาร |
| updated_at | TIMESTAMPTZ | NN DEFAULT now() | |

### 4.7 `ticket_repair_logs` — บันทึกการตรวจสอบ/แก้ไขโดยช่าง

| Column | Type | Constraints | หมายเหตุ |
|---|---|---|---|
| id | BIGSERIAL | PK | |
| ticket_id | BIGINT | NN, FK → tickets(id) ON DELETE CASCADE | |
| by_user_id | BIGINT | FK → users(id) ON DELETE SET NULL | |
| by_name | VARCHAR(150) | NN | snapshot ชื่อผู้บันทึก |
| logged_at | TIMESTAMPTZ | NN DEFAULT now() | |
| detail | TEXT | NN | รายละเอียดการตรวจ/ซ่อม |
| created_at | TIMESTAMPTZ | NN DEFAULT now() | |

### 4.8 `ticket_status_history` — ประวัติการเปลี่ยนสถานะ

| Column | Type | Constraints | หมายเหตุ |
|---|---|---|---|
| id | BIGSERIAL | PK | |
| ticket_id | BIGINT | NN, FK → tickets(id) ON DELETE CASCADE | |
| from_status | ticket_status | | NULL = สถานะเริ่มต้น |
| to_status | ticket_status | NN | |
| changed_by | BIGINT | FK → users(id) ON DELETE SET NULL | |
| changed_by_name | VARCHAR(150) | | snapshot |
| changed_at | TIMESTAMPTZ | NN DEFAULT now() | |
| note | TEXT | | |

### 4.9 `ticket_attachments` — รูปภาพแนบ (รูปแจ้งซ่อม / รูปปิดงาน)

| Column | Type | Constraints | หมายเหตุ |
|---|---|---|---|
| id | BIGSERIAL | PK | |
| ticket_id | BIGINT | NN, FK → tickets(id) ON DELETE CASCADE | |
| attachment_type | attachment_type | NN | `reporter_photo` / `closing_photo` |
| file_path | TEXT | NN | path หรือ URL |
| file_name | VARCHAR(255) | | |
| mime_type | VARCHAR(100) | | เช่น image/jpeg |
| size_bytes | BIGINT | | ขนาดไฟล์ |
| captured_at | TIMESTAMPTZ | | เวลาถ่าย/อัปโหลด |
| uploaded_by | BIGINT | FK → users(id) ON DELETE SET NULL | |
| uploaded_at | TIMESTAMPTZ | NN DEFAULT now() | |
| sort_order | SMALLINT | NN DEFAULT 0 | |

### 4.10 `spare_parts` — คลังอะไหล่ (master)

| Column | Type | Constraints | หมายเหตุ |
|---|---|---|---|
| id | BIGSERIAL | PK | |
| code | VARCHAR(50) | NN, UQ | รหัสอะไหล่ |
| barcode | VARCHAR(64) | UQ | บาร์โค้ด |
| name | VARCHAR(200) | NN | ชื่ออะไหล่ |
| unit | VARCHAR(30) | NN | หน่วยนับ |
| cost_per_unit | NUMERIC(12,2) | NN DEFAULT 0 CHECK (>=0) | ต้นทุน/หน่วย |
| reorder_point | INTEGER | NN DEFAULT 0 CHECK (>=0) | จุดสั่งซื้อ |
| stock_qty | INTEGER | NN DEFAULT 0 CHECK (>=0) | คงเหลือ (ใช้ NUMERIC ถ้าต้องรองรับเศษ) |
| category_id | BIGINT | FK → master_data(id) | หมวดอะไหล่ |
| image_url | TEXT | | รูปสินค้า |
| is_active | BOOLEAN | NN DEFAULT true | |
| created_at | TIMESTAMPTZ | NN DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NN DEFAULT now() | |

### 4.11 `stock_movements` — Stock Ledger

| Column | Type | Constraints | หมายเหตุ |
|---|---|---|---|
| id | BIGSERIAL | PK | |
| part_id | BIGINT | NN, FK → spare_parts(id) | |
| part_name | VARCHAR(200) | NN | snapshot |
| movement_type | stock_movement_type | NN | ดูข้อ 3 |
| quantity_change | INTEGER | NN | มีเครื่องหมาย (+/−) |
| balance_after | INTEGER | NN CHECK (>=0) | ยอดคงเหลือหลังรายการ |
| ref_doc | VARCHAR(50) | | เอกสารอ้างอิง: `GR-...`, `MC-...`, `ERP-IS-...` |
| actor_id | BIGINT | FK → users(id) ON DELETE SET NULL | |
| actor_name | VARCHAR(150) | NN | snapshot |
| note | TEXT | | |
| occurred_at | TIMESTAMPTZ | NN DEFAULT now() | วันเวลารายการ |
| created_at | TIMESTAMPTZ | NN DEFAULT now() | |

### 4.12 `material_requests` — Material Request / ERP Approval

| Column | Type | Constraints | หมายเหตุ |
|---|---|---|---|
| id | BIGSERIAL | PK | |
| request_no | VARCHAR(30) | NN, UQ | เช่น `MR-2612-012` |
| ticket_id | BIGINT | NN, FK → tickets(id) | Job ที่ผูก |
| part_id | BIGINT | NN, FK → spare_parts(id) | |
| part_code | VARCHAR(50) | NN | snapshot |
| part_name | VARCHAR(200) | NN | snapshot |
| qty | INTEGER | NN CHECK (qty > 0) | |
| unit | VARCHAR(30) | NN | snapshot |
| requester_id | BIGINT | FK → users(id) ON DELETE SET NULL | ผู้ขอ |
| requester_name | VARCHAR(150) | NN | snapshot |
| status | material_request_status | NN DEFAULT 'pending' | |
| erp_doc_no | VARCHAR(50) | | เลขเอกสาร ERP |
| note | TEXT | | |
| approved_by | BIGINT | FK → users(id) ON DELETE SET NULL | |
| approved_at | TIMESTAMPTZ | | |
| created_at | TIMESTAMPTZ | NN DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NN DEFAULT now() | |

### 4.13 `stock_transfer_docs` — เอกสารเบิกจ่ายสาขา/ยืม/ประกอบ

| Column | Type | Constraints | หมายเหตุ |
|---|---|---|---|
| id | BIGSERIAL | PK | |
| doc_no | VARCHAR(40) | NN, UQ | เช่น `BI-261201-0012-AB12` |
| mode | transfer_mode | NN | branch / loan / assembly |
| source_branch_id | BIGINT | FK → master_data(id) | สาขาต้นทาง |
| source_branch_name | VARCHAR(200) | NN | snapshot |
| dest_branch_id | BIGINT | FK → master_data(id) | สาขาปลายทาง |
| dest_branch_name | VARCHAR(200) | NN | snapshot |
| source_address | TEXT | | ที่อยู่ต้นทาง |
| transfer_at | TIMESTAMPTZ | NN | วันที่เวลานำสินค้าออก |
| keyer_user_id | BIGINT | NN, FK → users(id) | ผู้คีย์เบิก |
| keyer_name | VARCHAR(150) | NN | snapshot |
| sender_name | VARCHAR(150) | | ผู้จัดส่งออก |
| receiver_name | VARCHAR(150) | | ผู้รับสินค้าปลายทาง |
| note | TEXT | | |
| signature_keyer_url | TEXT | | รูปลายเซ็นผู้คีย์ (ไม่บังคับ) |
| signature_sender_url | TEXT | | รูปลายเซ็นผู้จัดส่ง (ไม่บังคับ) |
| signature_receiver_url | TEXT | | รูปลายเซ็นผู้รับ (ไม่บังคับ) |
| status | transfer_status | NN DEFAULT 'draft' | |
| total_qty | INTEGER | NN DEFAULT 0 | |
| total_amount | NUMERIC(14,2) | NN DEFAULT 0 | |
| created_by | BIGINT | FK → users(id) | |
| created_at | TIMESTAMPTZ | NN DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NN DEFAULT now() | |

### 4.14 `stock_transfer_items` — รายการอะไหล่ในใบโอน

| Column | Type | Constraints | หมายเหตุ |
|---|---|---|---|
| id | BIGSERIAL | PK | |
| doc_id | BIGINT | NN, FK → stock_transfer_docs(id) ON DELETE CASCADE | |
| part_id | BIGINT | FK → spare_parts(id) | |
| part_code | VARCHAR(50) | NN | snapshot |
| part_name | VARCHAR(200) | NN | snapshot |
| barcode | VARCHAR(64) | | snapshot |
| qty | INTEGER | NN CHECK (qty > 0) | |
| unit | VARCHAR(30) | NN | snapshot |
| unit_cost | NUMERIC(12,2) | NN DEFAULT 0 | snapshot ต้นทุน |
| amount | NUMERIC(14,2) | NN DEFAULT 0 | qty × unit_cost |

### 4.15 `stock_transfer_evidence` — รูปหลักฐานการส่งออก

| Column | Type | Constraints | หมายเหตุ |
|---|---|---|---|
| id | BIGSERIAL | PK | |
| doc_id | BIGINT | NN, FK → stock_transfer_docs(id) ON DELETE CASCADE | |
| file_path | TEXT | NN | |
| file_name | VARCHAR(255) | | |
| mime_type | VARCHAR(100) | | |
| size_bytes | BIGINT | | |
| captured_at | TIMESTAMPTZ | | |
| uploaded_by | BIGINT | FK → users(id) | |
| uploaded_at | TIMESTAMPTZ | NN DEFAULT now() | |

### 4.16 `stock_returns` — เอกสารคืน/รับกลับ/ยกเลิกใบเบิก

| Column | Type | Constraints | หมายเหตุ |
|---|---|---|---|
| id | BIGSERIAL | PK | |
| doc_no | VARCHAR(40) | NN, UQ | เลขที่เอกสารคืน |
| ref_doc_id | BIGINT | FK → stock_transfer_docs(id) ON DELETE SET NULL | อ้างอิงใบเบิก |
| ref_doc_no | VARCHAR(40) | | snapshot เลขที่ใบเบิก |
| return_type | return_type | NN | loan_return / assembly_receive / cancel |
| returned_at | TIMESTAMPTZ | NN DEFAULT now() | |
| created_by | BIGINT | FK → users(id) | |
| note | TEXT | | |
| created_at | TIMESTAMPTZ | NN DEFAULT now() | |

### 4.17 `stock_return_items` — รายการในเอกสารคืน

| Column | Type | Constraints | หมายเหตุ |
|---|---|---|---|
| id | BIGSERIAL | PK | |
| return_id | BIGINT | NN, FK → stock_returns(id) ON DELETE CASCADE | |
| part_id | BIGINT | FK → spare_parts(id) | |
| part_code | VARCHAR(50) | NN | snapshot |
| part_name | VARCHAR(200) | NN | snapshot |
| qty | INTEGER | NN CHECK (qty > 0) | |
| unit | VARCHAR(30) | NN | snapshot |
| note | TEXT | | |

### 4.18 `nas_tokens` — Token สำหรับ Synology NAS

| Column | Type | Constraints | หมายเหตุ |
|---|---|---|---|
| id | BIGSERIAL | PK | |
| name | VARCHAR(150) | NN | ชื่อ Token |
| token_hash | VARCHAR(255) | NN, UQ | hash เท่านั้น ห้ามเก็บ plain |
| masked_token | VARCHAR(80) | NN | ตัวอย่างที่แสดงบนหน้า เช่น `nas_mock92ab1c••••••••` |
| status | nas_token_status | NN DEFAULT 'active' | |
| last_used_at | TIMESTAMPTZ | | |
| last_used_ip | VARCHAR(45) | | |
| created_by | BIGINT | FK → users(id) | |
| revoked_at | TIMESTAMPTZ | | |
| created_at | TIMESTAMPTZ | NN DEFAULT now() | |

### 4.19 `backup_runs` — ประวัติการสำรองข้อมูล

| Column | Type | Constraints | หมายเหตุ |
|---|---|---|---|
| id | BIGSERIAL | PK | |
| mode | backup_mode | NN | manual / auto_pull |
| status | backup_status | NN DEFAULT 'running' | |
| started_at | TIMESTAMPTZ | NN DEFAULT now() | |
| finished_at | TIMESTAMPTZ | | |
| duration_ms | INTEGER | | |
| file_path | TEXT | | path ไฟล์ backup |
| size_bytes | BIGINT | | |
| table_counts | JSONB | | จำนวนแถวต่อตาราง เช่น `{"tickets":320}` |
| image_count | INTEGER | NN DEFAULT 0 | |
| image_size_bytes | BIGINT | NN DEFAULT 0 | |
| error_message | TEXT | | |
| triggered_by | BIGINT | FK → users(id) ON DELETE SET NULL | NULL = auto |
| created_at | TIMESTAMPTZ | NN DEFAULT now() | |

### 4.20 `audit_logs` — Audit Log

| Column | Type | Constraints | หมายเหตุ |
|---|---|---|---|
| id | BIGSERIAL | PK | |
| occurred_at | TIMESTAMPTZ | NN DEFAULT now() | |
| actor_id | BIGINT | FK → users(id) ON DELETE SET NULL | |
| actor_name | VARCHAR(150) | NN | snapshot |
| action | VARCHAR(80) | NN | เช่น `account.login`, `ticket.status_change` |
| entity_type | VARCHAR(50) | | เช่น `ticket`, `user`, `part` |
| entity_id | VARCHAR(50) | | เช่น `MT-2612-00001` |
| detail | JSONB | | รายละเอียดเพิ่มเติม |
| ip_address | VARCHAR(45) | | |
| user_agent | TEXT | | |

### 4.21 `report_snapshots` — เก็บรายงาน/ข้อความที่สร้าง (optional แต่แนะนำ)

| Column | Type | Constraints | หมายเหตุ |
|---|---|---|---|
| id | BIGSERIAL | PK | |
| report_type | report_type | NN | line_summary / job_document |
| period_type | VARCHAR(20) | | daily / monthly / yearly / range |
| period_from | DATE | | |
| period_to | DATE | | |
| section_id | BIGINT | FK → master_data(id) | |
| filters | JSONB | | ตัวกรองที่ใช้ |
| content | TEXT | | ข้อความ LINE ที่แก้ไข / คำอธิบาย |
| file_path | TEXT | | ไฟล์ที่ export (ถ้ามี) |
| generated_by | BIGINT | FK → users(id) ON DELETE SET NULL | |
| generated_at | TIMESTAMPTZ | NN DEFAULT now() | |

### 4.22 `app_settings` — ค่าตั้งระบบ

| Column | Type | Constraints | หมายเหตุ |
|---|---|---|---|
| key | VARCHAR(100) | PK | เช่น `backup_schedule`, `backup_retention_days` |
| value | JSONB | NN | ค่าตาม key |
| description | VARCHAR(255) | | |
| updated_by | BIGINT | FK → users(id) ON DELETE SET NULL | |
| updated_at | TIMESTAMPTZ | NN DEFAULT now() | |

### 4.23 `notifications` — การแจ้งเตือน (สำหรับกระดิ่งบน header, optional)

| Column | Type | Constraints | หมายเหตุ |
|---|---|---|---|
| id | BIGSERIAL | PK | |
| user_id | BIGINT | FK → users(id) ON DELETE CASCADE | NULL = broadcast |
| title | VARCHAR(150) | NN | |
| message | TEXT | | |
| type | VARCHAR(30) | | เช่น `ticket_assigned`, `low_stock` |
| ref_type | VARCHAR(30) | | |
| ref_id | BIGINT | | |
| read_at | TIMESTAMPTZ | | |
| created_at | TIMESTAMPTZ | NN DEFAULT now() | |

---

## 5. รายละเอียดรายหน้า

> ทุกหน้ามี **Modal "แจ้งซ่อมใหม่"** (จาก `McPageShell`) และ **Ticket Detail Modal** ใช้ร่วมกัน  
> การแปลงวันที่/เวลาที่แสดงผล (พ.ศ. / `dd/MM/yyyy HH:mm`) ทำที่ชั้น UI ไม่ใช่ชนิดข้อมูลใน DB

### หน้า 1 — ติดตามใบแจ้งซ่อม (`/dashboard/maintenance-control`, `TrackingView`)

**ตารางที่อ่าน:** `tickets`, `users` (ปัจจุบัน), `ticket_attachments`, `ticket_repair_logs`

| ข้อมูลที่แสดง | ที่มา / ชนิด |
|---|---|
| เลขที่งาน | `tickets.ticket_no VARCHAR(20)` |
| วันที่แจ้ง | `tickets.created_at TIMESTAMPTZ` |
| คิวปัจจุบัน | `tickets.queue_no INTEGER` |
| ผู้แจ้ง / แผนก / เบอร์โทร | `reporter_id BIGINT`, `reporter_name VARCHAR(150)`, `reporter_dept VARCHAR(120)`, `reporter_phone VARCHAR(20)` |
| ประเภทงาน | `category_id BIGINT` + `category_short VARCHAR(10)` |
| ปัญหาที่พบ | `issue TEXT` |
| สถานที่ | `location VARCHAR(150)` |
| ระยะเวลา | `duration_hours NUMERIC(10,2)` (คำนวณจากเวลา) |
| สถานะ | `status ticket_status` |
| งานค้างยกมา / วิกฤต | `carried_over BOOLEAN`, `critical BOOLEAN` |
| KPI งานคงค้างทั้งหมด | `COUNT(*) WHERE status NOT IN ('closed','cancelled')` |
| KPI คิวงานของคุณ | `COUNT(*) WHERE technician_id = :currentUser AND status IN (...)` |
| KPI ใบงานของคุณที่ยังเปิด | `COUNT(*) WHERE reporter_id = :currentUser AND status NOT IN ('closed','cancelled')` |

**ตารางที่เขียน**
- แจ้งซ่อมใหม่: `INSERT tickets` (`ticket_no`, `queue_no`, `reporter_id`, `reporter_name`, `reporter_dept`, `reporter_phone`, `section_id`, `category_id`, `category_short`, `issue`, `location`, `status='waiting'`, `urgency='normal'`, `created_by`) + `INSERT ticket_attachments` (`attachment_type='reporter_photo'`, `file_path TEXT`, `mime_type VARCHAR(100)`, `size_bytes BIGINT`, `captured_at TIMESTAMPTZ`)
- เปลี่ยนสถานะ: `UPDATE tickets.status` + `INSERT ticket_status_history (from_status, to_status, changed_by, changed_at, note)` + `audit_logs`
- ฟิลด์ที่แก้ได้ใน Modal: `category_id`, `device_name VARCHAR(150)`, `location VARCHAR(150)`, `zone_id`, `asset_id`, `asset_code VARCHAR(50)`, `breakdown_group VARCHAR(100)`, `urgency urgency_level`, `issue TEXT`
- ตัวกรอง/search: query ด้วย `ticket_no`, `issue`, `reporter_name` (ไม่เก็บลง DB)

---

### หน้า 2 — รับงานซ่อม (`/accept`, `AcceptJobView`)

**ตารางที่อ่าน:** `tickets`, `users`, `ticket_status_history`, `ticket_attachments`, `ticket_repair_logs`

| ข้อมูลที่แสดง | ที่มา / ชนิด |
|---|---|
| KPI รอรับงาน | `COUNT(*) WHERE status='waiting'` |
| KPI งานที่รับแล้ว | `COUNT(*) WHERE status IN ('accepted','repairing')` |
| KPI รออะไหล่ | `COUNT(*) WHERE status='waiting_parts'` |
| KPI เกิน 2 วัน | `COUNT(*) WHERE duration_hours > 48 AND status NOT IN ('closed','cancelled')` |
| ตัวกรอง | `status`, `section_id`, `category_id`, search |
| งานค้างยกมา | `carried_over BOOLEAN` |

**ตารางที่เขียน**
- รับงาน: `UPDATE tickets SET technician_id=:user, technician_name=:name, technician_phone=:phone, accepted_at=now(), status='accepted'`
- เปลี่ยนสถานะทุกครั้ง: `INSERT ticket_status_history (ticket_id, from_status, to_status, changed_by, changed_at, note)`
- ปิดงาน: `UPDATE tickets SET status='closed', closed_at=TIMESTAMPTZ, closer_id, closer_name, working_with TEXT, service_receiver VARCHAR(150), inspection_result VARCHAR(100), repair_result VARCHAR(100), parts_cost NUMERIC(12,2), vat_cost NUMERIC(12,2), extra_cost NUMERIC(12,2), labor_cost, external_service_cost, travel_cost, duration_hours NUMERIC(10,2)`
- บันทึกการซ่อม: `INSERT ticket_repair_logs (ticket_id, by_user_id, by_name VARCHAR(150), logged_at TIMESTAMPTZ, detail TEXT)`
- รูปหลังซ่อม: `INSERT ticket_attachments (attachment_type='closing_photo', file_path TEXT, mime_type VARCHAR(100), size_bytes BIGINT, captured_at TIMESTAMPTZ, uploaded_by BIGINT)`
- ต้องตรวจสิทธิ์ (`is_technician` / `is_admin`) ก่อนอนุญาตให้เปลี่ยนสถานะ/แก้ไข

---

### หน้า 3 — ปิดงานแล้ว (`/closed`, `ClosedJobsView`)

**ตารางที่อ่าน:** `tickets` (`WHERE status='closed'`), `ticket_repair_logs`, `ticket_attachments`, `users`

| ข้อมูลที่แสดง | ที่มา / ชนิด |
|---|---|
| รายการงานปิดแล้ว | `ticket_no`, `issue`, `category_id`, `status`, `closed_at TIMESTAMPTZ` |
| หลักฐานการปิดงาน | `closer_id`/`closer_name`, `technician_name`, `working_with TEXT`, `service_receiver VARCHAR(150)` |
| ผลตรวจ/ผลซ่อม | `inspection_result VARCHAR(100)`, `repair_result VARCHAR(100)` |
| บันทึกการซ่อม | `ticket_repair_logs` |
| รูปปิดงาน | `ticket_attachments` (`attachment_type='closing_photo'`) |

**ตารางที่เขียน**
- โดยหลักอ่านอย่างเดียว; ถ้า Admin แก้ไขย้อนหลัง → `UPDATE tickets` + `INSERT audit_logs (actor_id, actor_name, action='ticket.edit', entity_type='ticket', entity_id=ticket_no, detail JSONB)`

---

### หน้า 4 — ภาพรวมงานซ่อม (`/overview`, `OverviewView`)

**ตารางที่อ่าน:** `tickets`, `ticket_status_history`, `spare_parts`

| ข้อมูลที่แสดง | ที่มา / ชนิด |
|---|---|
| ใบงานทั้งหมด / แยกสถานะ | `COUNT(*) GROUP BY status` (ticket_status) |
| Donut สัดส่วนสถานะ | aggregate จาก `tickets.status` |
| งานวิกฤต / รายการลำดับความสำคัญ | `critical BOOLEAN`, `urgency urgency_level`, `duration_hours NUMERIC(10,2)` |
| Next Best Action | คำนวณจาก `waiting_parts` + `spare_parts.stock_qty <= spare_parts.reorder_point` |
| SLA ปิดภายใน 1 วัน | `% ของ tickets ที่ closed_at - created_at <= 24 ชม.` |
| เวลาเฉลี่ยรับงาน | `AVG(accepted_at - created_at) INTERVAL` |
| เวลาเฉลี่ยซ่อม | `AVG(closed_at - accepted_at) INTERVAL` |
| เกิน SLA | `COUNT(*) WHERE duration_hours > SLA` |
| สต๊อกต่ำ/หมด | `COUNT(*) FROM spare_parts WHERE stock_qty <= reorder_point` |
| ตารางใบแจ้งซ่อม | `tickets` + chip กรอง `status` |

**ตารางที่เขียน**
- เปลี่ยนสถานะ/แก้ไขผ่าน Modal → ตามหน้า 1
- ไม่เก็บตัวเลข KPI ลงตาราง (derived ล้วน) — ถ้าต้องการ cache ให้เพิ่มตาราง `dashboard_snapshots` หรือใช้ `report_snapshots`

> ข้อสังเกต: ค่า mock ปัจจุบัน (320 งาน) ไม่ตรงกับจำนวนใน `INITIAL_TICKETS` (12 งาน) → ต้องคำนวณจาก DB จริง

---

### หน้า 5 — รายงาน Real-time แยกประเภทงาน (`/realtime-report`, `RealtimeReportView`)

**ตารางที่อ่าน:** `tickets`, `ticket_attachments`, `tickets` join `ticket_attachments`, `users`, `master_data`

| ข้อมูลที่แสดง/กรอง | ที่มา / ชนิด |
|---|---|
| ประเภทช่วงเวลา | `periodType` — `VARCHAR(20)` (`daily`/`monthly`/`yearly`) |
| เดือน | `month` — `DATE` หรือ `VARCHAR(7)` (`YYYY-MM`) |
| ส่วนงาน | `section_id BIGINT` / `VARCHAR(30)` |
| กำลังพล | `users COUNT WHERE is_technician = true AND section` (หรือกรอกเอง) |
| KPI งานทั้งหมด / กำลังดำเนินการ / ปิดสำเร็จ | aggregate จาก `tickets.status` + `closed_at` |
| ปริมาณงานแยกประเภท | `COUNT(*) GROUP BY category_id` + คำนวณ % |
| สัดส่วนประเภทงาน | aggregate เดียวกัน |
| Live feed | `tickets` เรียง `created_at` + `updated_at` DESC |
| เอกสารรายงานพร้อมรูป | `ticket_no`, `created_at`, `reporter_name`, `reporter_dept`, `location`, `device_name`, `technician_name`, `issue`, `ticket_attachments.file_path` (`reporter_photo` + `closing_photo`) |
| ข้อความ LINE ที่แก้ไข | `TEXT` → เก็บใน `report_snapshots.content` |
| ตัวกรอง export | `period_type`, `period_from DATE`, `period_to DATE`, `section_id`, `status`, `category_id` |

**ตารางที่เขียน**
- `INSERT report_snapshots` (`report_type='line_summary'`, `period_type`, `period_from DATE`, `period_to DATE`, `section_id BIGINT`, `filters JSONB`, `content TEXT`, `generated_by BIGINT`, `generated_at TIMESTAMPTZ`) เมื่อสร้าง/บันทึกข้อความสรุป
- การ export PDF/PNG/Excel/CSV: ถ้าต้องการ log → `INSERT report_snapshots` (`report_type='job_document'`, `file_path TEXT`) หรือเพิ่มตาราง `report_exports` (`id BIGSERIAL`, `report_type VARCHAR(50)`, `format VARCHAR(10)`, `filters JSONB`, `exported_by BIGINT`, `exported_at TIMESTAMPTZ`)
- กำลังพลถ้าต้องการเก็บค่าที่ผู้ใช้แก้ → `app_settings` key `manpower` (`JSONB`: `{"techCount":2,"asrsCount":2}`)

---

### หน้า 6 — ประวัติการซ่อมและค่าใช้จ่าย (`/history`, `HistoryView`)

**ตารางที่อ่าน:** `tickets`, `material_requests`, `ticket_repair_logs`, `ticket_status_history`, `spare_parts`

| ข้อมูลที่แสดง | ที่มา / ชนิด |
|---|---|
| ตัวกรอง | search, `category_id`, `rangeMode` (`all`/`day`/`month`/`year`) |
| ใบงานที่พบ / ปิดงานแล้ว | `COUNT(*)` จาก `tickets` |
| อะไหล่ที่เปลี่ยน | `SUM(material_requests.qty)` หรือ `COUNT(ticket_parts)` |
| ค่าอะไหล่ก่อน VAT | `SUM(tickets.parts_cost) NUMERIC(12,2)` |
| VAT | `SUM(tickets.vat_cost) NUMERIC(12,2)` |
| ค่าใช้จ่ายรวม | `parts_cost + vat_cost + extra_cost + labor_cost + external_service_cost + travel_cost` |
| ปัญหาที่พบบ่อย | `COUNT(*) GROUP BY category_id, issue/issue_topic` |
| สรุปค่าใช้จ่ายรายเดือน/ปี | `GROUP BY date_trunc('month', closed_at/created_at)` → `COUNT(*)`, `SUM(costs)` |
| รายละเอียดต่อใบงาน | `tickets` + `material_requests` (`part_id`, `part_code VARCHAR(50)`, `part_name VARCHAR(200)`, `qty INTEGER`, `unit VARCHAR(30)`) |
| ประวัติซ่อม | `ticket_repair_logs.detail TEXT`, `logged_at TIMESTAMPTZ` |
| ระดับความเร่งด่วน | `urgency urgency_level` |
| วันที่ปิดงาน | `closed_at TIMESTAMPTZ` |

**ตารางที่เขียน**
- ต้องมีฟิลด์ค่าใช้จ่ายครบใน `tickets`: `parts_cost`, `vat_cost`, `extra_cost`, `labor_cost`, `external_service_cost`, `travel_cost` — ชนิด `NUMERIC(12,2)`
- ถ้าต้องการเก็บรายการอะไหล่ต่อใบงานแยกจาก material request โดยตรง → เพิ่ม `ticket_parts` (`id BIGSERIAL`, `ticket_id BIGINT FK tickets`, `part_id BIGINT FK spare_parts`, `part_code VARCHAR(50)`, `part_name VARCHAR(200)`, `qty INTEGER`, `unit VARCHAR(30)`, `unit_cost NUMERIC(12,2)`, `total NUMERIC(14,2)`)
- Export CSV/พิมพ์ → `report_snapshots` / `report_exports` (optional)

---

### หน้า 7 — TV Real-time (`/tv-realtime`, `TvRealtimeView`)

**ตารางที่อ่าน:** `tickets`, `ticket_status_history` (ทั้งหมดเป็น read-only)

| ข้อมูลที่แสดง | ที่มา / ชนิด |
|---|---|
| Status pills ทุกสถานะ | `COUNT(*) GROUP BY status` (ticket_status) |
| เกิน 2 วัน | `COUNT(*) WHERE duration_hours > 48 AND status NOT IN ('closed','cancelled')` |
| งานเปิดอยู่ | `COUNT(*) WHERE status NOT IN ('closed','cancelled')` |
| เข้า / ปิดวันนี้ | `COUNT(*) WHERE created_at::date = CURRENT_DATE` / `closed_at::date = CURRENT_DATE` |
| ปิดใน 24 ชม. | `% ของ closed_at - created_at <= INTERVAL '24 hours'` |
| กราฟ 7 วัน | `GROUP BY date(created_at)` (งานเข้า) และ `date(closed_at)` (งานปิด) |
| ประสิทธิภาพแยกส่วนงาน | `section_id` + closed/total |
| Donut ปิด/เปิด/ยกเลิก | `status` groups |
| 3 คอลัมน์: งานค้าง/ซ่อมแล้ว/รอซ่อม | `tickets` filter `duration_hours > 48`, `status='closed'`, `status IN ('waiting','accepted')` |
| เวลาอัปเดตล่าสุด / refresh | `MAX(updated_at) TIMESTAMPTZ` |

**ตารางที่เขียน**
- ไม่มีข้อมูลธุรกิจ; ถ้าต้องการ config จอ TV → `app_settings` key `tv_config` (`JSONB`: `{"refreshSeconds":15,"paused":false}`)

---

### หน้า 8 — Material Request / ERP Approval (`/material-request`, `MaterialRequestView`)

**ตารางที่อ่าน:** `tickets` (รายการ Job), `spare_parts` (รายการอะไหล่), `material_requests`

| ข้อมูลที่แสดง | ที่มา / ชนิด |
|---|---|
| เลขที่คำขอ | `material_requests.request_no VARCHAR(30)` |
| Job | `ticket_id BIGINT` (แสดง `tickets.ticket_no VARCHAR(20)`) |
| อะไหล่ | `part_id BIGINT`, `part_code VARCHAR(50)`, `part_name VARCHAR(200)` |
| จำนวน | `qty INTEGER`, `unit VARCHAR(30)` |
| ผู้ขอ | `requester_id BIGINT`, `requester_name VARCHAR(150)` |
| สถานะ | `status material_request_status` |
| เอกสาร ERP | `erp_doc_no VARCHAR(50)` |
| หมายเหตุ / วันที่สร้าง | `note TEXT`, `created_at TIMESTAMPTZ` |

**ตารางที่เขียน**
- สร้างคำขอ: `INSERT material_requests` (`request_no`, `ticket_id`, `part_id`, `part_code`, `part_name`, `qty`, `unit`, `requester_id`, `requester_name`, `status='pending'`, `erp_doc_no NULL`, `note`, `created_at`)
- อนุมัติ: `UPDATE material_requests SET status='approved', erp_doc_no=:erpDoc, approved_by=:userId, approved_at=now()`
- เบิก ERP สำเร็จ: `UPDATE material_requests SET status='erp_issued'` + `UPDATE spare_parts SET stock_qty = stock_qty - :qty` + `INSERT stock_movements (part_id, part_name, movement_type='issue', quantity_change=-:qty, balance_after, ref_doc=:erpDoc, actor_id, actor_name, occurred_at)`
- ปฏิเสธ: `status='rejected'`
- ทุกขั้นตอนอยู่ใน transaction + `audit_logs`; ตรวจ `qty <= stock_qty` ก่อนอนุมัติ/เบิก

---

### หน้า 9 — Maintenance Intelligence (`/intelligence`, `IntelligenceView`)

**ตารางที่อ่าน:** `tickets`, `assets`, `pm_plans` (และ `spare_parts` ถ้าคิดต้นทุน)

| ข้อมูลที่แสดง | ที่มา / ชนิด |
|---|---|
| Breakdown ทั้งหมด | `COUNT(tickets)` ที่ `source`/ประเภท breakdown |
| เครื่อง/จุดงาน | `COUNT(DISTINCT asset_id)` |
| Repeat Breakdown | `COUNT(*)` ของ `asset_id` ที่มี breakdown ซ้ำ (>=2) |
| MTTR เฉลี่ย | `AVG(duration_hours) NUMERIC(10,2)` เฉพาะงานปิด |
| ตาราง Machine History | `assets.name VARCHAR(150)`, ผูก Machine Master (`asset_id IS NOT NULL`), `breakdowns INTEGER`, `closed INTEGER`, `mttr_hours NUMERIC(10,2)`, `mtbf_hours NUMERIC(10,2) NULL`, `repeat_count INTEGER` |
| PM Suggestions | `pm_plans.frequency_days SMALLINT`, `pm_plans.plan_name VARCHAR(150)`, `pm_plans.checklist TEXT`, `pm_plans.next_due DATE` |
| PM Note | `pm_plans.checklist` / ข้อความแนะนำ (คำนวณจากข้อมูล) |

**ตารางที่เขียน**
- ส่วนใหญ่เป็น aggregate;
- ถ้าต้องการเก็บผลวิเคราะห์ย้อนหลัง → `machine_reliability_snapshots` (`id BIGSERIAL`, `asset_id BIGINT FK assets`, `period_from DATE`, `period_to DATE`, `breakdowns INTEGER`, `closed INTEGER`, `mttr_hours NUMERIC(10,2)`, `mtbf_hours NUMERIC(10,2)`, `repeat_count INTEGER`, `created_at TIMESTAMPTZ`)

---

### หน้า 10 — เบิกอะไหล่จ่ายสาขา (`/branch-issue`, `BranchIssueView`)

**ตารางที่อ่าน:** `master_data` (สาขา/สถานที่), `spare_parts`, `stock_movements`, `stock_transfer_docs`, `stock_transfer_items`, `stock_transfer_evidence`, `stock_returns`, `stock_return_items`

| ข้อมูลที่แสดง/กรอก | ที่มา / ชนิด |
|---|---|
| โหมดเบิก | `stock_transfer_docs.mode transfer_mode` (`branch`/`loan`/`assembly`) |
| สาขาต้นทาง | `source_branch_id BIGINT`, `source_branch_name VARCHAR(200)` |
| สาขาปลายทาง | `dest_branch_id BIGINT`, `dest_branch_name VARCHAR(200)` |
| ที่อยู่ต้นทาง | `source_address TEXT` |
| รายการอะไหล่ (สแกน/ค้นหา) | `stock_transfer_items` (`part_id`, `part_code VARCHAR(50)`, `part_name VARCHAR(200)`, `barcode VARCHAR(64)`, `qty INTEGER`, `unit VARCHAR(30)`, `unit_cost NUMERIC(12,2)`, `amount NUMERIC(14,2)`) |
| วันที่เวลานำออก | `transfer_at TIMESTAMPTZ` |
| รูปหลักฐาน | `stock_transfer_evidence` (`file_path TEXT`, `mime_type VARCHAR(100)`, `size_bytes BIGINT`, `captured_at TIMESTAMPTZ`) |
| ชื่อผู้คีย์/ผู้ส่ง/ผู้รับ | `keyer_user_id BIGINT`, `keyer_name VARCHAR(150)`, `sender_name VARCHAR(150)`, `receiver_name VARCHAR(150)` |
| หมายเหตุ | `note TEXT` |
| ลายเซ็น 3 จุด | `signature_keyer_url TEXT`, `signature_sender_url TEXT`, `signature_receiver_url TEXT` |
| ยอดรวมรายการ | `total_qty INTEGER`, `total_amount NUMERIC(14,2)` |
| แท็บคืนของยืม | `stock_returns` (`doc_no VARCHAR(40)`, `ref_doc_id BIGINT`, `ref_doc_no VARCHAR(40)`, `return_type return_type`, `returned_at TIMESTAMPTZ`) + `stock_return_items` (`part_code`, `part_name`, `qty INTEGER`, `unit VARCHAR(30)`) |
| รายงานสต๊อก (4 แท็บ) | query `spare_parts` + `stock_movements` ตาม `reportPeriod` (`day`/`monthly`/`years`/`custom`), `dateFrom DATE`, `dateTo DATE`, `search` |
| KPI รายงาน | `COUNT(DISTINCT part_id)`, `SUM(stock_qty)`, `SUM(quantity_change)` ตามช่วง, `SUM(stock_qty * cost_per_unit) NUMERIC(14,2)` |
| ค้นหาเอกสารย้อนหลัง | query `stock_transfer_docs` + `stock_transfer_items` ด้วย `doc_no`, `dest_branch_name`, `sender_name`, `receiver_name`, `part_code`, `barcode`, `part_name` |

**ตารางที่เขียน**
- ยืนยันเบิกจ่าย: `INSERT stock_transfer_docs` (ทุกฟิลด์ข้างต้น) + `INSERT stock_transfer_items` + `INSERT stock_transfer_evidence` + `UPDATE stock_transfer_docs SET status='confirmed', total_qty, total_amount` + `UPDATE spare_parts.stock_qty` + `INSERT stock_movements` (`movement_type` ตาม mode: `branch_issue` / `loan_out` / `assembly_out`, `ref_doc=doc_no`, `quantity_change=-qty`, `balance_after`)
- คืน/รับกลับ/ยกเลิก: `INSERT stock_returns` + `INSERT stock_return_items` + `UPDATE spare_parts.stock_qty` (+qty) + `INSERT stock_movements` (`return_in` / `cancel_in`)
- ทุกอย่างต้องทำใน transaction เดียว และบันทึก `audit_logs`

---

### หน้า 11 — คลังอะไหล่ (`/spare-parts`, `SparePartsView`)

**ตารางที่อ่าน:** `spare_parts`, `stock_movements`

| ข้อมูลที่แสดง | ที่มา / ชนิด |
|---|---|
| รหัส/บาร์โค้ด/ชื่อ/หมวด | `spare_parts.code VARCHAR(50)`, `barcode VARCHAR(64)`, `name VARCHAR(200)`, `category_id BIGINT` |
| หน่วยนับ | `unit VARCHAR(30)` |
| ต้นทุน/หน่วย | `cost_per_unit NUMERIC(12,2)` |
| จุดสั่งซื้อ | `reorder_point INTEGER` |
| คงเหลือ | `stock_qty INTEGER` |
| สถานะสต๊อกต่ำ | `stock_qty <= reorder_point BOOLEAN` (คำนวณ) |
| ประวัติเคลื่อนไหว | `stock_movements` (`occurred_at TIMESTAMPTZ`, `part_name`, `movement_type`, `quantity_change INTEGER`, `balance_after INTEGER`, `ref_doc VARCHAR(50)`, `actor_name VARCHAR(150)`) |

**ตารางที่เขียน**
- รับเข้าแบบชิ้นเดียว (`+1`) และแบบชุด (`+qty`, ref_doc = PO/GR): `INSERT stock_movements (part_id, part_name, movement_type='receive', quantity_change=+:qty, balance_after, ref_doc, actor_id, actor_name, occurred_at)` + `UPDATE spare_parts.stock_qty`
- เพิ่มสินค้าใหม่: `INSERT spare_parts (code, barcode, name, unit, cost_per_unit, reorder_point, stock_qty, category_id, image_url)` (stock เริ่มต้น 0 หรือตามที่กรอก)
- แก้ไขราคา/ข้อมูล: `UPDATE spare_parts` + `INSERT audit_logs`
- ปรับยอด: `INSERT stock_movements (movement_type='adjust', quantity_change=±delta, ...)` + update stock
- ทุกการตัด/เพิ่มสต๊อกต้องอยู่ใน transaction เดียวกัน

---

### หน้า 12 — บัญชีสมาชิก (`/members`, `MembersView`)

**ตารางที่อ่าน:** `users`, `user_sessions`

| ข้อมูลที่แสดง | ที่มา / ชนิด |
|---|---|
| สถานะออนไลน์ | `users.online BOOLEAN`, `last_seen_at TIMESTAMPTZ` |
| สถานะบัญชี | `users.account_status account_status` |
| รหัสพนักงาน | `users.employee_code VARCHAR(20)` |
| ชื่อ / ชื่อเล่น | `full_name VARCHAR(150)`, `nickname VARCHAR(80)` |
| แผนก / ตำแหน่ง | `department VARCHAR(120)`, `position VARCHAR(120)` |
| ส่วนงาน | `section_id BIGINT` |
| เบอร์โทร | `phone VARCHAR(20)` |
| สิทธิ์ 4 อย่าง | `is_reporter`, `is_technician`, `is_supervisor`, `is_admin` (BOOLEAN) |
| จำนวน Online / บัญชีทั้งหมด | `COUNT(*) WHERE online=true` / `COUNT(*)` |

**ตารางที่เขียน**
- เพิ่มบัญชี: `INSERT users (employee_code, full_name, nickname, department, position, section_id, phone, password_hash, account_status, is_*, must_change_password=true)`
- เปลี่ยนสถานะ/สิทธิ์: `UPDATE users SET account_status=..., is_reporter=..., is_technician=..., is_supervisor=..., is_admin=...`
- แก้ไขข้อมูล: `UPDATE users SET employee_code, full_name, nickname, department, position, section_id, phone`
- รีเซ็ตรหัสผ่าน: `UPDATE users SET password_hash=:newHash, must_change_password=true, password_changed_at=now()` + `INSERT audit_logs`
- Online/Offline: อัปเดตจาก `user_sessions` (heartbeat `last_active_at`, `revoked_at`) หรืออัปเดต `users.online`, `last_seen_at` โดยตรง
- ลบบัญชี: แนะนำให้ `account_status='suspended'` หรือเพิ่ม `deleted_at TIMESTAMPTZ` (soft delete)

---

### หน้า 13 — ตั้งค่าระบบ (`/settings`, `SettingsView`)

**แท็บข้อมูลกลาง — `master_data`**

| ฟิลด์ | ชนิด |
|---|---|
| `group_code` | `VARCHAR(30)` (location, zone, job_category, issue_topic, unit, department, position, section) |
| `code` | `VARCHAR(50)` |
| `name` | `VARCHAR(150)` |
| `parent_id` | `BIGINT FK master_data(id)` (หรือ `parent_code VARCHAR(50)`) |
| `sort_order` | `INTEGER` |

- เขียน: `INSERT master_data` (บันทึก) + `audit_logs`; อ่าน: `SELECT * WHERE group_code=... ORDER BY sort_order`

**แท็บทะเบียนอุปกรณ์ — `assets`**

| ฟิลด์ | ชนิด |
|---|---|
| `asset_code` | `VARCHAR(50) UQ` |
| `name` | `VARCHAR(150)` |
| `model` | `VARCHAR(100)` |
| `serial_no` | `VARCHAR(100)` |
| `location_id` | `BIGINT FK master_data(id)` |
| `zone_id` | `BIGINT FK master_data(id)` |
| `warranty_end` | `DATE` |

- เขียน: `INSERT assets` (บันทึกอุปกรณ์) + `audit_logs`

**แท็บแผน PM — `pm_plans`**

| ฟิลด์ | ชนิด |
|---|---|
| `asset_id` | `BIGINT FK assets(id)` |
| `plan_name` | `VARCHAR(150)` |
| `frequency_days` | `SMALLINT` |
| `next_due` | `DATE` |
| `checklist` | `TEXT` |

- เขียน: `INSERT pm_plans` + `audit_logs`
- ปุ่ม "สร้างใบงาน PM ที่ถึงกำหนด": `INSERT tickets (source='pm', pm_plan_id, status='waiting', ...)` + `UPDATE pm_plans SET next_due = next_due + frequency_days`

**แท็บ Audit Log — `audit_logs` (อ่าน)**

| ฟิลด์ | ชนิด |
|---|---|
| `occurred_at` | `TIMESTAMPTZ` |
| `actor_id` / `actor_name` | `BIGINT` / `VARCHAR(150)` |
| `action` | `VARCHAR(80)` (เช่น `account.login`, `account.logout`, `account.login_failed`, `account.register`) |
| `entity_type` / `entity_id` | `VARCHAR(50)` / `VARCHAR(50)` |
| `detail` | `JSONB` |
| `ip_address` | `VARCHAR(45)` |

- เขียนจากทุก module ที่มี action สำคัญ (auth, ticket, user, stock, settings, backup)

---

### หน้า 14 — สำรองข้อมูลและ Synology NAS (`/backup`, `BackupView`)

**ตารางที่อ่าน:** `nas_tokens`, `backup_runs`, `app_settings`

| ข้อมูลที่แสดง | ที่มา / ชนิด |
|---|---|
| KPI ฐานข้อมูลธุรกิจ | `backup_runs` ล่าสุด (`table_counts JSONB`) |
| ไฟล์รูปในระบบ | `COUNT(*), SUM(size_bytes BIGINT)` จาก `ticket_attachments` + `stock_transfer_evidence` |
| รอบสำรองแนะนำ | `app_settings` key `backup_schedule` (`JSONB`) |
| ชื่อ Token / masked | `nas_tokens.name VARCHAR(150)`, `masked_token VARCHAR(80)` |
| สร้างเมื่อ / ใช้ล่าสุด | `created_at TIMESTAMPTZ`, `last_used_at TIMESTAMPTZ` |
| สถานะ Token | `status nas_token_status` |

**ตารางที่เขียน**
- สร้าง Token: `INSERT nas_tokens (name, token_hash VARCHAR(255), masked_token VARCHAR(80), status='active', created_by, created_at)` — แสดง plain token ครั้งเดียวตอนสร้าง
- ยกเลิก Token: `UPDATE nas_tokens SET status='revoked', revoked_at=now()`
- ดาวน์โหลด Backup JSON (manual): รวมข้อมูลทุกตารางธุรกิจ (ไม่รวม `password_hash`, `user_sessions`, `nas_tokens`) + `INSERT backup_runs (mode='manual', status='running' → 'success'/'failed', started_at, finished_at, duration_ms, file_path TEXT, size_bytes BIGINT, table_counts JSONB, image_count INTEGER, image_size_bytes BIGINT, error_message TEXT, triggered_by BIGINT)`
- NAS auto pull: ตรวจ `token_hash`, อัปเดต `last_used_at`, `last_used_ip`, บันทึก `backup_runs` (`mode='auto_pull'`) + `audit_logs`
- ค่า config: `app_settings` — `backup_schedule`, `backup_retention_days`, `backup_target_folder`, `last_success_at`

---

### Modal ที่ใช้ร่วมกันทุกหน้า

#### New Ticket Modal (`components/new-ticket-modal.tsx`)
- **เขียน:** `tickets` + `ticket_attachments`
- ฟิลด์จากฟอร์ม: `category` → `category_id` (`BIGINT`), `issue` (`TEXT`), `location` (`VARCHAR(150)`), รูปภาพ (`file_path TEXT`, `mime_type VARCHAR(100)`, `size_bytes BIGINT`, `captured_at TIMESTAMPTZ`)
- ค่าที่ระบบสร้าง: `ticket_no VARCHAR(20)`, `queue_no INTEGER`, `created_at TIMESTAMPTZ`, `status='waiting'`, `urgency='normal'`, `reporter_id`, `reporter_name`, `reporter_dept`, `reporter_phone` (จาก session)
- รูปแจ้งซ่อมบังคับอย่างน้อย 1 รูป (`attachment_type='reporter_photo'`)

#### Ticket Detail Modal (`components/ticket-detail-modal.tsx`)
- **อ่าน:** `tickets`, `ticket_repair_logs`, `ticket_attachments`, `ticket_status_history`
- **เขียน:** `UPDATE tickets` (สถานะ + ข้อมูลเอกสาร), `INSERT ticket_status_history`, `INSERT ticket_repair_logs`, `INSERT ticket_attachments` (หลักฐานปิดงาน), `INSERT audit_logs`

---

## 6. Index ที่แนะนำ

```sql
-- tickets
CREATE INDEX idx_tickets_status ON tickets (status);
CREATE INDEX idx_tickets_created_at ON tickets (created_at DESC);
CREATE INDEX idx_tickets_reporter ON tickets (reporter_id);
CREATE INDEX idx_tickets_technician ON tickets (technician_id);
CREATE INDEX idx_tickets_category ON tickets (category_id);
CREATE INDEX idx_tickets_section ON tickets (section_id);
CREATE INDEX idx_tickets_asset ON tickets (asset_id);

-- ticket children
CREATE INDEX idx_ticket_logs_ticket ON ticket_repair_logs (ticket_id);
CREATE INDEX idx_ticket_status_history_ticket ON ticket_status_history (ticket_id, changed_at);
CREATE INDEX idx_ticket_attachments_ticket ON ticket_attachments (ticket_id, attachment_type);

-- stock
CREATE INDEX idx_stock_movements_part ON stock_movements (part_id, occurred_at DESC);
CREATE INDEX idx_stock_movements_type ON stock_movements (movement_type);
CREATE INDEX idx_material_requests_ticket ON material_requests (ticket_id);
CREATE INDEX idx_material_requests_status ON material_requests (status);
CREATE INDEX idx_transfer_items_doc ON stock_transfer_items (doc_id);
CREATE INDEX idx_transfer_evidence_doc ON stock_transfer_evidence (doc_id);

-- audit & logs
CREATE INDEX idx_audit_logs_occurred ON audit_logs (occurred_at DESC);
CREATE INDEX idx_audit_logs_actor ON audit_logs (actor_id);
CREATE INDEX idx_backup_runs_started ON backup_runs (started_at DESC);

-- partial index คิวงานที่ยังเปิด
CREATE INDEX idx_tickets_open_queue ON tickets (queue_no)
  WHERE status NOT IN ('closed', 'cancelled');
```

---

## 7. หมายเหตุการออกแบบและความปลอดภัย

1. **Stock ต้องทำใน Transaction:** ทุกครั้งที่รับเข้า/เบิกใช้/จ่ายสาขา/คืน/ปรับยอด ต้องอัปเดต `spare_parts.stock_qty` และ `INSERT stock_movements` ใน transaction เดียวกัน (ใช้ `SELECT ... FOR UPDATE` ล็อกแถว spare_parts)
2. **Document Number Generation:** `ticket_no` (`MT-YYMM-#####`), `request_no` (`MR-YYMM-NNN`), `doc_no` (`BI-...`) ควรสร้างจาก sequence ต่อเดือน/ปี ภายใน transaction และมี `UNIQUE` constraint กันชนกัน
3. **Password / Token:** เก็บเฉพาะ hash (`password_hash VARCHAR(255)`, `token_hash VARCHAR(255)`, `session_token_hash VARCHAR(255)`) ห้ามเก็บ plain text; `masked_token VARCHAR(80)` ใช้แสดงผลเท่านั้น
4. **Audit:** ทุกการแก้ไข/อนุมัติ/ตัดสต๊อก/เปลี่ยนสิทธิ์/ตั้งค่า ต้อง `INSERT audit_logs` (`detail JSONB` เก็บ before/after)
5. **Soft delete:** แนะนำเพิ่ม `deleted_at TIMESTAMPTZ` สำหรับ `users`, `spare_parts`, `assets` แทนการลบจริง และใช้ `is_active BOOLEAN` กับ master data
6. **Snapshot vs Derived:**
   - เก็บ snapshot: ชื่อผู้แจ้ง/ช่าง/อะไหล่, ค่าใช้จ่าย, `duration_hours` (อัปเดตเมื่อปิดงาน)
   - คำนวณสด: KPI ทุกหน้า, % ปิดงาน, สรุปตามเดือน, MTTR/MTBF, จำนวนงานตามสถานะ
   - Snapshot รายงาน: `report_snapshots`, `backup_runs`, `machine_reliability_snapshots` (ถ้าใช้)
7. **ข้อมูลตั้งต้น:** seed `master_data` (สถานที่, โซน, ประเภทงาน 6 ประเภท, แผนก, ตำแหน่ง, ส่วนงาน 2 ส่วน), `users` (admin เริ่มต้น), `app_settings`
8. **สิทธิ์ (Authorization):** ตรวจ role ที่ API/Server Action ทุกครั้ง (`is_reporter`, `is_technician`, `is_supervisor`, `is_admin`) — อย่าพึ่งการซ่อนปุ่มบน UI

---

## 8. ตารางแปลงชนิดข้อมูลสำหรับ MySQL

| PostgreSQL (ที่แนะนำ) | MySQL 8 (ทางเลือก) |
|---|---|
| `BIGSERIAL` / `BIGINT GENERATED ...` | `BIGINT UNSIGNED AUTO_INCREMENT` |
| `BOOLEAN` | `TINYINT(1)` |
| `TIMESTAMPTZ` | `DATETIME(3)` (เก็บเวลาไทย/UTC ตามนโยบาย) |
| `DATE` | `DATE` |
| `NUMERIC(12,2)` | `DECIMAL(12,2)` |
| `TEXT` | `TEXT` / `LONGTEXT` |
| `VARCHAR(n)` | `VARCHAR(n)` (ต้องตั้ง charset `utf8mb4`, collation `utf8mb4_unicode_ci`) |
| `JSONB` | `JSON` |
| `INET` (ถ้าใช้) | `VARCHAR(45)` |
| `ENUM` | `ENUM(...)` หรือ `VARCHAR` + `CHECK` |
| `now()` | `CURRENT_TIMESTAMP(3)` |

> เอกสารนี้ครอบคลุมเฉพาะโมดูล Maintenance Control; หน้าอื่นในโปรเจกต์ (`/dashboard`, `/dashboard/two`, `/three`, `/group/*`, หน้า auth) เป็นหน้า template (`BlankView`) และใช้เพียง `users`, `user_sessions` สำหรับ authentication เท่านั้น

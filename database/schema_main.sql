/*
 Navicat Premium Dump SQL

 Source Server         : ServiceDC_DB
 Source Server Type    : PostgreSQL
 Source Server Version : 190000 (190000)
 Source Host           : localhost:5432
 Source Catalog        : servicedc_db
 Source Schema         : public

 Target Server Type    : PostgreSQL
 Target Server Version : 190000 (190000)
 File Encoding         : 65001

 Date: 17/12/2026 17:15:36
*/


-- ----------------------------
-- Type structure for account_status
-- ----------------------------
DROP TYPE IF EXISTS "public"."account_status";
CREATE TYPE "public"."account_status" AS ENUM (
  'active',
  'suspended'
);

-- ----------------------------
-- Type structure for attachment_type
-- ----------------------------
DROP TYPE IF EXISTS "public"."attachment_type";
CREATE TYPE "public"."attachment_type" AS ENUM (
  'reporter_photo',
  'closing_photo'
);

-- ----------------------------
-- Type structure for backup_mode
-- ----------------------------
DROP TYPE IF EXISTS "public"."backup_mode";
CREATE TYPE "public"."backup_mode" AS ENUM (
  'manual',
  'auto_pull'
);

-- ----------------------------
-- Type structure for backup_status
-- ----------------------------
DROP TYPE IF EXISTS "public"."backup_status";
CREATE TYPE "public"."backup_status" AS ENUM (
  'running',
  'success',
  'failed'
);

-- ----------------------------
-- Type structure for material_request_status
-- ----------------------------
DROP TYPE IF EXISTS "public"."material_request_status";
CREATE TYPE "public"."material_request_status" AS ENUM (
  'pending',
  'approved',
  'erp_issued',
  'rejected'
);

-- ----------------------------
-- Type structure for nas_token_status
-- ----------------------------
DROP TYPE IF EXISTS "public"."nas_token_status";
CREATE TYPE "public"."nas_token_status" AS ENUM (
  'active',
  'revoked'
);

-- ----------------------------
-- Type structure for report_type
-- ----------------------------
DROP TYPE IF EXISTS "public"."report_type";
CREATE TYPE "public"."report_type" AS ENUM (
  'line_summary',
  'job_document'
);

-- ----------------------------
-- Type structure for return_type
-- ----------------------------
DROP TYPE IF EXISTS "public"."return_type";
CREATE TYPE "public"."return_type" AS ENUM (
  'loan_return',
  'assembly_receive',
  'cancel'
);

-- ----------------------------
-- Type structure for stock_movement_type
-- ----------------------------
DROP TYPE IF EXISTS "public"."stock_movement_type";
CREATE TYPE "public"."stock_movement_type" AS ENUM (
  'receive',
  'issue',
  'branch_issue',
  'loan_out',
  'assembly_out',
  'return_in',
  'cancel_in',
  'adjust'
);

-- ----------------------------
-- Type structure for ticket_status
-- ----------------------------
DROP TYPE IF EXISTS "public"."ticket_status";
CREATE TYPE "public"."ticket_status" AS ENUM (
  'waiting',
  'accepted',
  'repairing',
  'waiting_parts',
  'waiting_vendor',
  'done',
  'need_replace',
  'waiting_inspect',
  'closed',
  'cancelled'
);

-- ----------------------------
-- Type structure for transfer_mode
-- ----------------------------
DROP TYPE IF EXISTS "public"."transfer_mode";
CREATE TYPE "public"."transfer_mode" AS ENUM (
  'branch',
  'loan',
  'assembly'
);

-- ----------------------------
-- Type structure for transfer_status
-- ----------------------------
DROP TYPE IF EXISTS "public"."transfer_status";
CREATE TYPE "public"."transfer_status" AS ENUM (
  'draft',
  'confirmed',
  'cancelled'
);

-- ----------------------------
-- Type structure for urgency_level
-- ----------------------------
DROP TYPE IF EXISTS "public"."urgency_level";
CREATE TYPE "public"."urgency_level" AS ENUM (
  'normal',
  'urgent',
  'critical'
);

-- ----------------------------
-- Sequence structure for assets_id_seq
-- ----------------------------
DROP SEQUENCE IF EXISTS "public"."assets_id_seq";
CREATE SEQUENCE "public"."assets_id_seq" 
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1;

-- ----------------------------
-- Sequence structure for audit_logs_id_seq
-- ----------------------------
DROP SEQUENCE IF EXISTS "public"."audit_logs_id_seq";
CREATE SEQUENCE "public"."audit_logs_id_seq" 
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1;

-- ----------------------------
-- Sequence structure for backup_runs_id_seq
-- ----------------------------
DROP SEQUENCE IF EXISTS "public"."backup_runs_id_seq";
CREATE SEQUENCE "public"."backup_runs_id_seq" 
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1;

-- ----------------------------
-- Sequence structure for master_data_id_seq
-- ----------------------------
DROP SEQUENCE IF EXISTS "public"."master_data_id_seq";
CREATE SEQUENCE "public"."master_data_id_seq" 
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1;

-- ----------------------------
-- Sequence structure for material_requests_id_seq
-- ----------------------------
DROP SEQUENCE IF EXISTS "public"."material_requests_id_seq";
CREATE SEQUENCE "public"."material_requests_id_seq" 
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1;

-- ----------------------------
-- Sequence structure for nas_tokens_id_seq
-- ----------------------------
DROP SEQUENCE IF EXISTS "public"."nas_tokens_id_seq";
CREATE SEQUENCE "public"."nas_tokens_id_seq" 
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1;

-- ----------------------------
-- Sequence structure for notifications_id_seq
-- ----------------------------
DROP SEQUENCE IF EXISTS "public"."notifications_id_seq";
CREATE SEQUENCE "public"."notifications_id_seq" 
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1;

-- ----------------------------
-- Sequence structure for pm_plans_id_seq
-- ----------------------------
DROP SEQUENCE IF EXISTS "public"."pm_plans_id_seq";
CREATE SEQUENCE "public"."pm_plans_id_seq" 
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1;

-- ----------------------------
-- Sequence structure for report_snapshots_id_seq
-- ----------------------------
DROP SEQUENCE IF EXISTS "public"."report_snapshots_id_seq";
CREATE SEQUENCE "public"."report_snapshots_id_seq" 
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1;

-- ----------------------------
-- Sequence structure for spare_parts_id_seq
-- ----------------------------
DROP SEQUENCE IF EXISTS "public"."spare_parts_id_seq";
CREATE SEQUENCE "public"."spare_parts_id_seq" 
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1;

-- ----------------------------
-- Sequence structure for stock_movements_id_seq
-- ----------------------------
DROP SEQUENCE IF EXISTS "public"."stock_movements_id_seq";
CREATE SEQUENCE "public"."stock_movements_id_seq" 
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1;

-- ----------------------------
-- Sequence structure for stock_return_items_id_seq
-- ----------------------------
DROP SEQUENCE IF EXISTS "public"."stock_return_items_id_seq";
CREATE SEQUENCE "public"."stock_return_items_id_seq" 
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1;

-- ----------------------------
-- Sequence structure for stock_returns_id_seq
-- ----------------------------
DROP SEQUENCE IF EXISTS "public"."stock_returns_id_seq";
CREATE SEQUENCE "public"."stock_returns_id_seq" 
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1;

-- ----------------------------
-- Sequence structure for stock_transfer_docs_id_seq
-- ----------------------------
DROP SEQUENCE IF EXISTS "public"."stock_transfer_docs_id_seq";
CREATE SEQUENCE "public"."stock_transfer_docs_id_seq" 
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1;

-- ----------------------------
-- Sequence structure for stock_transfer_evidence_id_seq
-- ----------------------------
DROP SEQUENCE IF EXISTS "public"."stock_transfer_evidence_id_seq";
CREATE SEQUENCE "public"."stock_transfer_evidence_id_seq" 
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1;

-- ----------------------------
-- Sequence structure for stock_transfer_items_id_seq
-- ----------------------------
DROP SEQUENCE IF EXISTS "public"."stock_transfer_items_id_seq";
CREATE SEQUENCE "public"."stock_transfer_items_id_seq" 
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1;

-- ----------------------------
-- Sequence structure for ticket_attachments_id_seq
-- ----------------------------
DROP SEQUENCE IF EXISTS "public"."ticket_attachments_id_seq";
CREATE SEQUENCE "public"."ticket_attachments_id_seq" 
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1;

-- ----------------------------
-- Sequence structure for ticket_repair_logs_id_seq
-- ----------------------------
DROP SEQUENCE IF EXISTS "public"."ticket_repair_logs_id_seq";
CREATE SEQUENCE "public"."ticket_repair_logs_id_seq" 
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1;

-- ----------------------------
-- Sequence structure for ticket_status_history_id_seq
-- ----------------------------
DROP SEQUENCE IF EXISTS "public"."ticket_status_history_id_seq";
CREATE SEQUENCE "public"."ticket_status_history_id_seq" 
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1;

-- ----------------------------
-- Sequence structure for tickets_id_seq
-- ----------------------------
DROP SEQUENCE IF EXISTS "public"."tickets_id_seq";
CREATE SEQUENCE "public"."tickets_id_seq" 
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1;

-- ----------------------------
-- Sequence structure for user_sessions_id_seq
-- ----------------------------
DROP SEQUENCE IF EXISTS "public"."user_sessions_id_seq";
CREATE SEQUENCE "public"."user_sessions_id_seq" 
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1;

-- ----------------------------
-- Sequence structure for users_id_seq
-- ----------------------------
DROP SEQUENCE IF EXISTS "public"."users_id_seq";
CREATE SEQUENCE "public"."users_id_seq" 
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1;

-- ----------------------------
-- Table structure for app_settings
-- ----------------------------
DROP TABLE IF EXISTS "public"."app_settings";
CREATE TABLE "public"."app_settings" (
  "key" varchar(100) COLLATE "pg_catalog"."default" NOT NULL,
  "value" jsonb NOT NULL,
  "description" varchar(255) COLLATE "pg_catalog"."default",
  "updated_by" int8,
  "updated_at" timestamptz(6) NOT NULL DEFAULT now()
)
;

-- ----------------------------
-- Records of app_settings
-- ----------------------------

-- ----------------------------
-- Table structure for assets
-- ----------------------------
DROP TABLE IF EXISTS "public"."assets";
CREATE TABLE "public"."assets" (
  "id" int8 NOT NULL GENERATED BY DEFAULT AS IDENTITY (
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1
),
  "asset_code" varchar(50) COLLATE "pg_catalog"."default" NOT NULL,
  "name" varchar(150) COLLATE "pg_catalog"."default" NOT NULL,
  "model" varchar(100) COLLATE "pg_catalog"."default",
  "serial_no" varchar(100) COLLATE "pg_catalog"."default",
  "location_id" int8,
  "zone_id" int8,
  "warranty_end" date,
  "is_active" bool NOT NULL DEFAULT true,
  "created_at" timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(6) NOT NULL DEFAULT now()
)
;

-- ----------------------------
-- Records of assets
-- ----------------------------
INSERT INTO "public"."assets" VALUES (1, 'CRN-A01', 'Crane-A01', NULL, NULL, 1, 37, NULL, 't', '2026-12-17 09:17:55.424341+07', '2026-12-17 09:17:55.424341+07');
INSERT INTO "public"."assets" VALUES (2, 'CRN-A02', 'Crane-A02', NULL, NULL, 2, 38, NULL, 't', '2026-12-17 09:17:55.424341+07', '2026-12-17 09:17:55.424341+07');
INSERT INTO "public"."assets" VALUES (3, 'CVY-C04', 'Conveyor-C04', NULL, NULL, 3, 39, NULL, 't', '2026-12-17 09:17:55.424341+07', '2026-12-17 09:17:55.424341+07');
INSERT INTO "public"."assets" VALUES (4, 'LFT-B02', 'Lift-B02', NULL, NULL, 3, 40, NULL, 't', '2026-12-17 09:17:55.424341+07', '2026-12-17 09:17:55.424341+07');
INSERT INTO "public"."assets" VALUES (5, 'DCK-D12', 'Dock-Door-12', NULL, NULL, 2, 38, NULL, 't', '2026-12-17 09:17:55.424341+07', '2026-12-17 09:17:55.424341+07');

-- ----------------------------
-- Table structure for audit_logs
-- ----------------------------
DROP TABLE IF EXISTS "public"."audit_logs";
CREATE TABLE "public"."audit_logs" (
  "id" int8 NOT NULL GENERATED BY DEFAULT AS IDENTITY (
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1
),
  "occurred_at" timestamptz(6) NOT NULL DEFAULT now(),
  "actor_id" int8,
  "actor_name" varchar(150) COLLATE "pg_catalog"."default" NOT NULL,
  "action" varchar(80) COLLATE "pg_catalog"."default" NOT NULL,
  "entity_type" varchar(50) COLLATE "pg_catalog"."default",
  "entity_id" varchar(50) COLLATE "pg_catalog"."default",
  "detail" jsonb,
  "ip_address" varchar(45) COLLATE "pg_catalog"."default",
  "user_agent" text COLLATE "pg_catalog"."default"
)
;

-- ----------------------------
-- Records of audit_logs
-- ----------------------------
INSERT INTO "public"."audit_logs" VALUES (1, '2026-12-16 09:19:16+07', NULL, 'ธีรศักดิ์ บุญตาท้าว', 'account.login', 'user', '5', NULL, NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (2, '2026-12-15 23:29:49+07', NULL, 'ธีรศักดิ์ บุญตาท้าว', 'account.logout', 'user', '5', NULL, NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (3, '2026-12-15 17:30:43+07', NULL, 'จักรพรรดิ เพิ่มพูล', 'account.login_failed', 'user', '7', '{"locked": false}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (4, '2026-12-15 17:30:03+07', NULL, 'จักรพรรดิ เพิ่มพูล', 'account.register', 'user', '7', '{"source": "public", "employeeId": "8868060202", "accountStatus": "pending"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (5, '2026-12-15 17:28:46+07', NULL, 'มาริสา มินิล', 'account.register', 'user', '6', '{"source": "public", "employeeId": "8868020702", "accountStatus": "pending"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (59, '2026-12-17 10:47:47.106665+07', 1, 'ธนากร วัฒนากูล', 'account.login', 'user', '1', '{"employeeCode": "0188402109"}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36');
INSERT INTO "public"."audit_logs" VALUES (60, '2026-12-17 11:07:28.674048+07', 1, 'ธนากร วัฒนากูล', 'ticket.create', 'ticket', 'MC-2612-00349', '{"zoneId": null, "assetId": null, "urgency": "normal", "sectionId": 27, "categoryId": "5", "attachmentCount": 1}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (61, '2026-12-17 11:27:57.326629+07', 1, 'ธนากร วัฒนากูล', 'ticket.accept', 'ticket', 'MC-2612-00349', '{"status": "accepted"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (62, '2026-12-17 11:28:21.476473+07', 1, 'ธนากร วัฒนากูล', 'ticket.assign', 'ticket', 'MC-2612-00349', '{"status": "accepted", "urgency": "normal", "technicianId": "1"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (63, '2026-12-17 11:28:24.710208+07', 1, 'ธนากร วัฒนากูล', 'ticket.assign', 'ticket', 'MC-2612-00349', '{"status": "accepted", "urgency": "normal", "technicianId": "1"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (64, '2026-12-17 13:24:36.926326+07', 1, 'ธนากร วัฒนากูล', 'ticket.create', 'ticket', 'MC-2612-00350', '{"zoneId": null, "assetId": null, "urgency": "normal", "sectionId": 27, "categoryId": "4", "attachmentCount": 1}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (65, '2026-12-17 14:25:05.679936+07', 1, 'ธนากร วัฒนากูล', 'user.reset_password', 'user', '2', '{"employeeCode": "0191203344"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (66, '2026-12-17 14:49:10.344967+07', 1, 'ธนากร วัฒนากูล', 'account.login', 'user', '1', '{"employeeCode": "0188402109"}', '::1', 'Mozilla/5.0 (Windows NT; Windows NT 10.0; en-US) WindowsPowerShell/5.1.26100.9818');
INSERT INTO "public"."audit_logs" VALUES (67, '2026-12-17 14:49:41.915525+07', 1, 'ธนากร วัฒนากูล', 'account.login', 'user', '1', '{"employeeCode": "0188402109"}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36');
INSERT INTO "public"."audit_logs" VALUES (68, '2026-12-17 14:50:19.648814+07', 1, 'ธนากร วัฒนากูล', 'ticket.create', 'ticket', 'MC-2612-00351', '{"zoneId": null, "assetId": null, "urgency": "normal", "sectionId": 27, "categoryId": "43", "attachmentCount": 1}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (69, '2026-12-17 14:50:58.176467+07', 1, 'ธนากร วัฒนากูล', 'ticket.accept', 'ticket', 'MC-2612-00351', '{"status": "accepted"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (70, '2026-12-17 14:51:20.200126+07', 1, 'ธนากร วัฒนากูล', 'ticket.status_change', 'ticket', 'MC-2612-00351', '{"to": "repairing", "from": "accepted"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (71, '2026-12-17 14:51:22.499272+07', 1, 'ธนากร วัฒนากูล', 'ticket.status_change', 'ticket', 'MC-2612-00351', '{"to": "waiting_parts", "from": "repairing"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (72, '2026-12-17 14:52:04.847117+07', 1, 'ธนากร วัฒนากูล', 'material_request.create', 'material_request', 'MR-2612-013', '{"qty": 1, "partCode": "EL-LED-120", "ticketNo": "MC-2612-00351"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (73, '2026-12-17 14:52:10.856322+07', 1, 'ธนากร วัฒนากูล', 'material_request.approve', 'material_request', 'MR-2612-013', '{"qty": 1, "status": "erp_issued", "erpDocNo": "ERP-IS-88257", "stockAfter": 17}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (74, '2026-12-17 14:52:41.569714+07', 1, 'ธนากร วัฒนากูล', 'ticket.status_change', 'ticket', 'MC-2612-00351', '{"to": "waiting_vendor", "from": "waiting_parts"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (75, '2026-12-17 14:52:44.069517+07', 1, 'ธนากร วัฒนากูล', 'ticket.status_change', 'ticket', 'MC-2612-00351', '{"to": "done", "from": "waiting_vendor"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (76, '2026-12-17 14:52:46.520482+07', 1, 'ธนากร วัฒนากูล', 'ticket.status_change', 'ticket', 'MC-2612-00351', '{"to": "need_replace", "from": "done"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (77, '2026-12-17 14:52:58.973681+07', 1, 'ธนากร วัฒนากูล', 'ticket.status_change', 'ticket', 'MC-2612-00351', '{"to": "repairing", "from": "need_replace"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (78, '2026-12-17 14:53:10.470654+07', 1, 'ธนากร วัฒนากูล', 'ticket.expenses', 'ticket', 'MC-2612-00351', '{"items": [{"type": "labor", "amount": 250, "detail": "ค่าแรงช่างทดสอบ"}], "totals": {"labor": 250, "other": 0, "travel": 0, "external": 0}}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (79, '2026-12-17 14:53:18.512734+07', 1, 'ธนากร วัฒนากูล', 'ticket.repair_log', 'ticket', 'MC-2612-00351', '{"detail": "ตรวจสอบและเปลี่ยนอะไหล่ทดสอบ ใช้งานได้ปกติ"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (80, '2026-12-17 14:53:27.383466+07', 1, 'ธนากร วัฒนากูล', 'ticket.repair_team', 'ticket', 'MC-2612-00351', '{"workingWith": "สมชาย ลิ้มเจริญ", "serviceReceiver": "หัวหน้าแผนกทดสอบ"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (81, '2026-12-17 14:53:40.265546+07', 1, 'ธนากร วัฒนากูล', 'ticket.submit_to_reporter', 'ticket', 'MC-2612-00351', '{"to": "waiting_inspect", "from": "repairing", "attachmentCount": 1}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (82, '2026-12-17 14:54:06.193307+07', 1, 'ธนากร วัฒนากูล', 'ticket.status_change', 'ticket', 'MC-2612-00351', '{"to": "closed", "from": "waiting_inspect"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (83, '2026-12-17 14:54:42.441487+07', 1, 'ธนากร วัฒนากูล', 'ticket.create', 'ticket', 'MC-2612-00352', '{"zoneId": null, "assetId": null, "urgency": "normal", "sectionId": 27, "categoryId": "43", "attachmentCount": 1}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (84, '2026-12-17 14:55:07.087304+07', 1, 'ธนากร วัฒนากูล', 'ticket.assign', 'ticket', 'MC-2612-00352', '{"status": "accepted", "urgency": "normal", "technicianId": "2"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (85, '2026-12-17 15:04:56.088026+07', 1, 'ธนากร วัฒนากูล', 'material_request.issue', 'material_request', 'MR-2612-011', '{"qty": 4, "status": "erp_issued", "erpDocNo": "ERP-IS-88241", "stockAfter": 13}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (86, '2026-12-17 15:06:53.448205+07', 1, 'ธนากร วัฒนากูล', 'ticket.create', 'ticket', 'MT-2612-00001', '{"zoneId": null, "assetId": null, "urgency": "normal", "sectionId": 27, "categoryId": "43", "attachmentCount": 1}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (101, '2026-12-17 15:47:44.514961+07', 1, 'ธนากร วัฒนากูล', 'ticket.status_change', 'ticket', 'MC-2612-00349', '{"to": "repairing", "from": "accepted"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (102, '2026-12-17 15:58:19.555438+07', 1, 'ธนากร วัฒนากูล', 'ticket.create', 'ticket', 'MT-2612-00002', '{"zoneId": null, "assetId": null, "urgency": "normal", "sectionId": 27, "categoryId": "43", "attachmentCount": 1}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (103, '2026-12-17 15:58:48.601502+07', 1, 'ธนากร วัฒนากูล', 'ticket.accept', 'ticket', 'MT-2612-00002', '{"status": "accepted"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (104, '2026-12-17 15:59:12.799188+07', 1, 'ธนากร วัฒนากูล', 'ticket.status_change', 'ticket', 'MT-2612-00002', '{"to": "repairing", "from": "accepted"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (105, '2026-12-17 16:00:24.621191+07', 1, 'ธนากร วัฒนากูล', 'material_request.approve', 'material_request', 'MR-2612-012', '{"qty": 2, "status": "erp_issued", "erpDocNo": "ERP-IS-88252", "ticketNo": "MC-2611-00215", "stockAfter": 1, "ticketStatus": "repairing", "ticketPartsCostAdded": 2900}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (106, '2026-12-17 16:01:06.283725+07', 1, 'ธนากร วัฒนากูล', 'ticket.expenses', 'ticket', 'MT-2612-00002', '{"items": [], "totals": {"labor": 0, "other": 0, "travel": 0, "external": 0}, "extraCost": 0, "vendorCost": 0}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (107, '2026-12-17 16:01:19.006759+07', 1, 'ธนากร วัฒนากูล', 'ticket.repair_log', 'ticket', 'MT-2612-00002', '{"detail": "ซ่อมสำเร็จ"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (108, '2026-12-17 16:01:49.629837+07', 1, 'ธนากร วัฒนากูล', 'ticket.status_change', 'ticket', 'MT-2612-00002', '{"to": "done", "from": "repairing"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (109, '2026-12-17 16:02:07.273495+07', 1, 'ธนากร วัฒนากูล', 'ticket.submit_to_reporter', 'ticket', 'MT-2612-00002', '{"to": "waiting_inspect", "from": "done", "attachmentCount": 1, "totalClosingPhotos": 1}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (110, '2026-12-17 16:02:27.986434+07', 1, 'ธนากร วัฒนากูล', 'ticket.reporter_inspection', 'ticket', 'MT-2612-00002', '{"note": null, "result": "accepted", "signerName": "ธนากร วัฒนากูล", "signaturePath": "/uploads/tickets/MT-2612-00002/inspection/5ae69d29-e87a-4d1e-b8a1-fb537cfe124e.png"}', NULL, NULL);
INSERT INTO "public"."audit_logs" VALUES (111, '2026-12-17 16:14:15.514725+07', 1, 'ธนากร วัฒนากูล', 'account.logout', 'user', '1', NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36');
INSERT INTO "public"."audit_logs" VALUES (112, '2026-12-17 16:41:59.43676+07', 1, 'ธนากร วัฒนากูล', 'account.logout', 'user', '1', NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36');
INSERT INTO "public"."audit_logs" VALUES (113, '2026-12-17 16:43:00.586751+07', 8, 'Demo User', 'account.login', 'user', '8', '{"employeeCode": "demo@minimals.cc"}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36');
INSERT INTO "public"."audit_logs" VALUES (114, '2026-12-17 16:43:09.102533+07', 8, 'Demo User', 'account.logout', 'user', '8', NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36');
INSERT INTO "public"."audit_logs" VALUES (115, '2026-12-17 16:43:15.769912+07', NULL, 'wrong@minimals.cc', 'account.login_failed', 'user', NULL, '{"employeeCode": "wrong@minimals.cc"}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36');
INSERT INTO "public"."audit_logs" VALUES (116, '2026-12-17 16:43:25.135948+07', 8, 'Demo User', 'account.login', 'user', '8', '{"employeeCode": "demo@minimals.cc"}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36');
INSERT INTO "public"."audit_logs" VALUES (117, '2026-12-17 16:43:25.696631+07', 8, 'Demo User', 'account.logout', 'user', '8', NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36');
INSERT INTO "public"."audit_logs" VALUES (118, '2026-12-17 16:45:12.806625+07', 8, 'Demo User', 'account.login', 'user', '8', '{"employeeCode": "demo@minimals.cc"}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36');
INSERT INTO "public"."audit_logs" VALUES (119, '2026-12-17 16:53:34.391786+07', 8, 'Demo User', 'account.logout', 'user', '8', NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36');
INSERT INTO "public"."audit_logs" VALUES (120, '2026-12-17 16:53:43.083238+07', 8, 'Demo User', 'account.login', 'user', '8', '{"employeeCode": "demo@minimals.cc"}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36');
INSERT INTO "public"."audit_logs" VALUES (121, '2026-12-17 16:56:44.304627+07', 8, 'Demo User', 'account.logout', 'user', '8', NULL, '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36');
INSERT INTO "public"."audit_logs" VALUES (122, '2026-12-17 16:56:46.113451+07', 8, 'Demo User', 'account.login', 'user', '8', '{"employeeCode": "demo@minimals.cc"}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36');

-- ----------------------------
-- Table structure for backup_runs
-- ----------------------------
DROP TABLE IF EXISTS "public"."backup_runs";
CREATE TABLE "public"."backup_runs" (
  "id" int8 NOT NULL GENERATED BY DEFAULT AS IDENTITY (
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1
),
  "mode" "public"."backup_mode" NOT NULL,
  "status" "public"."backup_status" NOT NULL DEFAULT 'running'::backup_status,
  "started_at" timestamptz(6) NOT NULL DEFAULT now(),
  "finished_at" timestamptz(6),
  "duration_ms" int4,
  "file_path" text COLLATE "pg_catalog"."default",
  "size_bytes" int8,
  "table_counts" jsonb,
  "image_count" int4 NOT NULL DEFAULT 0,
  "image_size_bytes" int8 NOT NULL DEFAULT 0,
  "error_message" text COLLATE "pg_catalog"."default",
  "triggered_by" int8,
  "created_at" timestamptz(6) NOT NULL DEFAULT now()
)
;

-- ----------------------------
-- Records of backup_runs
-- ----------------------------

-- ----------------------------
-- Table structure for master_data
-- ----------------------------
DROP TABLE IF EXISTS "public"."master_data";
CREATE TABLE "public"."master_data" (
  "id" int8 NOT NULL GENERATED BY DEFAULT AS IDENTITY (
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1
),
  "group_code" varchar(30) COLLATE "pg_catalog"."default" NOT NULL,
  "code" varchar(50) COLLATE "pg_catalog"."default" NOT NULL,
  "name" varchar(150) COLLATE "pg_catalog"."default" NOT NULL,
  "parent_id" int8,
  "sort_order" int4 NOT NULL DEFAULT 0,
  "is_active" bool NOT NULL DEFAULT true,
  "created_at" timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(6) NOT NULL DEFAULT now()
)
;

-- ----------------------------
-- Records of master_data
-- ----------------------------
INSERT INTO "public"."master_data" VALUES (26, 'section', 'SEC-MAINT', 'ส่วนงานซ่อมบำรุงเทคนิค', NULL, 1, 't', '2026-12-17 10:09:28.194194+07', '2026-12-17 10:09:28.194194+07');
INSERT INTO "public"."master_data" VALUES (27, 'section', 'SEC-ASRS', 'ส่วนงาน Support ASRS', NULL, 2, 't', '2026-12-17 10:09:28.194194+07', '2026-12-17 10:09:28.194194+07');
INSERT INTO "public"."master_data" VALUES (28, 'job_category', 'JOB-GEN', 'งานซ่อมบำรุงทั่วไป', NULL, 3, 't', '2026-12-17 10:09:28.194194+07', '2026-12-17 10:09:28.194194+07');
INSERT INTO "public"."master_data" VALUES (29, 'job_category', 'JOB-ASRS', 'งานซ่อม ASRS', NULL, 4, 't', '2026-12-17 10:09:28.194194+07', '2026-12-17 10:09:28.194194+07');
INSERT INTO "public"."master_data" VALUES (30, 'job_category', 'JOB-UTIL', 'งานสาธารณูปโภค', NULL, 5, 't', '2026-12-17 10:09:28.194194+07', '2026-12-17 10:09:28.194194+07');
INSERT INTO "public"."master_data" VALUES (31, 'job_category', 'JOB-PM-ASRS', 'งาน PM ASRS', NULL, 6, 't', '2026-12-17 10:09:28.194194+07', '2026-12-17 10:09:28.194194+07');
INSERT INTO "public"."master_data" VALUES (32, 'part_category', 'PART-EL', 'ไฟฟ้า', NULL, 1, 't', '2026-12-17 10:09:28.194194+07', '2026-12-17 10:09:28.194194+07');
INSERT INTO "public"."master_data" VALUES (33, 'part_category', 'PART-ASRS', 'ASRS', NULL, 2, 't', '2026-12-17 10:09:28.194194+07', '2026-12-17 10:09:28.194194+07');
INSERT INTO "public"."master_data" VALUES (34, 'part_category', 'PART-MECH', 'เครื่องกล', NULL, 3, 't', '2026-12-17 10:09:28.194194+07', '2026-12-17 10:09:28.194194+07');
INSERT INTO "public"."master_data" VALUES (35, 'part_category', 'PART-UTIL', 'สาธารณูปโภค', NULL, 4, 't', '2026-12-17 10:09:28.194194+07', '2026-12-17 10:09:28.194194+07');
INSERT INTO "public"."master_data" VALUES (36, 'part_category', 'PART-IT', 'ไอที', NULL, 5, 't', '2026-12-17 10:09:28.194194+07', '2026-12-17 10:09:28.194194+07');
INSERT INTO "public"."master_data" VALUES (37, 'zone', 'ZONE-A', 'โซน A', NULL, 1, 't', '2026-12-17 10:09:28.194194+07', '2026-12-17 10:09:28.194194+07');
INSERT INTO "public"."master_data" VALUES (38, 'zone', 'ZONE-B', 'โซน B', NULL, 2, 't', '2026-12-17 10:09:28.194194+07', '2026-12-17 10:09:28.194194+07');
INSERT INTO "public"."master_data" VALUES (39, 'zone', 'ZONE-C', 'โซน C', NULL, 3, 't', '2026-12-17 10:09:28.194194+07', '2026-12-17 10:09:28.194194+07');
INSERT INTO "public"."master_data" VALUES (40, 'zone', 'ZONE-ASRS', 'โซน ASRS', NULL, 4, 't', '2026-12-17 10:09:28.194194+07', '2026-12-17 10:09:28.194194+07');
INSERT INTO "public"."master_data" VALUES (41, 'location', 'DC-01', 'ศูนย์กระจายสินค้า', NULL, 0, 't', '2026-12-17 10:09:28.194194+07', '2026-12-17 10:09:28.194194+07');
INSERT INTO "public"."master_data" VALUES (42, 'location', 'ASRS', 'พื้นที่ ASRS', NULL, 0, 't', '2026-12-17 10:09:28.194194+07', '2026-12-17 10:09:28.194194+07');
INSERT INTO "public"."master_data" VALUES (43, 'job_category', 'MT', 'งานซ่อมบำรุง', NULL, 0, 't', '2026-12-17 10:09:28.194194+07', '2026-12-17 10:09:28.194194+07');
INSERT INTO "public"."master_data" VALUES (44, 'department', 'ROOT', 'ฝ่ายปฏิบัติการ', NULL, 0, 't', '2026-12-17 10:09:28.194194+07', '2026-12-17 10:09:28.194194+07');
INSERT INTO "public"."master_data" VALUES (1, 'location', 'WH-A', 'คลังสินค้าโซน A', 41, 1, 't', '2026-12-17 09:17:55.424341+07', '2026-12-17 09:17:55.424341+07');
INSERT INTO "public"."master_data" VALUES (2, 'location', 'WH-B', 'คลังสินค้าโซน B', 41, 2, 't', '2026-12-17 09:17:55.424341+07', '2026-12-17 09:17:55.424341+07');
INSERT INTO "public"."master_data" VALUES (3, 'location', 'ASRS-C', 'พื้นที่อัตโนมัติ โซน C', 42, 3, 't', '2026-12-17 09:17:55.424341+07', '2026-12-17 09:17:55.424341+07');
INSERT INTO "public"."master_data" VALUES (4, 'job_category', 'JOB-EL', 'งานไฟฟ้า', 43, 1, 't', '2026-12-17 09:17:55.424341+07', '2026-12-17 09:17:55.424341+07');
INSERT INTO "public"."master_data" VALUES (5, 'job_category', 'JOB-IT', 'งานไอที', 43, 2, 't', '2026-12-17 09:17:55.424341+07', '2026-12-17 09:17:55.424341+07');
INSERT INTO "public"."master_data" VALUES (6, 'department', 'DEP-01', 'ส่วนงานซ่อมบำรุงเทคนิค', 44, 1, 't', '2026-12-17 09:17:55.424341+07', '2026-12-17 09:17:55.424341+07');

-- ----------------------------
-- Table structure for material_requests
-- ----------------------------
DROP TABLE IF EXISTS "public"."material_requests";
CREATE TABLE "public"."material_requests" (
  "id" int8 NOT NULL GENERATED BY DEFAULT AS IDENTITY (
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1
),
  "request_no" varchar(30) COLLATE "pg_catalog"."default" NOT NULL,
  "ticket_id" int8 NOT NULL,
  "part_id" int8 NOT NULL,
  "part_code" varchar(50) COLLATE "pg_catalog"."default" NOT NULL,
  "part_name" varchar(200) COLLATE "pg_catalog"."default" NOT NULL,
  "qty" int4 NOT NULL,
  "unit" varchar(30) COLLATE "pg_catalog"."default" NOT NULL,
  "requester_id" int8,
  "requester_name" varchar(150) COLLATE "pg_catalog"."default" NOT NULL,
  "status" "public"."material_request_status" NOT NULL DEFAULT 'pending'::material_request_status,
  "erp_doc_no" varchar(50) COLLATE "pg_catalog"."default",
  "note" text COLLATE "pg_catalog"."default",
  "approved_by" int8,
  "approved_at" timestamptz(6),
  "created_at" timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(6) NOT NULL DEFAULT now()
)
;

-- ----------------------------
-- Records of material_requests
-- ----------------------------
INSERT INTO "public"."material_requests" VALUES (7, 'MR-2612-013', 19, 1, 'EL-LED-120', 'หลอดไฟ High Bay LED 120W', 1, 'ดวง', 1, 'ธนากร วัฒนากูล', 'erp_issued', 'ERP-IS-88257', NULL, 1, '2026-12-17 14:52:10.856322+07', '2026-12-17 14:52:04.847117+07', '2026-12-17 14:52:10.856322+07');
INSERT INTO "public"."material_requests" VALUES (1, 'MR-2612-011', 1, 1, 'EL-LED-120', 'หลอดไฟ High Bay LED 120W', 4, 'ดวง', 2, 'กิตติพงษ์ จันทรา', 'erp_issued', 'ERP-IS-88241', 'เปลี่ยนหลอดไฟเลน 4 ที่ดับต่อเนื่อง', 1, '2026-12-17 15:04:56.088026+07', '2026-12-14 11:30:00+07', '2026-12-17 15:04:56.088026+07');
INSERT INTO "public"."material_requests" VALUES (2, 'MR-2612-012', 3, 2, 'AS-SNS-04', 'Photoelectric Sensor โซนสายพาน', 2, 'ตัว', 3, 'อนุชา มงคล', 'erp_issued', 'ERP-IS-88252', 'สต๊อกคงเหลือต่ำกว่าจุดสั่งซื้อ ขอเบิกสำรอง 1 ตัว', 1, '2026-12-17 16:00:24.621191+07', '2026-12-15 08:50:00+07', '2026-12-17 16:00:24.621191+07');

-- ----------------------------
-- Table structure for nas_tokens
-- ----------------------------
DROP TABLE IF EXISTS "public"."nas_tokens";
CREATE TABLE "public"."nas_tokens" (
  "id" int8 NOT NULL GENERATED BY DEFAULT AS IDENTITY (
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1
),
  "name" varchar(150) COLLATE "pg_catalog"."default" NOT NULL,
  "token_hash" varchar(255) COLLATE "pg_catalog"."default" NOT NULL,
  "masked_token" varchar(80) COLLATE "pg_catalog"."default" NOT NULL,
  "status" "public"."nas_token_status" NOT NULL DEFAULT 'active'::nas_token_status,
  "last_used_at" timestamptz(6),
  "last_used_ip" varchar(45) COLLATE "pg_catalog"."default",
  "created_by" int8,
  "revoked_at" timestamptz(6),
  "created_at" timestamptz(6) NOT NULL DEFAULT now()
)
;

-- ----------------------------
-- Records of nas_tokens
-- ----------------------------
INSERT INTO "public"."nas_tokens" VALUES (1, 'Backup NAS ห้องเซิร์ฟเวอร์', '2365e6395a7017f832806e87e84eb5cea101aa729a7f8d5e79f9e1a72e4cb27d', 'nas_mock92ab1c••••••••', 'revoked', NULL, NULL, NULL, '2026-12-17 10:09:28.194194+07', '2026-12-15 14:30:00+07');

-- ----------------------------
-- Table structure for notifications
-- ----------------------------
DROP TABLE IF EXISTS "public"."notifications";
CREATE TABLE "public"."notifications" (
  "id" int8 NOT NULL GENERATED BY DEFAULT AS IDENTITY (
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1
),
  "user_id" int8,
  "title" varchar(150) COLLATE "pg_catalog"."default" NOT NULL,
  "message" text COLLATE "pg_catalog"."default",
  "type" varchar(30) COLLATE "pg_catalog"."default",
  "ref_type" varchar(30) COLLATE "pg_catalog"."default",
  "ref_id" int8,
  "read_at" timestamptz(6),
  "created_at" timestamptz(6) NOT NULL DEFAULT now()
)
;

-- ----------------------------
-- Records of notifications
-- ----------------------------
INSERT INTO "public"."notifications" VALUES (35, NULL, 'อัปเดตสถานะงาน', 'MC-2612-00349 → กำลังซ่อม', 'ticket_status', 'ticket', 17, NULL, '2026-12-17 15:47:44.514961+07');
INSERT INTO "public"."notifications" VALUES (36, NULL, 'ใบแจ้งซ่อมใหม่', 'MT-2612-00002 · Test3', 'ticket_created', 'ticket', 23, NULL, '2026-12-17 15:58:19.555438+07');
INSERT INTO "public"."notifications" VALUES (37, NULL, 'อัปเดตสถานะงาน', 'MT-2612-00002 → กำลังซ่อม', 'ticket_status', 'ticket', 23, NULL, '2026-12-17 15:59:12.799188+07');
INSERT INTO "public"."notifications" VALUES (38, NULL, 'อัปเดตสถานะงาน', 'MT-2612-00002 → ซ่อมเสร็จ', 'ticket_status', 'ticket', 23, NULL, '2026-12-17 16:01:49.629837+07');
INSERT INTO "public"."notifications" VALUES (39, 1, 'งานซ่อมพร้อมตรวจรับ', 'MT-2612-00002 · รอตรวจรับ', 'ticket_status', 'ticket', 23, NULL, '2026-12-17 16:02:07.273495+07');
INSERT INTO "public"."notifications" VALUES (40, 1, 'ผู้แจ้งตรวจรับงานแล้ว', 'MT-2612-00002 · ปิดงานเรียบร้อย', 'ticket_inspection', 'ticket', 23, NULL, '2026-12-17 16:02:27.986434+07');
INSERT INTO "public"."notifications" VALUES (13, NULL, 'ใบแจ้งซ่อมใหม่', 'MC-2612-00349 · Test', 'ticket_created', 'ticket', 17, '2026-12-17 11:56:11.803302+07', '2026-12-17 11:07:28.674048+07');
INSERT INTO "public"."notifications" VALUES (14, NULL, 'ใบแจ้งซ่อมใหม่', 'MC-2612-00350 · Test2', 'ticket_created', 'ticket', 18, NULL, '2026-12-17 13:24:36.926326+07');
INSERT INTO "public"."notifications" VALUES (15, NULL, 'ใบแจ้งซ่อมใหม่', 'MC-2612-00351 · ทดสอบตาม Flowchart ServiceDC ทั้งสาย', 'ticket_created', 'ticket', 19, NULL, '2026-12-17 14:50:19.648814+07');
INSERT INTO "public"."notifications" VALUES (16, NULL, 'อัปเดตสถานะงาน', 'MC-2612-00351 → กำลังซ่อม', 'ticket_status', 'ticket', 19, NULL, '2026-12-17 14:51:20.200126+07');
INSERT INTO "public"."notifications" VALUES (17, NULL, 'อัปเดตสถานะงาน', 'MC-2612-00351 → รออะไหล่', 'ticket_status', 'ticket', 19, NULL, '2026-12-17 14:51:22.499272+07');
INSERT INTO "public"."notifications" VALUES (18, NULL, 'อัปเดตสถานะงาน', 'MC-2612-00351 → รอผู้รับเหมา', 'ticket_status', 'ticket', 19, NULL, '2026-12-17 14:52:41.569714+07');
INSERT INTO "public"."notifications" VALUES (19, NULL, 'อัปเดตสถานะงาน', 'MC-2612-00351 → ซ่อมเสร็จ', 'ticket_status', 'ticket', 19, NULL, '2026-12-17 14:52:44.069517+07');
INSERT INTO "public"."notifications" VALUES (20, NULL, 'อัปเดตสถานะงาน', 'MC-2612-00351 → ต้องเปลี่ยนใหม่', 'ticket_status', 'ticket', 19, NULL, '2026-12-17 14:52:46.520482+07');
INSERT INTO "public"."notifications" VALUES (21, NULL, 'อัปเดตสถานะงาน', 'MC-2612-00351 → กำลังซ่อม', 'ticket_status', 'ticket', 19, NULL, '2026-12-17 14:52:58.973681+07');
INSERT INTO "public"."notifications" VALUES (22, 1, 'งานซ่อมพร้อมตรวจรับ', 'MC-2612-00351 · รอตรวจรับ', 'ticket_status', 'ticket', 19, NULL, '2026-12-17 14:53:40.265546+07');
INSERT INTO "public"."notifications" VALUES (23, NULL, 'อัปเดตสถานะงาน', 'MC-2612-00351 → ปิดงาน', 'ticket_status', 'ticket', 19, NULL, '2026-12-17 14:54:06.193307+07');
INSERT INTO "public"."notifications" VALUES (24, NULL, 'ใบแจ้งซ่อมใหม่', 'MC-2612-00352 · ทดสอบสาย Supervisor มอบหมายงาน', 'ticket_created', 'ticket', 20, NULL, '2026-12-17 14:54:42.441487+07');
INSERT INTO "public"."notifications" VALUES (25, NULL, 'ใบแจ้งซ่อมใหม่', 'MT-2612-00001 · ทดสอบเลขใบงาน MT', 'ticket_created', 'ticket', 21, NULL, '2026-12-17 15:06:53.448205+07');

-- ----------------------------
-- Table structure for pm_plans
-- ----------------------------
DROP TABLE IF EXISTS "public"."pm_plans";
CREATE TABLE "public"."pm_plans" (
  "id" int8 NOT NULL GENERATED BY DEFAULT AS IDENTITY (
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1
),
  "asset_id" int8 NOT NULL,
  "plan_name" varchar(150) COLLATE "pg_catalog"."default" NOT NULL,
  "frequency_days" int2 NOT NULL,
  "next_due" date,
  "checklist" text COLLATE "pg_catalog"."default",
  "is_active" bool NOT NULL DEFAULT true,
  "created_by" int8,
  "created_at" timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(6) NOT NULL DEFAULT now()
)
;

-- ----------------------------
-- Records of pm_plans
-- ----------------------------
INSERT INTO "public"."pm_plans" VALUES (3, 3, 'แผน PM Conveyor-C04', 30, '2026-12-22', 'หล่อลื่นลูกปืนลูกกลิ้งและตรวจความเที่ยงตรงของโฟโต้เซนเซอร์ปลายราง', 't', NULL, '2026-12-17 09:17:55.424341+07', '2026-12-17 09:17:55.424341+07');
INSERT INTO "public"."pm_plans" VALUES (4, 4, 'แผน PM Lift-B02', 30, '2026-12-27', 'ตรวจระดับน้ำมันไฮดรอลิก เบรกไฟฟ้า และระบบนิรภัยป้องกันโอเวอร์โหลด', 't', NULL, '2026-12-17 09:17:55.424341+07', '2026-12-17 09:17:55.424341+07');
INSERT INTO "public"."pm_plans" VALUES (5, 5, 'แผน PM Dock-Door-12', 30, '2027-01-01', 'ทำความสะอาดรางล้อประตูม้วนและหล่อลื่นสปริงถ่วงน้ำหนัก', 't', NULL, '2026-12-17 09:17:55.424341+07', '2026-12-17 09:17:55.424341+07');
INSERT INTO "public"."pm_plans" VALUES (1, 1, 'แผน PM Crane-A01', 14, '2026-12-12', 'ตรวจสอบรางเลื่อน เซนเซอร์หยุดจังหวะ และทำความสะอาดหน้าสัมผัสทุก 2 สัปดาห์', 't', NULL, '2026-12-17 09:17:55.424341+07', '2026-12-17 09:17:55.424341+07');
INSERT INTO "public"."pm_plans" VALUES (2, 2, 'แผน PM Crane-A02', 14, '2026-12-17', 'ตรวจความตึงสลิง สัญญาณขับมอเตอร์ และขันแน่นจุดยึดโครงสร้างหลัก', 't', NULL, '2026-12-17 09:17:55.424341+07', '2026-12-17 09:17:55.424341+07');

-- ----------------------------
-- Table structure for report_snapshots
-- ----------------------------
DROP TABLE IF EXISTS "public"."report_snapshots";
CREATE TABLE "public"."report_snapshots" (
  "id" int8 NOT NULL GENERATED BY DEFAULT AS IDENTITY (
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1
),
  "report_type" "public"."report_type" NOT NULL,
  "period_type" varchar(20) COLLATE "pg_catalog"."default",
  "period_from" date,
  "period_to" date,
  "section_id" int8,
  "filters" jsonb,
  "content" text COLLATE "pg_catalog"."default",
  "file_path" text COLLATE "pg_catalog"."default",
  "generated_by" int8,
  "generated_at" timestamptz(6) NOT NULL DEFAULT now()
)
;

-- ----------------------------
-- Records of report_snapshots
-- ----------------------------

-- ----------------------------
-- Table structure for spare_parts
-- ----------------------------
DROP TABLE IF EXISTS "public"."spare_parts";
CREATE TABLE "public"."spare_parts" (
  "id" int8 NOT NULL GENERATED BY DEFAULT AS IDENTITY (
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1
),
  "code" varchar(50) COLLATE "pg_catalog"."default" NOT NULL,
  "barcode" varchar(64) COLLATE "pg_catalog"."default",
  "name" varchar(200) COLLATE "pg_catalog"."default" NOT NULL,
  "unit" varchar(30) COLLATE "pg_catalog"."default" NOT NULL,
  "cost_per_unit" numeric(12,2) NOT NULL DEFAULT 0,
  "reorder_point" int4 NOT NULL DEFAULT 0,
  "stock_qty" int4 NOT NULL DEFAULT 0,
  "category_id" int8,
  "image_url" text COLLATE "pg_catalog"."default",
  "erp_material_code" varchar(100) COLLATE "pg_catalog"."default",
  "supplier_name" varchar(200) COLLATE "pg_catalog"."default",
  "storage_location" varchar(150) COLLATE "pg_catalog"."default" NOT NULL DEFAULT 'คลังพื้นห้องเทคนิค'::character varying,
  "is_external_purchase" bool NOT NULL DEFAULT false,
  "price_mode" varchar(10) COLLATE "pg_catalog"."default" NOT NULL DEFAULT 'excl'::character varying,
  "vat_rate" numeric(5,2),
  "cost_incl_vat" numeric(12,2) NOT NULL DEFAULT 0,
  "is_active" bool NOT NULL DEFAULT true,
  "created_at" timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(6) NOT NULL DEFAULT now()
)
;

-- ----------------------------
-- Records of spare_parts
-- ----------------------------
INSERT INTO "public"."spare_parts" ("id", "code", "barcode", "name", "unit", "cost_per_unit", "cost_incl_vat", "reorder_point", "stock_qty", "category_id", "image_url", "is_active", "created_at", "updated_at") VALUES (3, 'MT-BLT-62', '8859001003628', 'สายพานลำเลียงหน้ากว้าง 62 มม.', 'เส้น', 620.00, 620.00, 6, 12, 34, NULL, 't', '2026-12-17 09:17:55.424341+07', '2026-12-17 09:17:55.424341+07');
INSERT INTO "public"."spare_parts" ("id", "code", "barcode", "name", "unit", "cost_per_unit", "cost_incl_vat", "reorder_point", "stock_qty", "category_id", "image_url", "is_active", "created_at", "updated_at") VALUES (5, 'IT-TH-203', '8859001005202', 'หัวพิมพ์สติกเกอร์ความร้อน 203 dpi', 'ชิ้น', 2950.00, 2950.00, 2, 5, 36, NULL, 't', '2026-12-17 09:17:55.424341+07', '2026-12-17 09:17:55.424341+07');
INSERT INTO "public"."spare_parts" ("id", "code", "barcode", "name", "unit", "cost_per_unit", "cost_incl_vat", "reorder_point", "stock_qty", "category_id", "image_url", "is_active", "created_at", "updated_at") VALUES (1, 'EL-LED-120', '8859001001204', 'หลอดไฟ High Bay LED 120W', 'ดวง', 890.00, 890.00, 10, 13, 32, NULL, 't', '2026-12-17 09:17:55.424341+07', '2026-12-17 15:04:56.088026+07');
INSERT INTO "public"."spare_parts" ("id", "code", "barcode", "name", "unit", "cost_per_unit", "cost_incl_vat", "reorder_point", "stock_qty", "category_id", "image_url", "is_active", "created_at", "updated_at") VALUES (4, 'PL-SL-08', '8859001004083', 'ซีลยางกันซึมปั๊มน้ำ 1 นิ้ว', 'ชุด', 170.00, 170.00, 8, 15, 35, NULL, 't', '2026-12-17 09:17:55.424341+07', '2026-12-17 15:37:09.906075+07');
INSERT INTO "public"."spare_parts" ("id", "code", "barcode", "name", "unit", "cost_per_unit", "cost_incl_vat", "reorder_point", "stock_qty", "category_id", "image_url", "is_active", "created_at", "updated_at") VALUES (2, 'AS-SNS-04', '8859001002041', 'Photoelectric Sensor โซนสายพาน', 'ตัว', 1450.00, 1450.00, 4, 1, 33, NULL, 't', '2026-12-17 09:17:55.424341+07', '2026-12-17 16:00:24.621191+07');

-- ----------------------------
-- Table structure for stock_movements
-- ----------------------------
DROP TABLE IF EXISTS "public"."stock_movements";
CREATE TABLE "public"."stock_movements" (
  "id" int8 NOT NULL GENERATED BY DEFAULT AS IDENTITY (
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1
),
  "part_id" int8 NOT NULL,
  "part_name" varchar(200) COLLATE "pg_catalog"."default" NOT NULL,
  "movement_type" "public"."stock_movement_type" NOT NULL,
  "quantity_change" int4 NOT NULL,
  "balance_after" int4 NOT NULL,
  "ref_doc" varchar(50) COLLATE "pg_catalog"."default",
  "actor_id" int8,
  "actor_name" varchar(150) COLLATE "pg_catalog"."default" NOT NULL,
  "note" text COLLATE "pg_catalog"."default",
  "occurred_at" timestamptz(6) NOT NULL DEFAULT now(),
  "created_at" timestamptz(6) NOT NULL DEFAULT now()
)
;

-- ----------------------------
-- Records of stock_movements
-- ----------------------------
INSERT INTO "public"."stock_movements" VALUES (1, 1, 'หลอดไฟ High Bay LED 120W', 'receive', 10, 18, 'GR-2612-0041', 1, 'ธนากร วัฒนากูล', NULL, '2026-12-15 10:15:00+07', '2026-12-17 09:17:55.424341+07');
INSERT INTO "public"."stock_movements" VALUES (2, 4, 'ซีลยางกันซึมปั๊มน้ำ 1 นิ้ว', 'issue', -2, 15, 'MC-2612-00348', 2, 'กิตติพงษ์ จันทรา', NULL, '2026-12-15 09:20:00+07', '2026-12-17 09:17:55.424341+07');
INSERT INTO "public"."stock_movements" VALUES (3, 2, 'Photoelectric Sensor โซนสายพาน', 'issue', -1, 3, 'MC-2611-00215', 3, 'อนุชา มงคล', NULL, '2026-12-14 16:40:00+07', '2026-12-17 09:17:55.424341+07');
INSERT INTO "public"."stock_movements" VALUES (16, 1, 'หลอดไฟ High Bay LED 120W', 'issue', -1, 17, 'ERP-IS-88257', 1, 'ธนากร วัฒนากูล', 'Material request MR-2612-013', '2026-12-17 14:52:10.856322+07', '2026-12-17 14:52:10.856322+07');
INSERT INTO "public"."stock_movements" VALUES (17, 1, 'หลอดไฟ High Bay LED 120W', 'issue', -4, 13, 'ERP-IS-88241', 1, 'ธนากร วัฒนากูล', 'Material request MR-2612-011', '2026-12-17 15:04:56.088026+07', '2026-12-17 15:04:56.088026+07');
INSERT INTO "public"."stock_movements" VALUES (19, 2, 'Photoelectric Sensor โซนสายพาน', 'issue', -2, 1, 'ERP-IS-88252', 1, 'ธนากร วัฒนากูล', 'Material request MR-2612-012', '2026-12-17 16:00:24.621191+07', '2026-12-17 16:00:24.621191+07');

-- ----------------------------
-- Table structure for stock_return_items
-- ----------------------------
DROP TABLE IF EXISTS "public"."stock_return_items";
CREATE TABLE "public"."stock_return_items" (
  "id" int8 NOT NULL GENERATED BY DEFAULT AS IDENTITY (
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1
),
  "return_id" int8 NOT NULL,
  "part_id" int8,
  "part_code" varchar(50) COLLATE "pg_catalog"."default" NOT NULL,
  "part_name" varchar(200) COLLATE "pg_catalog"."default" NOT NULL,
  "qty" int4 NOT NULL,
  "unit" varchar(30) COLLATE "pg_catalog"."default" NOT NULL,
  "note" text COLLATE "pg_catalog"."default"
)
;

-- ----------------------------
-- Records of stock_return_items
-- ----------------------------

-- ----------------------------
-- Table structure for stock_returns
-- ----------------------------
DROP TABLE IF EXISTS "public"."stock_returns";
CREATE TABLE "public"."stock_returns" (
  "id" int8 NOT NULL GENERATED BY DEFAULT AS IDENTITY (
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1
),
  "doc_no" varchar(40) COLLATE "pg_catalog"."default" NOT NULL,
  "ref_doc_id" int8,
  "ref_doc_no" varchar(40) COLLATE "pg_catalog"."default",
  "return_type" "public"."return_type" NOT NULL,
  "returned_at" timestamptz(6) NOT NULL DEFAULT now(),
  "created_by" int8,
  "note" text COLLATE "pg_catalog"."default",
  "created_at" timestamptz(6) NOT NULL DEFAULT now()
)
;

-- ----------------------------
-- Records of stock_returns
-- ----------------------------

-- ----------------------------
-- Table structure for stock_transfer_docs
-- ----------------------------
DROP TABLE IF EXISTS "public"."stock_transfer_docs";
CREATE TABLE "public"."stock_transfer_docs" (
  "id" int8 NOT NULL GENERATED BY DEFAULT AS IDENTITY (
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1
),
  "doc_no" varchar(40) COLLATE "pg_catalog"."default" NOT NULL,
  "mode" "public"."transfer_mode" NOT NULL,
  "source_branch_id" int8,
  "source_branch_name" varchar(200) COLLATE "pg_catalog"."default" NOT NULL,
  "dest_branch_id" int8,
  "dest_branch_name" varchar(200) COLLATE "pg_catalog"."default" NOT NULL,
  "source_address" text COLLATE "pg_catalog"."default",
  "transfer_at" timestamptz(6) NOT NULL,
  "keyer_user_id" int8 NOT NULL,
  "keyer_name" varchar(150) COLLATE "pg_catalog"."default" NOT NULL,
  "sender_name" varchar(150) COLLATE "pg_catalog"."default",
  "receiver_name" varchar(150) COLLATE "pg_catalog"."default",
  "note" text COLLATE "pg_catalog"."default",
  "signature_keyer_url" text COLLATE "pg_catalog"."default",
  "signature_sender_url" text COLLATE "pg_catalog"."default",
  "signature_receiver_url" text COLLATE "pg_catalog"."default",
  "status" "public"."transfer_status" NOT NULL DEFAULT 'draft'::transfer_status,
  "total_qty" int4 NOT NULL DEFAULT 0,
  "total_amount" numeric(14,2) NOT NULL DEFAULT 0,
  "created_by" int8,
  "created_at" timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(6) NOT NULL DEFAULT now()
)
;

-- ----------------------------
-- Records of stock_transfer_docs
-- ----------------------------

-- ----------------------------
-- Table structure for stock_transfer_evidence
-- ----------------------------
DROP TABLE IF EXISTS "public"."stock_transfer_evidence";
CREATE TABLE "public"."stock_transfer_evidence" (
  "id" int8 NOT NULL GENERATED BY DEFAULT AS IDENTITY (
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1
),
  "doc_id" int8 NOT NULL,
  "file_path" text COLLATE "pg_catalog"."default" NOT NULL,
  "file_name" varchar(255) COLLATE "pg_catalog"."default",
  "mime_type" varchar(100) COLLATE "pg_catalog"."default",
  "size_bytes" int8,
  "captured_at" timestamptz(6),
  "uploaded_by" int8,
  "uploaded_at" timestamptz(6) NOT NULL DEFAULT now()
)
;

-- ----------------------------
-- Records of stock_transfer_evidence
-- ----------------------------

-- ----------------------------
-- Table structure for stock_transfer_items
-- ----------------------------
DROP TABLE IF EXISTS "public"."stock_transfer_items";
CREATE TABLE "public"."stock_transfer_items" (
  "id" int8 NOT NULL GENERATED BY DEFAULT AS IDENTITY (
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1
),
  "doc_id" int8 NOT NULL,
  "part_id" int8,
  "part_code" varchar(50) COLLATE "pg_catalog"."default" NOT NULL,
  "part_name" varchar(200) COLLATE "pg_catalog"."default" NOT NULL,
  "barcode" varchar(64) COLLATE "pg_catalog"."default",
  "qty" int4 NOT NULL,
  "unit" varchar(30) COLLATE "pg_catalog"."default" NOT NULL,
  "unit_cost" numeric(12,2) NOT NULL DEFAULT 0,
  "amount" numeric(14,2) NOT NULL DEFAULT 0
)
;

-- ----------------------------
-- Records of stock_transfer_items
-- ----------------------------

-- ----------------------------
-- Table structure for ticket_attachments
-- ----------------------------
DROP TABLE IF EXISTS "public"."ticket_attachments";
CREATE TABLE "public"."ticket_attachments" (
  "id" int8 NOT NULL GENERATED BY DEFAULT AS IDENTITY (
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1
),
  "ticket_id" int8 NOT NULL,
  "attachment_type" "public"."attachment_type" NOT NULL,
  "file_path" text COLLATE "pg_catalog"."default" NOT NULL,
  "file_name" varchar(255) COLLATE "pg_catalog"."default",
  "mime_type" varchar(100) COLLATE "pg_catalog"."default",
  "size_bytes" int8,
  "captured_at" timestamptz(6),
  "uploaded_by" int8,
  "uploaded_at" timestamptz(6) NOT NULL DEFAULT now(),
  "sort_order" int2 NOT NULL DEFAULT 0
)
;

-- ----------------------------
-- Records of ticket_attachments
-- ----------------------------
INSERT INTO "public"."ticket_attachments" VALUES (3, 17, 'reporter_photo', '/uploads/tickets/MC-2612-00349/339b55bc-b78d-4c7b-a231-e3160ec9e721.jpg', 'camera-1797480428666.jpg', 'image/jpeg', 16060, '2026-12-17 11:07:28.586+07', 1, '2026-12-17 11:07:28.674048+07', 0);
INSERT INTO "public"."ticket_attachments" VALUES (4, 18, 'reporter_photo', '/uploads/tickets/MC-2612-00350/20af6fbc-4e03-46e2-88c7-097824e9674c.png', 'Screenshot 2026-12-17 105839.png', 'image/png', 937, '2026-12-17 13:24:36.833+07', 1, '2026-12-17 13:24:36.926326+07', 0);
INSERT INTO "public"."ticket_attachments" VALUES (5, 19, 'reporter_photo', '/uploads/tickets/MC-2612-00351/9f58712d-13c9-4a5d-813e-222b9ec32de1.png', 'Flow_ServiceDC.png', 'image/png', 240606, '2026-12-17 14:50:19.545+07', 1, '2026-12-17 14:50:19.648814+07', 0);
INSERT INTO "public"."ticket_attachments" VALUES (6, 19, 'closing_photo', '/uploads/tickets/MC-2612-00351/20bd32cd-36e2-40c1-9242-6980bb680f41.png', 'Flow_ServiceDC.png', 'image/png', 240606, '2026-12-17 14:53:40.164+07', 1, '2026-12-17 14:53:40.265546+07', 0);
INSERT INTO "public"."ticket_attachments" VALUES (7, 20, 'reporter_photo', '/uploads/tickets/MC-2612-00352/895ea594-62a8-48f6-b0db-04cbb9104c99.png', 'Flow_ServiceDC.png', 'image/png', 240606, '2026-12-17 14:54:42.421+07', 1, '2026-12-17 14:54:42.441487+07', 0);
INSERT INTO "public"."ticket_attachments" VALUES (8, 21, 'reporter_photo', '/uploads/tickets/MT-2612-00001/b5ab5b08-d6ba-48b6-b6a5-87595dd345aa.png', 'Flow_ServiceDC.png', 'image/png', 240606, '2026-12-17 15:06:53.434+07', 1, '2026-12-17 15:06:53.448205+07', 0);
INSERT INTO "public"."ticket_attachments" VALUES (11, 23, 'reporter_photo', '/uploads/tickets/MT-2612-00002/35b8ecaa-7939-49af-ab80-19f733144ccc.png', 'Screenshot 2026-12-02 110535.png', 'image/png', 15742, '2026-12-17 15:58:19.464+07', 1, '2026-12-17 15:58:19.555438+07', 0);
INSERT INTO "public"."ticket_attachments" VALUES (12, 23, 'closing_photo', '/uploads/tickets/MT-2612-00002/0ffafa6b-f344-4d5b-9e3a-fc191754aee0.png', 'Screenshot 2026-12-02 131101.png', 'image/png', 316162, '2026-12-17 16:02:07.178+07', 1, '2026-12-17 16:02:07.273495+07', 0);

-- ----------------------------
-- Table structure for ticket_repair_logs
-- ----------------------------
DROP TABLE IF EXISTS "public"."ticket_repair_logs";
CREATE TABLE "public"."ticket_repair_logs" (
  "id" int8 NOT NULL GENERATED BY DEFAULT AS IDENTITY (
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1
),
  "ticket_id" int8 NOT NULL,
  "by_user_id" int8,
  "by_name" varchar(150) COLLATE "pg_catalog"."default" NOT NULL,
  "logged_at" timestamptz(6) NOT NULL DEFAULT now(),
  "detail" text COLLATE "pg_catalog"."default" NOT NULL,
  "created_at" timestamptz(6) NOT NULL DEFAULT now()
)
;

-- ----------------------------
-- Records of ticket_repair_logs
-- ----------------------------
INSERT INTO "public"."ticket_repair_logs" VALUES (1, 19, 1, 'ธนากร วัฒนากูล', '2026-12-17 14:53:18.512734+07', 'ตรวจสอบและเปลี่ยนอะไหล่ทดสอบ ใช้งานได้ปกติ', '2026-12-17 14:53:18.512734+07');
INSERT INTO "public"."ticket_repair_logs" VALUES (2, 23, 1, 'ธนากร วัฒนากูล', '2026-12-17 16:01:19.006759+07', 'ซ่อมสำเร็จ', '2026-12-17 16:01:19.006759+07');

-- ----------------------------
-- Table structure for ticket_status_history
-- ----------------------------
DROP TABLE IF EXISTS "public"."ticket_status_history";
CREATE TABLE "public"."ticket_status_history" (
  "id" int8 NOT NULL GENERATED BY DEFAULT AS IDENTITY (
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1
),
  "ticket_id" int8 NOT NULL,
  "from_status" "public"."ticket_status",
  "to_status" "public"."ticket_status" NOT NULL,
  "changed_by" int8,
  "changed_by_name" varchar(150) COLLATE "pg_catalog"."default",
  "changed_at" timestamptz(6) NOT NULL DEFAULT now(),
  "note" text COLLATE "pg_catalog"."default"
)
;

-- ----------------------------
-- Records of ticket_status_history
-- ----------------------------
INSERT INTO "public"."ticket_status_history" VALUES (2, 1, NULL, 'waiting_parts', NULL, 'ปิยดา ศ***', '2026-10-05 08:15:00+07', 'นำเข้าข้อมูลตั้งต้น');
INSERT INTO "public"."ticket_status_history" VALUES (3, 6, NULL, 'accepted', NULL, 'อรุณี ค*****', '2026-12-07 14:30:00+07', 'นำเข้าข้อมูลตั้งต้น');
INSERT INTO "public"."ticket_status_history" VALUES (4, 3, NULL, 'waiting_parts', NULL, 'ณัฐพล พ****', '2026-11-02 10:20:00+07', 'นำเข้าข้อมูลตั้งต้น');
INSERT INTO "public"."ticket_status_history" VALUES (5, 7, NULL, 'repairing', NULL, 'ปกรณ์ ส***', '2026-12-10 08:45:00+07', 'นำเข้าข้อมูลตั้งต้น');
INSERT INTO "public"."ticket_status_history" VALUES (6, 2, NULL, 'accepted', NULL, 'วรพล ช*****', '2026-10-12 13:40:00+07', 'นำเข้าข้อมูลตั้งต้น');
INSERT INTO "public"."ticket_status_history" VALUES (7, 12, NULL, 'closed', NULL, 'วีรศักดิ์ ป***', '2026-12-15 07:50:00+07', 'นำเข้าข้อมูลตั้งต้น');
INSERT INTO "public"."ticket_status_history" VALUES (8, 10, NULL, 'closed', NULL, 'เอกชัย ร****', '2026-12-13 15:10:00+07', 'นำเข้าข้อมูลตั้งต้น');
INSERT INTO "public"."ticket_status_history" VALUES (9, 8, NULL, 'closed', NULL, 'ชลธิชา ป***', '2026-12-11 11:20:00+07', 'นำเข้าข้อมูลตั้งต้น');
INSERT INTO "public"."ticket_status_history" VALUES (10, 9, NULL, 'closed', NULL, 'กมลชนก ก***', '2026-12-12 09:00:00+07', 'นำเข้าข้อมูลตั้งต้น');
INSERT INTO "public"."ticket_status_history" VALUES (11, 5, NULL, 'waiting', NULL, 'ธีรภัทร ว***', '2026-12-04 09:12:00+07', 'นำเข้าข้อมูลตั้งต้น');
INSERT INTO "public"."ticket_status_history" VALUES (12, 11, NULL, 'cancelled', NULL, 'มณีรัตน์ ย***', '2026-12-14 10:05:00+07', 'นำเข้าข้อมูลตั้งต้น');
INSERT INTO "public"."ticket_status_history" VALUES (13, 4, NULL, 'waiting', NULL, 'สุภาพร ท****', '2026-11-18 16:05:00+07', 'นำเข้าข้อมูลตั้งต้น');
INSERT INTO "public"."ticket_status_history" VALUES (20, 17, NULL, 'waiting', 1, 'ธนากร วัฒนากูล', '2026-12-17 11:07:28.674048+07', 'สร้างใบแจ้งซ่อม');
INSERT INTO "public"."ticket_status_history" VALUES (21, 17, 'waiting', 'accepted', 1, 'ธนากร วัฒนากูล', '2026-12-17 11:27:57.326629+07', 'รับงานโดย ธนากร วัฒนากูล');
INSERT INTO "public"."ticket_status_history" VALUES (22, 18, NULL, 'waiting', 1, 'ธนากร วัฒนากูล', '2026-12-17 13:24:36.926326+07', 'สร้างใบแจ้งซ่อม');
INSERT INTO "public"."ticket_status_history" VALUES (23, 19, NULL, 'waiting', 1, 'ธนากร วัฒนากูล', '2026-12-17 14:50:19.648814+07', 'สร้างใบแจ้งซ่อม');
INSERT INTO "public"."ticket_status_history" VALUES (24, 19, 'waiting', 'accepted', 1, 'ธนากร วัฒนากูล', '2026-12-17 14:50:58.176467+07', 'รับงานโดย ธนากร วัฒนากูล');
INSERT INTO "public"."ticket_status_history" VALUES (25, 19, 'accepted', 'repairing', 1, 'ธนากร วัฒนากูล', '2026-12-17 14:51:20.200126+07', NULL);
INSERT INTO "public"."ticket_status_history" VALUES (26, 19, 'repairing', 'waiting_parts', 1, 'ธนากร วัฒนากูล', '2026-12-17 14:51:22.499272+07', NULL);
INSERT INTO "public"."ticket_status_history" VALUES (27, 19, 'waiting_parts', 'waiting_vendor', 1, 'ธนากร วัฒนากูล', '2026-12-17 14:52:41.569714+07', NULL);
INSERT INTO "public"."ticket_status_history" VALUES (28, 19, 'waiting_vendor', 'done', 1, 'ธนากร วัฒนากูล', '2026-12-17 14:52:44.069517+07', NULL);
INSERT INTO "public"."ticket_status_history" VALUES (29, 19, 'done', 'need_replace', 1, 'ธนากร วัฒนากูล', '2026-12-17 14:52:46.520482+07', NULL);
INSERT INTO "public"."ticket_status_history" VALUES (30, 19, 'need_replace', 'repairing', 1, 'ธนากร วัฒนากูล', '2026-12-17 14:52:58.973681+07', NULL);
INSERT INTO "public"."ticket_status_history" VALUES (31, 19, 'repairing', 'waiting_inspect', 1, 'ธนากร วัฒนากูล', '2026-12-17 14:53:40.265546+07', 'ส่งงานให้ผู้แจ้งตรวจรับ');
INSERT INTO "public"."ticket_status_history" VALUES (32, 19, 'waiting_inspect', 'closed', 1, 'ธนากร วัฒนากูล', '2026-12-17 14:54:06.193307+07', NULL);
INSERT INTO "public"."ticket_status_history" VALUES (33, 20, NULL, 'waiting', 1, 'ธนากร วัฒนากูล', '2026-12-17 14:54:42.441487+07', 'สร้างใบแจ้งซ่อม');
INSERT INTO "public"."ticket_status_history" VALUES (34, 20, 'waiting', 'accepted', 1, 'ธนากร วัฒนากูล', '2026-12-17 14:55:07.087304+07', 'มอบหมายงานให้ กิตติพงษ์ จันทรา');
INSERT INTO "public"."ticket_status_history" VALUES (35, 21, NULL, 'waiting', 1, 'ธนากร วัฒนากูล', '2026-12-17 15:06:53.448205+07', 'สร้างใบแจ้งซ่อม');
INSERT INTO "public"."ticket_status_history" VALUES (47, 17, 'accepted', 'repairing', 1, 'ธนากร วัฒนากูล', '2026-12-17 15:47:44.514961+07', NULL);
INSERT INTO "public"."ticket_status_history" VALUES (48, 23, NULL, 'waiting', 1, 'ธนากร วัฒนากูล', '2026-12-17 15:58:19.555438+07', 'สร้างใบแจ้งซ่อม');
INSERT INTO "public"."ticket_status_history" VALUES (49, 23, 'waiting', 'accepted', 1, 'ธนากร วัฒนากูล', '2026-12-17 15:58:48.601502+07', 'รับงานโดย ธนากร วัฒนากูล');
INSERT INTO "public"."ticket_status_history" VALUES (50, 23, 'accepted', 'repairing', 1, 'ธนากร วัฒนากูล', '2026-12-17 15:59:12.799188+07', NULL);
INSERT INTO "public"."ticket_status_history" VALUES (51, 3, 'waiting_parts', 'repairing', 1, 'ธนากร วัฒนากูล', '2026-12-17 16:00:24.621191+07', 'เบิกอะไหล่ MR-2612-012 แล้ว กลับเข้าสู่การซ่อม');
INSERT INTO "public"."ticket_status_history" VALUES (52, 23, 'repairing', 'done', 1, 'ธนากร วัฒนากูล', '2026-12-17 16:01:49.629837+07', 'บันทึกผลการซ่อม: ซ่อมสำเร็จ');
INSERT INTO "public"."ticket_status_history" VALUES (53, 23, 'done', 'waiting_inspect', 1, 'ธนากร วัฒนากูล', '2026-12-17 16:02:07.273495+07', 'ส่งงานให้ผู้แจ้งตรวจรับ');
INSERT INTO "public"."ticket_status_history" VALUES (54, 23, 'waiting_inspect', 'closed', 1, 'ธนากร วัฒนากูล', '2026-12-17 16:02:27.986434+07', 'ผู้แจ้งตรวจรับและลงลายเซ็น: ธนากร วัฒนากูล');

-- ----------------------------
-- Table structure for tickets
-- ----------------------------
DROP TABLE IF EXISTS "public"."tickets";
CREATE TABLE "public"."tickets" (
  "id" int8 NOT NULL GENERATED BY DEFAULT AS IDENTITY (
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1
),
  "ticket_no" varchar(20) COLLATE "pg_catalog"."default" NOT NULL,
  "queue_no" int4,
  "created_at" timestamptz(6) NOT NULL DEFAULT now(),
  "reporter_id" int8,
  "reporter_name" varchar(150) COLLATE "pg_catalog"."default" NOT NULL,
  "reporter_dept" varchar(120) COLLATE "pg_catalog"."default",
  "reporter_phone" varchar(20) COLLATE "pg_catalog"."default",
  "technician_id" int8,
  "technician_name" varchar(150) COLLATE "pg_catalog"."default",
  "technician_phone" varchar(20) COLLATE "pg_catalog"."default",
  "closer_id" int8,
  "closer_name" varchar(150) COLLATE "pg_catalog"."default",
  "working_with" text COLLATE "pg_catalog"."default",
  "service_receiver" varchar(150) COLLATE "pg_catalog"."default",
  "section_id" int8,
  "category_id" int8,
  "category_short" varchar(10) COLLATE "pg_catalog"."default",
  "issue" text COLLATE "pg_catalog"."default" NOT NULL,
  "device_name" varchar(150) COLLATE "pg_catalog"."default",
  "location" varchar(150) COLLATE "pg_catalog"."default",
  "zone_id" int8,
  "asset_id" int8,
  "asset_code" varchar(50) COLLATE "pg_catalog"."default",
  "breakdown_group" varchar(100) COLLATE "pg_catalog"."default",
  "urgency" "public"."urgency_level" NOT NULL DEFAULT 'normal'::urgency_level,
  "status" "public"."ticket_status" NOT NULL DEFAULT 'waiting'::ticket_status,
  "carried_over" bool NOT NULL DEFAULT false,
  "critical" bool NOT NULL DEFAULT false,
  "duration_hours" numeric(10,2) NOT NULL DEFAULT 0,
  "parts_cost" numeric(12,2) NOT NULL DEFAULT 0,
  "vat_cost" numeric(12,2) NOT NULL DEFAULT 0,
  "extra_cost" numeric(12,2) NOT NULL DEFAULT 0,
  "labor_cost" numeric(12,2) NOT NULL DEFAULT 0,
  "external_service_cost" numeric(12,2) NOT NULL DEFAULT 0,
  "travel_cost" numeric(12,2) NOT NULL DEFAULT 0,
  "inspection_result" varchar(100) COLLATE "pg_catalog"."default",
  "repair_result" varchar(100) COLLATE "pg_catalog"."default",
  "source" varchar(20) COLLATE "pg_catalog"."default" NOT NULL DEFAULT 'user'::character varying,
  "pm_plan_id" int8,
  "accepted_at" timestamptz(6),
  "closed_at" timestamptz(6),
  "created_by" int8,
  "updated_at" timestamptz(6) NOT NULL DEFAULT now(),
  "reporter_signature_url" text COLLATE "pg_catalog"."default",
  "reporter_signature_name" varchar(150) COLLATE "pg_catalog"."default",
  "reporter_signed_at" timestamptz(6),
  "inspected_by" int8,
  "inspected_at" timestamptz(6),
  "inspection_note" text COLLATE "pg_catalog"."default",
  "vendor_name" varchar(150) COLLATE "pg_catalog"."default",
  "vendor_phone" varchar(30) COLLATE "pg_catalog"."default",
  "vendor_appointment_at" timestamptz(6),
  "vendor_quote_no" varchar(100) COLLATE "pg_catalog"."default",
  "vendor_cost" numeric(12,2) NOT NULL DEFAULT 0,
  "vendor_note" text COLLATE "pg_catalog"."default",
  "replacement_reason" text COLLATE "pg_catalog"."default",
  "replacement_items" text COLLATE "pg_catalog"."default",
  "replacement_budget" numeric(12,2) NOT NULL DEFAULT 0,
  "replacement_approver" varchar(150) COLLATE "pg_catalog"."default"
)
;

-- ----------------------------
-- Records of tickets
-- ----------------------------
INSERT INTO "public"."tickets" VALUES (17, 'MC-2612-00349', 8, '2026-12-17 11:07:28.674048+07', 1, 'ธนากร วัฒนากูล', 'วิศวกรรมคลัง', '0894528810', 1, 'ธนากร วัฒนากูล', '0894528810', NULL, NULL, NULL, NULL, 27, 5, 'ไอ', 'Test', NULL, NULL, NULL, NULL, NULL, NULL, 'normal', 'repairing', 'f', 'f', 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, NULL, NULL, 'user', NULL, '2026-12-17 11:27:57.326629+07', NULL, 1, '2026-12-17 15:47:44.514961+07', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0.00, NULL, NULL, NULL, 0.00, NULL);
INSERT INTO "public"."tickets" VALUES (1, 'MC-2610-00108', 1, '2026-10-05 08:15:00+07', NULL, 'ปิยดา ศ***', 'คลังสินค้าโซน B', NULL, 2, 'กิตติพงษ์ จ***', '0812345678', NULL, NULL, NULL, NULL, 26, 4, 'ไฟ', 'หลอดไฟโถงจ่ายสินค้าเลน 4 กระพริบและดับบางจุด', NULL, 'คลัง B · เลน 4', NULL, NULL, NULL, NULL, 'normal', 'waiting_parts', 't', 't', 1718.00, 1850.00, 129.50, 0.00, 0.00, 0.00, 0.00, NULL, NULL, 'user', NULL, '2026-10-05 09:05:00+07', NULL, NULL, '2026-12-17 09:48:42.621221+07', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0.00, NULL, NULL, NULL, 0.00, NULL);
INSERT INTO "public"."tickets" VALUES (6, 'MC-2612-00319', 6, '2026-12-07 14:30:00+07', NULL, 'อรุณี ค*****', 'ฝ่ายจัดซื้อ', NULL, 2, 'กิตติพงษ์ จ***', '0812345678', NULL, NULL, NULL, NULL, 26, 4, 'ไฟ', 'ปลั๊กไฟชุดโต๊ะประชุมห้อง B มีกลิ่นร้อนเมื่อต่อโปรเจกเตอร์', NULL, 'ห้องประชุม B', NULL, NULL, NULL, NULL, 'normal', 'accepted', 'f', 'f', 200.00, 420.00, 29.40, 0.00, 0.00, 0.00, 0.00, NULL, NULL, 'user', NULL, '2026-12-07 15:00:00+07', NULL, NULL, '2026-12-17 09:17:55.424341+07', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0.00, NULL, NULL, NULL, 0.00, NULL);
INSERT INTO "public"."tickets" VALUES (7, 'MC-2612-00325', 7, '2026-12-10 08:45:00+07', NULL, 'ปกรณ์ ส***', 'รับสินค้าเข้า', NULL, 3, 'อนุชา ม***', '0869981123', NULL, NULL, NULL, NULL, 27, 29, 'AS', 'มอเตอร์ Lift ขาขึ้นชะลอความเร็วผิดปกติช่วงโหลดหนัก', NULL, 'ASRS Lift-02', NULL, 4, 'LFT-B02', NULL, 'normal', 'repairing', 'f', 'f', 134.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, NULL, NULL, 'user', NULL, '2026-12-10 09:30:00+07', NULL, NULL, '2026-12-17 09:17:55.424341+07', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0.00, NULL, NULL, NULL, 0.00, NULL);
INSERT INTO "public"."tickets" VALUES (2, 'MC-2610-00142', 2, '2026-10-12 13:40:00+07', NULL, 'วรพล ช*****', 'แผนกจัดส่ง', NULL, 4, 'สมชาย ล***', '0923457789', NULL, NULL, NULL, NULL, 26, 28, 'ซ่', 'ล้อประตูม้วนช่องโหลด 12 ฝืดและมีเสียงเสียดสี', NULL, 'Dock 12', NULL, 5, 'DCK-D12', NULL, 'normal', 'accepted', 't', 't', 1545.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, NULL, NULL, 'user', NULL, '2026-10-12 15:10:00+07', NULL, NULL, '2026-12-17 09:17:55.424341+07', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0.00, NULL, NULL, NULL, 0.00, NULL);
INSERT INTO "public"."tickets" VALUES (12, 'MC-2612-00348', NULL, '2026-12-15 07:50:00+07', NULL, 'วีรศักดิ์ ป***', 'สาธารณูปโภค', NULL, 2, 'กิตติพงษ์ จ***', '0812345678', 2, 'กิตติพงษ์ จ***', NULL, NULL, 26, 30, 'สา', 'ปรับแรงดันปั๊มน้ำเสริมและเปลี่ยนซีลยางกันซึม', NULL, 'ห้องปั๊มน้ำหลัก', NULL, NULL, NULL, NULL, 'normal', 'closed', 'f', 'f', 4.00, 340.00, 23.80, 0.00, 0.00, 0.00, 0.00, NULL, NULL, 'user', NULL, '2026-12-15 08:15:00+07', '2026-12-15 11:50:00+07', NULL, '2026-12-17 09:17:55.424341+07', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0.00, NULL, NULL, NULL, 0.00, NULL);
INSERT INTO "public"."tickets" VALUES (10, 'MC-2612-00339', NULL, '2026-12-13 15:10:00+07', NULL, 'เอกชัย ร****', 'ซ่อมบำรุง', NULL, 3, 'อนุชา ม***', '0869981123', 3, 'อนุชา ม***', NULL, NULL, 27, 31, 'PM', 'ตรวจเช็กความตึงสายพานและหล่อลื่นรางเลื่อนประจำเดือน', NULL, 'ASRS โซน A', NULL, 3, 'CVY-C04', NULL, 'normal', 'closed', 'f', 'f', 5.00, 650.00, 45.50, 0.00, 0.00, 0.00, 0.00, NULL, NULL, 'user', NULL, '2026-12-13 15:30:00+07', '2026-12-13 20:10:00+07', NULL, '2026-12-17 09:17:55.424341+07', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0.00, NULL, NULL, NULL, 0.00, NULL);
INSERT INTO "public"."tickets" VALUES (8, 'MC-2612-00330', NULL, '2026-12-11 11:20:00+07', NULL, 'ชลธิชา ป***', 'ควบคุมคุณภาพ', NULL, 4, 'สมชาย ล***', '0923457789', 4, 'สมชาย ล***', NULL, NULL, 26, 28, 'ซ่', 'บานพับตู้เก็บตัวอย่างเอกสารหลวมปิดไม่สนิท', NULL, 'ห้อง QC', NULL, NULL, NULL, NULL, 'normal', 'closed', 'f', 'f', 3.00, 180.00, 12.60, 0.00, 0.00, 0.00, 0.00, NULL, NULL, 'user', NULL, '2026-12-11 12:00:00+07', '2026-12-11 14:20:00+07', NULL, '2026-12-17 09:17:55.424341+07', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0.00, NULL, NULL, NULL, 0.00, NULL);
INSERT INTO "public"."tickets" VALUES (9, 'MC-2612-00334', NULL, '2026-12-12 09:00:00+07', NULL, 'กมลชนก ก***', 'ฝ่ายคลังอะไหล่', NULL, 1, 'ธนากร ว***', '0894528810', 1, 'ธนากร ว***', NULL, NULL, 26, 5, 'ไอ', 'หน้าจอเครื่องสแกนประจำจุดจ่ายงานค้างหลังอัปเดต', NULL, 'คลังอะไหล่ จุด A', NULL, NULL, NULL, NULL, 'normal', 'closed', 'f', 'f', 1.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, NULL, NULL, 'user', NULL, '2026-12-12 09:15:00+07', '2026-12-12 10:00:00+07', NULL, '2026-12-17 09:17:55.424341+07', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0.00, NULL, NULL, NULL, 0.00, NULL);
INSERT INTO "public"."tickets" VALUES (18, 'MC-2612-00350', 9, '2026-12-17 13:24:36.926326+07', 1, 'ธนากร วัฒนากูล', 'วิศวกรรมคลัง', '0894528810', NULL, NULL, NULL, NULL, NULL, NULL, NULL, 27, 4, 'ไฟ', 'Test2', NULL, NULL, NULL, NULL, NULL, NULL, 'normal', 'waiting', 'f', 'f', 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, NULL, NULL, 'user', NULL, NULL, NULL, 1, '2026-12-17 13:24:36.926326+07', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0.00, NULL, NULL, NULL, 0.00, NULL);
INSERT INTO "public"."tickets" VALUES (21, 'MT-2612-00001', 11, '2026-12-17 15:06:53.448205+07', 1, 'ธนากร วัฒนากูล', 'วิศวกรรมคลัง', '0894528810', NULL, NULL, NULL, NULL, NULL, NULL, NULL, 27, 43, 'งา', 'ทดสอบเลขใบงาน MT', NULL, NULL, NULL, NULL, NULL, NULL, 'normal', 'waiting', 'f', 'f', 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, NULL, NULL, 'user', NULL, NULL, NULL, 1, '2026-12-17 15:06:53.448205+07', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0.00, NULL, NULL, NULL, 0.00, NULL);
INSERT INTO "public"."tickets" VALUES (3, 'MC-2611-00215', 3, '2026-11-02 10:20:00+07', NULL, 'ณัฐพล พ****', 'Support ASRS', NULL, 3, 'อนุชา ม***', '0869981123', NULL, NULL, NULL, NULL, 27, 29, 'AS', 'เซนเซอร์ตรวจจับพาเลทสายพาน C-04 ส่งสัญญาณไม่นิ่ง', NULL, 'ASRS โซน C', NULL, 3, 'CVY-C04', NULL, 'normal', 'repairing', 't', 't', 1044.00, 7100.00, 329.00, 500.00, 0.00, 0.00, 0.00, NULL, NULL, 'user', NULL, '2026-11-02 11:00:00+07', NULL, NULL, '2026-12-17 16:00:24.621191+07', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0.00, NULL, NULL, NULL, 0.00, NULL);
INSERT INTO "public"."tickets" VALUES (5, 'MC-2612-00311', 5, '2026-12-04 09:12:00+07', NULL, 'ธีรภัทร ว***', 'แผนกแพ็กสินค้า', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 26, 5, 'ไอ', 'เครื่องพิมพ์สติกเกอร์บาร์โค้ดโต๊ะ 7 พิมพ์เส้นขาด', NULL, 'Packing Station 7', NULL, NULL, NULL, NULL, 'normal', 'waiting', 'f', 'f', 278.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, NULL, NULL, 'user', NULL, NULL, NULL, NULL, '2026-12-17 09:17:55.424341+07', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0.00, NULL, NULL, NULL, 0.00, NULL);
INSERT INTO "public"."tickets" VALUES (11, 'MC-2612-00342', NULL, '2026-12-14 10:05:00+07', NULL, 'มณีรัตน์ ย***', 'ธุรการคลัง', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 26, 5, 'ไอ', 'แจ้งซ่อมเมาส์ไร้สายซ้ำกับใบงานเดิม (ขอยกเลิก)', NULL, 'โต๊ะธุรการ 2', NULL, NULL, NULL, NULL, 'normal', 'cancelled', 'f', 'f', 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, NULL, NULL, 'user', NULL, NULL, NULL, NULL, '2026-12-17 09:17:55.424341+07', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0.00, NULL, NULL, NULL, 0.00, NULL);
INSERT INTO "public"."tickets" VALUES (4, 'MC-2611-00289', 4, '2026-11-18 16:05:00+07', NULL, 'สุภาพร ท****', 'ฝ่ายบุคคล', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 26, 30, 'สา', 'ก๊อกน้ำอัตโนมัติห้องน้ำชายชั้น 2 น้ำไหลไม่หยุด', NULL, 'อาคารสำนักงาน ชั้น 2', NULL, NULL, NULL, NULL, 'normal', 'waiting', 't', 't', 654.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, NULL, NULL, 'user', NULL, NULL, NULL, NULL, '2026-12-17 09:17:55.424341+07', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0.00, NULL, NULL, NULL, 0.00, NULL);
INSERT INTO "public"."tickets" VALUES (19, 'MC-2612-00351', NULL, '2026-12-17 14:50:19.648814+07', 1, 'ธนากร วัฒนากูล', 'วิศวกรรมคลัง', '0894528810', 1, 'ธนากร วัฒนากูล', '0894528810', 1, 'ธนากร วัฒนากูล', 'สมชาย ลิ้มเจริญ', 'หัวหน้าแผนกทดสอบ', 27, 43, 'งา', 'ทดสอบตาม Flowchart ServiceDC ทั้งสาย', NULL, NULL, NULL, NULL, NULL, NULL, 'normal', 'closed', 'f', 'f', 0.00, 0.00, 0.00, 250.00, 250.00, 0.00, 0.00, NULL, NULL, 'user', NULL, '2026-12-17 14:50:58.176467+07', '2026-12-17 14:54:06.193307+07', 1, '2026-12-17 14:54:06.193307+07', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0.00, NULL, NULL, NULL, 0.00, NULL);
INSERT INTO "public"."tickets" VALUES (23, 'MT-2612-00002', NULL, '2026-12-17 15:58:19.555438+07', 1, 'ธนากร วัฒนากูล', 'วิศวกรรมคลัง', '0894528810', 1, 'ธนากร วัฒนากูล', '0894528810', 1, 'ธนากร วัฒนากูล', NULL, NULL, 27, 43, 'งา', 'Test3', NULL, NULL, NULL, NULL, NULL, NULL, 'normal', 'closed', 'f', 'f', 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 'accepted', 'ซ่อมสำเร็จ', 'user', NULL, '2026-12-17 15:58:48.601502+07', '2026-12-17 16:02:27.986434+07', 1, '2026-12-17 16:02:27.986434+07', '/uploads/tickets/MT-2612-00002/inspection/5ae69d29-e87a-4d1e-b8a1-fb537cfe124e.png', 'ธนากร วัฒนากูล', '2026-12-17 16:02:27.986434+07', 1, '2026-12-17 16:02:27.986434+07', NULL, NULL, NULL, NULL, NULL, 0.00, NULL, NULL, NULL, 0.00, NULL);
INSERT INTO "public"."tickets" VALUES (20, 'MC-2612-00352', 10, '2026-12-17 14:54:42.441487+07', 1, 'ธนากร วัฒนากูล', 'วิศวกรรมคลัง', '0894528810', 2, 'กิตติพงษ์ จันทรา', '0812345678', NULL, NULL, NULL, NULL, 27, 43, 'งา', 'ทดสอบสาย Supervisor มอบหมายงาน', NULL, NULL, NULL, NULL, NULL, NULL, 'normal', 'accepted', 'f', 'f', 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, NULL, NULL, 'user', NULL, '2026-12-17 14:55:07.087304+07', NULL, 1, '2026-12-17 14:55:07.087304+07', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0.00, NULL, NULL, NULL, 0.00, NULL);

-- ----------------------------
-- Table structure for user_sessions
-- ----------------------------
DROP TABLE IF EXISTS "public"."user_sessions";
CREATE TABLE "public"."user_sessions" (
  "id" int8 NOT NULL GENERATED BY DEFAULT AS IDENTITY (
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1
),
  "user_id" int8 NOT NULL,
  "session_token_hash" varchar(255) COLLATE "pg_catalog"."default" NOT NULL,
  "ip_address" varchar(45) COLLATE "pg_catalog"."default",
  "user_agent" text COLLATE "pg_catalog"."default",
  "started_at" timestamptz(6) NOT NULL DEFAULT now(),
  "last_active_at" timestamptz(6) NOT NULL DEFAULT now(),
  "expires_at" timestamptz(6) NOT NULL,
  "revoked_at" timestamptz(6)
)
;

-- ----------------------------
-- Records of user_sessions
-- ----------------------------
INSERT INTO "public"."user_sessions" VALUES (7, 1, 'c37edc178d6c3636603a19fdf9976b89e47c5d5efe514358e671ddb2a78fa94a', '::1', 'Mozilla/5.0 (Windows NT; Windows NT 10.0; en-US) WindowsPowerShell/5.1.26100.9818', '2026-12-17 14:49:10.324053+07', '2026-12-17 14:49:10.324053+07', '2026-12-24 14:49:10.323+07', NULL);
INSERT INTO "public"."user_sessions" VALUES (6, 1, 'fed9f4bb7932b80aa7eb86e5a6aee6998b443b3b0cb027a8ce7653db6bc7cd7b', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36', '2026-12-17 10:47:47.081827+07', '2026-12-17 10:47:47.081827+07', '2026-12-24 10:47:47.08+07', '2026-12-17 16:14:15.509914+07');
INSERT INTO "public"."user_sessions" VALUES (8, 1, '310c0aab5143d21cef6e84f26ffb531633afb8440eb21986ec60c501bdaa7b9f', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36', '2026-12-17 14:49:41.896953+07', '2026-12-17 14:49:41.896953+07', '2026-12-24 14:49:41.896+07', '2026-12-17 16:41:59.431644+07');
INSERT INTO "public"."user_sessions" VALUES (9, 8, 'cc79e2c7cac0aba6f35f7b902a4651285b04d4954d2100dd208f6e0a07e1e289', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36', '2026-12-17 16:43:00.579157+07', '2026-12-17 16:43:00.579157+07', '2026-12-24 16:43:00.577+07', '2026-12-17 16:43:09.099167+07');
INSERT INTO "public"."user_sessions" VALUES (10, 8, 'bc46019e667220089dfeff2167fed199ae0da8db8c93d771093adcb36fda7028', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36', '2026-12-17 16:43:25.132212+07', '2026-12-17 16:43:25.132212+07', '2026-12-24 16:43:25.131+07', '2026-12-17 16:43:25.693038+07');
INSERT INTO "public"."user_sessions" VALUES (11, 8, '58e1576d467e5a7bcb4ec4200bc6e67709e65b3e82a2646e164ad363796b9db3', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36', '2026-12-17 16:45:12.800267+07', '2026-12-17 16:45:12.800267+07', '2026-12-24 16:45:12.799+07', '2026-12-17 16:53:34.384302+07');
INSERT INTO "public"."user_sessions" VALUES (12, 8, 'f6538cf8d4cf25a239acfb6881cae948e99d3d4aa32cb97113df35c92dfe1ceb', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36', '2026-12-17 16:53:43.078354+07', '2026-12-17 16:53:43.078354+07', '2026-12-24 16:53:43.077+07', '2026-12-17 16:56:44.297834+07');
INSERT INTO "public"."user_sessions" VALUES (13, 8, '5d22da4e2b145b924131086fdf6290c523de3ab26e3a707a78db1ad71bfa5d44', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36', '2026-12-17 16:56:46.11001+07', '2026-12-17 16:56:46.11001+07', '2026-12-24 16:56:46.108+07', NULL);

-- ----------------------------
-- Table structure for users
-- ----------------------------
DROP TABLE IF EXISTS "public"."users";
CREATE TABLE "public"."users" (
  "id" int8 NOT NULL GENERATED BY DEFAULT AS IDENTITY (
INCREMENT 1
MINVALUE  1
MAXVALUE 9223372036854775807
START 1
CACHE 1
),
  "employee_code" varchar(20) COLLATE "pg_catalog"."default" NOT NULL,
  "full_name" varchar(150) COLLATE "pg_catalog"."default" NOT NULL,
  "nickname" varchar(80) COLLATE "pg_catalog"."default",
  "department" varchar(120) COLLATE "pg_catalog"."default",
  "position" varchar(120) COLLATE "pg_catalog"."default",
  "section_id" int8,
  "phone" varchar(20) COLLATE "pg_catalog"."default",
  "password_hash" varchar(255) COLLATE "pg_catalog"."default" NOT NULL,
  "account_status" "public"."account_status" NOT NULL DEFAULT 'active'::account_status,
  "online" bool NOT NULL DEFAULT false,
  "last_seen_at" timestamptz(6),
  "is_reporter" bool NOT NULL DEFAULT false,
  "is_technician" bool NOT NULL DEFAULT false,
  "is_supervisor" bool NOT NULL DEFAULT false,
  "is_admin" bool NOT NULL DEFAULT false,
  "must_change_password" bool NOT NULL DEFAULT false,
  "password_changed_at" timestamptz(6),
  "created_at" timestamptz(6) NOT NULL DEFAULT now(),
  "updated_at" timestamptz(6) NOT NULL DEFAULT now()
)
;

-- ----------------------------
-- Records of users
-- ----------------------------
INSERT INTO "public"."users" VALUES (1, '0188402109', 'ธนากร วัฒนากูล', 'ต้น', 'วิศวกรรมคลัง', 'หัวหน้าซ่อมบำรุง', 27, '0894528810', 'scrypt$46712be3f946b430f40ef7872190497c$9902dfccb8e073997a047caad7b01c4ae1198044a7bf6e1e80ee7451dc79cabe2d387c6aee29f28f8085f4f904e440e6096b82bd7da0631ae028e64051445e18', 'active', 'f', '2026-12-17 16:41:59.43537+07', 't', 't', 't', 't', 't', NULL, '2026-12-17 09:17:55.424341+07', '2026-12-17 16:41:59.43537+07');
INSERT INTO "public"."users" VALUES (2, '0191203344', 'กิตติพงษ์ จันทรา', 'กอล์ฟ', 'เทคนิคอาคาร', 'ช่างไฟฟ้าอาวุโส', 26, '0812345678', 'scrypt$0762b4dfef36c8862079da57aed9ab37$353959f91c1f3c2d3abb711fbe334c8957dd7bd6c3900d43dcd06adeafbf24de732bc0cfbe2a3a3567531318fa69aa835bdacaa10ad6023b3fa5332c04c988df', 'active', 't', '2026-12-15 22:42:08+07', 't', 't', 'f', 'f', 't', NULL, '2026-12-17 09:17:55.424341+07', '2026-12-17 14:25:05.679936+07');
INSERT INTO "public"."users" VALUES (3, '0195501122', 'อนุชา มงคล', 'บอม', 'ASRS Support', 'วิศวกรควบคุม', 27, '0869981123', '!mock-import-no-login', 'active', 'f', '2026-12-15 17:30:45+07', 't', 't', 't', 'f', 'f', NULL, '2026-12-17 09:17:55.424341+07', '2026-12-17 09:17:55.424341+07');
INSERT INTO "public"."users" VALUES (4, '0201104488', 'สมชาย ลิ้มเจริญ', 'ชาย', 'เทคนิคทั่วไป', 'ช่างซ่อมบำรุง', 26, '0923457789', '!mock-import-no-login', 'active', 'f', '2026-12-14 16:10:05+07', 't', 't', 'f', 'f', 'f', NULL, '2026-12-17 09:17:55.424341+07', '2026-12-17 09:17:55.424341+07');
INSERT INTO "public"."users" VALUES (5, '0208809911', 'พิมพ์ชนก แสงทอง', 'พิม', 'ธุรการคลัง', 'เจ้าหน้าที่ประสานงาน', 26, '0956712340', '!mock-import-no-login', 'active', 'f', '2026-12-13 14:25:30+07', 't', 'f', 't', 'f', 'f', NULL, '2026-12-17 09:17:55.424341+07', '2026-12-17 09:17:55.424341+07');
INSERT INTO "public"."users" VALUES (8, 'demo@minimals.cc', 'Demo User', NULL, NULL, NULL, NULL, NULL, 'scrypt$e4bc1d6fcc60a8017261480ab85a585b$9eda52f1ea93ef5f3f6fc645c763be11eab4752d7a157f91592610c019fd1e1405ca770931df2d0fb922bb72fc85dc1a4120de4a804607bcfa35c11e2d6eb9c9', 'active', 't', '2026-12-17 16:56:46.112006+07', 't', 't', 't', 't', 'f', NULL, '2026-12-17 16:40:55.540173+07', '2026-12-17 16:56:46.112006+07');

-- ----------------------------
-- Alter sequences owned by
-- ----------------------------
ALTER SEQUENCE "public"."assets_id_seq"
OWNED BY "public"."assets"."id";
SELECT setval('"public"."assets_id_seq"', 7, true);

-- ----------------------------
-- Alter sequences owned by
-- ----------------------------
ALTER SEQUENCE "public"."audit_logs_id_seq"
OWNED BY "public"."audit_logs"."id";
SELECT setval('"public"."audit_logs_id_seq"', 122, true);

-- ----------------------------
-- Alter sequences owned by
-- ----------------------------
ALTER SEQUENCE "public"."backup_runs_id_seq"
OWNED BY "public"."backup_runs"."id";
SELECT setval('"public"."backup_runs_id_seq"', 2, true);

-- ----------------------------
-- Alter sequences owned by
-- ----------------------------
ALTER SEQUENCE "public"."master_data_id_seq"
OWNED BY "public"."master_data"."id";
SELECT setval('"public"."master_data_id_seq"', 65, true);

-- ----------------------------
-- Alter sequences owned by
-- ----------------------------
ALTER SEQUENCE "public"."material_requests_id_seq"
OWNED BY "public"."material_requests"."id";
SELECT setval('"public"."material_requests_id_seq"', 8, true);

-- ----------------------------
-- Alter sequences owned by
-- ----------------------------
ALTER SEQUENCE "public"."nas_tokens_id_seq"
OWNED BY "public"."nas_tokens"."id";
SELECT setval('"public"."nas_tokens_id_seq"', 5, true);

-- ----------------------------
-- Alter sequences owned by
-- ----------------------------
ALTER SEQUENCE "public"."notifications_id_seq"
OWNED BY "public"."notifications"."id";
SELECT setval('"public"."notifications_id_seq"', 40, true);

-- ----------------------------
-- Alter sequences owned by
-- ----------------------------
ALTER SEQUENCE "public"."pm_plans_id_seq"
OWNED BY "public"."pm_plans"."id";
SELECT setval('"public"."pm_plans_id_seq"', 7, true);

-- ----------------------------
-- Alter sequences owned by
-- ----------------------------
ALTER SEQUENCE "public"."report_snapshots_id_seq"
OWNED BY "public"."report_snapshots"."id";
SELECT setval('"public"."report_snapshots_id_seq"', 2, true);

-- ----------------------------
-- Alter sequences owned by
-- ----------------------------
ALTER SEQUENCE "public"."spare_parts_id_seq"
OWNED BY "public"."spare_parts"."id";
SELECT setval('"public"."spare_parts_id_seq"', 7, true);

-- ----------------------------
-- Alter sequences owned by
-- ----------------------------
ALTER SEQUENCE "public"."stock_movements_id_seq"
OWNED BY "public"."stock_movements"."id";
SELECT setval('"public"."stock_movements_id_seq"', 19, true);

-- ----------------------------
-- Alter sequences owned by
-- ----------------------------
ALTER SEQUENCE "public"."stock_return_items_id_seq"
OWNED BY "public"."stock_return_items"."id";
SELECT setval('"public"."stock_return_items_id_seq"', 4, true);

-- ----------------------------
-- Alter sequences owned by
-- ----------------------------
ALTER SEQUENCE "public"."stock_returns_id_seq"
OWNED BY "public"."stock_returns"."id";
SELECT setval('"public"."stock_returns_id_seq"', 4, true);

-- ----------------------------
-- Alter sequences owned by
-- ----------------------------
ALTER SEQUENCE "public"."stock_transfer_docs_id_seq"
OWNED BY "public"."stock_transfer_docs"."id";
SELECT setval('"public"."stock_transfer_docs_id_seq"', 2, true);

-- ----------------------------
-- Alter sequences owned by
-- ----------------------------
ALTER SEQUENCE "public"."stock_transfer_evidence_id_seq"
OWNED BY "public"."stock_transfer_evidence"."id";
SELECT setval('"public"."stock_transfer_evidence_id_seq"', 2, true);

-- ----------------------------
-- Alter sequences owned by
-- ----------------------------
ALTER SEQUENCE "public"."stock_transfer_items_id_seq"
OWNED BY "public"."stock_transfer_items"."id";
SELECT setval('"public"."stock_transfer_items_id_seq"', 2, true);

-- ----------------------------
-- Alter sequences owned by
-- ----------------------------
ALTER SEQUENCE "public"."ticket_attachments_id_seq"
OWNED BY "public"."ticket_attachments"."id";
SELECT setval('"public"."ticket_attachments_id_seq"', 12, true);

-- ----------------------------
-- Alter sequences owned by
-- ----------------------------
ALTER SEQUENCE "public"."ticket_repair_logs_id_seq"
OWNED BY "public"."ticket_repair_logs"."id";
SELECT setval('"public"."ticket_repair_logs_id_seq"', 2, true);

-- ----------------------------
-- Alter sequences owned by
-- ----------------------------
ALTER SEQUENCE "public"."ticket_status_history_id_seq"
OWNED BY "public"."ticket_status_history"."id";
SELECT setval('"public"."ticket_status_history_id_seq"', 54, true);

-- ----------------------------
-- Alter sequences owned by
-- ----------------------------
ALTER SEQUENCE "public"."tickets_id_seq"
OWNED BY "public"."tickets"."id";
SELECT setval('"public"."tickets_id_seq"', 23, true);

-- ----------------------------
-- Alter sequences owned by
-- ----------------------------
ALTER SEQUENCE "public"."user_sessions_id_seq"
OWNED BY "public"."user_sessions"."id";
SELECT setval('"public"."user_sessions_id_seq"', 13, true);

-- ----------------------------
-- Alter sequences owned by
-- ----------------------------
ALTER SEQUENCE "public"."users_id_seq"
OWNED BY "public"."users"."id";
SELECT setval('"public"."users_id_seq"', 10, true);

-- ----------------------------
-- Primary Key structure for table app_settings
-- ----------------------------
ALTER TABLE "public"."app_settings" ADD CONSTRAINT "app_settings_pkey" PRIMARY KEY ("key");

-- ----------------------------
-- Auto increment value for assets
-- ----------------------------
SELECT setval('"public"."assets_id_seq"', 7, true);

-- ----------------------------
-- Uniques structure for table assets
-- ----------------------------
ALTER TABLE "public"."assets" ADD CONSTRAINT "assets_asset_code_key" UNIQUE ("asset_code");

-- ----------------------------
-- Primary Key structure for table assets
-- ----------------------------
ALTER TABLE "public"."assets" ADD CONSTRAINT "assets_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Auto increment value for audit_logs
-- ----------------------------
SELECT setval('"public"."audit_logs_id_seq"', 122, true);

-- ----------------------------
-- Indexes structure for table audit_logs
-- ----------------------------
CREATE INDEX "idx_audit_logs_actor" ON "public"."audit_logs" USING btree (
  "actor_id" "pg_catalog"."int8_ops" ASC NULLS LAST
);
CREATE INDEX "idx_audit_logs_occurred" ON "public"."audit_logs" USING btree (
  "occurred_at" "pg_catalog"."timestamptz_ops" DESC NULLS FIRST
);

-- ----------------------------
-- Primary Key structure for table audit_logs
-- ----------------------------
ALTER TABLE "public"."audit_logs" ADD CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Auto increment value for backup_runs
-- ----------------------------
SELECT setval('"public"."backup_runs_id_seq"', 2, true);

-- ----------------------------
-- Indexes structure for table backup_runs
-- ----------------------------
CREATE INDEX "idx_backup_runs_started" ON "public"."backup_runs" USING btree (
  "started_at" "pg_catalog"."timestamptz_ops" DESC NULLS FIRST
);

-- ----------------------------
-- Primary Key structure for table backup_runs
-- ----------------------------
ALTER TABLE "public"."backup_runs" ADD CONSTRAINT "backup_runs_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Auto increment value for master_data
-- ----------------------------
SELECT setval('"public"."master_data_id_seq"', 65, true);

-- ----------------------------
-- Uniques structure for table master_data
-- ----------------------------
ALTER TABLE "public"."master_data" ADD CONSTRAINT "master_data_group_code_code_key" UNIQUE ("group_code", "code");

-- ----------------------------
-- Checks structure for table master_data
-- ----------------------------
ALTER TABLE "public"."master_data" ADD CONSTRAINT "master_data_group_code_check" CHECK (group_code::text = ANY (ARRAY['location'::character varying, 'zone'::character varying, 'job_category'::character varying, 'issue_topic'::character varying, 'unit'::character varying, 'department'::character varying, 'position'::character varying, 'section'::character varying, 'breakdown_group'::character varying, 'erp_doc_prefix'::character varying, 'part_category'::character varying]::text[]));

-- ----------------------------
-- Primary Key structure for table master_data
-- ----------------------------
ALTER TABLE "public"."master_data" ADD CONSTRAINT "master_data_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Auto increment value for material_requests
-- ----------------------------
SELECT setval('"public"."material_requests_id_seq"', 8, true);

-- ----------------------------
-- Indexes structure for table material_requests
-- ----------------------------
CREATE INDEX "idx_material_requests_status" ON "public"."material_requests" USING btree (
  "status" "pg_catalog"."enum_ops" ASC NULLS LAST
);
CREATE INDEX "idx_material_requests_ticket" ON "public"."material_requests" USING btree (
  "ticket_id" "pg_catalog"."int8_ops" ASC NULLS LAST
);

-- ----------------------------
-- Uniques structure for table material_requests
-- ----------------------------
ALTER TABLE "public"."material_requests" ADD CONSTRAINT "material_requests_request_no_key" UNIQUE ("request_no");

-- ----------------------------
-- Checks structure for table material_requests
-- ----------------------------
ALTER TABLE "public"."material_requests" ADD CONSTRAINT "material_requests_qty_check" CHECK (qty > 0);

-- ----------------------------
-- Primary Key structure for table material_requests
-- ----------------------------
ALTER TABLE "public"."material_requests" ADD CONSTRAINT "material_requests_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Auto increment value for nas_tokens
-- ----------------------------
SELECT setval('"public"."nas_tokens_id_seq"', 5, true);

-- ----------------------------
-- Uniques structure for table nas_tokens
-- ----------------------------
ALTER TABLE "public"."nas_tokens" ADD CONSTRAINT "nas_tokens_token_hash_key" UNIQUE ("token_hash");

-- ----------------------------
-- Primary Key structure for table nas_tokens
-- ----------------------------
ALTER TABLE "public"."nas_tokens" ADD CONSTRAINT "nas_tokens_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Auto increment value for notifications
-- ----------------------------
SELECT setval('"public"."notifications_id_seq"', 40, true);

-- ----------------------------
-- Primary Key structure for table notifications
-- ----------------------------
ALTER TABLE "public"."notifications" ADD CONSTRAINT "notifications_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Auto increment value for pm_plans
-- ----------------------------
SELECT setval('"public"."pm_plans_id_seq"', 7, true);

-- ----------------------------
-- Checks structure for table pm_plans
-- ----------------------------
ALTER TABLE "public"."pm_plans" ADD CONSTRAINT "pm_plans_frequency_days_check" CHECK (frequency_days > 0);

-- ----------------------------
-- Primary Key structure for table pm_plans
-- ----------------------------
ALTER TABLE "public"."pm_plans" ADD CONSTRAINT "pm_plans_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Auto increment value for report_snapshots
-- ----------------------------
SELECT setval('"public"."report_snapshots_id_seq"', 2, true);

-- ----------------------------
-- Primary Key structure for table report_snapshots
-- ----------------------------
ALTER TABLE "public"."report_snapshots" ADD CONSTRAINT "report_snapshots_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Auto increment value for spare_parts
-- ----------------------------
SELECT setval('"public"."spare_parts_id_seq"', 7, true);

-- ----------------------------
-- Uniques structure for table spare_parts
-- ----------------------------
ALTER TABLE "public"."spare_parts" ADD CONSTRAINT "spare_parts_code_key" UNIQUE ("code");
ALTER TABLE "public"."spare_parts" ADD CONSTRAINT "spare_parts_barcode_key" UNIQUE ("barcode");

-- ----------------------------
-- Checks structure for table spare_parts
-- ----------------------------
ALTER TABLE "public"."spare_parts" ADD CONSTRAINT "spare_parts_cost_per_unit_check" CHECK (cost_per_unit >= 0::numeric);
ALTER TABLE "public"."spare_parts" ADD CONSTRAINT "spare_parts_reorder_point_check" CHECK (reorder_point >= 0);
ALTER TABLE "public"."spare_parts" ADD CONSTRAINT "spare_parts_stock_qty_check" CHECK (stock_qty >= 0);
ALTER TABLE "public"."spare_parts" ADD CONSTRAINT "spare_parts_price_mode_check" CHECK (price_mode::text = ANY (ARRAY['excl'::character varying, 'incl'::character varying]::text[]));
ALTER TABLE "public"."spare_parts" ADD CONSTRAINT "spare_parts_vat_rate_check" CHECK (vat_rate IS NULL OR (vat_rate >= 0::numeric AND vat_rate <= 100::numeric));
ALTER TABLE "public"."spare_parts" ADD CONSTRAINT "spare_parts_cost_incl_vat_check" CHECK (cost_incl_vat >= 0::numeric);

-- ----------------------------
-- Primary Key structure for table spare_parts
-- ----------------------------
ALTER TABLE "public"."spare_parts" ADD CONSTRAINT "spare_parts_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Auto increment value for stock_movements
-- ----------------------------
SELECT setval('"public"."stock_movements_id_seq"', 19, true);

-- ----------------------------
-- Indexes structure for table stock_movements
-- ----------------------------
CREATE INDEX "idx_stock_movements_part" ON "public"."stock_movements" USING btree (
  "part_id" "pg_catalog"."int8_ops" ASC NULLS LAST,
  "occurred_at" "pg_catalog"."timestamptz_ops" DESC NULLS FIRST
);
CREATE INDEX "idx_stock_movements_type" ON "public"."stock_movements" USING btree (
  "movement_type" "pg_catalog"."enum_ops" ASC NULLS LAST
);

-- ----------------------------
-- Checks structure for table stock_movements
-- ----------------------------
ALTER TABLE "public"."stock_movements" ADD CONSTRAINT "stock_movements_balance_after_check" CHECK (balance_after >= 0);

-- ----------------------------
-- Primary Key structure for table stock_movements
-- ----------------------------
ALTER TABLE "public"."stock_movements" ADD CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Auto increment value for stock_return_items
-- ----------------------------
SELECT setval('"public"."stock_return_items_id_seq"', 4, true);

-- ----------------------------
-- Checks structure for table stock_return_items
-- ----------------------------
ALTER TABLE "public"."stock_return_items" ADD CONSTRAINT "stock_return_items_qty_check" CHECK (qty > 0);

-- ----------------------------
-- Primary Key structure for table stock_return_items
-- ----------------------------
ALTER TABLE "public"."stock_return_items" ADD CONSTRAINT "stock_return_items_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Auto increment value for stock_returns
-- ----------------------------
SELECT setval('"public"."stock_returns_id_seq"', 4, true);

-- ----------------------------
-- Uniques structure for table stock_returns
-- ----------------------------
ALTER TABLE "public"."stock_returns" ADD CONSTRAINT "stock_returns_doc_no_key" UNIQUE ("doc_no");

-- ----------------------------
-- Primary Key structure for table stock_returns
-- ----------------------------
ALTER TABLE "public"."stock_returns" ADD CONSTRAINT "stock_returns_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Auto increment value for stock_transfer_docs
-- ----------------------------
SELECT setval('"public"."stock_transfer_docs_id_seq"', 2, true);

-- ----------------------------
-- Uniques structure for table stock_transfer_docs
-- ----------------------------
ALTER TABLE "public"."stock_transfer_docs" ADD CONSTRAINT "stock_transfer_docs_doc_no_key" UNIQUE ("doc_no");

-- ----------------------------
-- Primary Key structure for table stock_transfer_docs
-- ----------------------------
ALTER TABLE "public"."stock_transfer_docs" ADD CONSTRAINT "stock_transfer_docs_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Auto increment value for stock_transfer_evidence
-- ----------------------------
SELECT setval('"public"."stock_transfer_evidence_id_seq"', 2, true);

-- ----------------------------
-- Indexes structure for table stock_transfer_evidence
-- ----------------------------
CREATE INDEX "idx_transfer_evidence_doc" ON "public"."stock_transfer_evidence" USING btree (
  "doc_id" "pg_catalog"."int8_ops" ASC NULLS LAST
);

-- ----------------------------
-- Primary Key structure for table stock_transfer_evidence
-- ----------------------------
ALTER TABLE "public"."stock_transfer_evidence" ADD CONSTRAINT "stock_transfer_evidence_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Auto increment value for stock_transfer_items
-- ----------------------------
SELECT setval('"public"."stock_transfer_items_id_seq"', 2, true);

-- ----------------------------
-- Indexes structure for table stock_transfer_items
-- ----------------------------
CREATE INDEX "idx_transfer_items_doc" ON "public"."stock_transfer_items" USING btree (
  "doc_id" "pg_catalog"."int8_ops" ASC NULLS LAST
);

-- ----------------------------
-- Checks structure for table stock_transfer_items
-- ----------------------------
ALTER TABLE "public"."stock_transfer_items" ADD CONSTRAINT "stock_transfer_items_qty_check" CHECK (qty > 0);

-- ----------------------------
-- Primary Key structure for table stock_transfer_items
-- ----------------------------
ALTER TABLE "public"."stock_transfer_items" ADD CONSTRAINT "stock_transfer_items_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Auto increment value for ticket_attachments
-- ----------------------------
SELECT setval('"public"."ticket_attachments_id_seq"', 12, true);

-- ----------------------------
-- Indexes structure for table ticket_attachments
-- ----------------------------
CREATE INDEX "idx_ticket_attachments_ticket" ON "public"."ticket_attachments" USING btree (
  "ticket_id" "pg_catalog"."int8_ops" ASC NULLS LAST,
  "attachment_type" "pg_catalog"."enum_ops" ASC NULLS LAST
);

-- ----------------------------
-- Primary Key structure for table ticket_attachments
-- ----------------------------
ALTER TABLE "public"."ticket_attachments" ADD CONSTRAINT "ticket_attachments_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Auto increment value for ticket_repair_logs
-- ----------------------------
SELECT setval('"public"."ticket_repair_logs_id_seq"', 2, true);

-- ----------------------------
-- Indexes structure for table ticket_repair_logs
-- ----------------------------
CREATE INDEX "idx_ticket_logs_ticket" ON "public"."ticket_repair_logs" USING btree (
  "ticket_id" "pg_catalog"."int8_ops" ASC NULLS LAST
);

-- ----------------------------
-- Primary Key structure for table ticket_repair_logs
-- ----------------------------
ALTER TABLE "public"."ticket_repair_logs" ADD CONSTRAINT "ticket_repair_logs_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Auto increment value for ticket_status_history
-- ----------------------------
SELECT setval('"public"."ticket_status_history_id_seq"', 54, true);

-- ----------------------------
-- Indexes structure for table ticket_status_history
-- ----------------------------
CREATE INDEX "idx_ticket_status_history_ticket" ON "public"."ticket_status_history" USING btree (
  "ticket_id" "pg_catalog"."int8_ops" ASC NULLS LAST,
  "changed_at" "pg_catalog"."timestamptz_ops" ASC NULLS LAST
);

-- ----------------------------
-- Primary Key structure for table ticket_status_history
-- ----------------------------
ALTER TABLE "public"."ticket_status_history" ADD CONSTRAINT "ticket_status_history_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Auto increment value for tickets
-- ----------------------------
SELECT setval('"public"."tickets_id_seq"', 23, true);

-- ----------------------------
-- Indexes structure for table tickets
-- ----------------------------
CREATE INDEX "idx_tickets_asset" ON "public"."tickets" USING btree (
  "asset_id" "pg_catalog"."int8_ops" ASC NULLS LAST
);
CREATE INDEX "idx_tickets_category" ON "public"."tickets" USING btree (
  "category_id" "pg_catalog"."int8_ops" ASC NULLS LAST
);
CREATE INDEX "idx_tickets_created_at" ON "public"."tickets" USING btree (
  "created_at" "pg_catalog"."timestamptz_ops" DESC NULLS FIRST
);
CREATE INDEX "idx_tickets_open_queue" ON "public"."tickets" USING btree (
  "queue_no" "pg_catalog"."int4_ops" ASC NULLS LAST
) WHERE status <> ALL (ARRAY['closed'::ticket_status, 'cancelled'::ticket_status]);
CREATE INDEX "idx_tickets_reporter" ON "public"."tickets" USING btree (
  "reporter_id" "pg_catalog"."int8_ops" ASC NULLS LAST
);
CREATE INDEX "idx_tickets_section" ON "public"."tickets" USING btree (
  "section_id" "pg_catalog"."int8_ops" ASC NULLS LAST
);
CREATE INDEX "idx_tickets_status" ON "public"."tickets" USING btree (
  "status" "pg_catalog"."enum_ops" ASC NULLS LAST
);
CREATE INDEX "idx_tickets_technician" ON "public"."tickets" USING btree (
  "technician_id" "pg_catalog"."int8_ops" ASC NULLS LAST
);

-- ----------------------------
-- Uniques structure for table tickets
-- ----------------------------
ALTER TABLE "public"."tickets" ADD CONSTRAINT "tickets_ticket_no_key" UNIQUE ("ticket_no");

-- ----------------------------
-- Checks structure for table tickets
-- ----------------------------
ALTER TABLE "public"."tickets" ADD CONSTRAINT "tickets_vendor_cost_check" CHECK (vendor_cost >= 0::numeric);
ALTER TABLE "public"."tickets" ADD CONSTRAINT "tickets_parts_cost_check" CHECK (parts_cost >= 0::numeric);
ALTER TABLE "public"."tickets" ADD CONSTRAINT "tickets_replacement_budget_check" CHECK (replacement_budget >= 0::numeric);
ALTER TABLE "public"."tickets" ADD CONSTRAINT "tickets_source_check" CHECK (source::text = ANY (ARRAY['user'::character varying, 'pm'::character varying]::text[]));

-- ----------------------------
-- Primary Key structure for table tickets
-- ----------------------------
ALTER TABLE "public"."tickets" ADD CONSTRAINT "tickets_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Auto increment value for user_sessions
-- ----------------------------
SELECT setval('"public"."user_sessions_id_seq"', 13, true);

-- ----------------------------
-- Uniques structure for table user_sessions
-- ----------------------------
ALTER TABLE "public"."user_sessions" ADD CONSTRAINT "user_sessions_session_token_hash_key" UNIQUE ("session_token_hash");

-- ----------------------------
-- Primary Key structure for table user_sessions
-- ----------------------------
ALTER TABLE "public"."user_sessions" ADD CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Auto increment value for users
-- ----------------------------
SELECT setval('"public"."users_id_seq"', 10, true);

-- ----------------------------
-- Uniques structure for table users
-- ----------------------------
ALTER TABLE "public"."users" ADD CONSTRAINT "users_employee_code_key" UNIQUE ("employee_code");

-- ----------------------------
-- Primary Key structure for table users
-- ----------------------------
ALTER TABLE "public"."users" ADD CONSTRAINT "users_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Foreign Keys structure for table app_settings
-- ----------------------------
ALTER TABLE "public"."app_settings" ADD CONSTRAINT "app_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "public"."users" ("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- ----------------------------
-- Foreign Keys structure for table assets
-- ----------------------------
ALTER TABLE "public"."assets" ADD CONSTRAINT "assets_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "public"."master_data" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "public"."assets" ADD CONSTRAINT "assets_zone_id_fkey" FOREIGN KEY ("zone_id") REFERENCES "public"."master_data" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- ----------------------------
-- Foreign Keys structure for table audit_logs
-- ----------------------------
ALTER TABLE "public"."audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "public"."users" ("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- ----------------------------
-- Foreign Keys structure for table backup_runs
-- ----------------------------
ALTER TABLE "public"."backup_runs" ADD CONSTRAINT "backup_runs_triggered_by_fkey" FOREIGN KEY ("triggered_by") REFERENCES "public"."users" ("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- ----------------------------
-- Foreign Keys structure for table master_data
-- ----------------------------
ALTER TABLE "public"."master_data" ADD CONSTRAINT "master_data_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "public"."master_data" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- ----------------------------
-- Foreign Keys structure for table material_requests
-- ----------------------------
ALTER TABLE "public"."material_requests" ADD CONSTRAINT "material_requests_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "public"."users" ("id") ON DELETE SET NULL ON UPDATE NO ACTION;
ALTER TABLE "public"."material_requests" ADD CONSTRAINT "material_requests_part_id_fkey" FOREIGN KEY ("part_id") REFERENCES "public"."spare_parts" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "public"."material_requests" ADD CONSTRAINT "material_requests_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "public"."users" ("id") ON DELETE SET NULL ON UPDATE NO ACTION;
ALTER TABLE "public"."material_requests" ADD CONSTRAINT "material_requests_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "public"."tickets" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- ----------------------------
-- Foreign Keys structure for table nas_tokens
-- ----------------------------
ALTER TABLE "public"."nas_tokens" ADD CONSTRAINT "nas_tokens_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."users" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- ----------------------------
-- Foreign Keys structure for table notifications
-- ----------------------------
ALTER TABLE "public"."notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- ----------------------------
-- Foreign Keys structure for table pm_plans
-- ----------------------------
ALTER TABLE "public"."pm_plans" ADD CONSTRAINT "pm_plans_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "public"."assets" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "public"."pm_plans" ADD CONSTRAINT "pm_plans_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."users" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- ----------------------------
-- Foreign Keys structure for table report_snapshots
-- ----------------------------
ALTER TABLE "public"."report_snapshots" ADD CONSTRAINT "report_snapshots_generated_by_fkey" FOREIGN KEY ("generated_by") REFERENCES "public"."users" ("id") ON DELETE SET NULL ON UPDATE NO ACTION;
ALTER TABLE "public"."report_snapshots" ADD CONSTRAINT "report_snapshots_section_id_fkey" FOREIGN KEY ("section_id") REFERENCES "public"."master_data" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- ----------------------------
-- Foreign Keys structure for table spare_parts
-- ----------------------------
ALTER TABLE "public"."spare_parts" ADD CONSTRAINT "spare_parts_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "public"."master_data" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- ----------------------------
-- Foreign Keys structure for table stock_movements
-- ----------------------------
ALTER TABLE "public"."stock_movements" ADD CONSTRAINT "stock_movements_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "public"."users" ("id") ON DELETE SET NULL ON UPDATE NO ACTION;
ALTER TABLE "public"."stock_movements" ADD CONSTRAINT "stock_movements_part_id_fkey" FOREIGN KEY ("part_id") REFERENCES "public"."spare_parts" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- ----------------------------
-- Foreign Keys structure for table stock_return_items
-- ----------------------------
ALTER TABLE "public"."stock_return_items" ADD CONSTRAINT "stock_return_items_part_id_fkey" FOREIGN KEY ("part_id") REFERENCES "public"."spare_parts" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "public"."stock_return_items" ADD CONSTRAINT "stock_return_items_return_id_fkey" FOREIGN KEY ("return_id") REFERENCES "public"."stock_returns" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- ----------------------------
-- Foreign Keys structure for table stock_returns
-- ----------------------------
ALTER TABLE "public"."stock_returns" ADD CONSTRAINT "stock_returns_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."users" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "public"."stock_returns" ADD CONSTRAINT "stock_returns_ref_doc_id_fkey" FOREIGN KEY ("ref_doc_id") REFERENCES "public"."stock_transfer_docs" ("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- ----------------------------
-- Foreign Keys structure for table stock_transfer_docs
-- ----------------------------
ALTER TABLE "public"."stock_transfer_docs" ADD CONSTRAINT "stock_transfer_docs_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."users" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "public"."stock_transfer_docs" ADD CONSTRAINT "stock_transfer_docs_dest_branch_id_fkey" FOREIGN KEY ("dest_branch_id") REFERENCES "public"."master_data" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "public"."stock_transfer_docs" ADD CONSTRAINT "stock_transfer_docs_keyer_user_id_fkey" FOREIGN KEY ("keyer_user_id") REFERENCES "public"."users" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "public"."stock_transfer_docs" ADD CONSTRAINT "stock_transfer_docs_source_branch_id_fkey" FOREIGN KEY ("source_branch_id") REFERENCES "public"."master_data" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- ----------------------------
-- Foreign Keys structure for table stock_transfer_evidence
-- ----------------------------
ALTER TABLE "public"."stock_transfer_evidence" ADD CONSTRAINT "stock_transfer_evidence_doc_id_fkey" FOREIGN KEY ("doc_id") REFERENCES "public"."stock_transfer_docs" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "public"."stock_transfer_evidence" ADD CONSTRAINT "stock_transfer_evidence_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- ----------------------------
-- Foreign Keys structure for table stock_transfer_items
-- ----------------------------
ALTER TABLE "public"."stock_transfer_items" ADD CONSTRAINT "stock_transfer_items_doc_id_fkey" FOREIGN KEY ("doc_id") REFERENCES "public"."stock_transfer_docs" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "public"."stock_transfer_items" ADD CONSTRAINT "stock_transfer_items_part_id_fkey" FOREIGN KEY ("part_id") REFERENCES "public"."spare_parts" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- ----------------------------
-- Foreign Keys structure for table ticket_attachments
-- ----------------------------
ALTER TABLE "public"."ticket_attachments" ADD CONSTRAINT "ticket_attachments_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "public"."tickets" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "public"."ticket_attachments" ADD CONSTRAINT "ticket_attachments_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users" ("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- ----------------------------
-- Foreign Keys structure for table ticket_repair_logs
-- ----------------------------
ALTER TABLE "public"."ticket_repair_logs" ADD CONSTRAINT "ticket_repair_logs_by_user_id_fkey" FOREIGN KEY ("by_user_id") REFERENCES "public"."users" ("id") ON DELETE SET NULL ON UPDATE NO ACTION;
ALTER TABLE "public"."ticket_repair_logs" ADD CONSTRAINT "ticket_repair_logs_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "public"."tickets" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- ----------------------------
-- Foreign Keys structure for table ticket_status_history
-- ----------------------------
ALTER TABLE "public"."ticket_status_history" ADD CONSTRAINT "ticket_status_history_changed_by_fkey" FOREIGN KEY ("changed_by") REFERENCES "public"."users" ("id") ON DELETE SET NULL ON UPDATE NO ACTION;
ALTER TABLE "public"."ticket_status_history" ADD CONSTRAINT "ticket_status_history_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "public"."tickets" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- ----------------------------
-- Foreign Keys structure for table tickets
-- ----------------------------
ALTER TABLE "public"."tickets" ADD CONSTRAINT "tickets_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "public"."assets" ("id") ON DELETE SET NULL ON UPDATE NO ACTION;
ALTER TABLE "public"."tickets" ADD CONSTRAINT "tickets_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "public"."master_data" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "public"."tickets" ADD CONSTRAINT "tickets_closer_id_fkey" FOREIGN KEY ("closer_id") REFERENCES "public"."users" ("id") ON DELETE SET NULL ON UPDATE NO ACTION;
ALTER TABLE "public"."tickets" ADD CONSTRAINT "tickets_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."users" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "public"."tickets" ADD CONSTRAINT "tickets_inspected_by_fkey" FOREIGN KEY ("inspected_by") REFERENCES "public"."users" ("id") ON DELETE SET NULL ON UPDATE NO ACTION;
ALTER TABLE "public"."tickets" ADD CONSTRAINT "tickets_pm_plan_id_fkey" FOREIGN KEY ("pm_plan_id") REFERENCES "public"."pm_plans" ("id") ON DELETE SET NULL ON UPDATE NO ACTION;
ALTER TABLE "public"."tickets" ADD CONSTRAINT "tickets_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "public"."users" ("id") ON DELETE SET NULL ON UPDATE NO ACTION;
ALTER TABLE "public"."tickets" ADD CONSTRAINT "tickets_section_id_fkey" FOREIGN KEY ("section_id") REFERENCES "public"."master_data" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "public"."tickets" ADD CONSTRAINT "tickets_technician_id_fkey" FOREIGN KEY ("technician_id") REFERENCES "public"."users" ("id") ON DELETE SET NULL ON UPDATE NO ACTION;
ALTER TABLE "public"."tickets" ADD CONSTRAINT "tickets_zone_id_fkey" FOREIGN KEY ("zone_id") REFERENCES "public"."master_data" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- ----------------------------
-- Foreign Keys structure for table user_sessions
-- ----------------------------
ALTER TABLE "public"."user_sessions" ADD CONSTRAINT "user_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users" ("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- ----------------------------
-- Foreign Keys structure for table users
-- ----------------------------
ALTER TABLE "public"."users" ADD CONSTRAINT "users_section_id_fkey" FOREIGN KEY ("section_id") REFERENCES "public"."master_data" ("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

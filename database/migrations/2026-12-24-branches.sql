-- Import branch master data from branches.sql (standalone table, safe to re-run).
-- Source dump: planogram_sim / public.branches (110 rows).
BEGIN;

CREATE SEQUENCE IF NOT EXISTS "public"."branches_id_seq";

CREATE TABLE IF NOT EXISTS "public"."branches" (
  "id" int4 NOT NULL DEFAULT nextval('public.branches_id_seq'::regclass),
  "branch_code" varchar(255) COLLATE "pg_catalog"."default",
  "branch_name" varchar(255) COLLATE "pg_catalog"."default",
  "branch_short_name" varchar(255) COLLATE "pg_catalog"."default",
  CONSTRAINT "branches_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "branches_branch_code_key" UNIQUE ("branch_code")
);

INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (1, 'GH-166', 'สาขาแม่สาย', 'MAS') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (2, 'GH-199', 'สาขาลาดยาว', 'LTY') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (3, 'GH-164', 'สาขาภูเก็ต', 'PK') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (4, 'GH-169', 'สาขาแม่ฮ่องสอน', 'MH') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (5, 'GH-172', 'สาขาชัยนาท', 'CN') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (6, 'GH-173', 'สาขาฝาง', 'FAN') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (7, 'GH-174', 'สาขาด่านขุนทด', 'DKT') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (8, 'GH-175', 'สาขาสตูล', 'SL') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (9, 'GH-177', 'สาขากันทรลักษ์', 'KTL') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (10, 'GH-132', 'สาขาลพบุรี', 'LB') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (11, 'GH-178', 'สาขานางรอง', 'NAR') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (12, 'GH-156', 'สาขาสิงห์บุรี', 'SH') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (13, 'GH-179', 'สาขาไทรน้อย', 'SAN') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (14, 'GH-182', 'สาขาหนองหาน', 'NHA') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (15, 'GH-106', 'สาขาชลบุรี', 'CB') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (16, 'GH-105', 'สาขาระยอง', 'RY') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (17, 'GH-183', 'สาขากระทุ่มแบน', 'KTB') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (18, 'GH-184', 'สาขาพยัคฆภูมิพิสัย', 'PYP') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (19, 'GH-185', 'สาขากบินทร์บุรี', 'KBR') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (20, 'GH-186', 'สาขากุฉินารายณ์', 'KCN') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (21, 'GH-187', 'สาขาสมุย', 'SMI') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (22, 'GH-188', 'สาขาพาน', 'PAN') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (23, 'GH-189', 'สาขาเวียงป่าเป้า', 'WPP') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (24, 'GH-102', 'สาขาขอนแก่น', 'KK') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (25, 'GH-103', 'สาขาอุดรธานี', 'UD') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (26, 'GH-190', 'สาขามหาวิทยาลัยราชภัฏร้อยเอ็ด', 'RERU') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (27, 'GH-191', 'สาขาจะนะ', 'CNA') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (28, 'GH-192', 'สาขาพิจิตร', 'PI') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (29, 'GH-194', 'สาขาระนอง', 'RN') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (30, 'GH-195', 'สาขาโพนทอง', 'POT') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (31, 'GH-197', 'สาขาเลิงนกทา', 'LNT') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (32, 'GH-198', 'สาขาปัตตานี', 'PTN') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (33, 'GH-109', 'สาขากาฬสินธุ์', 'KS') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (34, 'GH-200', 'สาขาชุมพร', 'CPN') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (35, 'GH-203', 'สาขากระนวน', 'KRN') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (36, 'GH-123', 'สาขาประจวบคีรีขันธ์', 'PJ') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (37, 'GH-104', 'สาขาเวียงกุมกาม', 'WK') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (38, 'GH-205', 'สาขามหาวิทยาลัยมกุฏราชวิทยาลัย', 'MBU') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (39, 'GH-110', 'สาขานครสวรรค์', 'NW') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (40, 'GH-211', 'สาขาเดอะไนน์เซ็นเตอร์ติวานนท์', 'TNT') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (41, 'GH-108', 'สาขาราชบุรี', 'RB') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (42, 'GH-107', 'สาขานครปฐม', 'NP') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (43, 'GH-120', 'สาขาพิษณุโลก', 'PL') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (44, 'GH-101', 'สำนักงานใหญ่', 'RE') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (45, 'GH-003', 'ศูนย์กระจายสินค้า2', 'DC2') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (46, 'GH-112', 'สาขามหาสารคาม', 'MS') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (47, 'GH-114', 'สาขาหนองคาย', 'NK') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (48, 'GH-115', 'สาขานครราชสีมา', 'NS') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (49, 'GH-150', 'สาขาปทุมธานี1', 'PT') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (50, 'GH-116', 'สาขาสกลนคร', 'SN') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (51, 'GH-117', 'สาขานครพนม', 'NN') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (52, 'GH-118', 'สาขาชัยภูมิ', 'CP') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (53, 'GH-119', 'สาขาสุรินทร์', 'SR') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (54, 'GH-121', 'สาขาลำพูน', 'LP') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (55, 'GH-122', 'สาขามุกดาหาร', 'MD') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (56, 'GH-125', 'สาขาแพร่', 'PR') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (57, 'GH-124', 'สาขาลำปาง', 'LG') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (58, 'GH-126', 'สาขาน่าน', 'NA') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (59, 'GH-113', 'สาขาบ้านไผ่', 'BP') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (60, 'GH-130', 'สาขากำแพงเพชร', 'KP') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (61, 'GH-129', 'สาขาอุบลราชธานี', 'UB') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (62, 'GH-137', 'สาขาบ้านตาด', 'BT') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (63, 'GH-135', 'สาขาจันทบุรี', 'CT') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (64, 'GH-136', 'สาขาตราด', 'TR') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (65, 'GH-142', 'สาขาหนองบัวลำภู', 'NB') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (66, 'GH-131', 'สาขาเพชรบูรณ์', 'PB') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (67, 'GH-139', 'สาขาบุรีรัมย์', 'BR') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (68, 'GH-146', 'สาขานครนายก', 'NY') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (69, 'GH-158', 'สาขายโสธร', 'YT') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (70, 'GH-153', 'สาขาบึงกาฬ', 'BK') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (71, 'GH-140', 'สาขาปราณบุรี', 'PN') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (72, 'GH-151', 'สาขาศาลายา', 'SY') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (73, 'GH-144', 'สาขาสมุทรสงคราม', 'SS') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (74, 'GH-127', 'สาขาเชียงราย', 'CR') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (75, 'GH-154', 'สาขาสุราษฎร์ธานี', 'SD') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (76, 'GH-155', 'สาขากาญจนบุรี', 'KJ') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (77, 'GH-152', 'สาขานครศรีธรรมราช', 'NR') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (78, 'GH-162', 'สาขาอุตรดิตถ์', 'UT') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (79, 'GH-159', 'สาขาอ่างทอง', 'AT') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (80, 'GH-160', 'สาขาเลย', 'LY') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (81, 'GH-163', 'สาขาชุมแพ', 'CU') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (82, 'GH-168', 'สาขาพังโคน', 'PO') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (83, 'GH-161', 'สาขาพัทลุง', 'PU') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (84, 'GH-141', 'สาขาเทพารักษ์', 'TP') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (85, 'GH-171', 'สาขาโชคชัย', 'CI') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (86, 'GH-145', 'สาขาพระนครศรีอยุธยา', 'AY') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (87, 'GH-138', 'สาขาพะเยา', 'PY') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (88, 'GH-004', 'สาขาวังน้อย', 'WN') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (89, 'GH-006', 'สาขาปั้มน้ำมันวังน้อย', 'DCOIL') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (90, 'GH-193', 'สาขาพรเจริญ', 'PCR') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (91, 'GH-201', 'สาขาพิมาย', 'PMI') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (92, 'GH-206', 'สาขาสว่างแดนดิน', 'SDD') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (93, 'GH-207', 'สาขาลำปลายมาศ', 'LPM') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (94, 'GH-209', 'สาขาสวรรคโลก', 'SKL') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (95, 'GH-202', 'สาขานราธิวาส', 'NRT') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (96, 'GH-176', 'สาขาเดชอุดม', 'DUD') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (97, 'GH-128', 'สาขาสุโขทัย', 'ST') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (98, 'GH-210', 'สาขาบ้านดุง', 'BDU') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (197, 'GH-001', 'HO', 'HO') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (198, 'GH-214', 'สาขาแม่สอด', 'MST') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (199, 'GH-213', 'สาขาเวียงสา', 'WSA') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (201, 'GH-212', 'สาขาสมเด็จ', 'SMD') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (202, 'GH-216', 'สาขาโพนพิสัย', 'PPS') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (204, 'GH-208', 'สาขาวังทอง', 'WNT') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (205, 'GH-009', 'สาขาลามายอนวังน้อย', 'DCCOF') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (206, 'GH-217', 'สาขาตระการพืชผล', 'TPP') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (207, 'GH-215', 'สาขาบ้านผือ', 'BPH') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (208, 'GH-218', 'สาขาเชียงคำ', 'CKM') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (209, 'GH-167', 'สาขาอรัญประเทศ', 'ARP') ON CONFLICT DO NOTHING;
INSERT INTO "public"."branches" ("id", "branch_code", "branch_name", "branch_short_name") VALUES (211, 'GH-204', 'สาขาพิบูลมังสาหาร', 'PBM') ON CONFLICT DO NOTHING;

SELECT setval(
  'public.branches_id_seq',
  COALESCE((SELECT MAX("id") FROM "public"."branches"), 0) + 1,
  false
);

COMMIT;

-- สำหรับ database ที่เคยติดตั้งจาก schema_main.sql หรือไฟล์ dump ของ Navicat
-- อาการ: login ไม่ได้ หรือบันทึกแล้วขึ้น duplicate key
-- ไฟล์นี้ปรับแค่ตัวนับ id ให้ต่อจากข้อมูลล่าสุด ไม่แก้ข้อมูล รันซ้ำได้
DO $$
DECLARE r record; m bigint;
BEGIN
  FOR r IN
    SELECT c.relname AS t, pg_get_serial_sequence(quote_ident(c.relname), 'id') AS s
    FROM pg_class c
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'id'
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
  LOOP
    CONTINUE WHEN r.s IS NULL;
    EXECUTE format('SELECT max(id) FROM %I', r.t) INTO m;
    IF m IS NOT NULL THEN PERFORM setval(r.s::regclass, m); END IF;
  END LOOP;
END $$;
